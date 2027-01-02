using System;
using System.Collections.Generic;
using System.Linq;
using System.Threading.Tasks;
using Grasshopper.Kernel;
using Grasshopper.Kernel.Undo;
using Rhino;
using Newtonsoft.Json.Linq;
using Rhino.DocObjects;
using Selva.Schema.Constants;
using Selva.Schema.Models;
using Selva.GH.Config;
using Selva.GH.Features.SolveRuntime.Services;
using Selva.GH.Features.UIBuilder.Helpers;
using Selva.GH.Features.UIBuilder.Goos;
using Selva.GH.Features.UIBuilder.Services.Communication;
using Selva.GH.Features.UIBuilder.Services.Schema;
using Selva.GH.Utilities.Guards;
using Selva.GH.Utilities.Helpers;

namespace Selva.GH.Features.UIBuilder.Services;

/// <summary>
///     Routes WebSocket events between the web UI and the Grasshopper component: value updates,
///     schema save/sync, and output broadcasting.
/// </summary>
public class BridgeOrchestrator : IDisposable
{
    private const int InitialOutputBroadcastDelayMs = AppConfig.UIBuilder.InitialOutputBroadcastDelayMs;

    private readonly WebSocketTransport _webSocketTransport;
    private readonly DocumentEventManager _eventManager;
    private readonly Version _pluginVersion;
    private readonly SchemaSynchronizer _schemaSynchronizer;
    private readonly string _sessionId;
    private readonly ComponentStateManager _stateManager;
    private readonly ValueApplicator _valueApplicator;
    private readonly ValueCollector _valueCollector;
    private readonly GeometryPicks _geometryPicks;
    private readonly TriggerPresses _triggerPresses;
    private readonly BridgePerf _perf;
    private readonly HashSet<Guid> _staleTrackedPicks = new HashSet<Guid>();

    private GH_Component _component;
    private bool _disposed;
    private Func<UISchema> _getSchema;
    private Action<UISchema> _setSchema;
    private RhinoDoc _trackedRhinoDoc;

    public BridgeOrchestrator(
        WebSocketTransport webSocketTransport,
        SchemaSynchronizer schemaSynchronizer,
        ValueApplicator valueApplicator,
        ValueCollector valueCollector,
        ComponentStateManager stateManager,
        DocumentEventManager eventManager,
        GeometryPicks geometryPicks,
        TriggerPresses triggerPresses,
        BridgePerf perf,
        Version pluginVersion,
        string sessionId)
    {
        _geometryPicks = geometryPicks ?? throw new ArgumentNullException(nameof(geometryPicks));
        _triggerPresses = triggerPresses ?? throw new ArgumentNullException(nameof(triggerPresses));
        _perf = perf ?? throw new ArgumentNullException(nameof(perf));
        _webSocketTransport = webSocketTransport ?? throw new ArgumentNullException(nameof(webSocketTransport));
        _schemaSynchronizer = schemaSynchronizer ?? throw new ArgumentNullException(nameof(schemaSynchronizer));
        _valueApplicator = valueApplicator ?? throw new ArgumentNullException(nameof(valueApplicator));
        _valueCollector = valueCollector ?? throw new ArgumentNullException(nameof(valueCollector));
        _stateManager = stateManager ?? throw new ArgumentNullException(nameof(stateManager));
        _eventManager = eventManager ?? throw new ArgumentNullException(nameof(eventManager));
        _pluginVersion = pluginVersion ?? throw new ArgumentNullException(nameof(pluginVersion));
        _sessionId = sessionId ?? throw new ArgumentNullException(nameof(sessionId));
    }

    public void Dispose()
    {
        if (_disposed)
        {
            return;
        }

        _disposed = true;

        _webSocketTransport.OnValuesReceived -= HandleWebSocketValueUpdate;
        _webSocketTransport.OnCurrentValuesRequested -= HandleCurrentValuesRequest;
        _webSocketTransport.OnClientConnected -= HandleClientConnected;
        _webSocketTransport.OnSchemaSaveRequested -= HandleSchemaSave;
        _webSocketTransport.OnLayoutRequested -= HandleLayoutRequest;
        _webSocketTransport.OnSyncPreviewRequested -= HandleSyncPreviewRequest;
        _webSocketTransport.OnSyncChangesApply -= HandleApplySyncChanges;
        _webSocketTransport.OnCancelSolveRequested -= HandleCancelSolve;
        _webSocketTransport.OnPickGeometryRequested -= HandlePickGeometry;
        _webSocketTransport.OnClearGeometryRequested -= HandleClearGeometry;
        _webSocketTransport.OnClearGeometryRefused -= BroadcastGeometrySummary;
        _webSocketTransport.OnTriggerRequested -= HandleTrigger;

        RhinoDoc.ReplaceRhinoObject -= HandleRhinoObjectReplaced;
        RhinoDoc.DeleteRhinoObject -= HandleRhinoObjectDeleted;
        RhinoApp.Idle -= RefreshTrackedPicks;
    }

