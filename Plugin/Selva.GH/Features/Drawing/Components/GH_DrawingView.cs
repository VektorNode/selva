using System;
using System.Collections.Generic;
using System.Drawing;
using Grasshopper.Kernel;
using Grasshopper.Kernel.Data;
using Grasshopper.Kernel.Types;
using Selva.Drawing.Model;
using Selva.Drawing.Model.Drawings;
using Selva.Drawing.Model.Elements;
using Selva.Drawing.Model.Geometry;
using Selva.GH.Properties;

namespace Selva.GH.Features.Drawing.Components;

// One DrawingView per branch of the input tree; only Length/Padding are unit-interpreted,
// geometry coordinates pass through raw.
public class GH_DrawingView : GH_Component
{
    public GH_DrawingView()
        : base("Drawing View", "DView",
            "Groups drawings into a scaled view, one per branch",
            "Selva", "Drawing")
    {
    }

    protected override Bitmap Icon => Resources.DrawingView;
    public override GH_Exposure Exposure => GH_Exposure.primary;
    public override Guid ComponentGuid => new Guid("3336B561-6152-4CA0-83D6-C0F5EED76540");

    protected override void RegisterInputParams(GH_InputParamManager pManager)
    {
        pManager.AddGenericParameter("Drawings", "Dwg", "Drawing elements, one view per branch", GH_ParamAccess.tree);
        pManager.AddNumberParameter("Length", "L", "Longest side of the view, in Units. 0 fits the page.", GH_ParamAccess.item, 0.0);
        pManager.AddNumberParameter("Padding", "P", "Padding around the geometry, in Units", GH_ParamAccess.item, 5.0);
        pManager.AddBooleanParameter("Scale Caption", "SC", "Labels each view 'SCALE 1:N'", GH_ParamAccess.item, false);
        pManager.AddIntegerParameter("Units", "U", "Unit for Length and Padding. Auto uses the Rhino document's unit.", GH_ParamAccess.item, DrawingUnits.Auto);

        pManager[1].Optional = true;
        pManager[2].Optional = true;
        pManager[3].Optional = true;
        pManager[4].Optional = true;

        if (pManager[4] is Grasshopper.Kernel.Parameters.Param_Integer unitsParam)
            DrawingUnits.AddNamedValues(unitsParam);
    }

    protected override void RegisterOutputParams(GH_OutputParamManager pManager)
    {
        pManager.AddGenericParameter("Drawings", "Dwg", "One scaled view per branch", GH_ParamAccess.list);
        pManager.AddTextParameter("Scale", "S", "Scale per view, e.g. \"1:5\". Empty when Length is 0: the scale is set on the page.", GH_ParamAccess.list);
    }

    protected override void SolveInstance(IGH_DataAccess DA)
    {
        if (!DA.GetDataTree(0, out GH_Structure<IGH_Goo> tree))
        {
            AddRuntimeMessage(GH_RuntimeMessageLevel.Warning, "No geometry provided");
            return;
        }

        var length = 0.0;
        var padding = 5.0;
        var scaleCaption = false;
        var unitsIndex = DrawingUnits.Auto;
        DA.GetData(1, ref length);
        DA.GetData(2, ref padding);
        DA.GetData(3, ref scaleCaption);
        DA.GetData(4, ref unitsIndex);

        // Model is in mm; Length/Padding are authored in the chosen unit, so convert once here.
        var mmPerUnit = DrawingUnits.MmPerUnit(unitsIndex);
        length = length > 0 ? length * mmPerUnit : length;
        padding *= mmPerUnit;

        var views = new List<DrawingView>(tree.PathCount);
        var scaleLabels = new List<string>(tree.PathCount);
        var skipped = 0;
        foreach (var path in tree.Paths)
        {
            var branch = tree.get_Branch(path);
            var children = new List<DrawElement>(branch.Count);
            foreach (var item in branch)
            {
                if (item is GH_ObjectWrapper wrap && wrap.Value is DrawElement de) children.Add(de);
                else if (item is DrawElement direct) children.Add(direct);
                else if (item != null) skipped++;
            }
            if (children.Count == 0) continue;

            DrawElement geometry = children.Count == 1
                ? children[0]
                : new GroupElement { Children = children };

            views.Add(new DrawingView
            {
                Geometry = geometry,
                Length = length > 0 ? (double?)length : null,
                Padding = Margins.Uniform(Math.Max(0, padding)),
                AutoScaleCaption = scaleCaption,
            });

            // Auto-fit views only resolve their scale once placed on a page.
            if (length > 0)
            {
                scaleLabels.Add(DrawingView.FormatScaleLabel(DrawingView.ScaleForLength(geometry, length))
                    .Replace("SCALE ", ""));
            }
            else
            {
                scaleLabels.Add("");
            }
        }

        if (skipped > 0)
        {
            AddRuntimeMessage(GH_RuntimeMessageLevel.Warning,
                $"Skipped {skipped} input(s) that are not drawing elements. Convert Rhino geometry with Draw Curve or Draw Surface first.");
        }

        if (views.Count == 0)
        {
            AddRuntimeMessage(GH_RuntimeMessageLevel.Warning, "All branches were empty");
            return;
        }

        DA.SetDataList(0, views);
        DA.SetDataList(1, scaleLabels);
    }
}
