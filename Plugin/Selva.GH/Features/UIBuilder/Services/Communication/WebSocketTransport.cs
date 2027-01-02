using System;
using System.Collections.Generic;
using System.Net.WebSockets;
using System.Threading;
using System.Threading.Tasks;
using Newtonsoft.Json;
using Selva.Schema.Models;
using Selva.GH.Config;
using Selva.GH.Features.SolveRuntime.Services;
using Selva.GH.Features.Display.Services;
using Selva.GH.Features.UIBuilder.Services.Schema;
using Selva.GH.Utilities.Helpers;
using Selva.RhinoPanel;
using Selva.Slva;

namespace Selva.GH.Features.UIBuilder.Services.Communication;

/// <summary>
///     Draft schema plus the hash of the canonical it was forked from. The orchestrator
///     rejects the save if the base hash no longer matches the current canonical.
/// </summary>
public class SchemaSaveRequest
{
    public UISchema Schema { get; set; }
    public string BaseSchemaHash { get; set; }
}

/// <summary>
///     Handles WebSocket communication with the web UI. Everything it needs from Rhino is passed in,
///     so the tests can drive its ordering and threading over a real socket.
/// </summary>
public class WebSocketTransport : IDisposable
{
    private const string PromptOpenMessage = "Rhino is already asking for something. Finish or cancel that first.";

    private readonly int _port;
    private readonly string _sessionId;
    private readonly string _bridgeSecret;

    // Parsing/classifying inbound frames is pure (InboundMessageParser, unit-tested separately);
    // this class owns only the socket, thread marshalling, and event raising.
    private readonly InboundMessageParser _inboundParser = new InboundMessageParser(WireJson.Serializer);

    private readonly HostFileCoordinator _hostFiles;
    private readonly Action<Action> _invokeOnUiThread;
    private readonly Func<string> _modelUnits;

    // Guards all mutable state touched from multiple threads.
    private readonly object _stateLock = new object();

    // Inbound messages run off the receive loop but chained strictly in arrival order —
    // otherwise two rapid valueUpdates can race and the older value wins.
    private readonly object _dispatchLock = new object();
    private Task _dispatchChain = Task.CompletedTask;

    // UI-thread work leaves the dispatch chain through a queue of its own, in the same order. On
    // Mac, InvokeOnUiThread waits until the main thread has run the callback, and the main thread
    // can sit in a viewport prompt or a long solve: called on the dispatch chain, it would hold up
    // every later message, cancelSolve and the busy refusals included.
    private readonly object _uiLock = new object();
    private Task _uiChain = Task.CompletedTask;

    // The value update at the tail of _uiChain, still waiting for the UI thread; later ones merge
    // into it, latest wins. On Mac a queued update only reaches the UI thread after the solve in
    // front of it, when the bridge looks idle, so unmerged a slider drag costs a solve per step.
    private Dictionary<string, object> _queuedValues;

    // A value update is running on the UI thread and may not have scheduled its solve yet.
    private bool _applyingValues;

    private bool _disposed;
    private int _initialDataInFlight;
    private bool? _lastBroadcastedSolvingState;
    private int _suppressSolvingCyclesRemaining;

    private WebSocketServer _webSocketServer;

    // Read at acknowledgement and at every filtered message, never captured: Edit in Grasshopper
    // turns a running player session into an author one.
    private Func<BridgeRole> _role = () => BridgeRole.Author;

    /// <param name="invokeOnUiThread">
    ///     Runs the action on Rhino's UI thread. It may return before the action has run (Windows) or
    ///     only after (Mac).
    /// </param>
    /// <param name="modelUnits">The active document's unit system, null when none is open.</param>
    internal WebSocketTransport(string sessionId, string bridgeSecret, Action<Action> invokeOnUiThread,
        Func<string> modelUnits, IHostFileDialogs fileDialogs, int port = AppConfig.WebSocket.DefaultPort)
    {
        _sessionId = sessionId;
        _bridgeSecret = bridgeSecret ?? throw new ArgumentNullException(nameof(bridgeSecret));
        _invokeOnUiThread = invokeOnUiThread ?? throw new ArgumentNullException(nameof(invokeOnUiThread));
        _modelUnits = modelUnits ?? throw new ArgumentNullException(nameof(modelUnits));
        _port = port;
        _hostFiles = new HostFileCoordinator(fileDialogs, ModalGate.Shared, MarshalToMainThread,
            sessionId, AppConfig.ValueLimits.MaxFileSizeBytes);
    }

    /// <summary>Where the session's role comes from: the component that owns this transport.</summary>
    public void BindRole(Func<BridgeRole> role)
    {
        _role = role ?? throw new ArgumentNullException(nameof(role));
    }