    // -------------------------------------------------------------------------
    // Lifecycle
    // -------------------------------------------------------------------------

    public bool IsInitialized => _component != null;

    public void Initialize(
        GH_Component component,
        Func<UISchema> getSchema,
        Action<UISchema> setSchema)
    {
        _component = component ?? throw new ArgumentNullException(nameof(component));
        _getSchema = getSchema ?? throw new ArgumentNullException(nameof(getSchema));
        _setSchema = setSchema ?? throw new ArgumentNullException(nameof(setSchema));

        _webSocketTransport.OnValuesReceived += HandleWebSocketValueUpdate;
        _webSocketTransport.OnCurrentValuesRequested += HandleCurrentValuesRequest;
        _webSocketTransport.OnClientConnected += HandleClientConnected;
        _webSocketTransport.OnSchemaSaveRequested += HandleSchemaSave;
        _webSocketTransport.OnLayoutRequested += HandleLayoutRequest;
        _webSocketTransport.OnSyncPreviewRequested += HandleSyncPreviewRequest;
        _webSocketTransport.OnSyncChangesApply += HandleApplySyncChanges;
        _webSocketTransport.OnCancelSolveRequested += HandleCancelSolve;
        _webSocketTransport.OnPickGeometryRequested += HandlePickGeometry;
        _webSocketTransport.OnClearGeometryRequested += HandleClearGeometry;
        _webSocketTransport.OnClearGeometryRefused += BroadcastGeometrySummary;
        _webSocketTransport.OnTriggerRequested += HandleTrigger;

        RhinoDoc.ReplaceRhinoObject += HandleRhinoObjectReplaced;
        RhinoDoc.DeleteRhinoObject += HandleRhinoObjectDeleted;
    }

    // -------------------------------------------------------------------------
    // WebSocket event handlers
    // -------------------------------------------------------------------------

    // Runs on the socket's dispatch thread on purpose; see DocumentSolveRuntime.RequestAbort.
    private void HandleCancelSolve(object sender, EventArgs e)
    {
        try
        {
            var runtime = SolveRuntimes.For(_eventManager.CurrentDocument);
            if (runtime == null)
            {
                return;
            }

            // Grasshopper clears the abort flag when the scheduled solve starts, so an abort now would
            // be lost. Re-checked after arming: if the solve started in between, abort it directly.
            if (_stateManager.IsStartPending)
            {
                runtime.AbortAtNextStart();
                if (_stateManager.IsStartPending)
                {
                    return;
                }
            }

            runtime.RequestAbort();
        }
        catch (Exception ex)
        {
            Logger.Warn($"[BridgeOrchestrator] Cancel solve failed: {ex.Message}");
        }
    }

    private void HandlePickGeometry(object sender, InboundMessage request)
    {
        GeometryPickOutcome outcome;
        try
        {
            outcome = PickGeometry(request.ParamId);
        }
        catch (Exception ex)
        {
            Logger.Error($"[BridgeOrchestrator] Geometry pick failed: {ex.Message}", ex);
            outcome = GeometryPickOutcome.Failed($"Could not pick: {ex.Message}");
        }

        _ = _webSocketTransport.BroadcastPickGeometryResult(request.RequestId, request.ParamId, outcome);
    }

    private GeometryPickOutcome PickGeometry(Guid paramId)
    {
        // The param's prompt runs a modal pick on the UI thread the solver needs.
        if (_stateManager.IsBusy)
        {
            return GeometryPickOutcome.Failed("Grasshopper is still solving. Pick again when it has finished.");
        }

        if (!IsSchemaInput(paramId, input => GeometryParamTypes.Contains(input.ParamType)))
        {
            return GeometryPickOutcome.Failed("That input doesn't take geometry.");
        }

        var outcome = _geometryPicks.Pick(_component.OnPingDocument(), paramId,
            _webSocketTransport.ScheduleSolutionDelayMs);
        if (outcome.Kind == PromptOutcome.Picked)
        {
            _stateManager.MarkSolveScheduled();
        }

        return outcome;
    }

