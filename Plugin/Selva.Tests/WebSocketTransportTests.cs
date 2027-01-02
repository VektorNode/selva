using System.Collections.Concurrent;
using System.Net.WebSockets;
using System.Text;
using Newtonsoft.Json.Linq;
using Selva.GH.Features.SolveRuntime.Services;
using Selva.GH.Features.UIBuilder.Services;
using Selva.GH.Features.UIBuilder.Services.Communication;

namespace Selva.Tests;

/// <summary>
///     The transport's ordering and threading, over a real socket and a stand-in for Rhino's UI
///     thread. Each rule runs both ways Rhino behaves: on Mac InvokeOnUiThread waits for the
///     callback, on Windows it returns at once.
/// </summary>
public sealed class WebSocketTransportTests : IAsyncLifetime
{
    private const string Session = "session-1";
    private const string Secret = "the-secret";
    private const string PageOrigin = "http://127.0.0.1:4242";

    private static readonly TimeSpan Patience = TimeSpan.FromSeconds(10);

    private readonly ConcurrentQueue<string> _log = new();
    private readonly SemaphoreSlim _dispatched = new(0);
    private readonly FakeUiThread _ui = new();
    private readonly ClientWebSocket _page = new();
    private string? _modelUnits = "Millimeters";
    private WebSocketTransport _transport = null!;

    public async Task InitializeAsync()
    {
        _transport = new WebSocketTransport(Session, Secret, _ui.Invoke, () => _modelUnits, new NoDialogs(), port: 0);
        _transport.OnValuesReceived += (_, values) =>
            Log("values " + string.Join(",", values.OrderBy(v => v.Key).Select(v => $"{v.Key}={v.Value}")));
        _transport.OnCancelSolveRequested += (_, _) => Log("cancel");
        _transport.OnTriggerRequested += (_, id) => Log("trigger " + id.ToString("N").TrimStart('0'));
        _transport.OnCurrentValuesRequested += (_, _) => Log("idle");
        _transport.OnSelvaCommand += (_, _) => _dispatched.Release();

        await _transport.StartAsync(null, new[] { PageOrigin });

        _page.Options.SetRequestHeader("Origin", PageOrigin);
        await _page.ConnectAsync(new Uri($"ws://127.0.0.1:{_transport.WebSocketPort}"), Timeout());
        await SendRawAsync(new JObject { ["type"] = "authenticate", ["secret"] = Secret, ["host"] = "rhino" });
        await ReceiveAsync("authenticated");
    }

    public Task DisposeAsync()
    {
        _page.Dispose();
        _transport.Dispose();
        _ui.Dispose();
        return Task.CompletedTask;
    }

    // -------------------------------------------------------------------------
    // Order
    // -------------------------------------------------------------------------

    [Theory]
    [InlineData(true)]
    [InlineData(false)]
    public async Task Messages_ReachTheUiThread_InArrivalOrder(bool invokeWaits)
    {
        _ui.InvokeWaits = invokeWaits;
        for (var i = 1; i <= 200; i++)
        {
            await TriggerAsync(i);
        }

        await AssertLogAsync(Enumerable.Range(1, 200).Select(i => $"ui: trigger {i:x}").ToArray());
    }

    [Fact]
    public async Task RequestInitialData_WhileOneIsWaiting_IsDropped()
    {
        _transport.OnClientConnected += (_, _) => Log("initialData");
        using (_ui.Occupy())
        {
            await SendAsync("requestInitialData");
            await SendAsync("requestInitialData");
            await DispatchedAsync();
        }

        await AssertLogAsync("ui: initialData");

        await SendAsync("requestInitialData");
        await AssertLogAsync("ui: initialData", "ui: idle", "ui: initialData");
    }

    // -------------------------------------------------------------------------
    // Merging value updates
    // -------------------------------------------------------------------------

    [Theory]
    [InlineData(true)]
    [InlineData(false)]
    public async Task ValueUpdates_WaitingForTheUiThread_MergeLatestWins(bool invokeWaits)
    {
        _ui.InvokeWaits = invokeWaits;
        using (_ui.Occupy())
        {
            await ValuesAsync(("a", 1));
            await ValuesAsync(("a", 2), ("b", 1));
            await ValuesAsync(("b", 3));
            await DispatchedAsync();
        }

        await AssertLogAsync("ui: values a=2,b=3");
    }

    [Theory]
    [InlineData(true)]
    [InlineData(false)]
    public async Task ValueUpdate_AfterAnotherMessage_DoesNotJumpIt(bool invokeWaits)
    {
        _ui.InvokeWaits = invokeWaits;
        using (_ui.Occupy())
        {
            await ValuesAsync(("a", 1));
            await TriggerAsync(7);
            await ValuesAsync(("a", 2));
            await DispatchedAsync();
        }

        await AssertLogAsync("ui: values a=1", "ui: trigger 7", "ui: values a=2");
    }

