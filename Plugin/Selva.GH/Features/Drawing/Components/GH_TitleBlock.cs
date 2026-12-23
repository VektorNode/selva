using System;
using System.Collections.Generic;
using System.Drawing;
using Grasshopper.Kernel;
using Grasshopper.Kernel.Parameters;
using Selva.Drawing.Model.Drawings;
using Selva.Drawing.Model.Elements;
using Selva.Drawing.Model.Geometry;
using Selva.GH.Properties;
using Selva.GH.Utilities;
using BBox = Selva.Drawing.Model.Geometry.BoundingBox;

namespace Selva.GH.Features.Drawing.Components;

// Every field accepts a literal or a {token} resolved from the Document's Info values, so
// the same block wired into many Grasshopper files renders each file's own data.
public class GH_TitleBlock : SelvaZuiComponent
{
    public GH_TitleBlock()
        : base("Title Block", "Title",
            "ISO 7200 title block. Fields accept {tokens}. Wire into a Layout Override Footer.",
            "Selva", "Drawing")
    {
    }

    protected override Bitmap Icon => Resources.TitleBlock;
    public override GH_Exposure Exposure => GH_Exposure.tertiary;
    public override Guid ComponentGuid => new Guid("B0FA5F7E-9B4C-47F1-904D-052FEB7C9098");

    protected override IReadOnlyCollection<string> PrimaryInputs =>
        new[] { "Variant", "Project", "Title", "Drawing No", "Revision", "Scale", "Sheet", "Date", "Logo" };

    protected override void RegisterInputParams(GH_InputParamManager pManager)
    {
        pManager.AddIntegerParameter("Variant", "V", "Full: all fields and the logo. Continuation: a slim strip with drawing no., title, revision and sheet.", GH_ParamAccess.item, 0);
        pManager.AddTextParameter("Project", "Pr", "Project name", GH_ParamAccess.item, "");
        pManager.AddTextParameter("Owner", "Ow", "Legal owner or client", GH_ParamAccess.item, "");
        pManager.AddTextParameter("Title", "T", "Drawing title", GH_ParamAccess.item, "");
        pManager.AddTextParameter("Drawing No", "D", "Drawing number", GH_ParamAccess.item, "");
        pManager.AddTextParameter("Revision", "R", "Revision", GH_ParamAccess.item, "");
        pManager.AddTextParameter("Scale", "S", "Drawing scale, e.g. \"{scale}\"", GH_ParamAccess.item, "");
        pManager.AddTextParameter("Sheet", "Sh", "Sheet number, e.g. \"{page}/{pages}\"", GH_ParamAccess.item, "");
        pManager.AddTextParameter("Created By", "A", "Drafter name or initials", GH_ParamAccess.item, "");
        pManager.AddTextParameter("Approved By", "Ap", "Approver name or initials", GH_ParamAccess.item, "");
        pManager.AddTextParameter("Date", "Dt", "Date of issue, e.g. \"{date}\"", GH_ParamAccess.item, "");
        pManager.AddGenericParameter("Logo", "L", "Raster image from Draw Image, placed top-left. Ignored on Continuation.", GH_ParamAccess.item);
        pManager.AddNumberParameter("Logo Max W", "LW", "Max logo width in mm. 0 fits the logo cell.", GH_ParamAccess.item, 0.0);
        pManager.AddNumberParameter("Logo Max H", "LH", "Max logo height in mm. 0 fits the logo row.", GH_ParamAccess.item, 0.0);
        pManager.AddNumberParameter("Width", "W", "Width in mm. 0 stretches to the page content width, up to 420 mm.", GH_ParamAccess.item, 0.0);
        pManager.AddNumberParameter("Height", "H", "Height in mm. 0 uses 50 mm for Full, 12 mm for Continuation.", GH_ParamAccess.item, 0.0);
        pManager.AddIntegerParameter("Labels", "Lb", "Language of the field captions", GH_ParamAccess.item, 0);

        for (var i = 0; i < 17; i++) pManager[i].Optional = true;

        if (pManager[0] is Param_Integer variant)
        {
            variant.AddNamedValue("Full", 0);
            variant.AddNamedValue("Continuation", 1);
        }

        if (pManager[16] is Param_Integer labels)
        {
            labels.AddNamedValue("English", 0);
            labels.AddNamedValue("Deutsch", 1);
        }
    }

