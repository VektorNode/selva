using System.Net;
using System.Net.Http;
using System.Security.Cryptography;
using System.Text;
using Newtonsoft.Json.Linq;
using Selva.GH.Features.SelvaUpload.Services;

namespace Selva.Tests;

/// <summary>
///     The account manager against a fake Selva and a fake browser that follows the authorize URL
///     back to the plugin's loopback listener, the way a real one would after the user approves.
/// </summary>
public sealed class SelvaAccountManagerTests : IDisposable
{
    private const string Origin = "https://selva.example.com";
    private const string IssuedKey = "selva_Abc123XYZabc123XYZabc123XYZabc1GCgGf";

    private readonly string _dir = Path.Combine(Path.GetTempPath(), "selva-manager-" + Guid.NewGuid());
    private readonly FakeSelva _selva = new();
    private readonly MemoryCredentialStore _os = new();

    public void Dispose()
    {
        if (Directory.Exists(_dir))
        {
            Directory.Delete(_dir, true);
        }
    }

    private readonly List<string> _confirmed = new();
    private bool _confirmNewOrigins = true;

    private SelvaAccountManager Manager(Action<string>? browser = null, ICredentialStore? store = null,
        Func<DateTimeOffset>? now = null) =>
        new(store ?? _os, Path.Combine(_dir, "accounts.json"), () => _selva, "ua",
            browser ?? (url => Approve(url)),
            host =>
            {
                _confirmed.Add(host);
                return Task.FromResult(_confirmNewOrigins);
            },
            now ?? (() => DateTimeOffset.Parse("2026-01-01T00:00:00Z")));

    private async Task<SelvaAccountManager> SignedIn()
    {
        var manager = Manager();
        await manager.ConnectAsync(Origin, CancellationToken.None);
        await manager.SignInAsync(CancellationToken.None);
        return manager;
    }

    [Fact]
    public async Task Connect_RemembersTheNormalisedInstance()
    {
        var manager = Manager();
        await manager.ConnectAsync("Selva.Example.com/library", CancellationToken.None);

        var account = manager.Snapshot();
        Assert.Equal(Origin, account.Origin);
        Assert.Equal("signedOut", account.Status);
        Assert.Null(account.Message);
    }

    [Fact]
    public async Task Connect_ToSomethingThatIsNotSelva_SaysSoAndKeepsThePreviousInstance()
    {
        var manager = Manager();
        await manager.ConnectAsync(Origin, CancellationToken.None);
        _selva.MetadataStatus = HttpStatusCode.NotFound;

        await manager.ConnectAsync("https://other.example.com", CancellationToken.None);

        var account = manager.Snapshot();
        Assert.Equal(Origin, account.Origin);
        Assert.NotNull(account.Message);
    }

    [Fact]
    public async Task Connect_ToAnInstanceThisMachineNeverUsed_IsConfirmedInRhinoFirst()
    {
        var manager = Manager();
        await manager.ConnectAsync(Origin, CancellationToken.None);
        Assert.Equal(new[] { "selva.example.com" }, _confirmed);

        _confirmNewOrigins = false;
        var before = _selva.Requests;
        await manager.ConnectAsync("https://other.example.com", CancellationToken.None);
        Assert.Equal(before, _selva.Requests);
        Assert.Equal(Origin, manager.Snapshot().Origin);
        Assert.NotNull(manager.Snapshot().Message);

        await manager.ConnectAsync(Origin, CancellationToken.None);
        Assert.Equal(new[] { "selva.example.com", "other.example.com" }, _confirmed);
        Assert.Equal(Origin, manager.Snapshot().Origin);
    }

