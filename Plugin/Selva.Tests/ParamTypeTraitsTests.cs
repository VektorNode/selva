using Newtonsoft.Json;
using Newtonsoft.Json.Linq;
using Selva.GH.Features.UIBuilder.Services.Schema;
using Selva.Schema.Constants;
using Selva.Schema.Models;

namespace Selva.Tests;

public class ParamTypeTraitsTests
{
    [Fact]
    public void EveryParamTypeOfTheSchema_HasARowAndAWidget()
    {
        Assert.All(SchemaEnums.ParamTypes(), type => Assert.NotNull(LayoutSpec.DefaultWidgetFor(type, false)));
    }

    [Fact]
    public void GeometryParamTypes_AreTheFourPickedInTheViewport()
    {
        Assert.Equal(new[] { "geometry", "point", "line", "plane" },
            SchemaEnums.ParamTypes().Where(GeometryParamTypes.Contains));
    }

    [Fact]
    public void OnlyFilesAndDynamicLists_AreSentAgainUnchanged()
    {
        Assert.Equal(new[] { "dynamicValueList", "file" },
            SchemaEnums.ParamTypes().Where(type => ParamTypeTraits.For(type).ResendUnchanged));
    }

    // "circle" and "Number" are what a param this build has no type for, or a hand-edited schema, holds.
    [Theory]
    [InlineData(null)]
    [InlineData("circle")]
    [InlineData("Number")]
    public void AnUnknownType_HasNoRowAndCountsAsAValue(string? type)
    {
        Assert.Null(ParamTypeTraits.For(type));
        Assert.False(GeometryParamTypes.Contains(type));
        Assert.Null(LayoutSpec.DefaultWidgetFor(type, false));
        Assert.Equal("text", LayoutSpec.DefaultWidgetFor(type, true));
    }

    [Fact]
    public void AnUnknownType_SavesBackUnchanged()
    {
        var saved = JsonConvert.SerializeObject(
            JsonConvert.DeserializeObject<SchemaInput>("""{ "nickname": "N", "paramType": "hologram" }"""));

        Assert.Equal("hologram", (string?)JObject.Parse(saved)["paramType"]);
    }
}