    private void HandleClearGeometry(object sender, Guid paramId)
    {
        try
        {
            if (_stateManager.IsBusy)
            {
                _ = _webSocketTransport.BroadcastRuntimeMessage(RuntimeMessageLevel.Warning,
                    "Grasshopper is still solving. Clear the input again when it has finished.");
                return;
            }

            if (_geometryPicks.Clear(_component.OnPingDocument(), paramId,
                    _webSocketTransport.ScheduleSolutionDelayMs))
            {
                _stateManager.MarkSolveScheduled();
            }
        }
        catch (Exception ex)
        {
            Logger.Error($"[BridgeOrchestrator] Clearing a geometry input failed: {ex.Message}", ex);
        }
        finally
        {
            BroadcastGeometrySummary(this, paramId);
        }
    }

    private void BroadcastGeometrySummary(object sender, Guid paramId)
    {
        _ = _webSocketTransport.BroadcastGeometrySummary(paramId, _geometryPicks.SummaryOf(paramId));
    }

    // -------------------------------------------------------------------------
    // Tracked picks
    // -------------------------------------------------------------------------

    private void HandleRhinoObjectReplaced(object sender, RhinoReplaceObjectEventArgs e) =>
        MarkTrackedPicksStale(e.Document, e.ObjectId);

    private void HandleRhinoObjectDeleted(object sender, RhinoObjectEventArgs e) =>
        MarkTrackedPicksStale(e.TheObject?.Document, e.ObjectId);

    // One edit raises several events (a replace is also a delete and an add), and a solve can't
    // start inside a document event, so the refresh waits for Rhino to go idle.
    private void MarkTrackedPicksStale(RhinoDoc rhinoDoc, Guid objectId)
    {
        if (_getSchema?.Invoke()?.LocalOptions?.TrackPickedObjects != true)
        {
            return;
        }

        var stale = _geometryPicks.ParamsReferencing(_component?.OnPingDocument(), objectId);
        if (stale.Count == 0)
        {
            return;
        }

        _trackedRhinoDoc = rhinoDoc;
        if (_staleTrackedPicks.Count == 0)
        {
            RhinoApp.Idle += RefreshTrackedPicks;
        }

        _staleTrackedPicks.UnionWith(stale);
    }

    private void RefreshTrackedPicks(object sender, EventArgs e)
    {
        // Idle keeps firing; a solve in flight still holds the param's last data, so wait it out.
        if (_stateManager.IsBusy)
        {
            return;
        }

        RhinoApp.Idle -= RefreshTrackedPicks;
        var stale = _staleTrackedPicks.ToList();
        _staleTrackedPicks.Clear();

        foreach (var paramId in stale)
        {
            try
            {
                if (_geometryPicks.Refresh(_component.OnPingDocument(), paramId, _trackedRhinoDoc,
                        _webSocketTransport.ScheduleSolutionDelayMs))
                {
                    _stateManager.MarkSolveScheduled();
                }
            }
            catch (Exception ex)
            {
                Logger.Error($"[BridgeOrchestrator] Refreshing a tracked pick failed: {ex.Message}", ex);
            }

            BroadcastGeometrySummary(this, paramId);
        }
    }

    private void HandleTrigger(object sender, Guid paramId)
    {
        try
        {
            if (_stateManager.IsBusy)
            {
                _ = _webSocketTransport.BroadcastRuntimeMessage(RuntimeMessageLevel.Warning,
                    "Grasshopper is still solving. Press the button again when it has finished.");
                return;
            }

            if (!TriggerButtons.IsButton(_getSchema(), paramId) ||
                !_triggerPresses.Press(_component.OnPingDocument(), paramId,
                    _webSocketTransport.ScheduleSolutionDelayMs))
            {
                _ = _webSocketTransport.BroadcastRuntimeMessage(RuntimeMessageLevel.Error,
                    "That button's input is no longer in the definition.");
                return;
            }

            _stateManager.MarkSolveScheduled();
        }
        catch (Exception ex)
        {
            Logger.Error($"[BridgeOrchestrator] Button press failed: {ex.Message}", ex);
            _ = _webSocketTransport.BroadcastRuntimeMessage(RuntimeMessageLevel.Error,
                $"Button press failed: {ex.Message}");
        }
    }