    [Fact]
    public async Task SignIn_ThroughTheBrowser_StoresTheKeyAndShowsWhoAndWhere()
    {
        var manager = Manager();
        await manager.ConnectAsync(Origin, CancellationToken.None);

        await manager.SignInAsync(CancellationToken.None);

        var account = manager.Snapshot();
        Assert.Null(account.Message);
        Assert.Equal("signedIn", account.Status);
        Assert.Equal("ada@example.com", account.User!.Email);
        Assert.Equal("Studio", account.Org!.Name);
        Assert.Equal("2026-02-14T12:00:00Z", account.ExpiresAt);
        Assert.Empty(account.ExtraScopes);
        Assert.Equal(IssuedKey, _os.Load(Origin));
        Assert.True(_selva.VerifierMatchedChallenge);
        Assert.DoesNotContain("selva_", Newtonsoft.Json.JsonConvert.SerializeObject(account));
        Assert.DoesNotContain("selva_", File.ReadAllText(Path.Combine(_dir, "accounts.json")));
    }

    [Fact]
    public async Task SignIn_AsksForUploadOnlyWithPkceAndThisInstanceAsResource()
    {
        string? opened = null;
        var manager = Manager(url =>
        {
            opened = url;
            Approve(url);
        });
        await manager.ConnectAsync(Origin, CancellationToken.None);
        await manager.SignInAsync(CancellationToken.None);

        Assert.StartsWith("https://selva.example.com/oauth/authorize?", opened);
        Assert.Contains("client_id=selva-grasshopper", opened);
        Assert.Contains("scope=upload%20create_projects", opened);
        Assert.Contains("code_challenge_method=S256", opened);
        Assert.Contains("resource=https%3A%2F%2Fselva.example.com", opened);
        Assert.Contains("redirect_uri=http%3A%2F%2F127.0.0.1%3A", opened);
    }

    // -------------------------------------------------------------------------
    // Whether Selva still takes the key
    // -------------------------------------------------------------------------

    [Fact]
    public async Task SignIn_LeavesTheKeyVerified()
    {
        var manager = await SignedIn();
        Assert.True(manager.Snapshot().Verified);
    }

    [Fact]
    public async Task AfterARestart_TheKeyIsUnverifiedUntilSelvaAcceptsIt()
    {
        await SignedIn();
        var next = Manager();
        Assert.Equal("signedIn", next.Snapshot().Status);
        Assert.False(next.Snapshot().Verified);

        await next.VerifyAsync(CancellationToken.None);
        Assert.True(next.Snapshot().Verified);
    }

    [Fact]
    public async Task Verify_RecordsTheTokenIdOfAnOlderSignIn()
    {
        await SignedIn();
        var path = Path.Combine(_dir, "accounts.json");
        var file = JObject.Parse(File.ReadAllText(path));
        foreach (var account in file["accounts"]!)
        {
            ((JObject)account).Remove("tokenId");
        }

        File.WriteAllText(path, file.ToString());
        var next = Manager();
        Assert.Null(next.Session()!.Record.TokenId);

        await next.VerifyAsync(CancellationToken.None);

        Assert.Equal("token-1", next.Session()!.Record.TokenId);
    }

    [Fact]
    public async Task Verify_RefusedHolder_KeepsTheKeyAndSaysWhy()
    {
        var manager = await SignedIn();
        _selva.MeStatus = HttpStatusCode.Forbidden;

        await manager.VerifyAsync(CancellationToken.None);

        var account = manager.Snapshot();
        Assert.Equal("signedIn", account.Status);
        Assert.False(account.Verified);
        Assert.Contains("no longer use API tokens", account.Message);
        Assert.Equal(IssuedKey, _os.Load(Origin));
    }

    [Fact]
    public async Task Verify_RefusedHolder_CanStillSignOut()
    {
        var manager = await SignedIn();
        _selva.MeStatus = HttpStatusCode.Forbidden;
        await manager.VerifyAsync(CancellationToken.None);

        await manager.SignOutAsync(CancellationToken.None);

        Assert.True(_selva.Revoked);
        Assert.Equal("signedOut", manager.Snapshot().Status);
    }

