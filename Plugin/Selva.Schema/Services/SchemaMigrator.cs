using System;
using System.Collections.Generic;
using System.Linq;
using Newtonsoft.Json.Linq;
using Selva.Schema.Constants;
using Selva.Schema.Models;

namespace Selva.Schema.Services;

/// <summary>
///     Handles schema migration across versions
/// </summary>
public static class SchemaMigrator
{
    [Obsolete("Use SchemaVersion.CURRENT instead", false)]
    public static readonly Version CURRENT_SCHEMA_VERSION = SchemaVersion.CURRENT;

    // Only the versions that change saved data. Any other bump needs nothing here: the runner stamps
    // the current version at the end.
    private static readonly Dictionary<Version, Action<UISchema>> _migrations =
        new Dictionary<Version, Action<UISchema>>
        {
            { new Version(2, 24, 0), MigrateTo_2_24_0 }
        };

    /// <summary>
    ///     Loads a saved schema: the JSON pass, then every typed step after the version it was saved
    ///     at. The typed steps read <c>schemaVersion</c>, so the JSON pass leaves it alone.
    /// </summary>
    public static (UISchema Schema, List<string> Changes) Migrate(JObject json, Version currentPluginVersion)
    {
        var migrated = MigrateJson(json, currentPluginVersion);
        return MigrateWithTracking(migrated.ToObject<UISchema>(), currentPluginVersion);
    }

    /// <summary>
    ///     Migrates raw JSON before deserialization, for structural changes the C# model can't handle
    ///     on its own. Leaves <c>schemaVersion</c> as saved (a missing one becomes 1.0.0); call
    ///     <see cref="Migrate" /> to load.
    /// </summary>
    /// <param name="currentPluginVersion">
    ///     When set, a schema whose <c>minPluginVersion</c> is newer is refused here, before typed
    ///     deserialization can trip over a shape this plugin doesn't know.
    /// </param>
    public static JObject MigrateJson(JObject json, Version currentPluginVersion = null)
    {
        if (currentPluginVersion != null)
        {
            EnsurePluginVersionSupported(json["minPluginVersion"]?.Value<string>(), currentPluginVersion);
        }

        var versionStr = json["schemaVersion"]?.Value<string>();
        if (string.IsNullOrEmpty(versionStr))
        {
            versionStr = "1.0.0";
            json["schemaVersion"] = versionStr;
        }

        // `schemaVersion` comes from a .gh file that may be hand-edited or corrupt, so
        // a bare Version.Parse can throw Format/Argument/OverflowException. Wrap it in
        // IncompatibleSchemaException (same as ValidateCompatibility) so callers get a
        // clear "Incompatible schema" message instead of a raw parse failure.
        Version version;
        try
        {
            version = Version.Parse(versionStr);
        }
        catch (Exception ex)
        {
            throw new IncompatibleSchemaException(
                $"Invalid schema version format '{versionStr}': {ex.Message}");
        }

        if (version < SchemaVersion.CURRENT)
        {
            var layout = json["layout"] as JObject;
            if (layout != null)
            {
                // v1 layouts have no 'type' discriminator; infer it from structure
                // (v2 needs it for polymorphism).
                var type = layout["type"]?.Value<string>();
                if (string.IsNullOrEmpty(type))
                {
                    if (layout["tabs"] != null)
                    {
                        type = "tabbed";
                    }
                    else if (layout["groups"] != null)
                    {
                        type = "flat";
                    }
                    else
                    {
                        type = "tabbed";
                    }

                    layout["type"] = type;
                }

                // Flat layout used to nest groups under tabs; flatten tabs[].groups[] into groups[].
                if (type == "flat")
                {
                    var tabs = layout["tabs"] as JArray;
                    if (tabs != null)
                    {
                        var allGroups = new JArray();
                        foreach (var tab in tabs)
                        {
                            var groups = tab["groups"] as JArray;
                            if (groups != null)
                            {
                                foreach (var group in groups)
                                {
                                    allGroups.Add(group);
                                }
                            }
                        }

                        layout["groups"] = allGroups;
                        layout.Remove("tabs");
                    }
                }
            }

            RenameInputSourceKinds(json);
            UnifyInputSourceKey(json);
        }

        return json;
    }