    public bool IsRunning => _webSocketServer?.IsRunning ?? false;
    public int WebSocketPort => _webSocketServer?.Port ?? _port;

    /// <summary>
    ///     How long a solve the page asked for waits to start. Longer while the Rhino panel is
    ///     connected: its WebView paints on the UI thread the solve takes.
    /// </summary>
    public int ScheduleSolutionDelayMs
    {
        get
        {
            var server = _webSocketServer;
            return server != null && server.HasClientFrom(BridgeAccess.PanelHost)
                ? AppConfig.ComponentLifecycle.PanelScheduleSolutionDelayMs
                : AppConfig.ComponentLifecycle.ScheduleSolutionDelayMs;
        }
    }

    // -------------------------------------------------------------------------
    // Lifecycle
    // -------------------------------------------------------------------------

    public void Dispose()
    {
        Dispose(true);
        GC.SuppressFinalize(this);
    }

    // -------------------------------------------------------------------------
    // Events
    // -------------------------------------------------------------------------

    public event EventHandler<Dictionary<string, object>> OnValuesReceived;
    public event EventHandler OnCurrentValuesRequested;
    /// <summary>`requestInitialData`, on the UI thread.</summary>
    public event EventHandler<InboundMessage> OnClientConnected;
    public event EventHandler<SchemaSaveRequest> OnSchemaSaveRequested;
    public event EventHandler<UISchema> OnSyncPreviewRequested;
    public event EventHandler<List<SyncChange>> OnSyncChangesApply;

    /// <summary>
    ///     Raised on the socket's dispatch thread, never marshalled to the UI thread (the solver
    ///     holds it). Handlers may only flip the document's abort flag.
    /// </summary>
    public event EventHandler OnCancelSolveRequested;

    /// <summary>
    ///     The selva* commands, raised on the socket's dispatch thread: each starts network work,
    ///     and the handler hops to the UI thread itself where it touches the document.
    /// </summary>
    public event EventHandler<InboundMessage> OnSelvaCommand;

    /// <summary>
    ///     Where the open editor's unsaved draft places each param, on the UI thread. Null once the
    ///     draft matches the saved schema, or when the socket that sent it is gone.
    /// </summary>
    public event EventHandler<Dictionary<Guid, LayoutPlacement.Location>> OnDraftLayout;

    // The socket whose draft the canvas shows: with two editors open, the last to send wins, and
    // only that one leaving clears it.
    private WebSocket _draftClient;

    /// <summary>
    ///     `readLayout` and `applyLayout`, on the UI thread. The handler answers the socket that
    ///     asked through <see cref="LayoutRequest.Reply" />.
    /// </summary>
    public event EventHandler<LayoutRequest> OnLayoutRequested;

    public sealed class LayoutRequest
    {
        public InboundMessage Message { get; init; }
        public Func<object, Task> Reply { get; init; }
    }

    /// <summary>`readAppIcon`, on the UI thread. The handler answers through <see cref="ExportAppRequest.Reply" />.</summary>
    public event EventHandler<ExportAppRequest> OnReadAppIconRequested;

    /// <summary>
    ///     `exportApp`, on the UI thread. The handler answers the socket that asked: the app file
    ///     through <see cref="ExportAppRequest.SendFile" />, or why there is none through
    ///     <see cref="ExportAppRequest.Reply" />.
    /// </summary>
    public event EventHandler<ExportAppRequest> OnExportAppRequested;

    public sealed class ExportAppRequest
    {
        public InboundMessage Message { get; init; }
        public Func<object, Task> Reply { get; init; }

        /// <summary>Sends a header and the file after it as one <see cref="HostFileFrame" />.</summary>
        public Func<object, byte[], Task> SendFile { get; init; }
    }

    /// <summary>`pickGeometry`, on the UI thread. Answered with <see cref="BroadcastPickGeometryResult" />.</summary>
    public event EventHandler<InboundMessage> OnPickGeometryRequested;

    /// <summary>`clearGeometry`, on the UI thread. Answered with <see cref="BroadcastGeometrySummary" />.</summary>
    public event EventHandler<Guid> OnClearGeometryRequested;

    /// <summary>A `clearGeometry` refused because a prompt is open, on the UI thread.</summary>
    public event EventHandler<Guid> OnClearGeometryRefused;

    public event EventHandler<Guid> OnTriggerRequested;

    /// <summary>`closeDefinition` and `editInGrasshopper`, on the UI thread, from a player session only.</summary>
    public event EventHandler<InboundKind> OnPlayerCommand;

    protected virtual void Dispose(bool disposing)
    {
        if (_disposed)
        {
            return;
        }

        if (disposing)
        {
            Stop();
        }

        _disposed = true;
    }

