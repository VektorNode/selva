using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.Drawing;
using System.Linq;
using System.Threading.Tasks;
using System.Windows.Forms;
using GH_IO.Serialization;
using Grasshopper.Kernel;
using Rhino;
using Selva.Schema.Models;
using Selva.Schema.Services;
using Selva.GH.Config;
using Selva.GH.Features.SelvaUpload.Services;
using Selva.GH.Features.SolveRuntime.Services;
using Selva.GH.Features.UIBuilder.Helpers;
using Selva.GH.Features.UIBuilder.Goos;
using Selva.GH.Features.UIBuilder.Services;
using Selva.GH.Features.UIBuilder.Services.Communication;
using Selva.GH.Features.UIBuilder.Services.Schema;
using Selva.GH.Properties;
using Selva.GH.Utilities.Guards;
using Selva.GH.Utilities.Helpers;

namespace Selva.GH.Features.UIBuilder.Components;

/// <summary>
///     DO NOT RENAME THIS CLASS. Rhino.Compute identifies it by literal type name
///     ("GH_UIBuilderComponent") in GrasshopperValidationHelper.cs — it cannot reference Selva.GH,
///     so there is no `is` check and no compile-time link. A rename compiles clean here and breaks
///     /grasshopper/schema for EVERY definition at once, blaming the user's Context Bake wiring.
///     Nothing in either repo catches this: the boundary has no test. If you must rename, update
///     the compute fork in the same change.
///
///     Same applies to OBSOLETE_* snapshots: they must keep subclassing this component. Compute
///     walks the base chain to accept them (a pre-upgrade .gh deserializes into the subclass, and
///     the IGH_UpgradeObject only runs on an interactive right-click → Upgrade, never headlessly).
///     A standalone copy-pasted snapshot is not a GH_UIBuilderComponent and will be rejected.
/// </summary>
public class GH_UIBuilderComponent : GH_Component, IDisposable
{
    private static readonly Version PluginVersion = typeof(GH_UIBuilderComponent).Assembly.GetName().Version;

    private GH_Document _currentDocument;
    private bool _disposed;

    // DO NOT RENAME. Rhino.Compute reads this field by literal name via reflection
    // (GrasshopperValidationHelper.GetEmbeddedSchema) to serve /grasshopper/schema without
    // solving. A rename compiles clean and makes every definition report "no embedded schema".
    private UISchema _embeddedSchema;
    private Dictionary<string, object> _embeddedValues;

    // Where this file was last uploaded, one link per Selva instance. Saved beside the schema, not
    // in it: the schema is shared with every host, a link belongs to one instance.
    private List<SelvaDefinitionLink> _selvaLinks = new List<SelvaDefinitionLink>();

    // The PNG the last Export as app used, so the next one starts from it. Null: Selva's icon.
    private byte[] _appIcon;
    private const string AppIconArchiveItem = "AppIcon";
    private readonly EscapeAbortWatch _escapeAbort = new EscapeAbortWatch();
    private EventHandler _onDocumentModified;
    private EventHandler _onSolutionEnded;
    private EventHandler _onSolutionStarted;
    private UIBuilderService _service;
    private string _sessionId;

    // Player sessions: set by DefinitionLauncher before the document's first solve. Hosted keeps
    // the bridge running whatever Enable says, until the document closes or the user changes
    // Enable. The role says what the session may do, and Edit in Grasshopper flips it while
    // hosted stays set: clearing hosted there would be a falling edge on a file saved with Enable
    // off, and stop the servers under the page that is about to reload as an author.
    private bool _hosted;
    private bool? _enableWhenHosted;
    private bool _suppressed;
    private BridgeRole _role = BridgeRole.Author;

    // A bridge released by Edit in Grasshopper starts without taking the panel from the one the
    // user was playing. Read by the first solve after the release only.
    private bool _startOutOfPanel;

    public GH_UIBuilderComponent()
        : base("UI Bridge", "UIBridge",
            "Runs the Selva web UI for this definition, where you design its form and preview solves",
            "Selva", "UI")
    {
    }

    internal bool IsConnected => _service?.WebSocketTransport?.IsRunning == true;

    public override Guid ComponentGuid => new Guid("593BC967-797A-4B1A-9B76-C2133F6B08E2");

    /// <summary>
    ///     Normally authored through the designer and restored by <see cref="Read" />; this setter
    ///     exists so a definition can be built without one — scripted fixture generation, tests.
    ///     Setting expires the solution so the Schema output republishes.
    /// </summary>
    public UISchema Schema
    {
        get => _embeddedSchema;
        set
        {
            _embeddedSchema = value;
            ExpireSolution(false);
        }
    }

