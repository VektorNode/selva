using Newtonsoft.Json;
using Newtonsoft.Json.Linq;
using Selva.Schema.Constants;
using Selva.Schema.Models;
using Selva.Schema.Services;

namespace Selva.Tests;

// Round-trip / golden-fixture coverage lives in SchemaFixtureTests; these cover the rest.
public class SchemaMigratorTests
{
    // -------------------------------------------------------------------------
    // MigrateJson — structural (JObject-level) migrations
    // -------------------------------------------------------------------------

    [Fact]
    public void MigrateJson_LegacyFlatLayout_CollapsesTabsIntoGroups()
    {
        // v1 flat layout stored groups inside a tabs array.
        var json = JObject.Parse("""
                                 {
                                 	"schemaVersion": "1.0.0",
                                 	"layout": {
                                 		"type": "flat",
                                 		"tabs": [
                                 			{ "groups": [ { "id": "g1", "label": "Group 1", "items": [] } ] },
                                 			{ "groups": [ { "id": "g2", "label": "Group 2", "items": [] } ] }
                                 		]
                                 	}
                                 }
                                 """);

        var migrated = SchemaMigrator.MigrateJson(json);

        Assert.Null(migrated["layout"]?["tabs"]);
        var groups = migrated["layout"]?["groups"] as JArray;
        Assert.NotNull(groups);
        Assert.Equal(2, groups.Count);
        Assert.Equal("g1", groups[0]["id"]?.ToString());
        Assert.Equal("g2", groups[1]["id"]?.ToString());
    }

    [Fact]
    public void MigrateJson_MissingLayoutType_InfersTabbedFromTabs()
    {
        var json = JObject.Parse("""
                                 {
                                 	"schemaVersion": "1.0.0",
                                 	"layout": { "tabs": [] }
                                 }
                                 """);

        var migrated = SchemaMigrator.MigrateJson(json);

        Assert.Equal("tabbed", migrated["layout"]?["type"]?.ToString());
    }

    [Fact]
    public void MigrateJson_MissingLayoutType_InfersFlatFromGroups()
    {
        var json = JObject.Parse("""
                                 {
                                 	"schemaVersion": "1.0.0",
                                 	"layout": { "groups": [] }
                                 }
                                 """);

        var migrated = SchemaMigrator.MigrateJson(json);

        Assert.Equal("flat", migrated["layout"]?["type"]?.ToString());
    }

    [Fact]
    public void MigrateJson_RenamesInputSourceKinds_FlatLayout()
    {
        var json = JObject.Parse("""
                                 {
                                 	"schemaVersion": "2.8.0",
                                 	"layout": {
                                 		"type": "flat",
                                 		"groups": [
                                 			{
                                 				"id": "g1", "label": "G1", "items": [
                                 					{ "type": "input", "paramId": "a", "source": { "kind": "external" } },
                                 					{ "type": "input", "paramId": "b", "source": { "kind": "bound", "path": "segment.outline" } },
                                 					{ "type": "input", "paramId": "c", "source": { "kind": "user" } },
                                 					{ "type": "input", "paramId": "d" }
                                 				]
                                 			}
                                 		]
                                 	}
                                 }
                                 """);

        var migrated = SchemaMigrator.MigrateJson(json);
        var items = migrated["layout"]?["groups"]?[0]?["items"] as JArray;

        Assert.NotNull(items);
        Assert.Equal("client", items[0]["source"]?["kind"]?.ToString());
        Assert.Equal("server", items[1]["source"]?["kind"]?.ToString());
        // 'path' folds into 'key' and is dropped.
        Assert.Equal("segment.outline", items[1]["source"]?["key"]?.ToString());
        Assert.Null(items[1]["source"]?["path"]);
        // 'user' and source-less items are untouched.
        Assert.Equal("user", items[2]["source"]?["kind"]?.ToString());
        Assert.Null(items[3]["source"]);
    }

    [Fact]
    public void MigrateJson_RenamesInputSourceKinds_TabbedLayout()
    {
        var json = JObject.Parse("""
                                 {
                                 	"schemaVersion": "2.8.0",
                                 	"layout": {
                                 		"type": "tabbed",
                                 		"tabs": [
                                 			{ "groups": [ { "id": "g1", "label": "G1", "items": [
                                 				{ "type": "input", "paramId": "a", "source": { "kind": "external" } }
                                 			] } ] }
                                 		]
                                 	}
                                 }
                                 """);

        var migrated = SchemaMigrator.MigrateJson(json);
        var items = migrated["layout"]?["tabs"]?[0]?["groups"]?[0]?["items"] as JArray;

        Assert.NotNull(items);
        Assert.Equal("client", items[0]["source"]?["kind"]?.ToString());
    }