    /// <param name="allowedOrigins">Origins whose pages may open a socket: wherever the web UI is served from.</param>
    public async Task StartAsync(Action<string> logMessage, IReadOnlyCollection<string> allowedOrigins)
    {
        if (_webSocketServer?.IsRunning == true)
        {
            return;
        }

        try
        {
            _webSocketServer = new WebSocketServer(_bridgeSecret, allowedOrigins, _port,
                () => BridgeAccess.AuthenticatedMessage(_role(), DevInstall.HasSelvaApp));
            _webSocketServer.OnClientConnected += HandleClientConnected;
            _webSocketServer.OnClientDisconnected += HandleClientDisconnected;
            _webSocketServer.OnMessageReceived += HandleMessageReceived;

            var startTask = _webSocketServer.StartAsync();
            if (await Task.WhenAny(startTask, Task.Delay(AppConfig.WebSocket.ServerStartupTimeoutMs))
                != startTask)
            {
                throw new TimeoutException(
                    $"WebSocket server startup timed out after {AppConfig.WebSocket.ServerStartupTimeoutMs}ms");
            }

            await startTask; // propagate any startup exceptions
        }
        catch (Exception ex)
        {
            logMessage?.Invoke(ex is TimeoutException
                ? ex.Message
                : $"Could not start WebSocket server: {ex.Message}");
            throw;
        }
    }

    public void Stop()
    {
        if (_webSocketServer == null)
        {
            return;
        }

        try
        {
            // Dispose calls Stop internally — no need to call both.
            _webSocketServer.Dispose();
        }
        catch (Exception ex)
        {
            Logger.Warn($"Error stopping WebSocket: {ex.Message}");
        }
        finally
        {
            _webSocketServer = null;
            ClearDraft();

            lock (_stateLock)
            {
                _lastBroadcastedSolvingState = null;
                _suppressSolvingCyclesRemaining = 0;
            }

            Interlocked.Exchange(ref _initialDataInFlight, 0);
        }
    }

    // -------------------------------------------------------------------------
    // Suppression
    // -------------------------------------------------------------------------

    public void SuppressSolvingCycles(int cycles)
    {
        lock (_stateLock)
        {
            _suppressSolvingCyclesRemaining = Math.Max(0, cycles);
        }

        Logger.Log($"[WebSocketTransport] Suppressing next {cycles} solving cycle(s).");
    }

    // -------------------------------------------------------------------------
    // Broadcast helpers
    // -------------------------------------------------------------------------

    /// <summary>
    ///     Generic envelope: `{ type, sessionId, data: &lt;payload&gt; }`; the UI reads it via
    ///     `msg.data.&lt;field&gt;`. Don't use this for messages whose TS type expects fields at the
    ///     top level (e.g. `availableParams` on `parametersAdded`) — use a flat broadcaster instead.
    /// </summary>
    public Task BroadcastMessage(string messageType, object data)
    {
        return BroadcastAsync(OutboundEnvelopes.Wrapped(_sessionId, messageType, data));
    }

    public Task BroadcastSolveEvent(SolveEvent solveEvent)
    {
        if (DevMode.Enabled)
        {
            // The envelope trace shows only "solveEvent"; which one and for which solve is the story.
            var reason = solveEvent.Payload != null && solveEvent.Payload.TryGetValue("reason", out var r)
                ? $" ({r})"
                : "";
            Logger.Trace(
                $"[session {_sessionId}] solve {solveEvent.SolveId?.Substring(0, Math.Min(8, solveEvent.SolveId.Length))} " +
                $"#{solveEvent.Seq} {solveEvent.Type}{reason}");
        }

        return BroadcastAsync(OutboundEnvelopes.SolveEvent(_sessionId, solveEvent));
    }

    // Flat envelope: availableParams sits at the top level, matching TS WsParametersAddedMessage.
    public Task BroadcastParametersAdded(DiscoveredParameters availableParams)
    {
        return BroadcastAsync(OutboundEnvelopes.ParametersAdded(_sessionId, availableParams));
    }