    private bool IsSchemaInput(Guid paramId, Func<SchemaInput, bool> predicate)
    {
        return _getSchema()?.Inputs?.Any(input => input.Id == paramId && predicate(input)) == true;
    }

    private void HandleWebSocketValueUpdate(object sender, Dictionary<string, object> values)
    {
        _perf.ValuesArrived();
        try
        {
            // A solve is running or scheduled-but-not-started: coalesce (latest wins) instead of
            // dropping. Dropping lost the final slider value when an update landed in the ~1 RTT
            // window before the client's solving mirror caught up. Drained in DrainPendingValues
            // on a fresh UI tick once the in-flight solve ends.
            if (_stateManager.IsBusy)
            {
                _stateManager.MergePendingValues(values);
                _perf.ValuesCoalesced();
                return;
            }

            // Not busy but values are still buffered: the solve they waited for never ended (its
            // schedule went stale). Apply them beneath this update so the older value of a shared
            // key can't land after the newer one.
            var stalePending = _stateManager.TakePendingValues();
            if (stalePending != null)
            {
                foreach (var kvp in values)
                {
                    stalePending[kvp.Key] = kvp.Value;
                }

                values = stalePending;
            }

            ApplyValuesAndSchedule(values);
        }
        catch (Exception ex)
        {
            Logger.Error($"[BridgeOrchestrator] Error handling value update: {ex.Message}", ex);
            _ = _webSocketTransport.BroadcastRuntimeMessage(RuntimeMessageLevel.Error, $"Error handling value update: {ex.Message}");
        }
    }

    /// <summary>
    ///     Apply a set of values to the live document and schedule a solve. Marks the solve as scheduled
    ///     (synchronously, before ScheduleSolution's delay elapses) so a value update arriving in
    ///     the schedule→start gap coalesces instead of scheduling a competing solve. Re-reads the current
    ///     schema each call — it may have changed via a save mid-drag.
    /// </summary>
    private void ApplyValuesAndSchedule(Dictionary<string, object> values)
    {
        var document = _component.OnPingDocument();
        var schema = _getSchema();

        if (!DocumentGuards.DocumentAndSchemaValid(document, schema, out _))
        {
            Logger.Warn("[BridgeOrchestrator] Document or schema invalid, skipping value update.");
            _ = _webSocketTransport.BroadcastRuntimeMessage(RuntimeMessageLevel.Error, "Document or schema invalid.");
            return;
        }

        // Not a runtime message on the bridge: value solves don't recompute it, so the message would
        // never clear, and SolveDiagnosticsCollector would report it (an error withholds the result)
        // on every later solve.
        var updateCount = _valueApplicator.ApplyValuesAndSchedule(document, schema, values, (level, msg) =>
        {
            if (level == GH_RuntimeMessageLevel.Error || level == GH_RuntimeMessageLevel.Warning)
            {
                Logger.Warn($"[BridgeOrchestrator] {msg}");
                _ = _webSocketTransport.BroadcastRuntimeMessage(
                    level == GH_RuntimeMessageLevel.Error ? RuntimeMessageLevel.Error : RuntimeMessageLevel.Warning, msg);
            }
        }, _webSocketTransport.ScheduleSolutionDelayMs);

        // A non-zero count means a solution was scheduled (ApplyValuesAndSchedule schedules iff at
        // least one parameter expired). Close the schedule→start window before it opens.
        if (updateCount > 0)
        {
            _stateManager.MarkSolveScheduled();
        }
    }

    /// <summary>
    ///     Apply any values that coalesced while a solve was in flight. Called on a fresh UI tick after
    ///     SolutionEnd — never inline in the end handler, which is reentrant (it broadcasts outputs,
    ///     merges bake outputs, etc.). The buffer is taken-and-cleared first so a value changed during
    ///     the drain solve is captured for the next cycle, not lost.
    /// </summary>
    public void DrainPendingValues()
    {
        if (_disposed)
        {
            return;
        }

        var pending = _stateManager.TakePendingValues();
        if (pending == null || pending.Count == 0)
        {
            return;
        }

        try
        {
            ApplyValuesAndSchedule(pending);
        }
        catch (Exception ex)
        {
            Logger.Error($"[BridgeOrchestrator] Error draining pending values: {ex.Message}", ex);
        }
    }

