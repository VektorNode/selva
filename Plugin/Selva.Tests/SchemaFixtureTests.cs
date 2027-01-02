using Newtonsoft.Json;
using Newtonsoft.Json.Linq;
using Selva.Schema.Constants;
using Selva.Schema.Models;
using Selva.Schema.Services;

namespace Selva.Tests;

/// <summary>
///     Data-driven fixture tests for schema migration and validation. Drop a JSON file in
///     TestFiles/schemas/vX.Y.Z.json and it's auto-discovered and run against the generic
///     invariants below; add a CreateExpectations() entry for per-fixture assertions.
///     vX.Y.Z.expected.json is the whole schema after loading, without schemaVersion. Write it with
///     UPDATE_MIGRATION_FIXTURES=1.
/// </summary>
public class SchemaFixtureTests
{
    /// <summary>Expectations keyed by fixture filename (e.g. "v1.0.0.json").</summary>
    private static Dictionary<string, FixtureExpectations> CreateExpectations()
    {
        return new Dictionary<string, FixtureExpectations>
        {
            ["v1.0.0.json"] = new FixtureExpectations
            {
                InputCount = 2,
                OutputCount = 1,
                Inputs = new Dictionary<string, InputExpectation>
                {
                    ["Width"] = new InputExpectation { ParamType = "number", InputStructureUnknown = true },
                    ["Height"] = new InputExpectation { ParamType = "number", InputStructureUnknown = true }
                }
            },
            ["v2.2.0.json"] = new FixtureExpectations
            {
                InputCount = 2,
                Inputs = new Dictionary<string, InputExpectation>
                {
                    ["Width"] = new InputExpectation { ParamType = "number", InputStructureUnknown = true },
                    ["Material Color"] = new InputExpectation { ParamType = "color", InputStructureUnknown = true }
                }
            },
            ["v2.3.0.json"] = new FixtureExpectations
            {
                InputCount = 4,
                Inputs = new Dictionary<string, InputExpectation>
                {
                    ["Width"] = new InputExpectation { InputStructureUnknown = true },
                    ["Points"] = new InputExpectation { InputStructure = "list" },
                    ["DataTree"] = new InputExpectation { InputStructure = "tree" },
                    ["OmittedDefaultsToItem"] = new InputExpectation { InputStructureUnknown = true }
                }
            },
            ["v2.4.0.json"] = new FixtureExpectations
            {
                InputCount = 1,
                OutputCount = 2,
                Inputs = new Dictionary<string, InputExpectation>
                {
                    ["DataInput"] = new InputExpectation { ParamType = "generic", InputStructure = "list" }
                }
            },
            ["v2.9.0.json"] = new FixtureExpectations
            {
                InputCount = 4,
                OutputCount = 2,
                Inputs = new Dictionary<string, InputExpectation>
                {
                    ["Outline"] = new InputExpectation { ParamType = "generic", InputStructureUnknown = true },
                    ["Finishes"] = new InputExpectation { ParamType = "valueList", InputStructure = "list" }
                }
            },
            ["v2.17.0.json"] = new FixtureExpectations
            {
                InputCount = 6,
                OutputCount = 2,
                Inputs = new Dictionary<string, InputExpectation>
                {
                    ["Profile"] = new InputExpectation { ParamType = "dynamicValueList", InputStructureUnknown = true },
                    ["Site"] = new InputExpectation { ParamType = "geometry", InputStructure = "list" }
                }
            },
            ["v2.23.0.json"] = new FixtureExpectations
            {
                InputCount = 2,
                OutputCount = 1,
                Inputs = new Dictionary<string, InputExpectation>
                {
                    ["Openings"] = new InputExpectation { ParamType = "geometry", InputStructureUnknown = true },
                    ["Height"] = new InputExpectation { ParamType = "number", InputStructureUnknown = true }
                }
            },
            ["v2.24.0.json"] = new FixtureExpectations
            {
                InputCount = 3,
                OutputCount = 1,
                Inputs = new Dictionary<string, InputExpectation>
                {
                    ["Openings"] = new InputExpectation { ParamType = "geometry", InputStructure = "list" },
                    ["Height"] = new InputExpectation { ParamType = "number", InputStructure = "item" },
                    ["Rows"] = new InputExpectation { ParamType = "text", InputStructure = "tree" }
                }
            }
        };
    }

    private const string ExpectedSuffix = ".expected.json";

    // -------------------------------------------------------------------------
    // Auto-discovery: all files in TestFiles/schemas/ are tested
    // -------------------------------------------------------------------------

