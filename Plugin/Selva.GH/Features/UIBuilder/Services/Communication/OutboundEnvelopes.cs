using System;
using System.Collections.Generic;
using System.Linq;
using Newtonsoft.Json.Linq;
using Selva.Schema.Models;
using Selva.GH.Features.Display.Services;
using Selva.GH.Features.SolveRuntime.Services;
using Selva.GH.Features.UIBuilder.Services.Schema;
using Selva.Slva;

namespace Selva.GH.Features.UIBuilder.Services.Communication;

/// <summary>
///     Builds the outbound WebSocket message envelopes — the JSON shapes the web UI reads. Pure:
///     given a session id and a payload, returns the object to serialize. No sockets, no Rhino, no
///     transport state (solving-state dedup, binary frames, the live <see cref="WebSocketServer" />
///     all stay in <see cref="WebSocketTransport" />).
///
///     Two envelopes are FLAT rather than wrapped, matching what their TS message types read at
///     the top level instead of under `data:` — wrapping either broke the UI silently in the past:
///     <see cref="ParametersAdded" />'s `availableParams`, and <see cref="MetadataUpdated" />'s
///     `changedParams` (a flat array keyed by parameter id, inputs and outputs mixed — the UI calls
///     `.forEach` on it, which throws on the nested <see cref="DiscoveredParameters" /> shape).
///     The generic <see cref="Wrapped" /> envelope (`{ type, sessionId, data }`) is for the rest,
///     whose TS type reads `msg.data.&lt;field&gt;`.
/// </summary>
public static class OutboundEnvelopes
{
    /// <summary>
    ///     Generic envelope `{ type, sessionId, data }`. Only for messages whose TS type reads
    ///     fields under `msg.data.*` — never for messages that read fields at the top level.
    /// </summary>
    public static object Wrapped(string sessionId, string messageType, object data) =>
        new { type = messageType, sessionId, data };

    /// <summary>
    ///     One live event from a running solve, nested under `event` because the envelope's own
    ///     `type` is taken. Same <see cref="Selva.Schema.Models.SolveEvent" /> the Compute path
    ///     posts to the Selva server, so the browser reads one shape on both transports.
    /// </summary>
    public static object SolveEvent(string sessionId, SolveEvent @event) =>
        new { type = "solveEvent", sessionId, @event };

    // The Selva envelopes nest their payload because each payload type is shared with the
    // generated TS types; none of them carries the token.

    public static object SelvaAccount(string sessionId, SelvaAccount account) =>
        new { type = "selvaAccount", sessionId, account };

    public static object SelvaTargets(string sessionId, SelvaTargets targets) =>
        new { type = "selvaTargets", sessionId, targets };

    public static object SelvaUploadProgress(string sessionId, SelvaUploadProgress progress) =>
        new { type = "selvaUploadProgress", sessionId, progress };

    public static object SelvaUploadResult(string sessionId, SelvaUploadResult result) =>
        new { type = "selvaUploadResult", sessionId, result };

    // The host-file replies go only to the Rhino panel socket that asked. `error` is shown to the
    // user and is null unless the outcome is `failed`.

    /// <summary>
    ///     The answer to a `readLayout` or `applyLayout`: SchemaLayout's JSON result, which carries
    ///     `ok` and `errors` when it refused, the spec when read, and `unplaced` params.
    /// </summary>
    public static object LayoutResult(string sessionId, string requestId, JToken result) =>
        new { type = "layoutResult", sessionId, requestId, result };

    public static object HostSaveFileResult(string sessionId, string requestId, PromptOutcome outcome, string error) =>
        new { type = "hostSaveFileResult", sessionId, requestId, outcome = outcome.WireName(), error };

    public static object HostPickFileResult(string sessionId, string requestId, PromptOutcome outcome, string error) =>
        new { type = "hostPickFileResult", sessionId, requestId, outcome = outcome.WireName(), error };

    /// <summary>The header of a picked file's <see cref="HostFileFrame" />; the file follows it in the same frame.</summary>
    public static object HostPickedFile(string sessionId, string requestId, string name) =>
        new { type = "hostPickedFile", sessionId, requestId, name };