    [Fact]
    public void MigrateJson_FoldsProducerIntoKey()
    {
        var json = JObject.Parse("""
                                 {
                                 	"schemaVersion": "2.9.0",
                                 	"layout": {
                                 		"type": "flat",
                                 		"groups": [ { "id": "g1", "label": "G1", "items": [
                                 			{ "type": "input", "paramId": "a", "source": { "kind": "client", "producer": "line-app" } }
                                 		] } ]
                                 	}
                                 }
                                 """);

        var source = (JObject)SchemaMigrator.MigrateJson(json)["layout"]!["groups"]![0]!["items"]![0]!["source"]!;

        Assert.Equal("line-app", source["key"]?.ToString());
        Assert.Null(source["producer"]);
    }

    [Fact]
    public void MigrateJson_DropsOnMissing()
    {
        var json = JObject.Parse("""
                                 {
                                 	"schemaVersion": "2.9.0",
                                 	"layout": {
                                 		"type": "tabbed",
                                 		"tabs": [ { "groups": [ { "id": "g1", "label": "G1", "items": [
                                 			{ "type": "input", "paramId": "a", "source": { "kind": "server", "path": "p", "onMissing": "fail" } }
                                 		] } ] } ]
                                 	}
                                 }
                                 """);

        var source = (JObject)SchemaMigrator.MigrateJson(json)["layout"]!["tabs"]![0]!["groups"]![0]!["items"]![0]!["source"]!;

        Assert.Equal(new[] { "key", "kind" }, source.Properties().Select(p => p.Name).OrderBy(n => n));
        Assert.Equal("p", source["key"]?.ToString());
    }

    [Fact]
    public void MigrateJson_AnExistingKeyWinsOverPathAndProducer()
    {
        var json = JObject.Parse("""
                                 {
                                 	"schemaVersion": "2.9.0",
                                 	"layout": {
                                 		"type": "flat",
                                 		"groups": [ { "id": "g1", "label": "G1", "items": [
                                 			{ "type": "input", "paramId": "a", "source": { "kind": "server", "key": "k", "path": "p", "producer": "q" } }
                                 		] } ]
                                 	}
                                 }
                                 """);

        var source = (JObject)SchemaMigrator.MigrateJson(json)["layout"]!["groups"]![0]!["items"]![0]!["source"]!;

        Assert.Equal("k", source["key"]?.ToString());
        Assert.Null(source["path"]);
        Assert.Null(source["producer"]);
    }

    // -------------------------------------------------------------------------
    // MigrateWithTracking — object-level migrations and version handling
    // -------------------------------------------------------------------------

    [Fact]
    public void MigrateWithTracking_NullSchema_ThrowsArgumentNullException()
    {
        Assert.Throws<ArgumentNullException>(() =>
            SchemaMigrator.MigrateWithTracking(null, new Version(1, 0, 0)));
    }

    [Fact]
    public void MigrateWithTracking_CurrentVersion_ReturnsUnchanged()
    {
        var schema = new UISchema { Id = "s", SchemaVersion = SchemaVersion.CURRENT_STRING };

        var (migratedSchema, changes) = SchemaMigrator.MigrateWithTracking(schema, new Version(1, 0, 0));

        Assert.Same(schema, migratedSchema);
        Assert.Empty(changes);
    }

    [Fact]
    public void MigrateWithTracking_2_17_0_ReachesCurrentWithPicksStillSnapshots()
    {
        var schema = new UISchema { Id = "s", SchemaVersion = "2.17.0" };

        var (migratedSchema, changes) = SchemaMigrator.MigrateWithTracking(schema, new Version(99, 0, 0));

        Assert.Equal(SchemaVersion.CURRENT_STRING, migratedSchema.SchemaVersion);
        Assert.Contains(changes, c => c.Contains("Applied migration from 2.18.0 to 2.19.0"));
        Assert.Null(migratedSchema.LocalOptions);
    }

    [Fact]
    public void MigrateWithTracking_LegacySchema_SetsVersion100ThenMigratesToCurrent()
    {
        var schema = new UISchema { Id = "s", SchemaVersion = null };

        var (migratedSchema, changes) = SchemaMigrator.MigrateWithTracking(schema, new Version(99, 0, 0));

        Assert.Equal(SchemaVersion.CURRENT_STRING, migratedSchema.SchemaVersion);
        Assert.Contains(changes, c => c.Contains("legacy schema detected"));
        Assert.Contains(changes, c => c.Contains("Applied migration from 1.0.0 to 2.0.0"));
    }

    [Fact]
    public void MigrateWithTracking_IncompatibleMinPluginVersion_Throws()
    {
        var schema = new UISchema { Id = "s", SchemaVersion = "1.0.0", MinPluginVersion = "5.0.0" };

        Assert.Throws<IncompatibleSchemaException>(() =>
            SchemaMigrator.MigrateWithTracking(schema, new Version(1, 0, 0)));
    }