    public static IEnumerable<object[]> AllFixtureFiles()
    {
        var dir = Path.Combine("TestFiles", "schemas");
        if (!Directory.Exists(dir))
        {
            yield break;
        }

        foreach (var file in Directory.GetFiles(dir, "v*.json").OrderBy(f => f))
        {
            if (file.EndsWith(ExpectedSuffix))
            {
                continue;
            }

            yield return new object[] { Path.GetFileName(file) };
        }
    }

    // -------------------------------------------------------------------------
    // Generic invariants — run for every fixture automatically
    // -------------------------------------------------------------------------

    [Theory]
    [MemberData(nameof(AllFixtureFiles))]
    public void Fixture_ParsesWithoutError(string fileName)
    {
        var json = ReadFixture(fileName);
        var ex = Record.Exception(() => JObject.Parse(json));
        Assert.Null(ex);
    }

    [Theory]
    [MemberData(nameof(AllFixtureFiles))]
    public void Fixture_MigrationPipelineSucceeds(string fileName)
    {
        var schema = FullMigration(ReadFixture(fileName));
        Assert.NotNull(schema);
    }

    [Theory]
    [MemberData(nameof(AllFixtureFiles))]
    public void Fixture_ProducesCurrentSchemaVersion(string fileName)
    {
        var schema = FullMigration(ReadFixture(fileName));
        Assert.Equal(SchemaVersion.CURRENT_STRING, schema.SchemaVersion);
    }

    [Theory]
    [MemberData(nameof(AllFixtureFiles))]
    public void Fixture_InputStructureIsValidOrUnknown(string fileName)
    {
        var schema = FullMigration(ReadFixture(fileName));
        Assert.All(schema.Inputs, input =>
            Assert.Contains(input.InputStructure, new[] { null, "item", "list", "tree" }));
    }

    [Theory]
    [MemberData(nameof(AllFixtureFiles))]
    public void Fixture_AllOutputsHaveType(string fileName)
    {
        var schema = FullMigration(ReadFixture(fileName));
        Assert.All(schema.Outputs, output => Assert.NotNull(output.Type));
    }

    [Theory]
    [MemberData(nameof(AllFixtureFiles))]
    public void Fixture_LayoutIsNonNullWithType(string fileName)
    {
        var schema = FullMigration(ReadFixture(fileName));
        Assert.NotNull(schema.Layout);
        Assert.True(
            schema.Layout is TabbedLayoutConfig or FlatLayoutConfig,
            $"Expected TabbedLayoutConfig or FlatLayoutConfig, got {schema.Layout.GetType().Name}");
    }

    // -------------------------------------------------------------------------
    // Per-fixture expectations — run only for files that have an entry
    // -------------------------------------------------------------------------

    [Theory]
    [MemberData(nameof(AllFixtureFiles))]
    public void Fixture_MeetsExpectations(string fileName)
    {
        var expectations = CreateExpectations();
        if (!expectations.TryGetValue(fileName, out var expected))
        {
            return; // No expectations registered — generic invariants above are enough
        }

        var schema = FullMigration(ReadFixture(fileName));

        AssertExpectations(schema, expected, fileName);
    }

    // -------------------------------------------------------------------------
    // The whole migrated schema, not just the fields a test thought of
    // -------------------------------------------------------------------------

    [Theory]
    [MemberData(nameof(AllFixtureFiles))]
    public void Fixture_MigratesToTheExpectedJson(string fileName)
    {
        var migrated = MigratedJson(JObject.Parse(ReadFixture(fileName)));

        if (Environment.GetEnvironmentVariable("UPDATE_MIGRATION_FIXTURES") == "1")
        {
            File.WriteAllText(Path.Combine(TestPaths.RepoRoot(), "Plugin", "Selva.Tests", "TestFiles", "schemas",
                ExpectedName(fileName)), IndentWithTabs(migrated) + "\n");
            return;
        }

        AssertSameJson(JObject.Parse(ReadFixture(ExpectedName(fileName))), migrated, fileName);
    }

    /// <summary>Every version saved into a file before 2.24.0, the first one whose step changes data. Null: none.</summary>
    private static readonly string?[] VersionsBefore2_24 =
    [
        null, "1.0.0", "2.0.0", "2.2.0", "2.3.0", "2.4.0", "2.5.0", "2.6.0", "2.7.0", "2.8.0", "2.9.0", "2.10.0",
        "2.11.0", "2.12.0", "2.13.0", "2.14.0", "2.15.0", "2.16.0", "2.17.0", "2.18.0", "2.19.0", "2.20.0", "2.21.0",
        "2.22.0", "2.23.0"
    ];