    /// <summary>
    ///     A scripted layout or a placement from the canvas is the author's intent, as an editor
    ///     save is. Goes through the same commit as a save, so an open editor hears of it.
    /// </summary>
    internal UISchema CommitAuthoredSchema(UISchema schema, string undoName, Action<UISchema> broadcast = null)
    {
        var document = OnPingDocument();
        if (document != null && _service?.BridgeService?.IsInitialized == true)
        {
            return _service.BridgeService.CommitAuthoredSchema(schema, document, undoName, broadcast);
        }

        // Never enabled in this session: no editor, tombstones or metadata cache exist yet, but
        // the canvas params still take the access the layout asks for.
        RecordUndoEvent(undoName);
        Schema = schema;
        SchemaSynchronizer.ApplyParameterAccessFromSchema(schema, document);
        document?.Modified();
        return schema;
    }

    internal WebSocketTransport Transport => IsConnected ? _service.WebSocketTransport : null;

    /// <summary>Where the open editor's unsaved draft places each param; null when there is none.</summary>
    internal Dictionary<Guid, LayoutPlacement.Location> DraftLocations { get; private set; }

    protected override Bitmap Icon => Resources.UIBridge;

    /// <summary>
    ///     Locking tears down document subscriptions without a falling edge, so the solve after
    ///     unlock sees EnableRising == false. SolveInstance also keys the rebind on
    ///     EventManager.IsRegistered — don't narrow that condition back to edges only.
    ///
    ///     Lock only tears down what InitializeDependencies wires per-document (servers +
    ///     DocumentEventManager document-side subscriptions). It does NOT detach the component-side
    ///     handlers (_onSolutionStarted/_onSolutionEnded/_onDocumentModified) — those are bound once
    ///     in InitializeDependencies and stay attached for the component's lifetime; Cleanup()/
    ///     Dispose() detach them.
    ///
    ///     If UnregisterEvents ever starts clearing EventManager's SolutionStarted/SolutionEnded/
    ///     DocumentModified subscriber lists too, this contract breaks and solving-state tracking
    ///     silently stops working across lock/unlock cycles.
    /// </summary>
    public override bool Locked
    {
        get => base.Locked;
        set
        {
            if (value && !base.Locked)
            {
                CleanupCommunication();
                _service?.EventManager?.UnregisterEvents();
            }

            base.Locked = value;
        }
    }

    public void Dispose()
    {
        Dispose(true);
        GC.SuppressFinalize(this);
    }

    ~GH_UIBuilderComponent()
    {
        Dispose(false);
    }

    protected override void RegisterInputParams(GH_InputParamManager pManager)
    {
        pManager.AddBooleanParameter("Enable", "Enable", "True starts the web UI and shows it in the Selva panel",
            GH_ParamAccess.item, false);
    }

    protected override void RegisterOutputParams(GH_OutputParamManager pManager)
    {
        pManager.AddGenericParameter("Schema", "Schema", "The UI schema saved with this definition", GH_ParamAccess.item);
        pManager.AddTextParameter("URL", "URL",
            "Web UI URL for this session (empty until the servers are running)", GH_ParamAccess.item);
    }

    protected override void SolveInstance(IGH_DataAccess DA)
    {
        // Headless (Rhino.Compute): output the embedded schema and stop, no services/background tasks.
        if (HeadlessGuard.IsHeadless)
        {
            // Opens the live-event session early so an abort can reach a definition whose
            // components never emit; a no-op unless the solve request named a callback.
            SolveRuntimes.For(OnPingDocument())?.EnsureHooked();
            DA.SetData(0, _embeddedSchema != null ? new UISchemaGoo(_embeddedSchema) : null);
            return;
        }

        var enableInput = false;
        DA.GetData(0, ref enableInput);

        if (_hosted)
        {
            _enableWhenHosted ??= enableInput;
            if (_enableWhenHosted != enableInput)
            {
                _hosted = false;
            }
        }

        var enable = !_suppressed && (enableInput || _hosted);
        var startOutOfPanel = _startOutOfPanel;
        _startOutOfPanel = false;

        InitializeDependencies();

        var document = OnPingDocument();
        if (!DocumentGuards.IsValid(document, out var error))
        {
            AddRuntimeMessage(GH_RuntimeMessageLevel.Error, error);
            DA.SetData(0, _embeddedSchema != null ? new UISchemaGoo(_embeddedSchema) : null);
            return;
        }

        // Re-emitted every solve: runtime messages are cleared at the start of each one, so a
        // single warning at placement time would vanish on the next solve.
        if (_isRedundantPlacement)
        {
            if (HasOtherBridge(document))
            {
                AddRuntimeMessage(GH_RuntimeMessageLevel.Warning,
                    "Another UI Bridge is on this canvas. Each runs its own server and schema, so the " +
                    "web UI may connect to the other one. Use one per definition.");
            }
            else
            {
                _isRedundantPlacement = false;
            }
        }

        var transition = _service.StateManager.ProcessEnableInput(enable);

        if (transition.EnableFalling)
        {
            HandleDisablingState(document);
        }

        // Rebind is needed on the rising edge (off→on), when the document changed under us, or when
        // subscriptions were torn down without a falling edge: right-click lock → unlock never solves
        // with enable=false, so EnableRising alone would skip the rebind and leave SolutionStart/End
        // dead, wedging IsBusy after the first value update.
        var rebind = enable && (transition.EnableRising
                                || _currentDocument != document
                                || !_service.EventManager.IsRegistered);
        if (rebind)
        {
            _currentDocument = document;
            _service.EventManager.RegisterEvents(document);
        }

        // Handle current state
        if (enable)
        {
            HandleEnabledState(DA, document, rebind, startOutOfPanel);
        }
        else
        {
            HandleDisabledState(DA, document);
        }
    }