    [Fact]
    public void MigrateWithTracking_V100_RecordsEachMigrationStep()
    {
        var schema = new UISchema
        {
            Id = "s",
            SchemaVersion = "1.0.0",
            Inputs = new List<SchemaInput> { new SchemaInput { Id = Guid.NewGuid(), Nickname = "W" } },
            Outputs = new List<SchemaOutput> { new SchemaOutput { Id = Guid.NewGuid(), Nickname = "R" } }
        };

        var (migratedSchema, changes) = SchemaMigrator.MigrateWithTracking(schema, new Version(99, 0, 0));

        Assert.Equal(SchemaVersion.CURRENT_STRING, migratedSchema.SchemaVersion);
        var steps = SchemaMigrator.GetMigrationPath(new Version(1, 0, 0), SchemaVersion.CURRENT);
        var expected = steps.Select((to, i) => $"Applied migration from {(i == 0 ? "1.0.0" : steps[i - 1].ToString())} to {to}");
        Assert.Equal(expected, changes);
    }

    // -------------------------------------------------------------------------
    // MigrateJson — malformed schemaVersion (reachable from a hand-edited or
    // corrupt .gh file, no malicious actor needed). Contract: always an
    // IncompatibleSchemaException, never a raw parse exception.
    // -------------------------------------------------------------------------

    [Theory]
    [InlineData("abc")]            // not a version at all
    [InlineData("2")]              // too few components for Version.Parse
    [InlineData("2.x.0")]          // non-numeric component
    [InlineData("-1.0.0")]         // negative component
    [InlineData("2.0.0.0.0")]      // too many components
    [InlineData("99999999999.0.0")] // overflows Int32
    [InlineData("  ")]             // whitespace (not caught by IsNullOrEmpty)
    [InlineData("v2.0.0")]         // common hand-edit slip
    public void MigrateJson_MalformedSchemaVersion_ThrowsIncompatibleSchema(string versionStr)
    {
        var json = new JObject
        {
            ["schemaVersion"] = versionStr,
            ["layout"] = new JObject { ["type"] = "flat" }
        };

        var ex = Assert.Throws<IncompatibleSchemaException>(() => SchemaMigrator.MigrateJson(json));
        // Message must name the offending value so an operator can tell which one failed.
        Assert.Contains(versionStr.Trim().Length > 0 ? versionStr : "", ex.Message);
    }

    [Fact]
    public void MigrateJson_MissingSchemaVersion_TreatedAsLegacy_1_0_0()
    {
        // Pre-versioning schemas legitimately have no version — distinct from the
        // malformed cases above, which must still throw.
        var json = new JObject { ["layout"] = new JObject { ["type"] = "flat" } };

        var migrated = SchemaMigrator.MigrateJson(json);

        Assert.Equal("1.0.0", migrated["schemaVersion"]?.Value<string>());
    }

    [Fact]
    public void MigrateJson_EmptySchemaVersion_TreatedAsLegacy_1_0_0()
    {
        var json = new JObject
        {
            ["schemaVersion"] = "",
            ["layout"] = new JObject { ["type"] = "flat" }
        };

        var migrated = SchemaMigrator.MigrateJson(json);

        Assert.Equal("1.0.0", migrated["schemaVersion"]?.Value<string>());
    }

    // The typed steps start from schemaVersion, so stamping it here would skip all of them.
    [Fact]
    public void MigrateJson_LeavesTheSavedVersionForTheTypedSteps()
    {
        var json = new JObject
        {
            ["schemaVersion"] = "2.17.0",
            ["layout"] = new JObject { ["type"] = "flat" }
        };

        Assert.Equal("2.17.0", SchemaMigrator.MigrateJson(json)["schemaVersion"]?.Value<string>());
    }

    [Fact]
    public void Migrate_RunsEveryTypedStepAfterTheSavedVersion()
    {
        var json = new JObject
        {
            ["id"] = "s",
            ["schemaVersion"] = "2.17.0",
            ["layout"] = new JObject { ["type"] = "flat", ["groups"] = new JArray() }
        };

        var (schema, changes) = SchemaMigrator.Migrate(json, new Version(99, 0, 0));

        Assert.Equal(SchemaVersion.CURRENT_STRING, schema.SchemaVersion);
        Assert.Equal("Applied migration from 2.17.0 to 2.18.0", changes[0]);
        Assert.Equal(SchemaMigrator.GetMigrationPath(new Version(2, 17, 0), SchemaVersion.CURRENT).Count, changes.Count);
    }