    [Fact]
    public async Task Verify_InvalidKey_ForgetsIt()
    {
        var manager = await SignedIn();
        _selva.MeStatus = HttpStatusCode.Unauthorized;

        await manager.VerifyAsync(CancellationToken.None);

        Assert.Equal("signedOut", manager.Snapshot().Status);
        Assert.Null(_os.Load(Origin));
    }

    [Fact]
    public async Task Verify_WhenSelvaCannotBeReached_KeepsTheLastVerdict()
    {
        var manager = await SignedIn();
        _selva.MeUnreachable = true;

        await manager.VerifyAsync(CancellationToken.None);

        Assert.True(manager.Snapshot().Verified);
        Assert.Equal(IssuedKey, _os.Load(Origin));
    }

    [Fact]
    public async Task PastedKey_ThatCannotUpload_IsKeptButNotVerified()
    {
        _selva.Scopes = new[] { "read:all" };
        var manager = Manager();
        await manager.ConnectAsync(Origin, CancellationToken.None);

        await manager.UseApiKeyAsync(Origin, IssuedKey, CancellationToken.None);

        var account = manager.Snapshot();
        Assert.Equal("signedIn", account.Status);
        Assert.False(account.Verified);
        Assert.Contains("can't upload", account.Message);
    }

    [Fact]
    public async Task SignIn_DeniedInTheBrowser_ReadsAsCancelled()
    {
        var manager = Manager(url => Callback(url, "error=access_denied"));
        await manager.ConnectAsync(Origin, CancellationToken.None);

        await manager.SignInAsync(CancellationToken.None);

        var account = manager.Snapshot();
        Assert.Equal("signedOut", account.Status);
        Assert.Contains("cancelled", account.Message);
        Assert.Null(_os.Load(Origin));
    }

    [Fact]
    public async Task SignIn_AnsweredByAnotherIssuer_StoresNothing()
    {
        var manager = Manager(url => Callback(url, "code=the-code", issuer: "https://evil.example"));
        await manager.ConnectAsync(Origin, CancellationToken.None);

        await manager.SignInAsync(CancellationToken.None);

        Assert.Equal("signedOut", manager.Snapshot().Status);
        Assert.Null(_os.Load(Origin));
        Assert.False(_selva.TokenEndpointCalled);
    }

    [Fact]
    public async Task SignIn_CancelledFromTheWebUi_StopsWaiting()
    {
        SelvaAccountManager? manager = null;
        manager = Manager(_ => Task.Run(async () =>
        {
            await Task.Delay(50);
            manager!.Cancel();
        }));
        await manager.ConnectAsync(Origin, CancellationToken.None);

        await manager.SignInAsync(CancellationToken.None);

        Assert.Equal("Sign-in was cancelled.", manager.Snapshot().Message);
    }

    [Fact]
    public async Task SignIn_WhenTheOsStoreRefuses_KeepsTheKeyForThisSessionAndSaysSo()
    {
        var manager = Manager(store: new RefusingStore());
        await manager.ConnectAsync(Origin, CancellationToken.None);

        await manager.SignInAsync(CancellationToken.None);

        var account = manager.Snapshot();
        Assert.Equal("signedIn", account.Status);
        Assert.Equal("memory", account.Storage);
    }

    [Fact]
    public async Task PastedKey_WithMoreThanUploadRights_IsAcceptedWithAWarning()
    {
        _selva.Scopes = new[] { "read:all", "write:all" };
        var manager = Manager();
        await manager.ConnectAsync(Origin, CancellationToken.None);

        await manager.UseApiKeyAsync(Origin, "  " + IssuedKey + "\n", CancellationToken.None);

        var account = manager.Snapshot();
        Assert.Equal("signedIn", account.Status);
        Assert.Equal(new[] { "write:all" }, account.ExtraScopes);
    }

