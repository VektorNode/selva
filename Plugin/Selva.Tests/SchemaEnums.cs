using Newtonsoft.Json.Linq;

namespace Selva.Tests;

/// <summary>Enum values read from ui-schema.json: the generated C# types keep them as plain strings.</summary>
internal static class SchemaEnums
{
    public static string[] ParamTypes() => Values("definitions.ParamType.enum");

    public static string[] OutputTypes() => Values("definitions.SchemaOutput.properties.type.enum");

    private static string[] Values(string path)
    {
        var schema = JObject.Parse(File.ReadAllText(
            Path.Combine(TestPaths.RepoRoot(), "packages", "schemas", "ui-schema.json")));
        return schema.SelectToken(path)!.Values<string>().Select(v => v!).ToArray();
    }
}