    public async Task BroadcastOutputsWithFilesAndDisplay(
        Dictionary<string, object> outputs,
        Dictionary<string, object> fileOutputs,
        List<object> displayData,
        bool includeDisplayData = true,
        SolveDiagnostics diagnostics = null)
    {
        var modelUnits = _modelUnits() ?? "Meters";

        // DisplayBatch blobs travel as binary WebSocket frames instead of base64-in-JSON; the SLVA
        // blob already embeds materials/groups/batchId, so no separate envelope is needed.
        // Non-mesh items (curves, points) have no binary form and ride the JSON envelope as
        // `displayItems`, flattened across all batches. They arrive already tessellated, so the
        // client builds lines straight from them alongside the mesh frames.
        var binaryBlobs = new List<byte[]>();
        var displayItems = new List<DisplayItem>();
        if (includeDisplayData && displayData != null)
        {
            foreach (var item in displayData)
            {
                if (item is DisplayBatch batch)
                {
                    if (batch.CompressedData != null)
                    {
                        binaryBlobs.Add(batch.CompressedData);
                    }

                    if (batch.Items != null && batch.Items.Count > 0)
                    {
                        displayItems.AddRange(batch.Items);
                    }
                }
            }
        }

        // The web renders curves only from `Points`. Anything still lacking them came from a Display
        // component too old to tessellate, and would throw in the viewer with no hint of which
        // definition to fix — so name it here, where the log sits next to the canvas.
        //
        // TRANSITIONAL — goes with WebDisplayGoo.BackfillCurvePoints; see the removal note there.
        var untessellated = 0;
        foreach (var item in displayItems)
        {
            if (item?.Kind == "curve" && item.Points == null)
            {
                untessellated++;
            }
        }

        if (untessellated > 0)
        {
            Logger.Warn(
                $"[WebSocketTransport] {untessellated} curve(s) have no tessellated points and " +
                "will fail to render. Upgrade the Display component in this definition " +
                "(Grasshopper → Solution → Upgrade obsolete components) and re-save.");
        }

        // `displayItems` is null when empty so mesh-only solves stay unchanged on the wire.
        // ConfigureAwait(false): this starts on Rhino's UI thread, and resuming there waits behind
        // the viewport redraw and the next scheduled solve.
        await BroadcastAsync(OutboundEnvelopes.Outputs(
            _sessionId, outputs, fileOutputs, binaryBlobs.Count, modelUnits,
            displayItems.Count > 0 ? displayItems : null,
            (diagnostics ?? new SolveDiagnostics()).ToOutcome()), binaryBlobs).ConfigureAwait(false);
    }

    public Task BroadcastCurrentValues(Dictionary<string, object> values)
    {
        return BroadcastAsync(OutboundEnvelopes.CurrentValues(_sessionId, values));
    }

    public Task BroadcastSchemaUpdate(UISchema schema, List<Guid> removedIds = null)
    {
        return BroadcastAsync(OutboundEnvelopes.SchemaUpdated(
            _sessionId, schema, SchemaHash.Compute(schema), removedIds));
    }

    public Task BroadcastLayoutPlaced(UISchema schema, IReadOnlyList<LayoutPlacement.Placed> placements,
        IReadOnlyList<Guid> removedIds, string summary)
    {
        return BroadcastAsync(OutboundEnvelopes.LayoutPlaced(
            _sessionId, schema, SchemaHash.Compute(schema), placements, removedIds, summary));
    }

    public Task BroadcastCanvasSelection(IReadOnlyList<Guid> ids)
    {
        return BroadcastAsync(OutboundEnvelopes.CanvasSelection(_sessionId, ids));
    }

    public Task BroadcastRevealItem(Guid paramId)
    {
        return BroadcastAsync(OutboundEnvelopes.RevealItem(_sessionId, paramId));
    }

    public Task BroadcastInitialData(
        UISchema schema,
        DiscoveredParameters availableParams,
        Dictionary<string, object> currentValues)
    {
        bool? solvingState;
        lock (_stateLock)
        {
            solvingState = _lastBroadcastedSolvingState;
        }

        return BroadcastAsync(OutboundEnvelopes.InitialData(
            _sessionId, schema, SchemaHash.Compute(schema), availableParams, currentValues,
            solvingState ?? false));
    }

    public Task BroadcastSchemaSaved(bool success, string message = null)
    {
        return BroadcastAsync(OutboundEnvelopes.SchemaSaved(_sessionId, success, message));
    }

    // Reply to a save whose baseSchemaHash no longer matches the canonical. Carries the fresh
    // canonical so the UI can replace its read-only mirror and show a conflict banner.
    public Task BroadcastSchemaSaveRejected(UISchema currentSchema, string reason = null)
    {
        return BroadcastAsync(OutboundEnvelopes.SchemaSaveRejected(
            _sessionId, currentSchema, SchemaHash.Compute(currentSchema), reason));
    }

