#nullable enable
using System;
using System.Collections.Generic;
using System.Linq;
using Selva.Schema.Models;

namespace Selva.GH.Features.UIBuilder.Services.Schema;

/// <summary>The nickname a param has on the canvas.</summary>
public sealed record CanvasName(string? Value);

/// <summary>
///     Compares canvas nicknames with the names the layout shows. Descriptions and
///     min/max/stepSize are not synced here.
/// </summary>
public static class SyncDiffBuilder
{
    /// <summary>The lookups return null for a param the canvas no longer has; it is skipped.</summary>
    public static SyncDiff Build(
        UISchema schema, Func<Guid, CanvasName?> findInput, Func<Guid, CanvasName?> findOutput)
    {
        var diff = new SyncDiff();
        var shownNames = new Dictionary<Guid, string?>();
        foreach (var item in SchemaOutputCanonicalizer.GetAllLayoutItems(schema.Layout))
        {
            // Line breaks all share the empty id, and a param can be placed twice: the first wins.
            shownNames.TryAdd(item.ParamId, item.DisplayName);
        }

        foreach (var input in schema.Inputs ?? Enumerable.Empty<SchemaInput>())
        {
            Compare(input.Id, input.Nickname, findInput(input.Id));
        }

        foreach (var output in schema.Outputs ?? Enumerable.Empty<SchemaOutput>())
        {
            Compare(output.Id, output.Nickname, findOutput(output.Id));
        }

        return diff;

        void Compare(Guid id, string? nickname, CanvasName? canvas)
        {
            if (canvas == null)
            {
                return;
            }

            var shown = shownNames.TryGetValue(id, out var name) ? name : nickname;
            if (canvas.Value != shown)
            {
                diff.FromGH.Add(Change(id, canvas.Value, shown, SyncDirection.FromGH));
                diff.ToGH.Add(Change(id, canvas.Value, shown, SyncDirection.ToGH));
            }
        }
    }

    private static SyncChange Change(Guid id, string? canvas, string? shown, SyncDirection direction) => new()
    {
        ParamId = id.ToString(),
        ParamNickname = canvas,
        Field = "nickname",
        GHValue = canvas,
        SchemaValue = shown,
        Direction = direction
    };
}
