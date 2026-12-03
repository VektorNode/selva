using System.Text;
using Selva.GH.Features.SelvaUpload.Services;

namespace Selva.Tests;

/// <summary>The splitting Windows Credential Manager needs, against an in-memory store with the same cap.</summary>
public class CredentialChunksTests
{
    private const string Target = "Selva for Grasshopper:https://selva.example.com";

    [Fact]
    public void ASmallSecret_TakesOneEntry()
    {
        var store = new CappedStore();
        Assert.True(CredentialChunks.Save(store, Target, "selva_key"));

        Assert.Equal(new[] { Target }, store.Entries.Keys);
        Assert.Equal("selva_key", CredentialChunks.Load(store, Target));
    }

    [Fact]
    public void A6KbSecret_RoundTripsInPieces()
    {
        var store = new CappedStore();
        var secret = new string('e', 6 * 1024);

        Assert.True(CredentialChunks.Save(store, Target, secret));

        Assert.Equal(4, store.Entries.Count);
        Assert.Equal(secret, CredentialChunks.Load(store, Target));
    }

    [Fact]
    public void Shrinking_RemovesTheOldPieces()
    {
        var store = new CappedStore();
        CredentialChunks.Save(store, Target, new string('e', 6 * 1024));

        Assert.True(CredentialChunks.Save(store, Target, new string('f', 3 * 1024)));
        Assert.Equal(3, store.Entries.Count);
        Assert.True(CredentialChunks.Save(store, Target, "small"));
        Assert.Equal(new[] { Target }, store.Entries.Keys);
    }

    [Fact]
    public void AMissingPiece_ReadsAsNothingStored()
    {
        var store = new CappedStore();
        CredentialChunks.Save(store, Target, new string('e', 6 * 1024));

        store.Entries.Remove(Target + "#2");

        Assert.Null(CredentialChunks.Load(store, Target));
    }

    [Fact]
    public void Delete_RemovesEveryPiece()
    {
        var store = new CappedStore();
        CredentialChunks.Save(store, Target, new string('e', 6 * 1024));

        CredentialChunks.Delete(store, Target);

        Assert.Empty(store.Entries);
    }

    [Fact]
    public void ARefusedWrite_LeavesNothingHalfWritten()
    {
        var store = new CappedStore { RefuseAfter = 2 };

        Assert.False(CredentialChunks.Save(store, Target, new string('e', 6 * 1024)));

        Assert.Empty(store.Entries);
    }

    [Fact]
    public void ASecretBeyondSixteenPieces_IsRefused()
    {
        var store = new CappedStore();
        Assert.False(CredentialChunks.Save(store, Target, new string('e', 17 * CredentialChunks.MaxEntryBytes)));
        Assert.Empty(store.Entries);
    }

    private sealed class CappedStore : CredentialChunks.IEntryStore
    {
        public Dictionary<string, byte[]> Entries { get; } = new();
        public int RefuseAfter { get; init; } = int.MaxValue;
        private int _writes;

        public bool Write(string target, byte[] blob)
        {
            Assert.True(blob.Length <= CredentialChunks.MaxEntryBytes, $"{target}: {blob.Length} bytes");
            if (++_writes > RefuseAfter)
            {
                return false;
            }

            Entries[target] = blob;
            return true;
        }

        public byte[]? Read(string target) => Entries.TryGetValue(target, out var blob) ? blob : null;

        public void Delete(string target) => Entries.Remove(target);
    }
}