    private void InitializeDependencies()
    {
        if (_service != null)
        {
            return;
        }

        // Always a new session ID, never restored from file.
        _sessionId = new SessionManager().CreateNewSession();
        _service = new UIBuilderService(_sessionId, PluginVersion);

        _service.BridgeService.Initialize(
            this,
            () => _embeddedSchema,
            schema => _embeddedSchema = schema
        );
        _service.DocumentSyncService.Initialize(
            this,
            _currentDocument,
            () => _embeddedSchema,
            () => _embeddedValues,
            schema => _embeddedSchema = schema
        );

        _service.SelvaUpload.Initialize(
            this,
            () => _embeddedSchema,
            () => _selvaLinks,
            links => _selvaLinks = links
        );
        _service.AppExport.Initialize(this, () => _embeddedSchema, () => _appIcon, icon => _appIcon = icon);

        _service.WebSocketTransport.BindRole(() => _role);
        _service.WebSocketTransport.OnPlayerCommand += HandlePlayerCommand;
        _service.WebSocketTransport.OnDraftLayout += (_, locations) =>
        {
            DraftLocations = locations;
            Grasshopper.Instances.ActiveCanvas?.Invalidate();
        };

        _service.DocumentSyncService.OnParameterDeletionRequired += HandleParameterDeletion;

        // Keep watched set in sync when new params are merged into the schema
        _service.DocumentSyncService.OnNewIdsDiscovered += ids =>
            _service.EventManager.RegisterWatchedIds(ids);

        _onSolutionStarted = (s, e) =>
        {
#if DEBUG
            Logger.Log("[UIBuilder] SolutionStart");
#endif
            _service.StateManager.SetSolving(true);
            _escapeAbort.Start(OnPingDocument());
        };
        _onSolutionEnded = (s, e) =>
        {
            _escapeAbort.Stop();
            var wasActuallySolving = _service.StateManager.SetSolving(false);
#if DEBUG
            Logger.Log($"[UIBuilder] SolutionEnd — wasActuallySolving={wasActuallySolving}");
#endif
            // A throw escaping into Grasshopper would skip the cleanup below, leaving presses
            // latched and pending values stranded, so each stage is contained.
            try
            {
                if (wasActuallySolving)
                {
                    PublishSolveResults();
                }
            }
            catch (Exception ex)
            {
                Logger.Error("[UIBuilder] Publishing solve results failed", ex);
            }

            try
            {
                ClearAllContextualParameters();
                if (_service.TriggerPresses.ResetPressed(OnPingDocument(),
                        _service.WebSocketTransport.ScheduleSolutionDelayMs))
                {
                    _service.StateManager.MarkSolveScheduled();
                }
            }
            catch (Exception ex)
            {
                Logger.Error("[UIBuilder] Resetting inputs after the solve failed", ex);
            }

            // Drain pending values on a fresh UI tick, not inline: draining here would re-schedule
            // a solve from inside the end of this one — under a slider drag that's a non-draining
            // loop. By the time the posted callback runs, IsBusy is false and the drain is safe.
            if (_service.StateManager.HasPendingValues)
            {
                RhinoApp.InvokeOnUiThread((Action)(() => _service.BridgeService?.DrainPendingValues()));
            }
        };
        _onDocumentModified = (s, e) =>
        {
            if (_embeddedSchema != null)
            {
                _service.EventManager.DetectAndBroadcastMetadataChanges(_embeddedSchema);
            }
        };

        _service.EventManager.SolutionStarted += _onSolutionStarted;
        _service.EventManager.SolutionEnded += _onSolutionEnded;
        _service.EventManager.DocumentModified += _onDocumentModified;
    }


