using Selva.Schema.Services;

namespace Selva.Tests;

public class InputStructureRuleTests
{
    [Theory]
    [InlineData(false, 1, "item")]
    [InlineData(false, 2, "list")]
    [InlineData(false, int.MaxValue, "list")]
    [InlineData(true, 1, "tree")]
    [InlineData(true, int.MaxValue, "tree")]
    public void Of_NamesWhatTheParamTakes(bool treeAccess, int atMost, string expected)
    {
        Assert.Equal(expected, InputStructureRule.Of(treeAccess, atMost));
    }
}