    // Thread-safe; dedupes repeated states and honors cycle-based suppression.
    public Task BroadcastSolvingState(bool isSolving)
    {
        lock (_stateLock)
        {
            if (_suppressSolvingCyclesRemaining > 0)
            {
                if (!isSolving)
                {
                    _suppressSolvingCyclesRemaining--;
                    Logger.Log(
                        $"[WebSocketTransport] Cycle suppressed ({_suppressSolvingCyclesRemaining} remaining).");
                }
                else
                {
                    Logger.Log($"[WebSocketTransport] Skipping solving state (suppressed): {isSolving}.");
                }

                return Task.CompletedTask;
            }

            if (_lastBroadcastedSolvingState == isSolving)
            {
                Logger.Log($"[WebSocketTransport] Skipping duplicate solving state: {isSolving}.");
                return Task.CompletedTask;
            }

            // Update only after deciding to broadcast, not before.
            _lastBroadcastedSolvingState = isSolving;
        }

        return BroadcastAsync(OutboundEnvelopes.SolvingState(_sessionId, isSolving));
    }

    // Suppressed during schema saves. Wire shape lives in OutboundEnvelopes.MetadataUpdated,
    // which returns null when there's nothing to send.
    public Task BroadcastMetadataChanges(DiscoveredParameters changedParams)
    {
        lock (_stateLock)
        {
            if (_suppressSolvingCyclesRemaining > 0)
            {
                return Task.CompletedTask;
            }
        }

        var envelope = OutboundEnvelopes.MetadataUpdated(_sessionId, changedParams);
        return envelope == null ? Task.CompletedTask : BroadcastAsync(envelope);
    }

    public Task BroadcastRuntimeMessage(RuntimeMessageLevel level, string messageText)
    {
        return BroadcastAsync(OutboundEnvelopes.RuntimeMessage(
            _sessionId, LevelName(level), messageText, DateTime.UtcNow));
    }

    private static string LevelName(RuntimeMessageLevel level)
    {
        return level switch
        {
            RuntimeMessageLevel.Error => "error",
            RuntimeMessageLevel.Warning => "warning",
            _ => "info"
        };
    }

    /// <summary>
    ///     Reports a solve that produced no result: refused by a Message component, or aborted.
    /// </summary>
    /// <remarks>
    ///     Deliberately the same <c>outputs</c> envelope with empty outputs and
    ///     <c>binaryBatchCount: 0</c>: the client clears what it was showing, so the previous
    ///     result cannot pass for the answer to the current inputs.
    /// </remarks>
    public Task BroadcastBlockedSolve(SolveDiagnostics diagnostics)
    {
        if (diagnostics == null)
        {
            return Task.CompletedTask;
        }

        var modelUnits = _modelUnits() ?? "Meters";

        return BroadcastAsync(OutboundEnvelopes.Outputs(
            _sessionId,
            new Dictionary<string, object>(),
            new Dictionary<string, object>(),
            binaryBatchCount: 0,
            modelUnits: modelUnits,
            displayItems: null,
            outcome: diagnostics.ToOutcome()));
    }

    public Task BroadcastSyncPreview(SyncDiff syncDiff)
    {
        if (syncDiff == null)
        {
            return Task.CompletedTask;
        }

        return BroadcastAsync(OutboundEnvelopes.SyncPreview(_sessionId, syncDiff));
    }

    public Task BroadcastSyncApplied(bool success, string message = null)
    {
        return BroadcastAsync(OutboundEnvelopes.SyncApplied(_sessionId, success, message));
    }

    public Task BroadcastPickGeometryResult(string requestId, Guid paramId, GeometryPickOutcome outcome)
    {
        return BroadcastAsync(OutboundEnvelopes.PickGeometryResult(_sessionId, requestId, paramId,
            outcome.Kind, outcome.Summary, outcome.Error));
    }

    /// <summary>What `paramId` holds now, null when nothing is picked into it.</summary>
    public Task BroadcastGeometrySummary(Guid paramId, string summary)
    {
        return BroadcastAsync(OutboundEnvelopes.GeometrySummary(_sessionId, paramId, summary));
    }

    public Task BroadcastSelvaAccount(SelvaAccount account)
    {
        return BroadcastAsync(OutboundEnvelopes.SelvaAccount(_sessionId, account));
    }

    public Task BroadcastSelvaTargets(SelvaTargets targets)
    {
        return BroadcastAsync(OutboundEnvelopes.SelvaTargets(_sessionId, targets));
    }

    public Task BroadcastSelvaUploadProgress(string stage)
    {
        return BroadcastAsync(OutboundEnvelopes.SelvaUploadProgress(_sessionId,
            new SelvaUploadProgress { Stage = stage }));
    }

    public Task BroadcastSelvaUploadResult(SelvaUploadResult result)
    {
        return BroadcastAsync(OutboundEnvelopes.SelvaUploadResult(_sessionId, result));
    }

    // -------------------------------------------------------------------------
    // Private helpers
    // -------------------------------------------------------------------------

