using System;
using System.Drawing;
using Grasshopper.Kernel;
using Rhino;
using Selva.GH.Properties;

namespace Selva.GH.Features.ComputeIO.Components;

public class GH_Environment : GH_Component
{
    public GH_Environment()
        : base("Environment", "Env",
            "Reports whether the definition runs on Rhino.Compute or in desktop Rhino.",
            "Selva", "Utilities")
    {
    }

    public override Guid ComponentGuid => new Guid("58782D53-DA8B-4EFE-8577-B3FA22DA9E0F");

    protected override Bitmap Icon => Resources.Environment;

    public override GH_Exposure Exposure => GH_Exposure.primary;

    protected override void RegisterInputParams(GH_InputParamManager pManager)
    {
    }

    protected override void RegisterOutputParams(GH_OutputParamManager pManager)
    {
        pManager.AddBooleanParameter("Is Compute", "IC", "True when Rhino runs headless, as on Rhino.Compute.", GH_ParamAccess.item);
    }

    protected override void SolveInstance(IGH_DataAccess DA)
    {
        var isCompute = false;

        var activeDoc = RhinoDoc.ActiveDoc;
        if (activeDoc != null)
        {
            if (activeDoc.IsHeadless)
            {
                isCompute = true;
            }
        }
        else
        {
            isCompute = true;
        }

        DA.SetData(0, isCompute);
    }
}