    [Theory]
    [InlineData(true)]
    [InlineData(false)]
    public async Task ValueUpdate_WhileAnotherIsApplied_IsAppliedAfterIt(bool invokeWaits)
    {
        _ui.InvokeWaits = invokeWaits;
        using var apply = BlockFirstApply();
        await ValuesAsync(("a", 1));
        await apply.EnteredAsync();
        await ValuesAsync(("a", 2));
        await DispatchedAsync();
        apply.Release();

        await AssertLogAsync("ui: values a=1", "ui: values a=2");
    }

    // -------------------------------------------------------------------------
    // Cancel
    // -------------------------------------------------------------------------

    [Theory]
    [InlineData(true)]
    [InlineData(false)]
    public async Task Cancel_IsRaisedOffTheUiThread_WhileTheSolverHoldsIt(bool invokeWaits)
    {
        _ui.InvokeWaits = invokeWaits;
        using (_ui.Occupy())
        {
            // Waiting for the UI thread already, so on Mac its InvokeOnUiThread is blocked.
            await TriggerAsync(1);
            await SendAsync("cancelSolve");
            await DispatchedAsync();
            Assert.Equal(new[] { "dispatch: cancel" }, _log);
        }

        await AssertLogAsync("dispatch: cancel", "ui: trigger 1");
    }

    [Theory]
    [InlineData(true)]
    [InlineData(false)]
    public async Task Cancel_BehindAWaitingValueUpdate_RunsAgainOnceItIsApplied(bool invokeWaits)
    {
        _ui.InvokeWaits = invokeWaits;
        using (_ui.Occupy())
        {
            await ValuesAsync(("a", 1));
            await SendAsync("cancelSolve");
            // Sent after the cancel, so it must not join the update the cancel is for.
            await ValuesAsync(("a", 2));
            await DispatchedAsync();
        }

        await AssertLogAsync("dispatch: cancel", "ui: values a=1", "ui: cancel", "ui: values a=2");
    }

    [Theory]
    [InlineData(true)]
    [InlineData(false)]
    public async Task Cancel_DuringAnApply_RunsAgainOnceItIsDone(bool invokeWaits)
    {
        _ui.InvokeWaits = invokeWaits;
        using var apply = BlockFirstApply();
        await ValuesAsync(("a", 1));
        await apply.EnteredAsync();
        await SendAsync("cancelSolve");
        await DispatchedAsync();
        Assert.Equal(new[] { "ui: values a=1", "dispatch: cancel" }, _log);
        apply.Release();

        await AssertLogAsync("ui: values a=1", "dispatch: cancel", "ui: cancel");
    }

    [Fact]
    public async Task Cancel_AfterTheApply_RunsOnce()
    {
        await ValuesAsync(("a", 1));
        await AssertLogAsync("ui: values a=1");
        await SendAsync("cancelSolve");

        await AssertLogAsync("ui: values a=1", "ui: idle", "dispatch: cancel");
    }

    // -------------------------------------------------------------------------
    // One prompt at a time
    // -------------------------------------------------------------------------

    [Theory]
    [InlineData(true)]
    [InlineData(false)]
    public async Task Pick_WhileAPromptIsOpen_IsRefusedAtOnce(bool invokeWaits)
    {
        _ui.InvokeWaits = invokeWaits;
        using var prompt = new Block();
        _transport.OnPickGeometryRequested += (_, message) =>
        {
            Log("pick " + message.RequestId);
            prompt.Wait();
        };

        await PickAsync("1");
        await prompt.EnteredAsync();
        await PickAsync("2");

        // Answered while the first prompt still holds the UI thread.
        var refusal = await ReceiveAsync("pickGeometryResult");
        Assert.Equal("2", (string?)refusal["requestId"]);
        Assert.Equal("failed", (string?)refusal["outcome"]);
        prompt.Release();

        await AssertLogAsync("ui: pick 1");
        await PickAsync("3");
        await AssertLogAsync("ui: pick 1", "ui: idle", "ui: pick 3");
    }

    [Theory]
    [InlineData(true)]
    [InlineData(false)]
    public async Task Clear_WhileAPromptIsOpen_IsRefusedWithAWarning(bool invokeWaits)
    {
        _ui.InvokeWaits = invokeWaits;
        _transport.OnClearGeometryRequested += (_, _) => Log("clear");
        _transport.OnClearGeometryRefused += (_, _) => Log("clear refused");

        Assert.True(ModalGate.Shared.TryEnter());
        try
        {
            await ClearAsync();
            var warning = await ReceiveAsync("runtimeMessage");
            Assert.Equal("warning", (string?)warning["level"]);
            await AssertLogAsync("ui: clear refused");
        }
        finally
        {
            ModalGate.Shared.Exit();
        }

        await ClearAsync();
        await AssertLogAsync("ui: clear refused", "ui: idle", "ui: clear");
        Assert.True(ModalGate.Shared.TryEnter());
        ModalGate.Shared.Exit();
    }

    // -------------------------------------------------------------------------
    // Model units
    // -------------------------------------------------------------------------