    [Fact]
    public async Task PastedKey_ThatIsMalformed_IsRefusedBeforeAnythingIsSent()
    {
        var manager = Manager();
        await manager.ConnectAsync(Origin, CancellationToken.None);
        var before = _selva.Requests;

        await manager.UseApiKeyAsync(Origin, "selva_typo", CancellationToken.None);

        Assert.Equal(before, _selva.Requests);
        Assert.Equal("signedOut", manager.Snapshot().Status);
        Assert.NotNull(manager.Snapshot().Message);
    }

    // The dialog named one instance; another page may have switched the active one meanwhile.
    [Fact]
    public async Task PastedKey_GoesOnlyToTheInstanceTheDialogNamed()
    {
        var manager = Manager();
        await manager.ConnectAsync("https://other.example.com", CancellationToken.None);
        var before = _selva.Requests;

        await manager.UseApiKeyAsync(Origin, IssuedKey, CancellationToken.None);

        Assert.Equal(before, _selva.Requests);
        Assert.Equal("signedOut", manager.Snapshot().Status);
        Assert.NotNull(manager.Snapshot().Message);
    }

    [Fact]
    public async Task SignOut_RevokesTheKeyAtSelvaAndForgetsIt()
    {
        var manager = Manager();
        await manager.ConnectAsync(Origin, CancellationToken.None);
        await manager.SignInAsync(CancellationToken.None);

        await manager.SignOutAsync(CancellationToken.None);

        Assert.True(_selva.Revoked);
        Assert.Null(_os.Load(Origin));
        Assert.Equal("signedOut", manager.Snapshot().Status);
        Assert.Null(manager.Snapshot().Message);
        Assert.Equal(new[] { Origin }, manager.Snapshot().KnownOrigins);
    }

    [Fact]
    public async Task SignOut_WhenSelvaCannotBeReached_ForgetsAnywayAndSaysTheKeyStaysValid()
    {
        var manager = Manager();
        await manager.ConnectAsync(Origin, CancellationToken.None);
        await manager.SignInAsync(CancellationToken.None);
        _selva.RevokeStatus = HttpStatusCode.BadGateway;

        await manager.SignOutAsync(CancellationToken.None);

        Assert.Null(_os.Load(Origin));
        Assert.Contains("/team/tokens", manager.Snapshot().Message);
    }

    [Fact]
    public async Task ExpiredSignIn_IsDroppedWhenUsed()
    {
        var now = DateTimeOffset.Parse("2026-01-01T00:00:00Z");
        var manager = Manager(now: () => now);
        await manager.ConnectAsync(Origin, CancellationToken.None);
        await manager.SignInAsync(CancellationToken.None);
        Assert.NotNull(manager.Session());

        now = DateTimeOffset.Parse("2026-03-01T00:00:00Z");

        Assert.Null(manager.Session());
        Assert.Null(_os.Load(Origin));
        Assert.Contains("ran out", manager.Snapshot().Message);
    }

    [Fact]
    public async Task SignIn_SurvivesARestartThroughTheOsStore()
    {
        var first = Manager();
        await first.ConnectAsync(Origin, CancellationToken.None);
        await first.SignInAsync(CancellationToken.None);

        var second = Manager();

        Assert.Equal("signedIn", second.Snapshot().Status);
        Assert.Equal(IssuedKey, second.Session()!.Token);
    }

    // -------------------------------------------------------------------------
    // An instance on Microsoft Entra ID
    // -------------------------------------------------------------------------

    private async Task<SelvaAccountManager> BrokeredSignIn(Func<DateTimeOffset>? now = null)
    {
        _selva.Brokered = true;
        var manager = Manager(now: now);
        await manager.ConnectAsync(Origin, CancellationToken.None);
        await manager.SignInAsync(CancellationToken.None);
        return manager;
    }