    public static IEnumerable<object?[]> FixturesAtEveryVersionBefore2_24() =>
        from file in AllFixtureFiles().Select(row => (string)row[0])
        where Version.Parse(Path.GetFileNameWithoutExtension(file)[1..]) < new Version(2, 24, 0)
        from version in VersionsBefore2_24
        select new object?[] { file, version };

    [Theory]
    [MemberData(nameof(FixturesAtEveryVersionBefore2_24))]
    public void Fixture_MigratesTheSameFromEveryVersionBefore2_24(string fileName, string? savedVersion)
    {
        var json = JObject.Parse(ReadFixture(fileName));
        json.Remove("schemaVersion");
        if (savedVersion != null)
        {
            json["schemaVersion"] = savedVersion;
        }

        AssertSameJson(JObject.Parse(ReadFixture(ExpectedName(fileName))), MigratedJson(json), $"{fileName} at {savedVersion}");
    }

    // -------------------------------------------------------------------------
    // Typed steps run on load, from the version the schema was saved at
    // -------------------------------------------------------------------------

    [Theory]
    [MemberData(nameof(AllFixtureFiles))]
    public void Fixture_LoadAppliesEveryTypedStepAfterItsSavedVersion(string fileName)
    {
        var raw = JObject.Parse(ReadFixture(fileName));
        var saved = Version.Parse(raw["schemaVersion"]?.Value<string>() ?? "1.0.0");

        var (_, changes) = Load(ReadFixture(fileName));

        var steps = SchemaMigrator.GetMigrationPath(saved, SchemaVersion.CURRENT);
        Assert.Equal(steps.Select(v => v.ToString()),
            changes.Where(c => c.StartsWith("Applied migration")).Select(c => c.Split(' ').Last()));
    }

    [Fact]
    public void V2_24_0_KeepsStructureOverASave()
    {
        var (schema, changes) = Load(ReadFixture("v2.24.0.json"));

        Assert.DoesNotContain(changes, c => c.StartsWith("Applied migration"));
        var saved = JObject.Parse(JsonConvert.SerializeObject(schema, SchemaSerializationSettings.Settings));
        Assert.Equal(new[] { "list", "item", "tree" },
            saved["inputs"]!.Select(i => i["inputStructure"]!.Value<string>()));
        Assert.Equal(new int?[] { int.MaxValue, 1, 1 }, saved["inputs"]!.Select(i => i["atMost"]!.Value<int?>()));
    }

    [Fact]
    public void V2_24_0_KeepsModelUnitsOverASave()
    {
        var (schema, _) = Load(ReadFixture("v2.24.0.json"));

        var saved = JObject.Parse(JsonConvert.SerializeObject(schema, SchemaSerializationSettings.Settings));
        Assert.Equal("Meters", saved["modelUnits"]!.Value<string>());
    }

    [Fact]
    public void V2_23_0_SavesNoStructure()
    {
        var (schema, _) = Load(ReadFixture("v2.23.0.json"));

        var saved = JObject.Parse(JsonConvert.SerializeObject(schema, SchemaSerializationSettings.Settings));
        Assert.All(saved["inputs"]!, i => Assert.Null(i["inputStructure"]));
    }

    [Fact]
    public void V2_9_0_FoldsPathAndProducerIntoKeyAndDropsOnMissing()
    {
        var (schema, _) = Load(ReadFixture("v2.9.0.json"));

        var items = ((FlatLayoutConfig)schema.Layout).Groups[0].Items;
        var outline = (InputTextLayoutItem)items.Single(i => i.Id == "item-outline");
        var measured = (InputTextLayoutItem)items.Single(i => i.Id == "item-measured");
        Assert.Equal(("server", "capture.outline"), (outline.Source.Kind, outline.Source.Key));
        Assert.Equal(("client", "line-app"), (measured.Source.Kind, measured.Source.Key));

        var saved = JObject.Parse(JsonConvert.SerializeObject(schema, SchemaSerializationSettings.Settings));
        var savedSources = saved.SelectTokens("$.layout.groups[*].items[*].source").Cast<JObject>().ToList();
        Assert.Equal(2, savedSources.Count);
        Assert.All(savedSources, source =>
            Assert.Equal(new[] { "key", "kind" }, source.Properties().Select(p => p.Name).OrderBy(n => n)));
    }