    private Task BroadcastAsync(object payload, IReadOnlyList<byte[]> binaryFrames = null)
    {
        // Capture once — Stop() can null the field from another thread between check and use.
        var server = _webSocketServer;
        if (server == null || !server.IsRunning)
        {
            return Task.CompletedTask;
        }

        var json = JsonConvert.SerializeObject(payload, WireJson.Settings);
        return server.BroadcastAsync(json, binaryFrames);
    }

    private void HandleClientDisconnected(object sender, WebSocket client)
    {
        if (Interlocked.CompareExchange(ref _draftClient, null, client) == client)
        {
            MarshalToMainThread(() => OnDraftLayout?.Invoke(this, null));
        }
    }

    private void ClearDraft()
    {
        if (Interlocked.Exchange(ref _draftClient, null) != null)
        {
            MarshalToMainThread(() => OnDraftLayout?.Invoke(this, null));
        }
    }

    private void HandleClientConnected(object sender, WebSocket _)
    {
#if DEBUG
        Logger.Log("[WebSocketTransport] WebSocket client authenticated (waiting for requestInitialData).");
#endif
    }

    private void HandleMessageReceived(object sender, ClientFrame frame)
    {
        // Process on a thread-pool thread so we never block the receive loop, but chain
        // messages so they are handled strictly in arrival order.
        lock (_dispatchLock)
        {
            _dispatchChain = _dispatchChain.ContinueWith(
                _ =>
                {
                    if (frame.Data != null)
                    {
                        ProcessHostFileFrame(frame);
                    }
                    else
                    {
                        ProcessInboundMessage(frame);
                    }
                },
                CancellationToken.None,
                TaskContinuationOptions.None,
                TaskScheduler.Default);
        }
    }

    // The only binary frame a page sends is a file to save.
    private void ProcessHostFileFrame(ClientFrame frame)
    {
        try
        {
            // No header means no requestId to answer.
            if (!HostFileFrame.TryDecode(frame.Data, out var headerJson, out var body))
            {
                Logger.Warn("[WebSocketTransport] Dropped a binary frame that isn't a host file frame.");
                return;
            }

            var inbound = _inboundParser.Parse(headerJson, _sessionId);
            var reply = new SocketReply(this, frame.Client);
            switch (BridgeAccess.RouteHostFile(inbound.Kind, frame.Host))
            {
                case InboundRoute.RefusedFromBrowserTab:
                    Logger.Warn("[WebSocketTransport] Refused a binary frame from a browser tab.");
                    _hostFiles.RefuseSave(inbound.RequestId, "Saving through Rhino works only in the Rhino panel.",
                        reply);
                    return;

                case InboundRoute.NotAHostFile:
                    Logger.Warn($"[WebSocketTransport] Dropped a host file frame of kind {inbound.Kind}.");
                    _hostFiles.RefuseSave(inbound.RequestId,
                        inbound.Kind == InboundKind.SessionMismatch
                            ? "This page belongs to another Grasshopper session. Reload it and try again."
                            : "Could not save the file.",
                        reply);
                    return;
            }

            _hostFiles.HandleSave(inbound.RequestId, inbound.FileName, body, reply);
        }
        catch (Exception ex)
        {
            Logger.Warn($"[WebSocketTransport] Host file frame error: {ex.Message}");
        }
    }