    [Fact]
    public async Task RefreshSignIn_StoresTheEnvelopeNeverTheAccessToken()
    {
        var manager = await BrokeredSignIn();

        var account = manager.Snapshot();
        Assert.Equal("signedIn", account.Status);
        Assert.Null(account.Message);
        Assert.Null(account.ExpiresAt);
        Assert.False(account.ApiKeys);
        Assert.Equal("env-1", _os.Load(Origin));
        Assert.Null(manager.Session()!.Token);
        var file = File.ReadAllText(Path.Combine(_dir, "accounts.json"));
        Assert.DoesNotContain("ms.at", file);
        Assert.DoesNotContain("env-", file);
    }

    [Fact]
    public async Task RefreshSignIn_RenewsAnAccessTokenAboutToExpire_AndRotatesTheEnvelope()
    {
        var clock = DateTimeOffset.UtcNow;
        var manager = await BrokeredSignIn(() => clock);
        var session = manager.Session()!;
        Assert.Equal("ms.at.1", await session.Tokens.GetAsync(CancellationToken.None));

        clock = clock.AddMinutes(59.5);
        Assert.Equal("ms.at.2", await session.Tokens.GetAsync(CancellationToken.None));
        Assert.Equal(1, _selva.RefreshCalls);
        Assert.Equal("env-2", _os.Load(Origin));
    }

    [Fact]
    public async Task RefreshSignIn_TwoRequestsAfterARestart_RenewOnce()
    {
        await BrokeredSignIn();
        var restarted = Manager();
        var session = restarted.Session()!;

        var both = await Task.WhenAll(session.Tokens.GetAsync(CancellationToken.None),
            session.Tokens.GetAsync(CancellationToken.None));

        Assert.Equal(1, _selva.RefreshCalls);
        Assert.Equal(both[0], both[1]);
    }

    [Fact]
    public async Task RefreshSignIn_KeepsItsSignInIdAcrossRenewals()
    {
        var manager = await BrokeredSignIn();
        var before = manager.Session()!.SignInId;

        var restarted = Manager();
        await restarted.Session()!.Tokens.GetAsync(CancellationToken.None);

        Assert.NotNull(before);
        Assert.NotEqual("token-1", before);
        Assert.Equal(before, restarted.Session()!.SignInId);
    }

    [Fact]
    public async Task RefreshSignIn_EndedAtSelva_IsForgottenWithTheReason()
    {
        await BrokeredSignIn();
        _selva.RefreshStatus = HttpStatusCode.BadRequest;
        var restarted = Manager();

        Assert.Null(await restarted.Session()!.Tokens.GetAsync(CancellationToken.None));

        var account = restarted.Snapshot();
        Assert.Equal("signedOut", account.Status);
        Assert.Contains("ended", account.Message);
        Assert.Null(_os.Load(Origin));
    }

    [Fact]
    public async Task RefreshSignIn_WhenSelvaIsDown_KeepsTheAccount()
    {
        await BrokeredSignIn();
        _selva.RefreshStatus = HttpStatusCode.ServiceUnavailable;
        var restarted = Manager();

        await Assert.ThrowsAsync<SelvaApiException>(() =>
            restarted.Session()!.Tokens.GetAsync(CancellationToken.None));

        Assert.Equal("signedIn", restarted.Snapshot().Status);
        Assert.Equal("env-1", _os.Load(Origin));
    }

    [Fact]
    public async Task RefreshSignIn_SignOut_SendsNothingAndForgets()
    {
        var manager = await BrokeredSignIn();
        var before = _selva.Requests;

        await manager.SignOutAsync(CancellationToken.None);

        Assert.Equal(before, _selva.Requests);
        Assert.Equal("signedOut", manager.Snapshot().Status);
        Assert.Null(_os.Load(Origin));
    }