    // The export replies go only to the socket that asked, panel or browser tab.

    /// <summary>The header of an exported app's <see cref="HostFileFrame" />; the Selva app file follows it in the same frame.</summary>
    public static object ExportedApp(string sessionId, string requestId) =>
        new { type = "exportedApp", sessionId, requestId };

    /// <summary>The answer to a `readAppIcon`: the last export's icon as a base64 PNG, null when it had none.</summary>
    public static object AppIcon(string sessionId, string requestId, string icon) =>
        new { type = "appIcon", sessionId, requestId, icon };

    /// <summary>The answer to an `exportApp` that produced no file. `error` is shown to the user.</summary>
    public static object ExportAppFailed(string sessionId, string requestId, string error) =>
        new { type = "exportAppFailed", sessionId, requestId, error };

    /// <summary>
    ///     The answer to a `pickGeometry`. `outcome` is `picked`, `cancelled` or `failed`; `summary`
    ///     ("2 curves") is set when picked, `error` when failed. The geometry itself never leaves
    ///     Grasshopper.
    /// </summary>
    public static object PickGeometryResult(string sessionId, string requestId, Guid paramId,
        PromptOutcome outcome, string summary, string error) =>
        new { type = "pickGeometryResult", sessionId, requestId, paramId, outcome = outcome.WireName(), summary, error };

    /// <summary>
    ///     What a geometry input holds after a clear, sent whether or not the clear went through, so
    ///     every page shows what Grasshopper has. `summary` is null when nothing is picked into it.
    /// </summary>
    public static object GeometrySummary(string sessionId, Guid paramId, string summary) =>
        new { type = "geometrySummary", sessionId, paramId, summary };

    public static object ParametersAdded(string sessionId, DiscoveredParameters availableParams) =>
        new { type = "parametersAdded", sessionId, availableParams };

    public static object CurrentValues(string sessionId, Dictionary<string, object> values) =>
        new { type = "currentValues", sessionId, values };

    public static object SchemaUpdated(string sessionId, UISchema schema, string schemaHash,
        List<Guid> removedIds) =>
        new
        {
            type = "schemaUpdated",
            sessionId,
            schema,
            schemaHash,
            removedIds = removedIds ?? new List<Guid>()
        };

    public static object InitialData(string sessionId, UISchema schema, string schemaHash,
        DiscoveredParameters availableParams, Dictionary<string, object> currentValues, bool isSolving) =>
        new
        {
            type = "initialData",
            sessionId,
            schema,
            schemaHash,
            availableParams,
            currentValues,
            isSolving
        };

    public static object SchemaSaved(string sessionId, bool success, string message) =>
        new { type = "schemaSaved", sessionId, success, message };

    public static object SchemaSaveRejected(string sessionId, UISchema currentSchema, string schemaHash,
        string reason) =>
        new
        {
            type = "schemaSaveRejected",
            sessionId,
            schema = currentSchema,
            schemaHash,
            reason = reason ?? "Schema changed in Grasshopper since you started editing."
        };

    /// <summary>
    ///     A layout change made from the canvas. Carries the new canonical like `schemaUpdated`, plus
    ///     the placements themselves, so an editor with unsaved edits can replay them on its draft
    ///     instead of conflicting with them. A new tab or group arrives with the id the plugin gave
    ///     it, so the replayed draft and the canonical agree.
    /// </summary>
    public static object LayoutPlaced(string sessionId, UISchema schema, string schemaHash,
        IReadOnlyList<LayoutPlacement.Placed> placements, IReadOnlyList<Guid> removedIds, string summary) =>
        new
        {
            type = "layoutPlaced",
            sessionId,
            schema,
            schemaHash,
            placements = (placements ?? Array.Empty<LayoutPlacement.Placed>()).Select(p => new
            {
                paramId = p.ParamId,
                itemType = p.IsOutput ? "output" : "input",
                tabId = p.TabId,
                tabLabel = p.TabLabel,
                groupId = p.GroupId,
                groupLabel = p.GroupLabel
            }).ToList(),
            removedIds = removedIds ?? Array.Empty<Guid>(),
            summary
        };