    /// <summary>
    ///     Renames legacy `source.kind` values ('external' -> 'client', 'bound' ->
    ///     'server') on every layout item, in both tabbed and flat layouts. Runs
    ///     pre-deserialization: the typed enum no longer accepts the old spellings.
    /// </summary>
    private static void RenameInputSourceKinds(JObject json)
    {
        var renames = new Dictionary<string, string>
        {
            { "external", "client" },
            { "bound", "server" }
        };

        var layout = json["layout"] as JObject;
        if (layout == null) return;

        var groups = new List<JToken>();
        if (layout["groups"] is JArray flatGroups) groups.AddRange(flatGroups);
        if (layout["tabs"] is JArray tabs)
            foreach (var tab in tabs)
                if (tab["groups"] is JArray tabGroups)
                    groups.AddRange(tabGroups);

        foreach (var group in groups)
        {
            if (group["items"] is not JArray items) continue;
            foreach (var item in items)
            {
                var kind = item["source"]?["kind"]?.Value<string>();
                if (kind != null && renames.TryGetValue(kind, out var next))
                    item["source"]!["kind"] = next;
            }
        }
    }

    /// <summary>
    ///     Collapses the old per-side address fields on `source` into one `key`:
    ///     server `path` and the short-lived client `producer` both become `key`;
    ///     the server-only `onMissing` is dropped. Runs pre-deserialization: the
    ///     typed model no longer has the old fields.
    /// </summary>
    private static void UnifyInputSourceKey(JObject json)
    {
        var layout = json["layout"] as JObject;
        if (layout == null) return;

        var groups = new List<JToken>();
        if (layout["groups"] is JArray flatGroups) groups.AddRange(flatGroups);
        if (layout["tabs"] is JArray tabs)
            foreach (var tab in tabs)
                if (tab["groups"] is JArray tabGroups)
                    groups.AddRange(tabGroups);

        foreach (var group in groups)
        {
            if (group["items"] is not JArray items) continue;
            foreach (var item in items)
            {
                if (item["source"] is not JObject source) continue;

                if (source["key"] == null)
                {
                    var legacy = source["path"]?.Value<string>()
                                 ?? source["producer"]?.Value<string>();
                    if (legacy != null) source["key"] = legacy;
                }

                source.Remove("path");
                source.Remove("producer");
                source.Remove("onMissing");
            }
        }
    }

    private static void MigrateTo_2_24_0(UISchema schema)
    {
        // 'inputStructure' now says what the param takes; until here it said 'item' for a list or a
        // tree too. This migrator has no document to ask, so it drops the value: kept, the next save
        // from the canvas would look like a breaking change of the input.
        foreach (var input in schema.Inputs ?? [])
        {
            if (input.InputStructure == "item")
            {
                input.InputStructure = null;
            }
        }
    }

    public static UISchema MigrateToCurrentVersion(UISchema schema, Version currentPluginVersion)
    {
        var (migratedSchema, _) = MigrateWithTracking(schema, currentPluginVersion);
        return migratedSchema;
    }

    public static (UISchema Schema, List<string> Changes) MigrateWithTracking(UISchema schema,
        Version currentPluginVersion)
    {
        if (schema == null)
        {
            throw new ArgumentNullException(nameof(schema));
        }

        var changes = new List<string>();

        if (string.IsNullOrEmpty(schema.SchemaVersion))
        {
            schema.SchemaVersion = "1.0.0";
            changes.Add("Set schema version to 1.0.0 (legacy schema detected)");
        }

        Version schemaVersion;
        try
        {
            schemaVersion = Version.Parse(schema.SchemaVersion);
        }
        catch (Exception ex)
        {
            throw new IncompatibleSchemaException(
                $"Invalid schema version format '{schema.SchemaVersion}': {ex.Message}");
        }

        EnsurePluginVersionSupported(schema.MinPluginVersion, currentPluginVersion);

        // A newer minor: deserializing already dropped the fields this plugin doesn't know, so stamp
        // it as ours, or a Selva server at our format rejects it. A newer major keeps its stamp.
        if (schemaVersion > SchemaVersion.CURRENT && schemaVersion.Major == SchemaVersion.CURRENT.Major)
        {
            changes.Add($"Restamped from {schema.SchemaVersion} to {SchemaVersion.CURRENT_STRING}; " +
                        "settings newer than this plugin were dropped");
            schema.SchemaVersion = SchemaVersion.CURRENT_STRING;
            return (schema, changes);
        }

        if (schemaVersion >= SchemaVersion.CURRENT)
        {
            return (schema, changes);
        }

        foreach (var targetVersion in GetMigrationPath(schemaVersion, SchemaVersion.CURRENT))
        {
            try
            {
                _migrations[targetVersion](schema);
                changes.Add($"Applied migration from {schema.SchemaVersion} to {targetVersion}");
                schema.SchemaVersion = targetVersion.ToString();
            }
            catch (Exception ex)
            {
                throw new SchemaMigrationException($"Migration to {targetVersion} failed: {ex.Message}", ex);
            }
        }

        if (schema.SchemaVersion != SchemaVersion.CURRENT_STRING)
        {
            changes.Add($"Updated version from {schema.SchemaVersion} to {SchemaVersion.CURRENT_STRING} (no data changes)");
            schema.SchemaVersion = SchemaVersion.CURRENT_STRING;
        }

        return (schema, changes);
    }

