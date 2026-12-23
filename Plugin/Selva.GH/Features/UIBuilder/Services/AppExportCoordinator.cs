using System;
using System.Linq;
using System.Threading.Tasks;
using Grasshopper.Kernel;
using Selva.AppFormat;
using Selva.GH.Features.UIBuilder.Services.Communication;
using Selva.GH.Utilities.Helpers;
using Selva.RhinoPanel;
using Selva.Schema.Models;

namespace Selva.GH.Features.UIBuilder.Services;

/// <summary>
///     Answers the builder's `exportApp` for one UI Bridge: packs the open document as a Selva app
///     file and sends it to the page that asked, which saves it. Every request gets exactly one
///     reply, or the page's promise never settles. The key is used here once and never kept; the
///     icon is kept on the UI Bridge, so the next export of this definition starts from it.
/// </summary>
public sealed class AppExportCoordinator : IDisposable
{
    private readonly string _sessionId;
    private readonly WebSocketTransport _transport;

    private GH_Component _component;
    private bool _disposed;
    private Func<byte[]> _getIcon;
    private Func<UISchema> _getSchema;
    private Action<byte[]> _setIcon;

    public AppExportCoordinator(WebSocketTransport transport, string sessionId)
    {
        _transport = transport ?? throw new ArgumentNullException(nameof(transport));
        _sessionId = sessionId ?? throw new ArgumentNullException(nameof(sessionId));
    }

    public void Dispose()
    {
        if (_disposed)
        {
            return;
        }

        _disposed = true;
        _transport.OnExportAppRequested -= HandleExport;
        _transport.OnReadAppIconRequested -= HandleReadIcon;
    }

    public void Initialize(GH_Component component, Func<UISchema> getSchema, Func<byte[]> getIcon,
        Action<byte[]> setIcon)
    {
        _component = component ?? throw new ArgumentNullException(nameof(component));
        _getSchema = getSchema ?? throw new ArgumentNullException(nameof(getSchema));
        _getIcon = getIcon ?? throw new ArgumentNullException(nameof(getIcon));
        _setIcon = setIcon ?? throw new ArgumentNullException(nameof(setIcon));

        _transport.OnExportAppRequested += HandleExport;
        _transport.OnReadAppIconRequested += HandleReadIcon;
    }

    private void HandleReadIcon(object sender, WebSocketTransport.ExportAppRequest request)
    {
        var icon = _getIcon();
        request.Reply(OutboundEnvelopes.AppIcon(_sessionId, request.Message.RequestId,
                icon == null ? null : Convert.ToBase64String(icon)))
            .ContinueWith(
                t => Logger.Warn($"[App export] Icon reply failed: {t.Exception?.GetBaseException().GetType().Name}"),
                TaskContinuationOptions.OnlyOnFaulted);
    }

    private void HandleExport(object sender, WebSocketTransport.ExportAppRequest request)
    {
        if (!DevInstall.HasSelvaApp)
        {
            Fail(request, "Export as app isn't available in this version of Selva.");
            return;
        }

        byte[] definition;
        try
        {
            var document = _component.OnPingDocument();
            if (document == null)
            {
                Fail(request, "The definition isn't open in Grasshopper.");
                return;
            }

            if (_getSchema() == null)
            {
                Fail(request, "Save a schema in the builder first: the app shows it.");
                return;
            }

            definition = DefinitionArchive.Serialize(document);
            RememberIcon(document, request.Message.AppIcon);
        }
        catch (Exception ex)
        {
            Logger.Warn($"[App export] Serialising for {request.Message.RequestId} failed: {ex.GetType().Name}");
            Fail(request, "Grasshopper couldn't serialise the definition.");
            return;
        }

        // Off the UI thread: deriving the file key from the typed one is slow on purpose.
        _ = Task.Run(() => PackAndSendAsync(request, definition));
    }

    private async Task PackAndSendAsync(WebSocketTransport.ExportAppRequest request, byte[] definition)
    {
        var message = request.Message;
        try
        {
            var file = AppFileCipher.Pack(message.AppName, message.AppIcon, AppDefinitionKind.Binary, definition,
                message.AppKey);
            await request.SendFile(OutboundEnvelopes.ExportedApp(_sessionId, message.RequestId), file)
                .ConfigureAwait(false);
        }
        catch (Exception ex)
        {
            // The type only: the message may quote the name.
            Logger.Warn($"[App export] Packing for {message.RequestId} failed: {ex.GetType().Name}");
            Fail(request, "Could not export the app.");
        }
    }

    private void RememberIcon(GH_Document document, byte[] icon)
    {
        var current = _getIcon();
        if (icon == current || (icon != null && current != null && icon.SequenceEqual(current)))
        {
            return;
        }

        _setIcon(icon);
        document.Modified();
    }

    private void Fail(WebSocketTransport.ExportAppRequest request, string error)
    {
        request.Reply(OutboundEnvelopes.ExportAppFailed(_sessionId, request.Message.RequestId, error))
            .ContinueWith(
                t => Logger.Warn($"[App export] Reply failed: {t.Exception?.GetBaseException().GetType().Name}"),
                TaskContinuationOptions.OnlyOnFaulted);
    }
}
