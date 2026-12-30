namespace Selva.Schema.Services;

/// <summary>
///     What an input takes, as the schema's <c>inputStructure</c> names it.
/// </summary>
public static class InputStructureRule
{
    public static string Of(bool treeAccess, int atMost)
    {
        return treeAccess ? "tree" : atMost > 1 ? "list" : "item";
    }
}