    protected override void RegisterOutputParams(GH_OutputParamManager pManager)
    {
        pManager.AddGenericParameter("Drawing", "Dwg", "Title block element", GH_ParamAccess.item);
    }

    protected override void SolveInstance(IGH_DataAccess DA)
    {
        var variant = 0;
        string project = "", owner = "", title = "", drawingNo = "", revision = "",
            scale = "", sheet = "", author = "", approver = "", date = "";
        DrawElement logo = null;
        var logoMaxW = 0.0;
        var logoMaxH = 0.0;
        var width = 0.0;
        var height = 0.0;
        var labelsIndex = 0;

        GetInput(DA, "Variant", ref variant);
        GetInput(DA, "Project", ref project);
        GetInput(DA, "Owner", ref owner);
        GetInput(DA, "Title", ref title);
        GetInput(DA, "Drawing No", ref drawingNo);
        GetInput(DA, "Revision", ref revision);
        GetInput(DA, "Scale", ref scale);
        GetInput(DA, "Sheet", ref sheet);
        GetInput(DA, "Created By", ref author);
        GetInput(DA, "Approved By", ref approver);
        GetInput(DA, "Date", ref date);
        GetInput(DA, "Logo", ref logo);
        GetInput(DA, "Logo Max W", ref logoMaxW);
        GetInput(DA, "Logo Max H", ref logoMaxH);
        GetInput(DA, "Width", ref width);
        GetInput(DA, "Height", ref height);
        GetInput(DA, "Labels", ref labelsIndex);

        var isContinuation = variant == 1;
        var labels = labelsIndex == 1 ? TitleBlockLabels.German : TitleBlockLabels.English;

        var values = new Dictionary<string, string>
        {
            ["Project"] = project ?? "",
            ["Owner"] = owner ?? "",
            ["Title"] = title ?? "",
            ["DrawingNumber"] = drawingNo ?? "",
            ["Revision"] = revision ?? "",
            ["Scale"] = scale ?? "",
            ["Sheet"] = sheet ?? "",
            ["Author"] = author ?? "",
            ["Approver"] = approver ?? "",
            ["Date"] = date ?? "",
        };

        var defaultHeight = isContinuation ? 12.0 : 50.0;
        var h = height > 0 ? height : defaultHeight;

        // Width 0 → Auto: 180mm is a fallback for when the band width is unknown; the renderer
        // stretches the block to the page's content width instead (capped at MaxAutoWidth).
        var autoWidth = width <= 0;
        var w = width > 0 ? width : 180.0;
        var size = new BBox(0, 0, w, h);

        var block = isContinuation
            ? TitleBlock.Continuation(values, size, labels)
            : TitleBlock.Iso7200(values, size, labels);

        block = WithSettings(block, size, autoWidth, isContinuation ? null : ExtractLogo(logo),
            logoMaxW, logoMaxH);

        DA.SetData(0, block);
    }

    // Layers the GH-driven settings onto the factory-produced block (factory helpers only set Rows + Size).
    private static TitleBlock WithSettings(TitleBlock block, BBox size, bool autoWidth, ImageElement logo,
        double logoMaxW, double logoMaxH)
    {
        return new TitleBlock
        {
            Rows = block.Rows,
            Size = size,
            AutoWidth = autoWidth,
            Logo = logo,
            LogoMaxWidth = logoMaxW,
            LogoMaxHeight = logoMaxH,
            Border = block.Border,
            InnerBorder = block.InnerBorder,
            LabelStyle = block.LabelStyle,
            ValueStyle = block.ValueStyle,
            CellPadding = block.CellPadding,
            Origin = block.Origin,
        };
    }

    // SVGs resolve to a GroupElement of geometry, which the raster-only logo slot can't place.
    private ImageElement ExtractLogo(DrawElement logo)
    {
        switch (logo)
        {
            case null:
                return null;
            case ImageElement img:
                return img;
            default:
                AddRuntimeMessage(GH_RuntimeMessageLevel.Warning,
                    "Logo must be a raster image from Draw Image. SVG logos are not supported and are ignored.");
                return null;
        }
    }
}
