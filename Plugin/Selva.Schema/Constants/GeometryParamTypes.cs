using Selva.Schema.Models;

namespace Selva.Schema.Constants;

/// <summary>
///     The paramTypes of Rhino's Get Geometry, Get Point, Get Line and Get Plane. Their geometry is
///     picked in the viewport and stays on the Grasshopper param, so the page never sends a value
///     for them and the bridge never reports one back.
/// </summary>
public static class GeometryParamTypes
{
    public static bool Contains(string paramType) => ParamTypeTraits.For(paramType) is { HoldsValue: false };
}