    private void PublishSolveResults()
    {
        _service.EventManager.CollectAndBroadcastOutputs(_embeddedSchema);
        _service.EventManager.DetectAndBroadcastMetadataChanges(_embeddedSchema);

        // Sync ContextBake outputs: add newly-qualifying, remove unwired ones
        if (_embeddedSchema == null)
        {
            return;
        }

        var document = OnPingDocument();
        var (addedIds, removedIds) =
            _service.SchemaSynchronizer.MergePostSolveBakeOutputs(_embeddedSchema, document);
        if (addedIds.Count == 0 && removedIds.Count == 0)
        {
            return;
        }

        if (addedIds.Count > 0)
        {
            _service.EventManager.RegisterWatchedIds(addedIds);
        }

        _ = _service.WebSocketTransport
            .BroadcastSchemaUpdate(_embeddedSchema, removedIds.Count > 0 ? removedIds : null)
            .ContinueWith(t =>
            {
                if (t.IsFaulted)
                {
                    Logger.Error("Failed to broadcast schema update after bake output sync", t.Exception);
                }
            });
        GHDocumentMutator.ScheduleComponentExpire(document, this,
            _service.WebSocketTransport.ScheduleSolutionDelayMs, true);
    }

    private void HandleEnabledState(IGH_DataAccess DA, GH_Document document, bool rebind, bool startOutOfPanel)
    {
        var wasRunning = _service.ServerManager.IsRunning;

        // Also route through StartServersAsync on a rebind even if servers look up already:
        // it records the "should be running" intent, so a stop still in flight from a fast
        // disable→enable is skipped instead of landing after this solve and stranding dead servers.
        if (!wasRunning || rebind)
        {
            _ = Task.Run(async () =>
            {
                try
                {
                    var started = await _service.ServerManager.StartServersAsync(_sessionId);

                    // Only on an actual cold start, not a no-op re-confirm. No URL in the remark: it
                    // carries the bridge secret, and a balloon ends up in screenshots.
                    if (started && !wasRunning)
                    {
                        RhinoApp.InvokeOnUiThread(new Action(() =>
                        {
                            if (startOutOfPanel)
                            {
                                AddRuntimeMessage(GH_RuntimeMessageLevel.Remark,
                                    "Web UI running. Right-click the component and choose Open UI to show it.");
                                return;
                            }

                            var refusal = ShowInPanel(raise: false);
                            AddRuntimeMessage(GH_RuntimeMessageLevel.Remark, refusal ??
                                "Web UI open in the Selva panel. Right-click the component and choose Open UI to bring it back.");
                            if (refusal != null)
                            {
                                NotifyIfHosted(refusal);
                            }
                        }));
                    }

                    // Refresh once after a cold start so the URL output picks up the live ports.
                    if (started && !wasRunning)
                    {
                        RhinoApp.InvokeOnUiThread(new Action(() =>
                            GHDocumentMutator.ScheduleComponentExpire(document, this,
                                AppConfig.ComponentLifecycle.ScheduleSolutionDelayMs, true)));
                    }
                }
                catch (Exception ex)
                {
                    RhinoApp.InvokeOnUiThread(new Action(() =>
                    {
                        AddRuntimeMessage(GH_RuntimeMessageLevel.Error, $"Failed to start servers: {ex.Message}");
                        NotifyIfHosted($"Could not start the Selva UI: {ex.Message}");
                    }));
                }
            });
        }

        if (!wasRunning)
        {
            Message = ComponentMessageFormatter.CreateDisplayMessage(true, true, _embeddedSchema, _sessionId);
        }

        if (_embeddedSchema != null && rebind)
        {
            // Drop params deleted, and reconcile nicknames renamed, while the component was off.
            _embeddedSchema = _service.SchemaSynchronizer.ValidateSchema(_embeddedSchema, document);
            _service.SchemaSynchronizer.SyncNicknamesFromDocument(_embeddedSchema, document);
            // Seed the watched set so UndoStateChanged can short-circuit correctly.
            _service.EventManager.RegisterWatchedObjects(_embeddedSchema);
        }

        DA.SetData(0, _embeddedSchema != null ? new UISchemaGoo(_embeddedSchema) : null);
        SetUrlOutput(DA);
    }

    /// <summary>Null while the WebSocket transport isn't running yet.</summary>
    private string TryBuildSessionUrl(string host = null)
    {
        if (_service?.WebSocketTransport?.IsRunning != true)
        {
            return null;
        }

        var baseUrl = _service.WebServer?.IsRunning == true
            ? _service.WebServer.BaseUrl
            : $"http://127.0.0.1:{AppConfig.UIBuilder.DevServerPort}";
        var wsPort = _service.WebSocketTransport.WebSocketPort;
        if (DevMode.Enabled)
        {
            // The browser form (no host): what a tool outside Rhino opens.
            DevSessions.Publish(
                _sessionId,
                BridgeAccess.SessionUrl(baseUrl, _sessionId, wsPort, _service.BridgeSecret, null, _role),
                wsPort,
                BridgeAccess.RoleName(_role),
                OnPingDocument()?.DisplayName);
        }

        return BridgeAccess.SessionUrl(baseUrl, _sessionId, wsPort, _service.BridgeSecret, host, _role);
    }

    /// <summary>Skipped when absent — the obsolete subclass registers only the Schema output.</summary>
    private void SetUrlOutput(IGH_DataAccess DA)
    {
        if (Params.Output.Count > 1)
        {
            DA.SetData(1, TryBuildSessionUrl());
        }
    }