    private void HandleClientConnected(object sender, InboundMessage request)
    {
        try
        {
            var document = _component.OnPingDocument();
            if (!DocumentGuards.IsValid(document, out _))
            {
                return;
            }

            var contextBake = FindWiredContextBake();
            var schema = ReadSchemaFromContextBake(contextBake);

            if (schema == null)
            {
                if (contextBake == null)
                {
                    _ = _webSocketTransport.BroadcastRuntimeMessage(RuntimeMessageLevel.Error,
                        "Wire the UI Bridge's Schema output into a Context Bake whose input is named " +
                        "\"Schema\", then reconnect.");
                    _component.AddRuntimeMessage(GH_RuntimeMessageLevel.Warning,
                        "Schema output isn't wired into a Context Bake whose input is named \"Schema\".");
                    return;
                }

                // The Context Bake only holds a schema while a solve's volatile data is alive.
                // After a cleared or expired solve it is empty even though the component still
                // holds the real schema — fall back to that before inventing a blank one, or the
                // editor opens on an empty canvas over a definition that still exists.
                schema = _getSchema() ?? CreateDefaultSchema(document);
            }

            var validatedSchema = _schemaSynchronizer.ValidateSchema(schema, document);
#if DEBUG
            Logger.Log($"[UIBuilder] ClientConnected — schema={validatedSchema.Name}, " +
                       $"inputs={validatedSchema.Inputs?.Count}, outputs={validatedSchema.Outputs?.Count}");
#endif

            var currentParams = GetCurrentAvailableParameters(document);
            var currentValues = _valueCollector.CollectInputValues(
                document, validatedSchema, _component.AddRuntimeMessage);
            _valueApplicator.MarkApplied(currentValues);

            _ = _webSocketTransport.BroadcastInitialData(validatedSchema, currentParams, currentValues);

            // The selection goes out only when it changes, and this editor missed the last change.
            _ = _webSocketTransport.BroadcastCanvasSelection(
                CanvasPlacement.Resolve(validatedSchema, document.SelectedObjects()));

            // Also broadcast when the schema declares no outputs but the 3D viewer is on: the
            // meshes come from ContextBakes, not from declared outputs, so gating on Outputs
            // alone leaves a display-only definition with an empty viewer.
            if (!request.SchemaOnly &&
                (validatedSchema.Outputs?.Count > 0 || LocalViewer.IsOn(validatedSchema)))
            {
                ScheduleOutputBroadcast(validatedSchema);
            }
        }
        catch (Exception ex)
        {
            Logger.Error($"[BridgeOrchestrator] Error sending initial data: {ex.Message}", ex);
            _component.AddRuntimeMessage(GH_RuntimeMessageLevel.Error, $"Error sending initial data: {ex.Message}");
        }
    }

    // The form by param nickname, for scripts and agents outside Rhino; the page itself writes
    // through saveSchema. Apply commits like a save, so open pages get the new schema.
    private void HandleLayoutRequest(object sender, WebSocketTransport.LayoutRequest request)
    {
        string json;
        try
        {
            var document = _component.OnPingDocument();
            json = request.Message.Kind == InboundKind.ApplyLayout
                ? SchemaLayout.Apply(document, request.Message.LayoutSpec)
                : SchemaLayout.Read(document);
        }
        catch (Exception ex)
        {
            Logger.Error($"[BridgeOrchestrator] {request.Message.MessageType} failed: {ex.Message}");
            json = new JObject { ["ok"] = false, ["errors"] = new JArray(ex.Message) }.ToString();
        }

        _ = request.Reply(OutboundEnvelopes.LayoutResult(_sessionId, request.Message.RequestId, JToken.Parse(json)));
    }

