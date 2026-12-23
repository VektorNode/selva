using System;
using System.Collections.Generic;
using System.IO;
using System.Linq;
using System.Reflection;
using Newtonsoft.Json;
using Newtonsoft.Json.Linq;
using Selva.Schema.Models;
using Selva.GH.Features.UIBuilder.Services;
using Selva.GH.Features.UIBuilder.Services.Communication;
using Selva.GH.Features.UIBuilder.Services.Schema;

namespace Selva.Tests;

/// <summary>
///     Cross-stack wire contract: one committed fixture per outbound envelope, serialized the way
///     WebSocketTransport serializes, and validated on the TS side by the Zod guards
///     (packages/plugin-ui/src/lib/websocket/__tests__/wire-fixtures.test.ts reads the SAME files).
///     A C# shape change reddens this test until the fixture is regenerated; a regenerated fixture
///     the TS guard rejects reddens vitest. Either way drift fails CI, not a live canvas.
///
///     The completeness test walks OutboundEnvelopes by reflection, so adding an envelope factory
///     without a fixture sample fails here — coverage cannot silently lag the surface.
///
///     Regenerate after an intentional shape change:
///         UPDATE_WIRE_FIXTURES=1 dotnet test --filter WireFixtureContractTests
/// </summary>
public class WireFixtureContractTests
{
    private const string Session = "session-fixture";

    // Fixed identities and timestamps: fixtures must be byte-stable across runs.
    private static readonly Guid ParamA = Guid.Parse("11111111-1111-4111-8111-111111111111");
    private static readonly Guid ParamB = Guid.Parse("22222222-2222-4222-8222-222222222222");
    private static readonly Guid RemovedId = Guid.Parse("33333333-3333-4333-8333-333333333333");
    private static readonly DateTime FixedTime = new DateTime(2026, 1, 15, 12, 0, 0, DateTimeKind.Utc);

    private static UISchema SampleSchema()
    {
        return new UISchema
        {
            Id = "schema-1",
            Name = "Sample Schema",
            SchemaVersion = "2.0.0",
            Created = FixedTime,
            LastModified = FixedTime
        };
    }

    private static DiscoveredParameters SampleParams()
    {
        return new DiscoveredParameters
        {
            SessionId = Session,
            Timestamp = FixedTime,
            Inputs = new List<DiscoveredInput>
            {
                new DiscoveredInput
                {
                    Id = ParamA,
                    Name = "Count",
                    Nickname = "Count",
                    Description = "How many",
                    Type = "number",
                    Minimum = 0,
                    Maximum = 10,
                    StepSize = 1
                }
            },
            Outputs = new List<DiscoveredOutput>
            {
                new DiscoveredOutput
                {
                    Id = ParamB,
                    Nickname = "Area",
                    Description = "Computed area",
                    Type = "number"
                }
            }
        };
    }

