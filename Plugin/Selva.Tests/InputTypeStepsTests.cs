using System.Text.RegularExpressions;
using Selva.GH.Features.UIBuilder.Services.Schema;
using Selva.Schema.Constants;

namespace Selva.Tests;

/// <summary>The two steps of a new input type that no compiler checks.</summary>
public class InputTypeStepsTests
{
    private static readonly string PluginSource = Path.Combine(TestPaths.RepoRoot(), "Plugin", "Selva.GH", "Features");

    private static IEnumerable<string> TypesWithAParam() => SchemaEnums.ParamTypes().Where(type => type != "generic");

    [Fact]
    public void EveryParamType_IsReachableFromAClassName()
    {
        var missing = TypesWithAParam().Except(ParamTypeKeywords.MappedParamTypes());

        Assert.True(!missing.Any(),
            $"Map a class name to {string.Join(", ", missing)} in ParamTypeKeywords.cs: its params are discovered as generic.");
    }

    // ValueApplicator needs Grasshopper, which can't load here, so this reads the table from its source.
    [Fact]
    public void EveryParamTypeThePageSends_HasAConverter()
    {
        var source = File.ReadAllText(Path.Combine(PluginSource, "UIBuilder", "Services", "ValueApplicator.cs"));
        var table = Regex.Match(source, @"> TypeHandlers =.*?\n        \};", RegexOptions.Singleline);
        Assert.True(table.Success, "TypeHandlers was not found in ValueApplicator.cs: update this test to where it moved.");
        var converted = Regex.Matches(table.Value, @"\{\s*""(\w+)"",\s*\(typeof").Select(match => match.Groups[1].Value);

        var missing = TypesWithAParam().Where(type => !GeometryParamTypes.Contains(type)).Except(converted);

        Assert.True(!missing.Any(),
            $"Add a converter for {string.Join(", ", missing)} to ValueApplicator.TypeHandlers: its values are dropped.");
    }

    [Fact]
    public void EverySelvaInput_ResolvesToAParamType()
    {
        var classes = Directory.EnumerateFiles(PluginSource, "*.cs", SearchOption.AllDirectories)
            .Where(path => !path.Contains("OBSOLETE"))
            .SelectMany(path => Regex.Matches(File.ReadAllText(path), @"class (\w+)\s*:\s*SelvaContextualParameter<"))
            .Select(match => match.Groups[1].Value)
            .ToList();
        Assert.Contains("GetFileParameter", classes);

        // Its path is authored on the canvas, so no control on the page sets it.
        var unmapped = classes.Where(name => ParamTypeKeywords.Resolve(name) == "generic");
        Assert.Equal(new[] { "GetServerFileParameter" }, unmapped);
    }

    [Theory]
    [InlineData("GetDynamicValueListParameter", "dynamicValueList")]
    [InlineData("GetValueListParameter", "valueList")]
    [InlineData("GetImageParameter", "file")]
    [InlineData("SomethingElse", "generic")]
    public void AClassName_TakesItsFirstMatch(string className, string paramType)
    {
        Assert.Equal(paramType, ParamTypeKeywords.Resolve(className));
    }
}