    [Theory]
    [InlineData("Feet", "Feet")]
    [InlineData(null, "Meters")]
    public async Task Outputs_CarryTheDocumentUnits_OrMetersWithoutADocument(string? units, string expected)
    {
        _modelUnits = units;
        await _transport.BroadcastBlockedSolve(new SolveDiagnostics());

        Assert.Equal(expected, (string?)(await ReceiveAsync("outputs"))["modelUnits"]);
    }

    // -------------------------------------------------------------------------
    // Helpers
    // -------------------------------------------------------------------------

    private void Log(string entry) => _log.Enqueue((_ui.IsCurrent ? "ui: " : "dispatch: ") + entry);

    /// <summary>Compares the log once everything sent so far has run on the UI thread.</summary>
    private async Task AssertLogAsync(params string[] expected)
    {
        var idles = _log.Count(e => e == "ui: idle");
        await SendAsync("requestCurrentValues");
        var deadline = DateTime.UtcNow + Patience;
        while (_log.Count(e => e == "ui: idle") == idles && DateTime.UtcNow < deadline)
        {
            await Task.Delay(5);
        }

        Assert.Equal(expected.Append("ui: idle"), _log);
    }

    /// <summary>Returns once the transport has dispatched everything sent so far, whatever the UI thread is doing.</summary>
    private async Task DispatchedAsync()
    {
        await SendAsync("selvaGetAccount");
        Assert.True(await _dispatched.WaitAsync(Patience), "The dispatch chain is stuck.");
    }

    private Block BlockFirstApply()
    {
        var block = new Block();
        _transport.OnValuesReceived += (_, _) => block.Wait();
        return block;
    }

    private Task ValuesAsync(params (string Id, int Value)[] values) =>
        SendAsync("valueUpdate", new JObject
        {
            ["values"] = new JObject(values.Select(v => new JProperty(v.Id, v.Value)))
        });

    private Task TriggerAsync(int id) =>
        SendAsync("trigger", new JObject { ["paramId"] = id.ToString("x32") });

    private Task PickAsync(string requestId) =>
        SendAsync("pickGeometry", new JObject { ["requestId"] = requestId, ["paramId"] = Guid.NewGuid().ToString() });

    private Task ClearAsync() =>
        SendAsync("clearGeometry", new JObject { ["paramId"] = Guid.NewGuid().ToString() });

    private Task SendAsync(string type, JObject? payload = null)
    {
        var message = new JObject { ["type"] = type, ["sessionId"] = Session };
        message.Merge(payload ?? new JObject());
        return SendRawAsync(message);
    }

    private Task SendRawAsync(JObject message) =>
        _page.SendAsync(new ArraySegment<byte>(Encoding.UTF8.GetBytes(message.ToString())),
            WebSocketMessageType.Text, true, Timeout());

    private async Task<JObject> ReceiveAsync(string type)
    {
        var buffer = new byte[16 * 1024];
        var result = await _page.ReceiveAsync(new ArraySegment<byte>(buffer), Timeout());
        var message = JObject.Parse(Encoding.UTF8.GetString(buffer, 0, result.Count));
        Assert.Equal(type, (string?)message["type"]);
        return message;
    }

    private static CancellationToken Timeout() => new CancellationTokenSource(Patience).Token;

    /// <summary>Holds the thread that calls <see cref="Wait" /> until <see cref="Release" />.</summary>
    private sealed class Block : IDisposable
    {
        private readonly SemaphoreSlim _entered = new(0);
        private readonly ManualResetEventSlim _released = new();

        public void Wait()
        {
            _entered.Release();
            _released.Wait(Patience);
        }

        public async Task EnteredAsync() => Assert.True(await _entered.WaitAsync(Patience), "Nothing reached the UI thread.");

        public void Release() => _released.Set();

        public void Dispose() => Release();
    }

    /// <summary>One thread that runs queued actions in order, as Rhino's does.</summary>
    private sealed class FakeUiThread : IDisposable
    {
        private readonly BlockingCollection<Action> _queue = new();
        private readonly Thread _thread;

        public FakeUiThread()
        {
            _thread = new Thread(() =>
            {
                foreach (var action in _queue.GetConsumingEnumerable())
                {
                    action();
                }
            }) { IsBackground = true };
            _thread.Start();
        }

        /// <summary>True as on Mac, where InvokeOnUiThread returns only once the callback has run.</summary>
        public bool InvokeWaits { get; set; }

        public bool IsCurrent => Thread.CurrentThread == _thread;

        public void Invoke(Action action)
        {
            if (!InvokeWaits)
            {
                _queue.Add(action);
                return;
            }

            using var done = new ManualResetEventSlim();
            _queue.Add(() =>
            {
                action();
                done.Set();
            });
            done.Wait();
        }

        /// <summary>Keeps the thread busy until disposed, like a long solve.</summary>
        public IDisposable Occupy()
        {
            var block = new Block();
            _queue.Add(block.Wait);
            return block;
        }

        public void Dispose() => _queue.CompleteAdding();
    }

    private sealed class NoDialogs : IHostFileDialogs
    {
        public string? AskSavePath(string suggestedName) => null;

        public string? AskOpenPath(IReadOnlyList<string> extensions) => null;
    }
}
