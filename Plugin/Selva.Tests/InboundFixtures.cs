using System.Collections.Generic;
using System.IO;
using System.Linq;
using Newtonsoft.Json.Linq;

namespace Selva.Tests;

/// <summary>
///     The commands a page sends, one file each in packages/schemas/fixtures/wire-inbound/.
///     plugin-ui's wire-inbound-fixtures.test.ts checks that its client sends the same messages.
/// </summary>
internal static class InboundFixtures
{
    public const string Session = "session-fixture";

    private static string Directory =>
        Path.Combine(TestPaths.RepoRoot(), "packages", "schemas", "fixtures", "wire-inbound");

    /// <summary>Each fixture's JSON text by its message type.</summary>
    public static IReadOnlyDictionary<string, string> ByType { get; } =
        System.IO.Directory.GetFiles(Directory, "*.json")
            .Select(File.ReadAllText)
            .ToDictionary(json => (string)JObject.Parse(json)["type"]!);
}
