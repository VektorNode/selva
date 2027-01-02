using Selva.GH.Features.UIBuilder.Services.Schema;
using Selva.Schema.Models;

namespace Selva.Tests;

public class SyncDiffBuilderTests
{
    private static readonly Guid Width = Guid.Parse("00000000-0000-0000-0000-000000000001");
    private static readonly Guid Area = Guid.Parse("00000000-0000-0000-0000-000000000002");

    private static UISchema Schema(params LayoutItemBase[] items) => new()
    {
        Id = "s",
        Inputs = [new SchemaInput { Id = Width, Nickname = "Width" }],
        Outputs = [new SchemaOutput { Id = Area, Nickname = "Area" }],
        Layout = new FlatLayoutConfig { Groups = [new GroupConfig { Items = [.. items] }] }
    };

    private static InputNumberLayoutItem WidthItem(string label) => new() { ParamId = Width, DisplayName = label };

    private static SyncDiff Build(UISchema schema, string width = "Width", string area = "Area") =>
        SyncDiffBuilder.Build(schema,
            id => id == Width ? new CanvasName(width) : null,
            id => id == Area ? new CanvasName(area) : null);

    [Fact]
    public void Build_LayoutWithSeveralLineBreaks_StillCompares()
    {
        var diff = Build(Schema(new LineBreakLayoutItem(), WidthItem("Breite"), new LineBreakLayoutItem()));

        var change = Assert.Single(diff.ToGH);
        Assert.Equal(Width.ToString(), change.ParamId);
        Assert.Equal("Width", change.GHValue);
        Assert.Equal("Breite", change.SchemaValue);
        Assert.Single(diff.FromGH);
    }

    [Fact]
    public void Build_ParamPlacedTwice_ComparesItsFirstPlacement()
    {
        var diff = Build(Schema(WidthItem("Width"), WidthItem("Second")));

        Assert.Empty(diff.ToGH);
    }

    [Fact]
    public void Build_ParamOutsideTheLayout_ComparesItsNickname()
    {
        var diff = Build(Schema(), area: "Renamed");

        var change = Assert.Single(diff.FromGH);
        Assert.Equal(Area.ToString(), change.ParamId);
        Assert.Equal("Renamed", change.GHValue);
    }

    [Fact]
    public void Build_ParamMissingFromTheCanvas_IsSkipped()
    {
        var diff = SyncDiffBuilder.Build(Schema(WidthItem("Breite")), _ => null, _ => null);

        Assert.Empty(diff.ToGH);
        Assert.Empty(diff.FromGH);
    }
}
