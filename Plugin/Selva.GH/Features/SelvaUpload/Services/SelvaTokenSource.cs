#nullable enable
using System;
using System.Threading;
using System.Threading.Tasks;

namespace Selva.GH.Features.SelvaUpload.Services;

/// <summary>What the token endpoint hands out: a Selva key, or an IdP access token with Selva's refresh envelope.</summary>
public sealed record SelvaTokenSet(string AccessToken, string? RefreshToken, DateTimeOffset? ExpiresAt);

/// <summary>Where <see cref="SelvaApiClient" /> gets the bearer for each request.</summary>
public interface ISelvaTokenSource
{
    Task<string?> GetAsync(CancellationToken ct);

    /// <summary>A fresh token after Selva refused <paramref name="rejected" />; null when none can be had.</summary>
    Task<string?> RenewAsync(string rejected, CancellationToken ct);
}

/// <summary>A Selva key, or no token at all: nothing to renew.</summary>
public sealed class StaticTokenSource : ISelvaTokenSource
{
    private readonly string? _token;

    public StaticTokenSource(string? token)
    {
        _token = token;
    }

    public Task<string?> GetAsync(CancellationToken ct)
    {
        return Task.FromResult(_token);
    }

    public Task<string?> RenewAsync(string rejected, CancellationToken ct)
    {
        return Task.FromResult<string?>(null);
    }
}