    // Each step runs for files older than it, never for a file already saved at its version.
    [Fact]
    public void MigrateWithTracking_2_24_0_KeepsInputStructure()
    {
        var schema = new UISchema
        {
            Id = "s",
            SchemaVersion = "2.24.0",
            Inputs = [new SchemaInput { Id = Guid.NewGuid(), InputStructure = "item" }]
        };

        var (migratedSchema, _) = SchemaMigrator.MigrateWithTracking(schema, new Version(99, 0, 0));

        Assert.Equal("item", migratedSchema.Inputs[0].InputStructure);
    }

    [Fact]
    public void MigrateJson_FutureSchemaVersion_IsLeftAlone()
    {
        // Newer-than-this-plugin isn't malformed: no migration applies, so it passes
        // through. Compatibility verdicts belong to ValidateCompatibility, not here.
        var json = new JObject
        {
            ["schemaVersion"] = "99.0.0",
            ["layout"] = new JObject { ["type"] = "flat" }
        };

        var migrated = SchemaMigrator.MigrateJson(json);

        Assert.Equal("99.0.0", migrated["schemaVersion"]?.Value<string>());
    }

    [Fact]
    public void MigrateJson_MinPluginVersionNewerThanPlugin_RefusedBeforeDeserialization()
    {
        var json = new JObject
        {
            ["schemaVersion"] = "2.16.0",
            ["minPluginVersion"] = "99.0.0",
            ["layout"] = new JObject { ["type"] = "flat" }
        };

        var ex = Assert.Throws<IncompatibleSchemaException>(() =>
            SchemaMigrator.MigrateJson(json, new Version(1, 0, 0)));
        Assert.Contains("99.0.0", ex.Message);
    }

    // -------------------------------------------------------------------------
    // Layout items this build doesn't know
    // -------------------------------------------------------------------------

    private const string SchemaWithFutureItem = """
                                                {
                                                	"id": "s1",
                                                	"name": "Future",
                                                	"schemaVersion": "2.16.0",
                                                	"inputs": [],
                                                	"outputs": [],
                                                	"layout": {
                                                		"type": "flat",
                                                		"groups": [
                                                			{
                                                				"id": "g1",
                                                				"label": "Group",
                                                				"items": [
                                                					{ "id": "a", "type": "input", "widgetType": "text", "paramId": "11111111-1111-4111-8111-111111111111" },
                                                					{ "id": "b", "type": "input", "widgetType": "hologram", "paramId": "22222222-2222-4222-8222-222222222222", "config": { "beam": 3 } }
                                                				]
                                                			}
                                                		]
                                                	}
                                                }
                                                """;

    [Fact]
    public void UnknownLayoutItem_LoadsWithItsIdentity()
    {
        var schema = JObject.Parse(SchemaWithFutureItem).ToObject<UISchema>()!;

        var items = ((FlatLayoutConfig)schema.Layout).Groups[0].Items;
        var unknown = Assert.IsType<UnknownLayoutItem>(items[1]);
        Assert.Equal("hologram", unknown.WidgetType);
        Assert.Equal(Guid.Parse("22222222-2222-4222-8222-222222222222"), unknown.ParamId);
        Assert.IsType<InputTextLayoutItem>(items[0]);
    }

    [Fact]
    public void UnknownLayoutItem_SavesBackUnchanged()
    {
        var original = JObject.Parse(SchemaWithFutureItem);
        var schema = original.ToObject<UISchema>()!;

        var saved = JObject.Parse(JsonConvert.SerializeObject(schema, SchemaSerializationSettings.Settings));

        var originalItem = original["layout"]!["groups"]![0]!["items"]![1];
        var savedItem = saved["layout"]!["groups"]![0]!["items"]![1];
        Assert.True(JToken.DeepEquals(originalItem, savedItem), savedItem!.ToString());
    }

    [Fact]
    public void UnknownLayoutItem_WithBaseFieldsOfAnotherType_StillRoundTrips()
    {
        var original = JObject.Parse(SchemaWithFutureItem);
        var item = (JObject)original["layout"]!["groups"]![0]!["items"]![1]!;
        item["visible"] = "when-hovered";
        item["visibilityCondition"] = 7;
        item["order"] = "first";
        item["displayName"] = new JObject { ["en"] = "Hologram" };

        var schema = original.ToObject<UISchema>()!;
        var unknown = Assert.IsType<UnknownLayoutItem>(((FlatLayoutConfig)schema.Layout).Groups[0].Items[1]);
        Assert.Equal(Guid.Parse("22222222-2222-4222-8222-222222222222"), unknown.ParamId);
        Assert.Equal(0, unknown.Order);

        var saved = JObject.Parse(JsonConvert.SerializeObject(schema, SchemaSerializationSettings.Settings));
        var savedItem = saved["layout"]!["groups"]![0]!["items"]![1];
        Assert.True(JToken.DeepEquals(item, savedItem), savedItem!.ToString());
    }
}