    private void HandleSchemaSave(object sender, SchemaSaveRequest request)
    {
        try
        {
            var schema = request?.Schema;
            if (schema == null)
            {
                _ = _webSocketTransport.BroadcastSchemaSaved(false, "No schema in save request.");
                return;
            }

            var document = _component.OnPingDocument();
            if (document == null)
            {
                _ = _webSocketTransport.BroadcastSchemaSaved(false, "No document available.");
                return;
            }

            if (FindWiredContextBake() == null)
            {
                _ = _webSocketTransport.BroadcastSchemaSaved(false,
                    "Can't save: wire the UI Bridge's Schema output into a Context Bake first.");
                _component.AddRuntimeMessage(GH_RuntimeMessageLevel.Error,
                    "Schema save rejected: Schema output isn't wired into a Context Bake.");
                return;
            }

            // The UI sends the hash of the canonical it forked from. A mismatch means its draft
            // is stale; reply with the fresh canonical instead of overwriting GH-side changes.
            var currentSchema = _getSchema();
            var verdict = SchemaSaveGuard.Evaluate(currentSchema, schema, request.BaseSchemaHash);
            if (verdict != SchemaSaveVerdict.Accept)
            {
                _ = _webSocketTransport.BroadcastSchemaSaveRejected(currentSchema);
                _component.AddRuntimeMessage(GH_RuntimeMessageLevel.Warning, verdict switch
                {
                    SchemaSaveVerdict.RejectEmptyOverwrite =>
                        "Schema save rejected: the editor sent an empty schema while this component " +
                        "still holds one. Re-solve the definition so the editor loads it, then retry.",
                    SchemaSaveVerdict.RejectMissingBase =>
                        "Schema save rejected: the editor sent no base revision, so it cannot be " +
                        "checked against the stored schema. Reload the editor and retry.",
                    _ => "Schema save rejected: definition changed in Grasshopper since you started editing."
                });
                return;
            }

            schema.ProjectFileName = document.Properties.ProjectFileName;
            schema.DocumentId = document.DocumentID;
            schema.PluginVersion = _pluginVersion.ToString();

            SanitizeSchema(schema);

            // The fresh canonical (new hash) goes out before the ack so the UI re-bases its draft
            // and clears isDirty.
            CommitAuthoredSchema(schema, document, "Update Schema");
            _ = _webSocketTransport.BroadcastSchemaSaved(true);
            _component.AddRuntimeMessage(GH_RuntimeMessageLevel.Remark, "Schema saved.");
        }
        catch (Exception ex)
        {
            _webSocketTransport.SuppressSolvingCycles(0); // clear suppression, or the next solve stays hidden
            _ = _webSocketTransport.BroadcastSchemaSaved(false, ex.Message);
            _component.AddRuntimeMessage(GH_RuntimeMessageLevel.Error, $"Error saving schema: {ex.Message}");
        }
    }

    /// <summary>
    ///     Makes <paramref name="schema" /> the canonical one, as the author's intent: an editor
    ///     save, a scripted layout, a placement from the canvas. Every such change needs all of
    ///     this, or an open editor never hears of it and its next save is rejected against a hash
    ///     it never saw. <paramref name="broadcast" /> replaces the plain schemaUpdated when the
    ///     change has more to say.
    /// </summary>
    public UISchema CommitAuthoredSchema(UISchema schema, GH_Document document, string undoName,
        Action<UISchema> broadcast = null)
    {
        // Before validating: the author's layout is the intent, so a widget missing from it
        // stays missing rather than being restored from a tombstone.
        _schemaSynchronizer.AcceptLayoutAsAuthoritative(schema);
        var validatedSchema = _schemaSynchronizer.ValidateSchema(schema, document);
#if DEBUG
        Logger.Log($"[UIBuilder] Commit '{undoName}' — inputs={validatedSchema.Inputs?.Count}, " +
                   $"outputs={validatedSchema.Outputs?.Count}, layout={validatedSchema.Layout?.GetType().Name}");
#endif

        _component.Attributes?.DocObject?.RecordUndoEvent(undoName);
        _setSchema(validatedSchema);
        SchemaSynchronizer.ApplyParameterAccessFromSchema(validatedSchema, document);
        // Again after validating: a dropdown shown as a checklist just became a list input.
        SchemaSynchronizer.SyncInputLimits(validatedSchema, document);
        _schemaSynchronizer.ClearMetadataCache();
        document.Modified();

        // Suppress the re-solve the expire below triggers, or the page sees a spurious
        // solving-state flash.
        _webSocketTransport.SuppressSolvingCycles(1);
        if (broadcast != null)
        {
            broadcast(validatedSchema);
        }
        else
        {
            _ = _webSocketTransport.BroadcastSchemaUpdate(validatedSchema);
        }

        GHDocumentMutator.ScheduleComponentExpire(document, _component, _webSocketTransport.ScheduleSolutionDelayMs);
        return validatedSchema;
    }

