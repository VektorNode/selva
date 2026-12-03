using System;
using System.ComponentModel;
using System.Diagnostics;
using System.IO;
using Microsoft.Win32;

namespace Selva.RhinoPanel;

/// <summary>
///     Points Windows at the app that ships with this version. Each version installs into a new
///     folder and the package manager runs nothing on install, so the plug-in does it on load.
/// </summary>
internal static class AppRegistration
{
    public static void Refresh()
    {
        if (!OperatingSystem.IsWindows())
        {
            return;
        }

        var folder = Path.GetDirectoryName(typeof(AppRegistration).Assembly.Location) ?? "";
        var exe = Path.Combine(folder, "app", "SelvaApp.exe");
        if (!File.Exists(exe))
        {
            return;
        }

        try
        {
            using var key = Registry.CurrentUser.OpenSubKey(@"Software\Classes\Selva.AppFile\shell\open\command");
            var registered = ExeOf(key?.GetValue(null) as string);
            if (registered == null || !File.Exists(registered) || IsOlder(registered, exe))
            {
                Process.Start(exe, "--register")?.Dispose();
            }
        }
        catch (Exception ex) when (ex is UnauthorizedAccessException || ex is System.Security.SecurityException ||
                                   ex is IOException || ex is Win32Exception)
        {
            // Costs the double-click only; the plug-in must still load.
        }
    }

    /// <param name="command">The registry's open command: <c>"C:\...\SelvaApp.exe" "%1"</c>.</param>
    internal static string? ExeOf(string? command)
    {
        var parts = command?.Split('"');
        return parts is { Length: > 2 } && parts[1].Length > 0 ? parts[1] : null;
    }

    /// <summary>
    ///     Rhino 8 and 9 each have their own install, so a lagging one must not take the
    ///     registration back from a newer one.
    /// </summary>
    internal static bool IsOlder(string registered, string own)
    {
        var theirs = VersionOf(registered);
        var ours = VersionOf(own);
        return theirs != null && ours != null && theirs < ours;
    }

    // The nearest folder named like a version. The exe itself carries none.
    private static Version? VersionOf(string path)
    {
        for (var folder = Path.GetDirectoryName(path); !string.IsNullOrEmpty(folder);
             folder = Path.GetDirectoryName(folder))
        {
            if (Version.TryParse(Path.GetFileName(folder).Split('-')[0], out var version))
            {
                return version;
            }
        }

        return null;
    }
}