    [Fact]
    public void V2_17_0_KeepsOptionMediaAndAssets()
    {
        var (schema, _) = Load(ReadFixture("v2.17.0.json"));

        var roof = (InputDropdownLayoutItem)((TabbedLayoutConfig)schema.Layout).Tabs[0].Groups[0].Items
            .Single(i => i.Id == "item-roof");
        Assert.Equal("tiles", roof.Config.DisplayAs);
        Assert.Equal("roof-flat", roof.Config.OptionMedia["Flat"].Image);
        Assert.Equal("lucide:house", roof.Config.OptionMedia["Gable"].IconName);
        Assert.Equal("M3 12l9-9 9 9", schema.Assets["roof-gable"].D);
        Assert.Null(schema.LocalOptions);
    }

    // Migration isn't an edit: the timestamp moves when the user saves.
    [Fact]
    public void Load_KeepsTheSavedLastModified()
    {
        var (schema, _) = Load(ReadFixture("v2.17.0.json"));

        Assert.Equal(new DateTime(2026, 10, 26, 16, 45, 0, DateTimeKind.Utc), schema.LastModified.ToUniversalTime());
    }

    // -------------------------------------------------------------------------
    // Helpers
    // -------------------------------------------------------------------------

    private static void AssertExpectations(UISchema schema, FixtureExpectations expected, string fileName)
    {
        if (expected.InputCount.HasValue)
        {
            Assert.Equal(expected.InputCount.Value, schema.Inputs.Count);
        }

        if (expected.OutputCount.HasValue)
        {
            Assert.Equal(expected.OutputCount.Value, schema.Outputs.Count);
        }

        foreach (var (nickname, inputExpected) in expected.Inputs)
        {
            var input = schema.Inputs.FirstOrDefault(i => i.Nickname == nickname);
            Assert.NotNull(input); // Nickname "{nickname}" not found in {fileName}

            if (inputExpected.ParamType != null)
            {
                Assert.Equal(inputExpected.ParamType, input.ParamType);
            }

            if (inputExpected.InputStructureUnknown)
            {
                Assert.Null(input.InputStructure);
            }

            if (inputExpected.InputStructure != null)
            {
                Assert.Equal(inputExpected.InputStructure, input.InputStructure);
            }
        }
    }

    private static string ExpectedName(string fileName) =>
        Path.GetFileNameWithoutExtension(fileName) + ExpectedSuffix;

    /// <summary>
    ///     The schema as it would be saved after loading. schemaVersion is checked here and dropped, so
    ///     a version bump doesn't touch every expected file.
    /// </summary>
    private static JObject MigratedJson(JObject fixture)
    {
        // The model fills a missing date with the current time.
        fixture["created"] ??= "2025-01-01T00:00:00Z";
        fixture["lastModified"] ??= "2025-01-01T00:00:00Z";

        var (schema, _) = SchemaMigrator.Migrate(fixture, new Version(99, 0, 0));
        Assert.Equal(SchemaVersion.CURRENT_STRING, schema.SchemaVersion);

        var saved = JObject.Parse(JsonConvert.SerializeObject(schema, SchemaSerializationSettings.Settings));
        saved.Remove("schemaVersion");
        return saved;
    }

    private static void AssertSameJson(JObject expected, JObject actual, string name)
    {
        Assert.True(JToken.DeepEquals(expected, actual), $"{name} migrated to:\n{actual}");
    }

    private static string IndentWithTabs(JObject json)
    {
        using var text = new StringWriter { NewLine = "\n" };
        using var writer = new JsonTextWriter(text) { Formatting = Formatting.Indented, IndentChar = '\t', Indentation = 1 };
        json.WriteTo(writer);
        return text.ToString();
    }

    private static UISchema FullMigration(string rawJson)
    {
        return Load(rawJson).Schema;
    }

    // What SchemaArchiveSerializer calls when a .gh loads.
    private static (UISchema Schema, List<string> Changes) Load(string rawJson)
    {
        return SchemaMigrator.Migrate(JObject.Parse(rawJson), new Version(99, 0, 0));
    }

    private static string ReadFixture(string fileName)
    {
        return File.ReadAllText(Path.Combine("TestFiles", "schemas", fileName));
    }

    // -------------------------------------------------------------------------
    // Per-fixture expectations
    // -------------------------------------------------------------------------

    /// <summary>Null fields skip that assertion for the fixture.</summary>
    private class FixtureExpectations
    {
        public int? InputCount { get; init; }
        public int? OutputCount { get; init; }
        public Dictionary<string, InputExpectation> Inputs { get; init; } = new Dictionary<string, InputExpectation>();
    }

    private class InputExpectation
    {
        public string? ParamType { get; init; }
        public string? InputStructure { get; init; }
        public bool InputStructureUnknown { get; init; }
    }
}