    /// <summary>
    ///     One deterministic sample per OutboundEnvelopes factory (except the generic Wrapped).
    ///     Keyed by fixture file name; MethodName ties the entry to the factory for the
    ///     reflection completeness check.
    /// </summary>
    private static Dictionary<string, (string MethodName, object Envelope)> Samples()
    {
        return new Dictionary<string, (string, object)>
        {
            ["parameters-added.json"] = ("ParametersAdded",
                OutboundEnvelopes.ParametersAdded(Session, SampleParams())),

            ["metadata-updated.json"] = ("MetadataUpdated",
                OutboundEnvelopes.MetadataUpdated(Session, SampleParams())),

            ["current-values.json"] = ("CurrentValues",
                OutboundEnvelopes.CurrentValues(Session, new Dictionary<string, object>
                {
                    [ParamA.ToString()] = 5
                })),

            ["schema-updated.json"] = ("SchemaUpdated",
                OutboundEnvelopes.SchemaUpdated(Session, SampleSchema(), "hash-1",
                    new List<Guid> { RemovedId })),

            ["initial-data.json"] = ("InitialData",
                OutboundEnvelopes.InitialData(Session, SampleSchema(), "hash-1", SampleParams(),
                    new Dictionary<string, object> { [ParamA.ToString()] = 5 }, isSolving: false)),

            ["schema-saved.json"] = ("SchemaSaved",
                OutboundEnvelopes.SchemaSaved(Session, true, "Saved")),

            ["schema-save-rejected.json"] = ("SchemaSaveRejected",
                OutboundEnvelopes.SchemaSaveRejected(Session, SampleSchema(), "hash-1", null)),

            ["layout-placed.json"] = ("LayoutPlaced",
                OutboundEnvelopes.LayoutPlaced(Session, SampleSchema(), "hash-2",
                    new List<LayoutPlacement.Placed>
                    {
                        new LayoutPlacement.Placed
                        {
                            ParamId = ParamA, IsOutput = false, TabId = "tab-general", TabLabel = "General",
                            GroupId = "group-size", GroupLabel = "Size"
                        },
                        new LayoutPlacement.Placed
                        {
                            ParamId = ParamB, IsOutput = true, TabId = null, TabLabel = null,
                            GroupId = "group-results", GroupLabel = "Results"
                        }
                    },
                    new List<Guid> { RemovedId },
                    "Added Count, Area to General › Size")),

            ["canvas-selection.json"] = ("CanvasSelection",
                OutboundEnvelopes.CanvasSelection(Session, new List<Guid> { ParamA, ParamB })),

            ["reveal-item.json"] = ("RevealItem",
                OutboundEnvelopes.RevealItem(Session, ParamA)),

            ["solving-state.json"] = ("SolvingState",
                OutboundEnvelopes.SolvingState(Session, true)),

            ["runtime-message.json"] = ("RuntimeMessage",
                OutboundEnvelopes.RuntimeMessage(Session, "warning", "Something happened", FixedTime)),

            ["solve-event.json"] = ("SolveEvent",
                OutboundEnvelopes.SolveEvent(Session, new SolveEvent
                {
                    SolveId = "solve-fixture",
                    Seq = 1,
                    At = "2026-01-15T12:00:00Z",
                    Type = "diagnostic",
                    Payload = new Dictionary<string, object>
                    {
                        ["level"] = "warning",
                        ["message"] = "Something happened",
                        ["source"] = "Msg",
                        ["isGate"] = true
                    }
                })),

            ["sync-preview.json"] = ("SyncPreview",
                OutboundEnvelopes.SyncPreview(Session, new SyncDiff
                {
                    FromGH = new List<SyncChange>
                    {
                        new SyncChange
                        {
                            ParamId = ParamA.ToString(),
                            ParamNickname = "Count",
                            Field = "nickname",
                            SchemaValue = "Old",
                            GHValue = "Count",
                            Direction = SyncDirection.FromGH
                        }
                    },
                    ToGH = new List<SyncChange>
                    {
                        new SyncChange
                        {
                            ParamId = ParamB.ToString(),
                            ParamNickname = "Area",
                            Field = "description",
                            SchemaValue = "Computed area",
                            GHValue = "",
                            Direction = SyncDirection.ToGH
                        }
                    }
                })),

            ["sync-applied.json"] = ("SyncApplied",
                OutboundEnvelopes.SyncApplied(Session, true, null)),

            ["selva-account.json"] = ("SelvaAccount",
                OutboundEnvelopes.SelvaAccount(Session, new SelvaAccount
                {
                    Status = "signedIn",
                    Origin = "https://selva.example.com",
                    Host = "selva.example.com",
                    KnownOrigins = new List<string> { "https://selva.example.com" },
                    User = new SelvaUser { Email = "ada@example.com", DisplayName = "Ada" },
                    Org = new SelvaOrg { Id = "org-1", Name = "Studio" },
                    ExpiresAt = "2026-02-14T12:00:00Z",
                    ExtraScopes = new List<string>(),
                    Storage = "keychain",
                    Verified = true,
                    ApiKeys = true
                })),

            ["selva-targets.json"] = ("SelvaTargets",
                OutboundEnvelopes.SelvaTargets(Session, new SelvaTargets
                {
                    Origin = "https://selva.example.com",
                    TokenId = "token-1",
                    Projects = new List<SelvaProject> { new SelvaProject { Id = "project-1", Name = "Tower" } },
                    CanCreateProjects = true,
                    Suggestion = new SelvaVersionTarget
                    {
                        DefinitionGuid = "44444444-4444-4444-8444-444444444444",
                        DisplayName = "Facade panel",
                        ProjectName = "Tower",
                        LatestVersionNumber = 4,
                        LiveVersionNumber = 3,
                        LinkedVersionNumber = 3,
                        NewerVersions = new List<SelvaVersionSummary>
                        {
                            new SelvaVersionSummary
                            {
                                VersionNumber = 4, UploadedAt = "2026-01-14T09:30:00Z", ByYou = false,
                                ChangeNote = "Thicker mullions"
                            }
                        }
                    },
                    Matches = new List<SelvaVersionTarget>(),
                    Defaults = new SelvaDefinitionDefaults
                    {
                        DisplayName = "Facade panel", Description = "Panelised facade", Category = "Facade",
                        Tags = new List<string> { "tower" }
                    },
                    File = new SelvaUploadFile { Name = "facade.gh", SizeBytes = 182_044 }
                })),

            ["selva-upload-progress.json"] = ("SelvaUploadProgress",
                OutboundEnvelopes.SelvaUploadProgress(Session, new SelvaUploadProgress { Stage = "uploading" })),

            ["selva-upload-result.json"] = ("SelvaUploadResult",
                OutboundEnvelopes.SelvaUploadResult(Session, new SelvaUploadResult
                {
                    Ok = true,
                    DefinitionGuid = "44444444-4444-4444-8444-444444444444",
                    DisplayName = "Facade panel",
                    VersionNumber = 5,
                    Live = false,
                    Url = "https://selva.example.com/library/44444444-4444-4444-8444-444444444444"
                })),

            ["host-save-file-result.json"] = ("HostSaveFileResult",
                OutboundEnvelopes.HostSaveFileResult(Session, "7", PromptOutcome.Failed, "The file is larger than 150 MB.")),

            ["layout-result.json"] = ("LayoutResult",
                OutboundEnvelopes.LayoutResult(Session, "9", JToken.Parse(@"{ ""ok"": true, ""unplaced"": [""Seed""] }"))),

            ["host-pick-file-result.json"] = ("HostPickFileResult",
                OutboundEnvelopes.HostPickFileResult(Session, "8", PromptOutcome.Cancelled, null)),

            ["host-picked-file.json"] = ("HostPickedFile", HostFileFrameTests.SampleHeader()),

            ["exported-app.json"] = ("ExportedApp",
                OutboundEnvelopes.ExportedApp(Session, "5")),

            ["app-icon.json"] = ("AppIcon",
                OutboundEnvelopes.AppIcon(Session, "6", "iVBORw0KGgo=")),

            ["export-app-failed.json"] = ("ExportAppFailed",
                OutboundEnvelopes.ExportAppFailed(Session, "5", "Save a schema in the builder first: the app shows it.")),

            ["pick-geometry-result.json"] = ("PickGeometryResult",
                OutboundEnvelopes.PickGeometryResult(Session, "3", ParamA, PromptOutcome.Picked, "2 curves", null)),

            ["geometry-summary.json"] = ("GeometrySummary",
                OutboundEnvelopes.GeometrySummary(Session, ParamA, null)),

            ["outputs.json"] = ("Outputs",
                OutboundEnvelopes.Outputs(
                    Session,
                    new Dictionary<string, object> { [ParamB.ToString()] = 9.5 },
                    new Dictionary<string, object>(),
                    binaryBatchCount: 2,
                    modelUnits: "Meters",
                    displayItems: null,
                    outcome: SolveOutcomeContractTests.SampleVerdict().ToOutcome()))
        };
    }