    /// <summary>Called on the new instance during a component upgrade; `other` is the old one.</summary>
    internal void TransferStateFrom(GH_UIBuilderComponent other)
    {
        _embeddedSchema = other._embeddedSchema;
        _embeddedValues = other._embeddedValues;
        _selvaLinks = other._selvaLinks;
        _appIcon = other._appIcon;
    }

    private void HandleDisablingState(GH_Document document)
    {
        RhinoPanelHost.Clear(_sessionId);
        CleanupCommunication();
        _service?.EventManager?.UnregisterEvents();

        var contextualParams = document.Objects.OfType<IGH_ContextualParameter>().ToList();
        ParameterTypeHelper.ClearContextualParameters(contextualParams, this);
        _service?.ValueApplicator?.Clear();
        _service?.GeometryPicks.Forget();
    }

    private void HandleDisabledState(IGH_DataAccess DA, GH_Document document)
    {
        DA.SetData(0, _embeddedSchema != null ? new UISchemaGoo(_embeddedSchema) : null);
        Message = ComponentMessageFormatter.CreateDisplayMessage(false, false, _embeddedSchema, _sessionId);
    }

    private void HandleParameterDeletion(List<Guid> removedIds, GH_Document document)
    {
        _service.CleanupService.CleanupDeletedParameters(
            removedIds,
            _embeddedSchema,
            _service.ValueApplicator,
            _embeddedValues,
            _service.WebSocketTransport,
            document,
            AddRuntimeMessage
        );
    }

    // ============================================================================
    // Player sessions
    // ============================================================================

    /// <summary>Called by DefinitionLauncher before the document's first solve.</summary>
    internal void HostAsPlayer()
    {
        _hosted = true;
        _enableWhenHosted = null;
        _role = BridgeRole.Player;
    }

    /// <summary>
    ///     Another bridge in a player document: kept off whatever its Enable says, so it can't
    ///     cold-start and retarget the panel to an author URL.
    /// </summary>
    internal void Suppress()
    {
        _suppressed = true;
    }

    /// <summary>After Edit in Grasshopper the document is the user's, and Enable counts again.</summary>
    internal void ReleaseSuppression()
    {
        if (!_suppressed)
        {
            return;
        }

        _suppressed = false;
        _startOutOfPanel = true;
        ExpireSolution(true);
    }

    internal bool IsPlayer => _role == BridgeRole.Player;

    /// <summary>The page reloads on the new URL, re-authenticates and is acknowledged as an author.</summary>
    internal void BecomeAuthor()
    {
        _role = BridgeRole.Author;

        // Not running yet: the cold start shows the panel, and reads the role then.
        if (!IsConnected)
        {
            return;
        }

        var refusal = ShowInPanel(raise: false);
        if (refusal != null)
        {
            AddRuntimeMessage(GH_RuntimeMessageLevel.Warning, refusal);
        }
    }

    private void HandlePlayerCommand(object sender, InboundKind command)
    {
        // Already refused by the transport outside a player session; checked again because a
        // command can sit in the queue while Edit in Grasshopper flips the role.
        if (!IsPlayer)
        {
            return;
        }

        try
        {
            if (command == InboundKind.CloseDefinition)
            {
                DefinitionLauncher.Close();
            }
            else if (command == InboundKind.EditInGrasshopper)
            {
                DefinitionLauncher.EditInGrasshopper();
            }
        }
        catch (Exception ex)
        {
            Logger.Error($"[UIBuilder] Player command {command} failed", ex);
        }
    }

    /// <summary>A hosted bridge's canvas is hidden, so its runtime messages reach nobody.</summary>
    private void NotifyIfHosted(string message)
    {
        if (_hosted)
        {
            RhinoPanelHost.Notify(message);
        }
    }

    private void OpenUI()
    {
        try
        {
            var url = TryBuildSessionUrl();
            if (url == null)
            {
                return;
            }

            Process.Start(new ProcessStartInfo
            {
                FileName = url,
                UseShellExecute = true
            });
        }
        catch (Exception ex)
        {
            AddRuntimeMessage(GH_RuntimeMessageLevel.Warning,
                $"Could not open browser: {ex.Message}");
        }
    }

    /// <summary>Null when the panel took the session; otherwise why not, for the user.</summary>
    private string ShowInPanel(bool raise)
    {
        var url = TryBuildSessionUrl(RhinoPanelHost.PageHost());
        var document = OnPingDocument();
        if (url == null || document == null)
        {
            return "The web UI isn't running yet.";
        }

        try
        {
            return RhinoPanelHost.TryShow(url, _sessionId, document, raise);
        }
        catch (Exception ex)
        {
            return $"Could not open the Selva panel: {ex.Message}";
        }
    }

