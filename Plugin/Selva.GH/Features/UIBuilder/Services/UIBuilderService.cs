using System;
using Rhino;
using Selva.GH.Features.UIBuilder.Services.Communication;
using Selva.GH.Features.UIBuilder.Services.Schema;

namespace Selva.GH.Features.UIBuilder.Services;

public class UIBuilderService : IDisposable
{
    public UIBuilderService(string sessionId, Version pluginVersion)
    {
        SessionId = sessionId;
        PluginVersion = pluginVersion;
        InitializeServices();
    }

    public SchemaSynchronizer SchemaSynchronizer { get; private set; }
    public GeometryPicks GeometryPicks { get; private set; }
    public TriggerPresses TriggerPresses { get; private set; }
    public ValueApplicator ValueApplicator { get; private set; }
    public ValueCollector ValueCollector { get; private set; }
    public ComponentStateManager StateManager { get; private set; }
    public WebSocketTransport WebSocketTransport { get; private set; }
    public LocalWebServer WebServer { get; private set; }
    public DocumentEventManager EventManager { get; private set; }
    public SchemaCleanupService CleanupService { get; private set; }

    public SchemaArchiveSerializer PersistenceService { get; private set; }
    public ServerLifecycleManager ServerManager { get; private set; }
    public BridgeOrchestrator BridgeService { get; private set; }
    public DocumentSynchronizationService DocumentSyncService { get; private set; }
    public SelvaUploadCoordinator SelvaUpload { get; private set; }
    public AppExportCoordinator AppExport { get; private set; }

    public string SessionId { get; }

    /// <summary>
    ///     What a page must send before the bridge talks to it. Travels only in the fragment of the
    ///     page URL (the URL output and the Open UI menu items); never logged.
    /// </summary>
    public string BridgeSecret { get; } = BridgeAccess.NewSecret();

    public Version PluginVersion { get; }

    public void Dispose()
    {
        BridgeService?.Dispose();
        SelvaUpload?.Dispose();
        AppExport?.Dispose();
        DocumentSyncService?.Dispose();
        ServerManager?.Dispose();
        WebSocketTransport?.Dispose();
        WebServer?.Dispose();
        EventManager?.Dispose();
    }

    private void InitializeServices()
    {
        SchemaSynchronizer = new SchemaSynchronizer(SessionId);
        ValueApplicator = new ValueApplicator();
        GeometryPicks = new GeometryPicks();
        TriggerPresses = new TriggerPresses();
        ValueCollector = new ValueCollector(GeometryPicks);
        StateManager = new ComponentStateManager();
        WebSocketTransport = new WebSocketTransport(SessionId, BridgeSecret,
            callback => RhinoApp.InvokeOnUiThread(callback),
            () => RhinoDoc.ActiveDoc?.ModelUnitSystem.ToString(),
            new EtoHostFileDialogs());

        WebServer = new LocalWebServer();

        var perf = new BridgePerf();
        EventManager = new DocumentEventManager(SchemaSynchronizer, ValueCollector, WebSocketTransport, perf);
        CleanupService = new SchemaCleanupService();

        PersistenceService = new SchemaArchiveSerializer(PluginVersion);
        ServerManager = new ServerLifecycleManager(WebServer, WebSocketTransport, () => EventManager.CurrentDocument);
        BridgeService = new BridgeOrchestrator(
            WebSocketTransport,
            SchemaSynchronizer,
            ValueApplicator,
            ValueCollector,
            StateManager,
            EventManager,
            GeometryPicks,
            TriggerPresses,
            perf,
            PluginVersion,
            SessionId
        );
        SelvaUpload = new SelvaUploadCoordinator(WebSocketTransport);
        AppExport = new AppExportCoordinator(WebSocketTransport, SessionId);
        DocumentSyncService = new DocumentSynchronizationService(
            EventManager,
            SchemaSynchronizer,
            WebSocketTransport,
            CleanupService
        );
    }
}
