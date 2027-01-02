using System.Collections.Generic;

namespace Selva.GH.Features.UIBuilder.Services.Schema;

/// <summary>The schema's paramType for a Grasshopper param, told from its class name.</summary>
public static class ParamTypeKeywords
{
    private const string Unmapped = "generic";

    // The first keyword the class name contains wins.
    private static readonly (string Keyword, string ParamType)[] Keywords =
    {
        ("GetNumberParameter", "number"),
        ("Slider", "number"),
        // Must precede ValueList: the type name contains "ValueList" and matching is first-hit.
        ("DynamicValueList", "dynamicValueList"),
        ("ValueList", "valueList"),
        ("GetFile", "file"),
        // GetImage carries a FileInputData payload like GetFile, differing only in its
        // accepted-format allowlist.
        ("GetImage", "file"),
        ("GetColor", "color"),
        ("Colour", "color"),
        ("Integer", "integer"),
        ("Boolean", "boolean"),
        ("Toggle", "boolean"),
        ("String", "text"),
        ("Text", "text"),
        ("Panel", "text"),
        ("Point", "point"),
        ("Vector", "vector"),
        ("Plane", "plane"),
        ("Line", "line"),
        ("Circle", "circle"),
        ("Rectangle", "rectangle"),
        ("Box", "box"),
        ("Curve", "curve"),
        ("Surface", "surface"),
        ("Brep", "brep"),
        ("Mesh", "mesh"),
        ("SubD", "subd"),
        ("Geometry", "geometry")
    };

    public static string Resolve(string className)
    {
        foreach (var (keyword, paramType) in Keywords)
        {
            if (className.Contains(keyword))
            {
                return paramType;
            }
        }

        return Unmapped;
    }

    internal static IEnumerable<string> MappedParamTypes()
    {
        foreach (var (_, paramType) in Keywords)
        {
            yield return paramType;
        }
    }
}