    /// <summary>The publishable params selected on the canvas, in canvas order.</summary>
    public static object CanvasSelection(string sessionId, IReadOnlyList<Guid> ids) =>
        new { type = "canvasSelection", sessionId, ids = ids ?? Array.Empty<Guid>() };

    /// <summary>Asks the editor to show one layout item: its tab, scrolled to and highlighted.</summary>
    public static object RevealItem(string sessionId, Guid paramId) =>
        new { type = "revealItem", sessionId, paramId };

    public static object SolvingState(string sessionId, bool isSolving) =>
        new { type = "solvingState", sessionId, isSolving };

    public static object RuntimeMessage(string sessionId, string level, string messageText,
        DateTime timestamp) =>
        new { type = "runtimeMessage", sessionId, level, message = messageText, timestamp };

    public static object SyncPreview(string sessionId, SyncDiff syncDiff) =>
        new { type = "syncPreview", sessionId, fromGH = syncDiff.FromGH, toGH = syncDiff.ToGH };

    public static object SyncApplied(string sessionId, bool success, string message) =>
        new
        {
            type = "syncApplied",
            sessionId,
            success,
            message = message ?? (success ? "Sync completed successfully" : "Sync failed")
        };

    /// <summary>
    ///     The `outputs` JSON envelope; binary mesh frames follow separately from the transport.
    ///     `binaryBatchCount` tells the client how many to collect. `displayItems` carries non-mesh
    ///     items (curves, points) as JSON, since they have no binary form; null when there are none,
    ///     so a mesh-only solve stays byte-for-byte identical to before displayItems existed.
    ///     `outcome` is the plugin's verdict on the solve, the same object Rhino.Compute carries
    ///     in its `selva` block, so the browser decodes one shape on both transports.
    /// </summary>
    public static object Outputs(string sessionId, Dictionary<string, object> outputs,
        Dictionary<string, object> fileOutputs, int binaryBatchCount, string modelUnits,
        List<DisplayItem> displayItems, SolveOutcome outcome) =>
        new
        {
            type = "outputs",
            sessionId,
            outputs,
            fileOutputs,
            binaryBatchCount,
            modelUnits,
            displayItems,
            outcome
        };

    /// <summary>
    ///     Flattens <see cref="DiscoveredParameters" /> into the array the UI expects (inputs and
    ///     outputs mixed, keyed by id). Null when there's nothing to report, so the transport can
    ///     skip the broadcast. Entries are dictionaries so an absent optional field is omitted
    ///     entirely — the UI's `!== undefined` checks need a missing key, not an explicit null.
    /// </summary>
    public static object MetadataUpdated(string sessionId, DiscoveredParameters changedParams)
    {
        if (changedParams == null)
        {
            return null;
        }

        var inputCount = changedParams.Inputs?.Count ?? 0;
        var outputCount = changedParams.Outputs?.Count ?? 0;
        if (inputCount == 0 && outputCount == 0)
        {
            return null;
        }

        var flat = new List<Dictionary<string, object>>(inputCount + outputCount);
        if (changedParams.Inputs != null)
        {
            foreach (var i in changedParams.Inputs)
            {
                var item = new Dictionary<string, object>
                {
                    ["id"] = i.Id,
                    ["nickname"] = i.Nickname,
                    ["description"] = i.Description ?? ""
                };
                if (i.Minimum.HasValue) item["minimum"] = i.Minimum.Value;
                if (i.Maximum.HasValue) item["maximum"] = i.Maximum.Value;
                if (i.StepSize.HasValue) item["stepSize"] = i.StepSize.Value;
                if (i.Options != null) item["options"] = i.Options;
                flat.Add(item);
            }
        }

        if (changedParams.Outputs != null)
        {
            foreach (var o in changedParams.Outputs)
            {
                flat.Add(new Dictionary<string, object>
                {
                    ["id"] = o.Id,
                    ["nickname"] = o.Nickname,
                    ["description"] = o.Description ?? ""
                });
            }
        }

        return new { type = "metadataUpdated", sessionId, changedParams = flat };
    }
}