    private static void EnsurePluginVersionSupported(string minPluginVersion, Version currentPluginVersion)
    {
        if (string.IsNullOrEmpty(minPluginVersion))
        {
            return;
        }

        Version minVersion;
        try
        {
            minVersion = Version.Parse(minPluginVersion);
        }
        catch (Exception ex)
        {
            throw new IncompatibleSchemaException(
                $"Invalid minimum plugin version format '{minPluginVersion}': {ex.Message}");
        }

        if (currentPluginVersion < minVersion)
        {
            throw new IncompatibleSchemaException(
                $"This schema requires plugin version {minVersion} or higher. Current version: {currentPluginVersion}");
        }
    }

    /// <summary>The steps that change data between two versions, oldest first. Often none.</summary>
    public static List<Version> GetMigrationPath(Version from, Version to)
    {
        return _migrations.Keys
            .Where(v => v > from && v <= to)
            .OrderBy(v => v)
            .ToList();
    }

    public static (bool Success, List<string> Issues) ValidateMigration(UISchema schema, Version currentPluginVersion)
    {
        if (schema == null)
        {
            return (false, new List<string> { "Schema is null" });
        }

        var issues = new List<string>();

        if (string.IsNullOrEmpty(schema.SchemaVersion))
        {
            issues.Add("Legacy schema without version - will be migrated to 1.0.0");
        }
        else
        {
            if (!Version.TryParse(schema.SchemaVersion, out var schemaVersion))
            {
                return (false, new List<string> { $"Invalid schema version format: {schema.SchemaVersion}" });
            }

            if (schemaVersion >= SchemaVersion.CURRENT)
            {
                issues.Add("Schema is already at current version - no migration needed");
                return (true, issues);
            }

            var migrationPath = GetMigrationPath(schemaVersion, SchemaVersion.CURRENT);
            if (migrationPath.Any())
            {
                issues.Add($"Migration path: {string.Join(" -> ", migrationPath)}");
            }
        }

        if (!string.IsNullOrEmpty(schema.MinPluginVersion))
        {
            if (!Version.TryParse(schema.MinPluginVersion, out var minVersion))
            {
                return (false,
                    new List<string> { $"Invalid minimum plugin version format: {schema.MinPluginVersion}" });
            }

            if (currentPluginVersion < minVersion)
            {
                return (false,
                    new List<string>
                    {
                        $"Incompatible: Schema requires plugin version {minVersion}, current version is {currentPluginVersion}"
                    });
            }
        }

        return (true, issues);
    }

    public static bool NeedsMigration(UISchema schema)
    {
        if (schema == null || string.IsNullOrEmpty(schema.SchemaVersion))
        {
            return true;
        }

        try
        {
            return Version.Parse(schema.SchemaVersion) < SchemaVersion.CURRENT;
        }
        catch
        {
            return true;
        }
    }

    public static (bool IsCompatible, string Message) ValidateCompatibility(UISchema schema,
        Version currentPluginVersion)
    {
        if (schema == null)
        {
            return (false, "Schema is null");
        }

        if (string.IsNullOrEmpty(schema.SchemaVersion))
        {
            return (true, "Legacy schema detected - will be migrated on load");
        }

        if (!Version.TryParse(schema.SchemaVersion, out var schemaVersion))
        {
            return (false, "Invalid schema version format");
        }

        if (!string.IsNullOrEmpty(schema.MinPluginVersion))
        {
            if (!Version.TryParse(schema.MinPluginVersion, out var minVersion))
            {
                return (false, "Invalid minimum plugin version format");
            }

            if (currentPluginVersion < minVersion)
            {
                return (false,
                    $"Schema requires plugin version {minVersion} or higher. Current: {currentPluginVersion}");
            }
        }

        if (schemaVersion.Major > SchemaVersion.CURRENT.Major)
        {
            return (false, $"Schema version {schemaVersion} requires a newer version of Selva");
        }

        return (true, "Schema is compatible");
    }
}

public class IncompatibleSchemaException : Exception
{
    public IncompatibleSchemaException(string message) : base(message)
    {
    }
}

public class SchemaMigrationException : Exception
{
    public SchemaMigrationException(string message, Exception inner) : base(message, inner)
    {
    }
}
