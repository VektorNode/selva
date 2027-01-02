using Newtonsoft.Json.Linq;
using Selva.GH.Features.UIBuilder.Services.Schema;

namespace Selva.Tests;

/// <summary>
///     The widget an output type gets, pinned in one fixture that plugin-ui's
///     widget-mapping-parity.test.ts reads too: an output placed from the canvas or a script must get
///     the widget a drag in the editor gives it. Inputs need no pin: both sides read the generated traits.
/// </summary>
public class WidgetMappingParityTests
{
    private static JObject Outputs() => (JObject)JObject.Parse(File.ReadAllText(
        Path.Combine(TestPaths.RepoRoot(), "packages", "schemas", "fixtures", "widget-mapping.json")))["outputs"]!;

    [Fact]
    public void EveryOutputTypeOfTheSchema_IsInTheFixture()
    {
        Assert.Empty(SchemaEnums.OutputTypes().Except(Outputs().Properties().Select(p => p.Name)));
    }

    [Fact]
    public void LayoutSpec_MapsOutputTypesAsTheFixtureSays()
    {
        foreach (var pair in Outputs())
        {
            Assert.True((string)pair.Value! == LayoutSpec.DefaultWidgetFor(pair.Key, true),
                $"{pair.Key}: fixture says {pair.Value}, LayoutSpec says {LayoutSpec.DefaultWidgetFor(pair.Key, true)}");
        }
    }
}