    /// <summary>
    ///     Undo restores an archived schema through the component's Read, past
    ///     <see cref="CommitAuthoredSchema" />. The canvas params' access, the metadata cache and
    ///     the tombstones still reflect the undone commit until this brings them back in line.
    /// </summary>
    public void AdoptRestoredSchema(UISchema schema, GH_Document document)
    {
        _schemaSynchronizer.AcceptLayoutAsAuthoritative(schema);
        SchemaSynchronizer.ApplyParameterAccessFromSchema(schema, document);
        _schemaSynchronizer.ClearMetadataCache();
        _ = _webSocketTransport.BroadcastSchemaUpdate(schema);
    }

    private void HandleCurrentValuesRequest(object sender, EventArgs e)
    {
        try
        {
            var document = _component.OnPingDocument();
            if (document == null)
            {
                return;
            }

            var currentValues = _valueCollector.CollectInputValues(
                document, _getSchema(), _component.AddRuntimeMessage);

            _ = _webSocketTransport.BroadcastCurrentValues(currentValues);
        }
        catch (Exception ex)
        {
            Logger.Error($"[BridgeOrchestrator] Error handling current values request: {ex.Message}", ex);
        }
    }

    private void HandleSyncPreviewRequest(object sender, UISchema schema)
    {
        try
        {
            var document = _component.OnPingDocument();
            if (document == null)
            {
                _ = _webSocketTransport.BroadcastRuntimeMessage(RuntimeMessageLevel.Error, "No document available.");
                return;
            }

            _ = _webSocketTransport.BroadcastSyncPreview(
                SchemaSynchronizer.ComputeSyncDiff(schema, document));
        }
        catch (Exception ex)
        {
            Logger.Error($"[BridgeOrchestrator] Error computing sync preview: {ex.Message}", ex);
            _ = _webSocketTransport.BroadcastRuntimeMessage(RuntimeMessageLevel.Error, $"Error computing sync preview: {ex.Message}");
        }
    }

    private void HandleApplySyncChanges(object sender, List<SyncChange> changes)
    {
        try
        {
            var document = _component.OnPingDocument();
            if (document == null)
            {
                _ = _webSocketTransport.BroadcastSyncApplied(false, "No document available.");
                return;
            }

            var currentSchema = _getSchema();
            if (currentSchema == null)
            {
                _ = _webSocketTransport.BroadcastSyncApplied(false, "No schema available.");
                return;
            }

            const string undoName = "Sync Names";
            var renames = new GH_UndoRecord(undoName);
            // A copy: the commit's undo snapshot is taken from the schema the component still holds.
            var schema = LayoutSpec.Clone(currentSchema);
            if (SchemaSynchronizer.ApplySyncChanges(changes, document, schema, renames))
            {
                var renamedOnCanvas = renames.ActionCount > 0;
                if (renamedOnCanvas)
                {
                    document.UndoUtil.RecordEvent(renames);
                }

                CommitAuthoredSchema(schema, document, undoName);

                if (renamedOnCanvas)
                {
                    document.UndoUtil.MergeRecords(2);
                }
            }

            _ = _webSocketTransport.BroadcastSyncApplied(true);
            _component.AddRuntimeMessage(GH_RuntimeMessageLevel.Remark, "Sync applied.");
        }
        catch (Exception ex)
        {
            _webSocketTransport.SuppressSolvingCycles(0); // clear suppression, or the next solve stays hidden
            Logger.Error($"[BridgeOrchestrator] Error applying sync changes: {ex.Message}", ex);
            _ = _webSocketTransport.BroadcastSyncApplied(false, ex.Message);
            _component.AddRuntimeMessage(GH_RuntimeMessageLevel.Error, $"Error applying sync changes: {ex.Message}");
        }
    }

    // -------------------------------------------------------------------------
    // ContextBake helpers — single traversal, used by both connect and save
    // -------------------------------------------------------------------------

    private GH_Component FindWiredContextBake() => FindWiredContextBake(_component);

    /// <summary>The Context Bake nicknamed "Schema" that a bridge's Schema output feeds; null when unwired.</summary>
    internal static GH_Component FindWiredContextBake(GH_Component bridge)
    {
        var schemaOutput = bridge?.Params.Output.FirstOrDefault(p => p.Name == "Schema");
        if (schemaOutput == null)
        {
            return null;
        }

        foreach (var recipient in schemaOutput.Recipients)
        {
            var comp = recipient?.Attributes?.GetTopLevel?.DocObject as GH_Component;
            if (comp == null)
            {
                continue;
            }

            if (comp.Params.Input.Count == 0 || comp.Params.Input[0].NickName != "Schema")
            {
                continue;
            }

            if (ParameterTypeHelper.IsContextBakeComponent(comp))
            {
                return comp;
            }
        }

        return null;
    }

