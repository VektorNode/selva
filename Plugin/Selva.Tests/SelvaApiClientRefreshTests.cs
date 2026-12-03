using System.Net;
using System.Net.Http;
using System.Text;
using Selva.GH.Features.SelvaUpload.Services;
using static Selva.Tests.SelvaApiClientTests;

namespace Selva.Tests;

/// <summary>An instance on Microsoft Entra ID: Microsoft's access token plus Selva's refresh envelope.</summary>
public class SelvaApiClientRefreshTests
{
    private const string Origin = "https://selva.example.com";
    private const string TokenEndpoint = "https://selva.example.com/oauth/token";

    [Fact]
    public async Task RedeemCode_TakesANonKeyToken_OnlyWithARefreshToken()
    {
        var handler = new FakeHandler(_ => Json(200,
            @"{ ""access_token"": ""eyJ.ms.token"", ""token_type"": ""Bearer"", ""expires_in"": 3600,
                ""refresh_token"": ""envelope-1"" }"));
        using var client = new SelvaApiClient(Origin, null, "ua", handler);

        var set = await client.RedeemCodeAsync(TokenEndpoint, "c", "http://127.0.0.1:5000/callback", "v",
            CancellationToken.None);

        Assert.Equal("eyJ.ms.token", set.AccessToken);
        Assert.Equal("envelope-1", set.RefreshToken);
        Assert.InRange(set.ExpiresAt!.Value, DateTimeOffset.UtcNow.AddMinutes(59), DateTimeOffset.UtcNow.AddMinutes(61));
    }

    [Theory]
    [InlineData(@"{ ""access_token"": ""eyJ.ms.token"", ""token_type"": ""Bearer"" }")]
    [InlineData(@"{ ""access_token"": ""eyJ ms token"", ""token_type"": ""Bearer"", ""refresh_token"": ""e"" }")]
    [InlineData(@"{ ""access_token"": ""eyJ.ms.token"", ""token_type"": ""mac"", ""refresh_token"": ""e"" }")]
    public async Task RedeemCode_RefusesANonKeyTokenWithoutARefreshTokenOrWithWhitespace(string body)
    {
        var handler = new FakeHandler(_ => Json(200, body));
        using var client = new SelvaApiClient(Origin, null, "ua", handler);

        await Assert.ThrowsAsync<SelvaApiException>(() => client.RedeemCodeAsync(TokenEndpoint, "c",
            "http://127.0.0.1:5000/callback", "v", CancellationToken.None));
    }

    [Fact]
    public async Task RedeemCode_RefusesAnOversizedToken()
    {
        var huge = new string('a', 16 * 1024 + 1);
        var handler = new FakeHandler(_ => Json(200,
            $@"{{ ""access_token"": ""{huge}"", ""token_type"": ""Bearer"", ""refresh_token"": ""e"" }}"));
        using var client = new SelvaApiClient(Origin, null, "ua", handler);

        await Assert.ThrowsAsync<SelvaApiException>(() => client.RedeemCodeAsync(TokenEndpoint, "c",
            "http://127.0.0.1:5000/callback", "v", CancellationToken.None));
    }

    [Fact]
    public async Task Refresh_PostsTheEnvelopeAndReturnsTheRotatedOne()
    {
        var handler = new FakeHandler(_ => Json(200,
            @"{ ""access_token"": ""eyJ.next"", ""token_type"": ""Bearer"", ""expires_in"": 3600,
                ""refresh_token"": ""envelope-2"" }"));
        using var client = new SelvaApiClient(Origin, null, "ua", handler);

        var set = await client.RefreshAsync(TokenEndpoint, "envelope-1", CancellationToken.None);

        Assert.Equal("envelope-2", set.RefreshToken);
        var request = Assert.Single(handler.Requests);
        Assert.Null(request.Authorization);
        Assert.Equal("grant_type=refresh_token&client_id=selva-grasshopper&refresh_token=envelope-1", request.Body);
    }

    [Fact]
    public async Task Refresh_InvalidGrant_MeansTheSignInEnded_AnOutageDoesNot()
    {
        var revoked = new FakeHandler(_ =>
            Json(400, @"{ ""error"": ""invalid_grant"", ""error_description"": ""Sign in again."" }"));
        using (var client = new SelvaApiClient(Origin, null, "ua", revoked))
        {
            var ex = await Assert.ThrowsAsync<SelvaApiException>(() =>
                client.RefreshAsync(TokenEndpoint, "e", CancellationToken.None));
            Assert.True(ex.GrantRevoked);
        }

        var down = new FakeHandler(_ =>
            Json(503, @"{ ""error"": ""temporarily_unavailable"", ""error_description"": ""Later."" }"));
        using (var client = new SelvaApiClient(Origin, null, "ua", down))
        {
            var ex = await Assert.ThrowsAsync<SelvaApiException>(() =>
                client.RefreshAsync(TokenEndpoint, "e", CancellationToken.None));
            Assert.False(ex.GrantRevoked);
        }
    }

    [Fact]
    public async Task InvalidToken_IsRetriedOnceWithTheRenewedToken()
    {
        var handler = new FakeHandler(request =>
            request.Headers.Authorization?.Parameter == "new" ? Json(200, "{}") : InvalidToken());
        var tokens = new FakeTokens("old", "new");
        using var client = SelvaApiClient.WithTokenSource(Origin, tokens, "ua", handler);

        await client.GetJsonAsync("/api/v1/me", CancellationToken.None);

        Assert.Equal(new[] { "Bearer old", "Bearer new" }, handler.Requests.Select(r => r.Authorization));
        Assert.Equal(new[] { "old" }, tokens.Rejected);
    }

    [Fact]
    public async Task ASecondInvalidToken_IsNotRetriedAgain()
    {
        var handler = new FakeHandler(_ => InvalidToken());
        using var client = SelvaApiClient.WithTokenSource(Origin, new FakeTokens("old", "new"), "ua", handler);

        var ex = await Assert.ThrowsAsync<SelvaApiException>(() =>
            client.GetJsonAsync("/api/v1/me", CancellationToken.None));

        Assert.True(ex.InvalidToken);
        Assert.Equal(2, handler.Requests.Count);
    }

    [Fact]
    public async Task AKey_IsNeverRetried()
    {
        var handler = new FakeHandler(_ => InvalidToken());
        using var client = new SelvaApiClient(Origin, "selva_key", "ua", handler);

        await Assert.ThrowsAsync<SelvaApiException>(() => client.GetJsonAsync("/api/v1/me", CancellationToken.None));

        Assert.Single(handler.Requests);
    }

    [Fact]
    public async Task Multipart_IsRebuiltForTheRetry()
    {
        var built = 0;
        var handler = new FakeHandler(request =>
            request.Headers.Authorization?.Parameter == "new" ? Json(200, "{}") : InvalidToken());
        using var client = SelvaApiClient.WithTokenSource(Origin, new FakeTokens("old", "new"), "ua", handler);

        await client.PostMultipartAsync("/api/v1/definitions", () =>
        {
            built++;
            return new MultipartFormDataContent { { new ByteArrayContent(new byte[] { 1 }), "file", "a.gh" } };
        }, CancellationToken.None);

        Assert.Equal(2, built);
        Assert.Equal(2, handler.Requests.Count);
        Assert.Equal(handler.Requests[0].IdempotencyKey, handler.Requests[1].IdempotencyKey);
    }

    private static HttpResponseMessage Json(int status, string body) =>
        new((HttpStatusCode)status) { Content = new StringContent(body, Encoding.UTF8, "application/json") };

    private static HttpResponseMessage InvalidToken()
    {
        var response = Json(401, @"{ ""message"": ""This access token is invalid or expired."" }");
        response.Headers.WwwAuthenticate.ParseAdd("Bearer error=\"invalid_token\"");
        return response;
    }

    private sealed class FakeTokens : ISelvaTokenSource
    {
        private readonly string _renewed;
        private string _current;

        public FakeTokens(string current, string renewed)
        {
            _current = current;
            _renewed = renewed;
        }

        public List<string> Rejected { get; } = new();

        public Task<string?> GetAsync(CancellationToken ct) => Task.FromResult<string?>(_current);

        public Task<string?> RenewAsync(string rejected, CancellationToken ct)
        {
            Rejected.Add(rejected);
            _current = _renewed;
            return Task.FromResult<string?>(_renewed);
        }
    }
}