    internal void FollowCanvas()
    {
        var url = TryBuildSessionUrl(RhinoPanelHost.PageHost());
        var document = OnPingDocument();
        if (url != null && document != null)
        {
            RhinoPanelHost.Follow(url, _sessionId, document);
        }
    }

    internal void OpenUIInPanel()
    {
        var refusal = ShowInPanel(raise: true);
        if (refusal != null)
        {
            AddRuntimeMessage(GH_RuntimeMessageLevel.Warning, refusal +" Opened the browser instead.");
            OpenUI();
        }
    }

    public override bool AppendMenuItems(ToolStripDropDown menu)
    {
        base.AppendMenuItems(menu);

        menu.Items.Add(new ToolStripSeparator());

        var running = _service?.StateManager != null && IsConnected;
        menu.Items.Add(new ToolStripMenuItem("Open UI", null, (s, e) => OpenUIInPanel())
        {
            ToolTipText = "Show the interactive UI in the Selva panel",
            Enabled = running
        });

        menu.Items.Add(CanvasPlacementHooks.SelectionMenu(this));
        menu.Items.Add(new ToolStripMenuItem("Show UI placement on canvas", null,
            (s, e) => CanvasPlacementHooks.ShowPlacement = !CanvasPlacementHooks.ShowPlacement)
        {
            Checked = CanvasPlacementHooks.ShowPlacement
        });

        // Shift-only: the browser stays live during a solve, which the panel can't, so it's the
        // escape hatch for long solves and for a Rhino where the panel misbehaves.
        if ((Eto.Forms.Keyboard.Modifiers & Eto.Forms.Keys.Shift) != 0)
        {
            menu.Items.Add(new ToolStripMenuItem("Open UI in Browser", null, (s, e) => OpenUI())
            {
                ToolTipText = "Open the interactive UI in your default web browser",
                Enabled = running
            });
        }

        return true;
    }

    public override void RemovedFromDocument(GH_Document document)
    {
        base.RemovedFromDocument(document);
        Cleanup();
    }

    public override void DocumentContextChanged(GH_Document document, GH_DocumentContext context)
    {
        base.DocumentContextChanged(document, context);
        if (context == GH_DocumentContext.Close && _sessionId != null)
        {
            RhinoPanelHost.Clear(_sessionId);
        }
    }

    private static readonly Guid BooleanToggleGuid = new Guid("2e78987b-9dfb-42a2-8b76-3923ac8bd91a");
    private static readonly Guid HopsContextBakeGuid = new Guid("ae2531b4-bab2-4bb1-b5bf-f2143d10c132");

    /// <summary>
    ///     Set while an upgrader swaps an old component for a new one. GH_UpgradeUtil adds the
    ///     replacement to the document (firing <see cref="AddedToDocument" />) BEFORE migrating the
    ///     old component's sources and recipients onto it, so at that moment the new instance looks
    ///     like a fresh drop — zero sources, zero recipients — and would auto-wire a second toggle
    ///     next to the one already connected to Enable. Upgraders wrap the swap in
    ///     <see cref="SuppressAutoWire" /> to skip auto-wiring for that window.
    /// </summary>
    [ThreadStatic] private static bool _autoWireSuppressed;

    /// <summary>
    ///     Set when this component was dropped onto a canvas that already had a UI Bridge. Each one
    ///     runs its own WebSocket server, session and schema, so a second is usually a mistake —
    ///     but a legitimate one, so it warns rather than refuses. Deliberately not persisted: it
    ///     describes the placement, and on reload every bridge is equally "already there".
    /// </summary>
    private bool _isRedundantPlacement;

    /// <summary>
    ///     Also how a scripted build places a bare UI Bridge — without it, placement adds a Boolean
    ///     Toggle and a Context Bake alongside.
    ///
    ///     <see cref="ThreadStaticAttribute" />: the scope only covers placements on the calling
    ///     thread — add the component inside the using block, on the Grasshopper thread.
    /// </summary>
    public static IDisposable SuppressAutoWire()
    {
        return new AutoWireSuppression();
    }

    private sealed class AutoWireSuppression : IDisposable
    {
        private readonly bool _previous;

        public AutoWireSuppression()
        {
            _previous = _autoWireSuppressed;
            _autoWireSuppressed = true;
        }

        public void Dispose()
        {
            _autoWireSuppressed = _previous;
        }
    }

    public override void AddedToDocument(GH_Document document)
    {
        base.AddedToDocument(document);

        if (document == null || _autoWireSuppressed || !IsFreshPlacement())
        {
            return;
        }

        // Only the bridge just dropped on the canvas carries the warning — the one already running
        // is working fine and shouldn't start complaining because a second appeared.
        _isRedundantPlacement = HasOtherBridge(document);

        try
        {
            WireDefaultNeighbors(document);
        }
        catch (Exception ex)
        {
            Logger.Warn($"Auto-wire on placement failed: {ex.Message}");
        }
    }

