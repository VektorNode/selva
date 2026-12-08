using System;
using System.Collections.Generic;
using System.Drawing;
using Grasshopper.Kernel;
using Grasshopper.Kernel.Types;
using Selva.Drawing.Rendering.Pdf;
using Selva.GH.Features.FileIO;
using Selva.GH.Features.FileIO.Goos;
using Selva.GH.Features.FileIO.Services;
using Selva.GH.Features.SolveRuntime.Services;
using Selva.GH.Properties;
using Selva.GH.Utilities;
using Selva.FileIO;

namespace Selva.GH.Features.Drawing.Components;

// Emits a FileDataGoo, same as GeometryToFile/CreateFile, so PDF output flows through the
// same download / context-bake pipeline. Accepts a Document (multi-page) or loose drawing
// elements (wrapped into a single page) — same inputs as Render SVG.
public class GH_RenderPdf : GH_Component, ISelvaFileOutput
{
    public GH_RenderPdf()
        : base("Render PDF", "PDF",
            "Renders a Document or drawing elements to a PDF file",
            "Selva", "Drawing")
    {
    }

    protected override Bitmap Icon => Resources.RenderPdf;
    public override GH_Exposure Exposure => GH_Exposure.primary;
    public override Guid ComponentGuid => new Guid("7A284A84-2669-46B8-9FCB-46161D611689");

    public override void CreateAttributes()
    {
        m_attributes = new GH_ContextBakeOutputAttributes(this);
    }

    protected override void RegisterInputParams(GH_InputParamManager pManager)
    {
        pManager.AddGenericParameter("Document", "Doc", "A Document, or drawing elements for a single page", GH_ParamAccess.list);
        pManager.AddTextParameter("Name", "N", "Output file name without extension", GH_ParamAccess.item, "drawing");
        pManager.AddBooleanParameter("Auto Fit", "AF", "Sizes the page to the content with a 10 mm margin. Off uses the Document's paper size.", GH_ParamAccess.item, false);
        pManager.AddTextParameter("Sub Folder", "Folder", "Subfolder in the download. Use :: to nest, e.g. Root::Panels.", GH_ParamAccess.item, "");

        pManager[1].Optional = true;
        pManager[2].Optional = true;
        pManager[3].Optional = true;
    }

    protected override void RegisterOutputParams(GH_OutputParamManager pManager)
    {
        pManager.AddGenericParameter("File", "F", "PDF file", GH_ParamAccess.item);
    }

    protected override void SolveInstance(IGH_DataAccess DA)
    {
        if (SolveRuntimes.SkipFileOutput(this)) return;

        var inputs = new List<IGH_Goo>();
        var name = "drawing";
        var autoFit = false;
        var subFolder = "";

        if (!DA.GetDataList(0, inputs) || inputs.Count == 0) return;
        DA.GetData(1, ref name);
        DA.GetData(2, ref autoFit);
        DA.GetData(3, ref subFolder);

        if (!RenderDocumentInput.TryBuildDocument(inputs, name, out var doc, out var wasLoose, out var error))
        {
            AddRuntimeMessage(GH_RuntimeMessageLevel.Warning, error);
            return;
        }

        if (wasLoose && !autoFit)
        {
            var fitWarning = RenderDocumentInput.LoosePageFitWarning(doc);
            if (fitWarning != null) AddRuntimeMessage(GH_RuntimeMessageLevel.Warning, fitWarning);
        }

        try
        {
            var options = new PdfRenderOptions
            {
                AutoFitToContent = autoFit,
            };
            var renderer = new PdfRenderer(options);
            var bytes = renderer.Render(doc);
            foreach (var warning in renderer.Warnings)
            {
                AddRuntimeMessage(GH_RuntimeMessageLevel.Warning, warning);
            }

            var fileData = new FileData
            {
                FileName = string.IsNullOrWhiteSpace(name) ? "drawing" : name,
                Data = Convert.ToBase64String(bytes),
                FileType = ".pdf",
                IsBase64Encoded = true,
                SubFolder = subFolder ?? "",
            };

            DA.SetData(0, new FileDataGoo(fileData));
        }
        catch (Exception ex)
        {
            AddRuntimeMessage(GH_RuntimeMessageLevel.Error, $"Error rendering PDF: {ex.Message}");
        }
    }
}
