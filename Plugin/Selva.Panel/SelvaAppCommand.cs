using System.Diagnostics;
using System.IO;
using System.Runtime.InteropServices;
using Rhino;
using Rhino.Commands;
using Rhino.Runtime;

namespace Selva.RhinoPanel;

/// <summary>
///     Starts the Selva app that ships with this plug-in. Its first start registers the app
///     file type and a Start menu entry, so this is how a new install gets them.
/// </summary>
[Guid("5D2A9C41-7E63-4B0F-8C1D-3F6A0B9E2D74")]
public class SelvaAppCommand : Command
{
    public override string EnglishName => "SelvaApp";

    protected override Result RunCommand(RhinoDoc doc, RunMode mode)
    {
        if (!DevInstall.HasSelvaApp)
        {
            RhinoApp.WriteLine("The Selva app isn't available in this version of Selva.");
            return Result.Nothing;
        }

        if (!HostUtils.RunningOnWindows)
        {
            // The Mac app starts its own Rhino, and Rhino for Mac refuses to run beside another one.
            RhinoApp.WriteLine("On a Mac the Selva app runs its own Rhino, so it can't start from this one. " +
                               "Quit Rhino, then open Selva from Applications.");
            return Result.Nothing;
        }

        var folder = Path.GetDirectoryName(typeof(SelvaAppCommand).Assembly.Location) ?? "";
        var exe = Path.Combine(folder, "app", "SelvaApp.exe");
        if (!File.Exists(exe))
        {
            RhinoApp.WriteLine("The Selva app is missing from this install. Reinstall Selva from the package manager.");
            return Result.Failure;
        }

        Process.Start(new ProcessStartInfo { FileName = exe, UseShellExecute = true });
        return Result.Success;
    }
}