    private bool HasOtherBridge(GH_Document document)
    {
        return document.Objects.Any(o => o is GH_UIBuilderComponent && o.InstanceGuid != InstanceGuid);
    }

    /// <summary>False on file load, paste, or when the user has already wired/loaded state.</summary>
    private bool IsFreshPlacement()
    {
        if (_embeddedSchema != null)
        {
            return false;
        }

        if (HasEnableSource() || HasSchemaRecipient())
        {
            return false;
        }

        return true;
    }

    private bool HasEnableSource()
    {
        return Params.Input.Count > 0 && Params.Input[0].SourceCount > 0;
    }

    private bool HasSchemaRecipient()
    {
        return Params.Output.Count > 0 && Params.Output[0].Recipients.Count > 0;
    }

    private void WireDefaultNeighbors(GH_Document document)
    {
        const float gap = 40f;

        if (Attributes == null)
        {
            return;
        }

        Attributes.PerformLayout();
        var selfBounds = Attributes.Bounds;
        var centerY = selfBounds.Y + selfBounds.Height / 2f;

        // Each side is wired independently: an already-connected Enable must not get a second toggle
        // even if the Schema output is still free (and vice versa).
        var toggle = HasEnableSource()
            ? null
            : Grasshopper.Instances.ComponentServer.EmitObject(BooleanToggleGuid) as IGH_Param;
        if (toggle != null && Params.Input.Count > 0)
        {
            document.AddObject(toggle, false);
            if (toggle.Attributes != null)
            {
                toggle.Attributes.Pivot = new PointF(selfBounds.Left - gap, centerY);
                toggle.Attributes.ExpireLayout();
                toggle.Attributes.PerformLayout();

                var tBounds = toggle.Attributes.Bounds;
                var dx = (selfBounds.Left - gap) - tBounds.Right;
                var dy = centerY - (tBounds.Y + tBounds.Height / 2f);
                toggle.Attributes.Pivot = new PointF(toggle.Attributes.Pivot.X + dx, toggle.Attributes.Pivot.Y + dy);
                toggle.Attributes.ExpireLayout();
            }
            Params.Input[0].AddSource(toggle);
        }

        var bake = HasSchemaRecipient()
            ? null
            : Grasshopper.Instances.ComponentServer.EmitObject(HopsContextBakeGuid);
        if (bake is IGH_Component bakeComponent && Params.Output.Count > 0 && bakeComponent.Params.Input.Count > 0)
        {
            document.AddObject(bakeComponent, false);
            if (bakeComponent.Attributes != null)
            {
                bakeComponent.Attributes.Pivot = new PointF(selfBounds.Right + gap, centerY);
                bakeComponent.Params.Input[0].NickName = "Schema";
                bakeComponent.Attributes.ExpireLayout();
                bakeComponent.Attributes.PerformLayout();

                var bBounds = bakeComponent.Attributes.Bounds;
                var dx = (selfBounds.Right + gap) - bBounds.Left;
                var dy = centerY - (bBounds.Y + bBounds.Height / 2f);
                bakeComponent.Attributes.Pivot = new PointF(bakeComponent.Attributes.Pivot.X + dx, bakeComponent.Attributes.Pivot.Y + dy);
                bakeComponent.Attributes.ExpireLayout();
            }
            bakeComponent.Params.Input[0].AddSource(Params.Output[0]);
        }
    }

    private void ClearAllContextualParameters()
    {
        var document = OnPingDocument();
        if (document == null)
        {
            return;
        }

        try
        {
            foreach (var obj in document.Objects)
            {
                if (obj is IGH_ContextualParameter contextParam)
                {
                    if (!_service.GeometryPicks.KeepsContextualData(obj.InstanceGuid))
                    {
                        ParameterTypeHelper.TryInvokeClearContextualData(contextParam);
                    }

                    continue;
                }

                if (ParameterTypeHelper.IsContextOutputComponent(obj) ||
                    ParameterTypeHelper.IsContextBakeComponent(obj))
                {
                    ParameterTypeHelper.TryInvokeClearContextualData(obj);
                }
            }
        }
        catch (Exception ex)
        {
            AddRuntimeMessage(GH_RuntimeMessageLevel.Warning, $"Error clearing contextual data: {ex.Message}");
        }
    }

    private void CleanupCommunication()
    {
        DevSessions.Remove(_sessionId);
        if (_service?.ServerManager != null)
        {
            try
            {
                _ = _service.ServerManager.StopServersAndNotifyAsync("Component disabled");
            }
            catch (Exception ex)
            {
                Logger.Warn($"Error during communication cleanup: {ex.Message}");
            }
        }
    }