    [Fact]
    public void EnvelopeFactories_EachHasAFixtureSample()
    {
        var factories = typeof(OutboundEnvelopes)
            .GetMethods(BindingFlags.Public | BindingFlags.Static | BindingFlags.DeclaredOnly)
            .Where(m => !m.IsSpecialName)
            .Select(m => m.Name)
            .Where(n => n != "Wrapped") // generic envelope, no fixed type
            .Distinct()
            .OrderBy(n => n)
            .ToList();

        var sampled = Samples().Values.Select(s => s.Item1).Distinct().OrderBy(n => n).ToList();

        Assert.True(factories.SequenceEqual(sampled),
            "OutboundEnvelopes factories and fixture samples diverged.\n" +
            $"  factories: {string.Join(", ", factories)}\n" +
            $"  sampled:   {string.Join(", ", sampled)}\n" +
            "Add a sample (and fixture) for every new envelope factory.");
    }

    [Fact]
    public void Fixtures_MatchTheSerializedEnvelopes()
    {
        var fixturesDir = Path.Combine(FindRepoRoot(), "packages", "schemas", "fixtures", "wire");
        var update = Environment.GetEnvironmentVariable("UPDATE_WIRE_FIXTURES") == "1";
        var failures = new List<string>();

        foreach (var (fileName, (_, envelope)) in Samples())
        {
            var produced = JToken.Parse(JsonConvert.SerializeObject(envelope, WireJson.Settings));
            var path = Path.Combine(fixturesDir, fileName);

            if (update)
            {
                File.WriteAllText(path, produced.ToString(Formatting.Indented) + "\n");
                continue;
            }

            if (!File.Exists(path))
            {
                failures.Add($"{fileName}: missing — run UPDATE_WIRE_FIXTURES=1 dotnet test");
                continue;
            }

            var committed = JToken.Parse(File.ReadAllText(path));
            if (!JToken.DeepEquals(committed, produced))
            {
                failures.Add(
                    $"{fileName}: C# envelope drifted from the committed fixture.\n" +
                    $"  committed: {committed.ToString(Formatting.None)}\n" +
                    $"  produced:  {produced.ToString(Formatting.None)}\n" +
                    "  If the change is intentional, regenerate (UPDATE_WIRE_FIXTURES=1) and make sure " +
                    "the TS wire-fixtures test still passes.");
            }
        }

        Assert.True(failures.Count == 0, string.Join("\n", failures));
    }

    // The web UI never holds a Selva key, so no envelope may carry one.
    [Fact]
    public void Envelopes_NeverCarryASelvaKey()
    {
        foreach (var (fileName, (_, envelope)) in Samples())
        {
            var json = JsonConvert.SerializeObject(envelope, WireJson.Settings);
            Assert.False(json.Contains("selva_"), $"{fileName} carries a selva_ string.");
        }
    }

    private static string FindRepoRoot()
    {
        var dir = new DirectoryInfo(AppContext.BaseDirectory);
        while (dir != null && !File.Exists(Path.Combine(dir.FullName, "pnpm-workspace.yaml")))
        {
            dir = dir.Parent;
        }

        return dir?.FullName ?? throw new DirectoryNotFoundException(
            "Could not locate repo root (pnpm-workspace.yaml) from " + AppContext.BaseDirectory);
    }
}