    [Fact]
    public async Task PastedKey_OnAnInstanceThatSignsInWithMicrosoft_IsRefusedBeforeAnythingIsSent()
    {
        _selva.Brokered = true;
        var manager = Manager();
        await manager.ConnectAsync(Origin, CancellationToken.None);
        Assert.False(manager.Snapshot().ApiKeys);
        var before = _selva.Requests;

        await manager.UseApiKeyAsync(Origin, IssuedKey, CancellationToken.None);

        Assert.Equal(before, _selva.Requests);
        Assert.Contains("Microsoft", manager.Snapshot().Message);
    }

    // -------------------------------------------------------------------------
    // Fake browser
    // -------------------------------------------------------------------------

    private void Approve(string authorizeUrl) => Callback(authorizeUrl, "code=the-code");

    private void Callback(string authorizeUrl, string result, string issuer = Origin)
    {
        var query = new Uri(authorizeUrl).Query.TrimStart('?').Split('&')
            .Select(p => p.Split('='))
            .ToDictionary(p => p[0], p => Uri.UnescapeDataString(p[1]));
        _selva.Challenge = query["code_challenge"];

        var redirect = query["redirect_uri"];
        var target = $"{redirect}?{result}&state={Uri.EscapeDataString(query["state"])}" +
                     $"&iss={Uri.EscapeDataString(issuer)}";
        _ = Task.Run(async () =>
        {
            using var http = new HttpClient();
            await http.GetAsync(target);
        });
    }

    // -------------------------------------------------------------------------
    // Fake Selva
    // -------------------------------------------------------------------------

    private sealed class RefusingStore : ICredentialStore
    {
        public string Kind => "keychain";
        public bool TrySave(string origin, string secret) => false;
        public string? Load(string origin) => null;
        public void Delete(string origin) { }
    }

    private sealed class FakeSelva : HttpMessageHandler
    {
        public HttpStatusCode MetadataStatus = HttpStatusCode.OK;
        public HttpStatusCode RevokeStatus = HttpStatusCode.NoContent;
        public string[] Scopes = { "upload:all", "create_projects:all" };
        public HttpStatusCode MeStatus = HttpStatusCode.OK;
        public bool MeUnreachable;
        public string? Challenge;
        public bool VerifierMatchedChallenge;
        public bool TokenEndpointCalled;
        public bool Revoked;
        public int Requests;

        // An instance on Microsoft Entra ID: tokens are `ms.at.<n>`, envelopes `env-<n>`.
        public bool Brokered;
        public HttpStatusCode RefreshStatus = HttpStatusCode.OK;
        public int RefreshCalls;
        public string? Envelope;
        public string? LiveAccess;
        public int Issued;