    private void Cleanup()
    {
        if (_sessionId != null)
        {
            RhinoPanelHost.Clear(_sessionId);
        }

        CleanupCommunication();

        if (_service?.WebSocketTransport != null)
        {
            _service.WebSocketTransport.OnPlayerCommand -= HandlePlayerCommand;
        }

        if (_service?.EventManager != null)
        {
            _service.EventManager.SolutionStarted -= _onSolutionStarted;
            _service.EventManager.SolutionEnded -= _onSolutionEnded;
            _service.EventManager.DocumentModified -= _onDocumentModified;
            _service.EventManager.UnregisterEvents();
        }

        _service?.ValueApplicator?.Clear();
        _service?.SchemaSynchronizer?.ClearMetadataCache();
        _service?.StateManager?.Reset();
        _escapeAbort.Stop();
        _currentDocument = null;
    }

    protected virtual void Dispose(bool disposing)
    {
        if (_disposed)
        {
            return;
        }

        if (disposing)
        {
            Cleanup();
            _service?.Dispose();
            _escapeAbort.Dispose();
        }

        _disposed = true;
    }

    public override bool Write(GH_IWriter writer)
    {
        // Don't depend on _service being initialized — under headless hosts (or before the first
        // solve) it is null, and skipping serialization there would silently drop the saved schema.
        try
        {
            var persistence = _service?.PersistenceService ?? new SchemaArchiveSerializer(PluginVersion);
            var lastValues = _service?.ValueApplicator?.GetLastAppliedValues();
            persistence.SerializeToArchive(writer, SchemaForSave(), lastValues);
        }
        catch (Exception ex)
        {
            AddRuntimeMessage(GH_RuntimeMessageLevel.Warning, $"Could not save schema/values: {ex.Message}");
        }

        if (_selvaLinks.Count > 0)
        {
            writer.SetString(SelvaDefinitionLinks.ArchiveItem, SelvaDefinitionLinks.Serialize(_selvaLinks));
        }

        if (_appIcon != null)
        {
            writer.SetByteArray(AppIconArchiveItem, _appIcon);
        }

        // Skip under headless hosts like Rhino.Compute, which never legitimately save back.
        if (_embeddedSchema != null && !HeadlessGuard.IsHeadless)
        {
            try
            {
                var doc = OnPingDocument();
                var documentId = doc?.DocumentID ?? Guid.Empty;
                if (documentId != Guid.Empty)
                {
                    SchemaBackupService.AppendHistory(
                        _embeddedSchema,
                        documentId,
                        Logger.Warn
                    );
                }
            }
            catch (Exception ex)
            {
                Logger.Warn($"Could not write schema history: {ex.Message}");
            }
        }

        return base.Write(writer);
    }

    /// <summary>
    ///     The schema with what each param takes right now, which the author may have changed from the
    ///     param's menu. Set on a copy, because a silent change to the live schema would make
    ///     Grasshopper reject an open editor's next save as stale.
    /// </summary>
    private UISchema SchemaForSave()
    {
        var document = OnPingDocument();
        if (_embeddedSchema == null || document == null)
        {
            return _embeddedSchema;
        }

        var schema = LayoutSpec.Clone(_embeddedSchema);
        SchemaSynchronizer.SyncInputLimits(schema, document);
        return schema;
    }

    public override bool Read(GH_IReader reader)
    {
        _selvaLinks = SelvaDefinitionLinks.Parse(
            reader.ItemExists(SelvaDefinitionLinks.ArchiveItem)
                ? reader.GetString(SelvaDefinitionLinks.ArchiveItem)
                : null);
        _appIcon = reader.ItemExists(AppIconArchiveItem) ? reader.GetByteArray(AppIconArchiveItem) : null;

        if (reader.ItemExists("Schema") || reader.ItemExists("Values"))
        {
            try
            {
                var persistenceService = new SchemaArchiveSerializer(PluginVersion);
                var result = persistenceService.DeserializeFromArchive(reader);

                if (result.HasValue)
                {
                    _embeddedSchema = result.Value.schema;
                    _embeddedValues = result.Value.values;

                    // Undo restores the archived schema through Read.
                    if (_service?.BridgeService?.IsInitialized == true && _embeddedSchema != null
                        && OnPingDocument() is { } document)
                    {
                        _service.BridgeService.AdoptRestoredSchema(_embeddedSchema, document);
                    }

                    if (!string.IsNullOrEmpty(result.Value.migrationMessage))
                    {
                        AddRuntimeMessage(GH_RuntimeMessageLevel.Remark, result.Value.migrationMessage);
                    }
                }
            }
            catch (InvalidOperationException ex)
            {
                if (ex.InnerException is IncompatibleSchemaException)
                {
                    AddRuntimeMessage(GH_RuntimeMessageLevel.Error, ex.InnerException.Message);
                    return false;
                }

                AddRuntimeMessage(GH_RuntimeMessageLevel.Warning, $"Could not load data: {ex.Message}");
            }
            catch (Exception ex)
            {
                AddRuntimeMessage(GH_RuntimeMessageLevel.Warning, $"Could not load data: {ex.Message}");
            }
        }

        return base.Read(reader);
    }
}
