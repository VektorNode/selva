using System;
using System.Collections.Generic;
using System.Drawing;
using System.IO;
using Grasshopper.Kernel;
using Selva.GH.Features.FileIO.Goos;
using Selva.GH.Features.FileIO.Services;
using Selva.GH.Properties;
using Selva.GH.Utilities;
using Selva.FileIO;

namespace Selva.GH.Features.FileIO.Components;

public class GH_BakeFiles : GH_Component
{
    public GH_BakeFiles()
        : base("Bake Files", "BakeFiles",
            "Writes files to a folder on disk",
            "Selva", "IO")
    {
    }

    protected override Bitmap Icon => Resources.BakeFile;

    public override Guid ComponentGuid => new Guid("E7F8A3B2-4C9D-4F1E-8A5C-9B7D2E1F3A6C");

    public override void CreateAttributes()
    {
        m_attributes = new GH_ContextBakeOutputAttributes(this);
    }

    protected override void RegisterInputParams(GH_InputParamManager pManager)
    {
        pManager.AddGenericParameter("Files", "F", "File data to write",
            GH_ParamAccess.list);
        pManager.AddTextParameter("Base Path", "P", "Folder to write into; created if missing",
            GH_ParamAccess.item);
        pManager.AddBooleanParameter("Bake", "B", "True writes the files",
            GH_ParamAccess.item, false);
    }

    protected override void RegisterOutputParams(GH_OutputParamManager pManager)
    {
        pManager.AddTextParameter("Paths", "Paths", "Full paths of the written files", GH_ParamAccess.list);
        pManager.AddTextParameter("Status", "S", "Status message", GH_ParamAccess.item);
    }

    protected override void SolveInstance(IGH_DataAccess DA)
    {
        var files = new List<FileDataGoo>();
        var basePath = "";
        var bake = false;

        if (!DA.GetDataList(0, files))
        {
            AddRuntimeMessage(GH_RuntimeMessageLevel.Error, "No files provided");
            return;
        }

        if (!DA.GetData(1, ref basePath))
        {
            AddRuntimeMessage(GH_RuntimeMessageLevel.Error, "No base path provided");
            return;
        }

        DA.GetData(2, ref bake);

        if (!bake)
        {
            DA.SetData(1, "Ready: set Bake to true");
            return;
        }

        try
        {
            var writtenPaths = BakeFilesToDisk(files, basePath);

            DA.SetDataList(0, writtenPaths);
            DA.SetData(1, $"Wrote {writtenPaths.Count} file(s)");
        }
        catch (Exception ex)
        {
            AddRuntimeMessage(GH_RuntimeMessageLevel.Error, $"Failed to bake files: {ex.Message}");
            DA.SetData(1, $"Error: {ex.Message}");
        }
    }

    public List<string> BakeFilesToDisk(List<FileDataGoo> files, string basePath)
    {
        var writtenPaths = new List<string>();

        if (string.IsNullOrWhiteSpace(basePath))
        {
            throw new InvalidOperationException("Base path cannot be empty");
        }

        basePath = Path.GetFullPath(basePath);

        if (!Directory.Exists(basePath))
        {
            Directory.CreateDirectory(basePath);
        }

        foreach (var fileGoo in files)
        {
            if (fileGoo?.Value is not FileData fileData)
            {
                continue;
            }

            var filePath = BuildFilePath(basePath, fileData);
            WriteFileToPath(filePath, fileData);
            writtenPaths.Add(filePath);
        }

        return writtenPaths;
    }

    private static string BuildFilePath(string basePath, FileData fileData)
    {
        var path = BakeFilePath.Resolve(basePath, fileData);
        Directory.CreateDirectory(Path.GetDirectoryName(path));
        return path;
    }

    private void WriteFileToPath(string filePath, FileData fileData)
    {
        try
        {
            var data = fileData.Data ?? "";

            if (fileData.IsBase64Encoded)
            {
                var bytes = Convert.FromBase64String(data);
                File.WriteAllBytes(filePath, bytes);
            }
            else
            {
                File.WriteAllText(filePath, data);
            }
        }
        catch (Exception ex)
        {
            throw new InvalidOperationException($"Failed to write file '{filePath}': {ex.Message}", ex);
        }
    }
}