    private static UISchema ReadSchemaFromContextBake(GH_Component contextBake)
    {
        if (contextBake == null)
        {
            return null;
        }

        var schemaInput = contextBake.Params.Input.FirstOrDefault(p => p.NickName == "Schema");
        var data = schemaInput?.VolatileData?.AllData(true).FirstOrDefault();

        return data is UISchemaGoo goo ? goo.Value : null;
    }

    // -------------------------------------------------------------------------
    // Private helpers
    // -------------------------------------------------------------------------

    // Delays reading outputs so the in-flight solve (if any) finishes first.
    private void ScheduleOutputBroadcast(UISchema schema)
    {
        Task.Run(async () =>
        {
            await Task.Delay(InitialOutputBroadcastDelayMs).ConfigureAwait(false);
            RhinoApp.InvokeOnUiThread(new Action(() =>
            {
                if (!_eventManager.CollectAndBroadcastOutputs(schema))
                {
                    RegenerateDisplayData(schema);
                }
            }));
        });
    }

    /// <summary>
    ///     Nothing to replay: the ContextBakes' volatile data is gone (cleared or expired solution),
    ///     which is what a browser that connects before the definition has solved sees. Expiring the
    ///     ContextBakes re-solves them and everything upstream that feeds them, and the resulting
    ///     SolutionEnd broadcasts the display data — the same effect as rewiring the bake by hand.
    /// </summary>
    private void RegenerateDisplayData(UISchema schema)
    {
        if (!LocalViewer.IsOn(schema))
        {
            return;
        }

        var document = _component.OnPingDocument();
        if (!DocumentGuards.IsValid(document, out _))
        {
            return;
        }

        var bakes = ValueCollector.FindContextBakes(document);
        if (bakes.Count == 0)
        {
            return;
        }

        document.ScheduleSolution(_webSocketTransport.ScheduleSolutionDelayMs, doc =>
        {
            foreach (var bake in bakes)
            {
                bake.ExpireSolution(false);
            }
        });
    }

    private DiscoveredParameters GetCurrentAvailableParameters(GH_Document document)
    {
        if (document == null)
        {
            return new DiscoveredParameters
            {
                SessionId = _sessionId,
                Inputs = new List<DiscoveredInput>(),
                Outputs = new List<DiscoveredOutput>()
            };
        }

        return _schemaSynchronizer.ScanParameters(document, _component);
    }

    private UISchema CreateDefaultSchema(GH_Document document)
    {
        return new UISchema
        {
            Id = Guid.NewGuid().ToString(),
            Name = "New Schema",
            Description = "Configure your Grasshopper UI",
            ProjectFileName = document.Properties.ProjectFileName,
            DocumentId = document.DocumentID,
            PluginVersion = _pluginVersion.ToString(),
            Tags = [],
            Created = DateTime.UtcNow,
            Inputs = [],
            Outputs = [],
            Layout = new TabbedLayoutConfig { Tabs = [] },
            ViewerOptions = new ViewerOptions
            {
                EnableLocal = false,
                EnableRemote = false,
                BackgroundColor = "#f3f3f3"
            },
            InstanceSolve = true
        };
    }

    /// <summary>
    ///     Deduplicates AcceptedFormats on all file inputs before saving.
    /// </summary>
    private static void SanitizeSchema(UISchema schema)
    {
        if (schema?.Layout == null)
        {
            return;
        }

        var groups = schema.Layout switch
        {
            TabbedLayoutConfig tabbed => tabbed.Tabs.SelectMany(t => t.Groups),
            FlatLayoutConfig flat => flat.Groups,
            _ => Enumerable.Empty<GroupConfig>()
        };

        foreach (var item in groups.SelectMany(g => g.Items).OfType<InputFileLayoutItem>())
        {
            if (item.Config?.AcceptedFormats is { Count: > 0 } formats)
            {
                item.Config.AcceptedFormats = formats
                    .Distinct(StringComparer.OrdinalIgnoreCase)
                    .ToList();
            }
        }
    }
}
