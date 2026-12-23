using System;
using System.Drawing;
using Grasshopper.Kernel;
using Selva.Drawing.Model.Layout;
using Selva.Drawing.Model.Style;
using Selva.GH.Features.Drawing.Params;
using Selva.GH.Properties;

namespace Selva.GH.Features.Drawing.Components;

public class GH_TextFlow : GH_Component
{
    public GH_TextFlow()
        : base("Text Flow", "TFlow",
            "Wraps text to a width",
            "Selva", "Drawing")
    {
    }

    protected override Bitmap Icon => Resources.TextFlow;
    public override GH_Exposure Exposure => GH_Exposure.tertiary;
    public override Guid ComponentGuid => new Guid("62C55B55-FE35-4D21-8B4E-821F117F406B");

    protected override void RegisterInputParams(GH_InputParamManager pManager)
    {
        pManager.AddTextParameter("Text", "T", "Text to wrap. Line breaks start a new paragraph.", GH_ParamAccess.item, "");
        pManager.AddNumberParameter("Width", "W", "Line width in mm. 0 wraps to the parent layout's width.", GH_ParamAccess.item, 0.0);
        pManager.AddParameter(new Param_TextStyle("Style", "S", "From Text Style. Empty uses the default.", "Selva", "Layout", GH_ParamAccess.item));

        pManager[0].Optional = true;
        pManager[1].Optional = true;
        pManager[2].Optional = true;
    }

    protected override void RegisterOutputParams(GH_OutputParamManager pManager)
    {
        pManager.AddGenericParameter("Drawing", "Dwg", "Drawing element", GH_ParamAccess.item);
    }

    protected override void SolveInstance(IGH_DataAccess DA)
    {
        var text = "";
        var width = 0.0;
        TextStyle style = null;

        DA.GetData(0, ref text);
        DA.GetData(1, ref width);
        DA.GetData(2, ref style);

        double? wrapWidth = width > 0 ? width : null;
        var flow = new TextFlow
        {
            Text = text ?? string.Empty,
            Width = wrapWidth,
            Style = style ?? new TextStyle(),
        };

        DA.SetData(0, flow);
    }
}