        protected override async Task<HttpResponseMessage> SendAsync(HttpRequestMessage request,
            CancellationToken cancellationToken)
        {
            Interlocked.Increment(ref Requests);
            var path = request.RequestUri!.AbsolutePath;
            var origin = request.RequestUri.GetLeftPart(UriPartial.Authority);
            var bearer = request.Headers.Authorization?.Parameter;
            var authorized = Brokered ? bearer != null && bearer == LiveAccess : bearer == IssuedKey;

            switch (request.Method.Method, path)
            {
                case ("GET", "/.well-known/oauth-authorization-server"):
                    return MetadataStatus != HttpStatusCode.OK
                        ? new HttpResponseMessage(MetadataStatus)
                        : Json(new JObject
                        {
                            ["issuer"] = origin,
                            ["authorization_endpoint"] = origin + "/oauth/authorize",
                            ["token_endpoint"] = origin + "/oauth/token",
                            ["code_challenge_methods_supported"] = new JArray("S256"),
                            ["scopes_supported"] = new JArray("read", "solve", "upload"),
                            ["grant_types_supported"] = Brokered
                                ? new JArray("authorization_code", "refresh_token")
                                : new JArray("authorization_code"),
                            ["selva_api_keys_supported"] = Brokered ? false : null
                        });

                case ("POST", "/oauth/token"):
                {
                    TokenEndpointCalled = true;
                    var form = (await request.Content!.ReadAsStringAsync()).Split('&')
                        .Select(p => p.Split('='))
                        .ToDictionary(p => p[0], p => Uri.UnescapeDataString(p[1]));
                    if (form["grant_type"] == "refresh_token")
                    {
                        Interlocked.Increment(ref RefreshCalls);
                        if (RefreshStatus == HttpStatusCode.BadRequest || form["refresh_token"] != Envelope)
                        {
                            return Json(new JObject { ["error"] = "invalid_grant", ["error_description"] = "Sign in again." },
                                HttpStatusCode.BadRequest);
                        }

                        return RefreshStatus != HttpStatusCode.OK
                            ? Json(new JObject { ["error"] = "temporarily_unavailable" }, RefreshStatus)
                            : BrokeredPair();
                    }

                    using var sha = SHA256.Create();
                    var computed = Convert.ToBase64String(sha.ComputeHash(Encoding.ASCII.GetBytes(form["code_verifier"])))
                        .TrimEnd('=').Replace('+', '-').Replace('/', '_');
                    VerifierMatchedChallenge = computed == Challenge && form["code"] == "the-code" &&
                                               form["client_id"] == "selva-grasshopper";
                    if (VerifierMatchedChallenge && Brokered)
                    {
                        return BrokeredPair();
                    }

                    return VerifierMatchedChallenge
                        ? Json(new JObject
                        {
                            ["access_token"] = IssuedKey, ["token_type"] = "Bearer", ["expires_in"] = 2592000,
                            ["scope"] = "upload"
                        })
                        : Json(new JObject { ["error"] = "invalid_grant" }, HttpStatusCode.BadRequest);
                }

                case ("GET", "/api/v1/me") when authorized && MeUnreachable:
                    throw new HttpRequestException("Connection refused");

                case ("GET", "/api/v1/me") when authorized && MeStatus == HttpStatusCode.Forbidden:
                    return Json(new JObject
                    {
                        ["code"] = "API_TOKEN_HOLDER_REFUSED",
                        ["message"] = "This API token’s owner may no longer use API tokens in this org."
                    }, HttpStatusCode.Forbidden);

                case ("GET", "/api/v1/me") when authorized && MeStatus != HttpStatusCode.OK:
                    return Json(new JObject { ["message"] = "Invalid" }, MeStatus);

                case ("GET", "/api/v1/me") when authorized:
                    return Json(new JObject
                    {
                        ["userId"] = "user-1",
                        ["email"] = "ada@example.com",
                        ["displayName"] = "Ada",
                        ["actingOrgId"] = "org-1",
                        ["apiToken"] = new JObject
                        {
                            ["id"] = "token-1",
                            ["scopes"] = new JArray(Scopes.Cast<object>().ToArray()),
                            ["expiresAt"] = "2026-02-14T12:00:00Z"
                        }
                    });

                case ("GET", "/api/v1/orgs/org-1") when authorized:
                    return Json(new JObject { ["id"] = "org-1", ["name"] = "Studio" });

                case ("DELETE", "/api/v1/me/token") when authorized:
                    Revoked = RevokeStatus == HttpStatusCode.NoContent;
                    return new HttpResponseMessage(RevokeStatus);
            }

            return Json(new JObject { ["message"] = "Unauthorized" }, HttpStatusCode.Unauthorized);
        }

        private HttpResponseMessage BrokeredPair()
        {
            var n = Interlocked.Increment(ref Issued);
            LiveAccess = $"ms.at.{n}";
            Envelope = $"env-{n}";
            return Json(new JObject
            {
                ["access_token"] = LiveAccess, ["token_type"] = "Bearer", ["expires_in"] = 3600,
                ["refresh_token"] = Envelope, ["scope"] = "read upload create_projects"
            });
        }

        private static HttpResponseMessage Json(JObject body, HttpStatusCode status = HttpStatusCode.OK) =>
            new(status) { Content = new StringContent(body.ToString(), Encoding.UTF8, "application/json") };
    }
}