    private void ProcessInboundMessage(ClientFrame frame)
    {
        try
        {
            var inbound = _inboundParser.Parse(frame.Text, _sessionId);
            if (DevMode.Enabled)
            {
                var values = inbound.Values == null ? "" : $" [{string.Join(", ", inbound.Values.Keys)}]";
                Logger.Trace(
                    $"[session {_sessionId}] in  {inbound.MessageType} from {frame.Host ?? "browser"}, " +
                    $"{frame.Text?.Length ?? 0} chars{values}");
            }

            // Hiding the builder on the page isn't enough: the socket itself must not write.
            var role = _role();
            switch (BridgeAccess.Route(inbound.Kind, role, frame.Host))
            {
                case InboundRoute.RefusedForRole:
                    Logger.Warn($"[WebSocketTransport] Refused '{inbound.MessageType}' in a {BridgeAccess.RoleName(role)} session.");
                    return;

                case InboundRoute.RefusedFromBrowserTab:
                    Logger.Warn($"[WebSocketTransport] Refused '{inbound.MessageType}' from a browser tab.");
                    return;
            }

            switch (inbound.Kind)
            {
                case InboundKind.ValueUpdate:
                    QueueValues(inbound.Values);
                    break;

                case InboundKind.RequestCurrentValues:
                    MarshalToMainThread(() => OnCurrentValuesRequested?.Invoke(this, EventArgs.Empty));
                    break;

                case InboundKind.RequestInitialData:
                    // Guard against concurrent invocations — if the flag is already 1, bail out.
                    if (Interlocked.CompareExchange(ref _initialDataInFlight, 1, 0) != 0)
                    {
                        return;
                    }

                    MarshalToMainThread(() =>
                    {
                        try
                        {
                            OnClientConnected?.Invoke(this, inbound);
                        }
                        finally
                        {
                            Interlocked.Exchange(ref _initialDataInFlight, 0);
                        }
                    });
                    break;

                case InboundKind.SaveSchema:
                    {
                        var request = new SchemaSaveRequest
                        {
                            Schema = inbound.Schema,
                            BaseSchemaHash = inbound.BaseSchemaHash
                        };
                        MarshalToMainThread(() => OnSchemaSaveRequested?.Invoke(this, request));
                        break;
                    }

                case InboundKind.RequestSyncPreview:
                    MarshalToMainThread(() => OnSyncPreviewRequested?.Invoke(this, inbound.Schema));
                    break;

                case InboundKind.ApplySyncChanges:
                    MarshalToMainThread(() => OnSyncChangesApply?.Invoke(this, inbound.Changes));
                    break;

                case InboundKind.CancelSolve:
                    // Deliberately NOT marshalled: the solver occupies the UI thread, so a
                    // marshalled cancel would queue behind the very solve it is meant to stop.
                    // The handler only flips the document's abort flag, which is safe here.
                    OnCancelSolveRequested?.Invoke(this, EventArgs.Empty);

                    // An update sent just before the cancel may still be waiting for the UI thread, or
                    // be applying there, with no solve scheduled yet for the cancel to catch. Cancel
                    // again once it has been applied.
                    lock (_uiLock)
                    {
                        if (_queuedValues != null || _applyingValues)
                        {
                            _queuedValues = null;
                            Enqueue(() => OnCancelSolveRequested?.Invoke(this, EventArgs.Empty));
                        }
                    }

                    break;

                case InboundKind.SelvaGetAccount:
                case InboundKind.SelvaConnect:
                case InboundKind.SelvaSignIn:
                case InboundKind.SelvaUseApiKey:
                case InboundKind.SelvaSignOut:
                case InboundKind.SelvaListTargets:
                case InboundKind.SelvaUpload:
                case InboundKind.SelvaCancel:
                    OnSelvaCommand?.Invoke(this, inbound);
                    break;

                case InboundKind.HostPickFile:
                    _hostFiles.HandlePick(inbound.RequestId, inbound.Accept, new SocketReply(this, frame.Client));
                    break;

                case InboundKind.HostSaveFile:
                    Logger.Warn("[WebSocketTransport] Dropped a hostSaveFile sent as text; it travels as a binary frame.");
                    break;

                case InboundKind.PickGeometry:
                    // Taken here, not on the UI thread: on Mac, Rhino runs no queued UI-thread work
                    // while a prompt is open, so a second pick would wait and open its own prompt
                    // once the first one closes.
                    if (!ModalGate.Shared.TryEnter())
                    {
                        _ = BroadcastPickGeometryResult(inbound.RequestId, inbound.ParamId,
                            GeometryPickOutcome.Failed(PromptOpenMessage));
                        break;
                    }

                    MarshalToMainThread(() =>
                    {
                        try
                        {
                            OnPickGeometryRequested?.Invoke(this, inbound);
                        }
                        finally
                        {
                            ModalGate.Shared.Exit();
                        }
                    });
                    break;

                case InboundKind.ClearGeometry:
                    // Gated like a pick: on Windows, Rhino runs queued UI-thread work inside an
                    // open prompt, and the clear would land in the middle of a pick.
                    if (!ModalGate.Shared.TryEnter())
                    {
                        _ = BroadcastRuntimeMessage(RuntimeMessageLevel.Warning, PromptOpenMessage);
                        MarshalToMainThread(() => OnClearGeometryRefused?.Invoke(this, inbound.ParamId));
                        break;
                    }

                    MarshalToMainThread(() =>
                    {
                        try
                        {
                            OnClearGeometryRequested?.Invoke(this, inbound.ParamId);
                        }
                        finally
                        {
                            ModalGate.Shared.Exit();
                        }
                    });
                    break;

                case InboundKind.Trigger:
                    MarshalToMainThread(() => OnTriggerRequested?.Invoke(this, inbound.ParamId));
                    break;

                case InboundKind.CloseDefinition:
                case InboundKind.EditInGrasshopper:
                    MarshalToMainThread(() => OnPlayerCommand?.Invoke(this, inbound.Kind));
                    break;

                case InboundKind.DraftLayout:
                    Volatile.Write(ref _draftClient, inbound.DraftLocations != null ? frame.Client : null);
                    MarshalToMainThread(() => OnDraftLayout?.Invoke(this, inbound.DraftLocations));
                    break;

                case InboundKind.ReadLayout:
                case InboundKind.ApplyLayout:
                    {
                        var request = new LayoutRequest
                        {
                            Message = inbound,
                            Reply = new SocketReply(this, frame.Client).SendAsync
                        };
                        MarshalToMainThread(() => OnLayoutRequested?.Invoke(this, request));
                        break;
                    }

                case InboundKind.ExportApp:
                    {
                        var reply = new SocketReply(this, frame.Client);
                        var request = new ExportAppRequest
                        {
                            Message = inbound,
                            Reply = reply.SendAsync,
                            SendFile = reply.SendFileAsync
                        };
                        MarshalToMainThread(() => OnExportAppRequested?.Invoke(this, request));
                        break;
                    }

                case InboundKind.ReadAppIcon:
                    {
                        var request = new ExportAppRequest
                        {
                            Message = inbound,
                            Reply = new SocketReply(this, frame.Client).SendAsync
                        };
                        MarshalToMainThread(() => OnReadAppIconRequested?.Invoke(this, request));
                        break;
                    }

                case InboundKind.SessionMismatch:
                    Logger.Warn($"[WebSocketTransport] Session ID mismatch for '{inbound.MessageType}'.");
                    break;

                case InboundKind.MissingField:
                    Logger.Warn($"[WebSocketTransport] '{inbound.MessageType}' missing a required field.");
                    break;

                case InboundKind.Unknown:
                    Logger.Warn($"[WebSocketTransport] Unknown message type: '{inbound.MessageType}'.");
                    break;

                case InboundKind.Malformed:
                    Logger.Warn("[WebSocketTransport] Received a malformed message (bad JSON or no type).");
                    break;

                default:
                    Logger.Warn($"[WebSocketTransport] Nothing handles {inbound.Kind}.");
                    break;
            }
        }
        catch (Exception ex)
        {
            Logger.Warn($"[WebSocketTransport] Message error: {ex.Message}");
        }
    }

    /// <summary>Sends to the socket the request came from, through whichever server is running at reply time.</summary>
    private sealed class SocketReply : IHostFileReply
    {
        private readonly WebSocket _client;
        private readonly WebSocketTransport _transport;

        public SocketReply(WebSocketTransport transport, WebSocket client)
        {
            _transport = transport;
            _client = client;
        }

        public Task SendAsync(object envelope)
        {
            var server = _transport._webSocketServer;
            return server == null
                ? Task.CompletedTask
                : server.SendAsync(_client, JsonConvert.SerializeObject(envelope, WireJson.Settings));
        }

        public Task SendFileAsync(object header, byte[] body)
        {
            var server = _transport._webSocketServer;
            return server == null
                ? Task.CompletedTask
                : server.SendBinaryAsync(_client,
                    HostFileFrame.Encode(JsonConvert.SerializeObject(header, WireJson.Settings), body));
        }
    }

    private void QueueValues(Dictionary<string, object> values)
    {
        lock (_uiLock)
        {
            if (_queuedValues != null)
            {
                foreach (var kvp in values)
                {
                    _queuedValues[kvp.Key] = kvp.Value;
                }

                return;
            }

            var queued = new Dictionary<string, object>(values);
            _queuedValues = queued;
            Enqueue(() =>
            {
                lock (_uiLock)
                {
                    if (_queuedValues == queued)
                    {
                        _queuedValues = null;
                    }

                    _applyingValues = true;
                }

                try
                {
                    OnValuesReceived?.Invoke(this, queued);
                }
                finally
                {
                    lock (_uiLock)
                    {
                        _applyingValues = false;
                    }
                }
            });
        }
    }

    private void MarshalToMainThread(Action callback)
    {
        lock (_uiLock)
        {
            // Anything queued behind a value update ends the merge: later values must not jump it.
            _queuedValues = null;
            Enqueue(callback);
        }
    }

    // Caller holds _uiLock.
    private void Enqueue(Action callback)
    {
        _uiChain = _uiChain.ContinueWith(
            _ => InvokeOnUiThread(callback),
            CancellationToken.None,
            TaskContinuationOptions.None,
            TaskScheduler.Default);
    }

    private void InvokeOnUiThread(Action callback)
    {
        try
        {
            _invokeOnUiThread(callback);
        }
        catch (Exception ex)
        {
            // Last-resort fallback: run inline if marshalling failed.
            Logger.Warn($"[WebSocketTransport] InvokeOnUiThread failed, running inline: {ex.Message}");
            callback?.Invoke();
        }
    }
}
