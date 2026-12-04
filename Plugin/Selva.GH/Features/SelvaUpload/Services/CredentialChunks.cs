#nullable enable
using System;
using System.Globalization;
using System.IO;
using System.Text;

namespace Selva.GH.Features.SelvaUpload.Services;

/// <summary>
///     Spreads a secret over several entries of a store that caps each entry's size, as Windows
///     Credential Manager does at 2,560 bytes. A small secret takes one entry, as before. A larger
///     one goes into <c>&lt;target&gt;#1</c> … <c>#n</c>, written first, and then the head entry
///     <c>&lt;target&gt;</c> holds <c>selva-chunks:&lt;n&gt;</c>; the colon can't occur in a key or a
///     refresh envelope. A missing piece reads as nothing stored.
/// </summary>
public static class CredentialChunks
{
    /// <summary><c>CRED_MAX_CREDENTIAL_BLOB_SIZE</c>.</summary>
    public const int MaxEntryBytes = 2560;

    public const int MaxPieces = 16;

    private const string HeadPrefix = "selva-chunks:";

    /// <summary>The store underneath, by target name. <c>Delete</c> ignores a target that isn't there.</summary>
    public interface IEntryStore
    {
        bool Write(string target, byte[] blob);
        byte[]? Read(string target);
        void Delete(string target);
    }

    /// <summary>False when the store refused a write or the secret needs more than <see cref="MaxPieces" />.</summary>
    public static bool Save(IEntryStore store, string target, string secret)
    {
        var blob = Encoding.UTF8.GetBytes(secret);
        if (blob.Length <= MaxEntryBytes)
        {
            if (!store.Write(target, blob))
            {
                return false;
            }

            DeletePieces(store, target, 1);
            return true;
        }

        var pieces = (blob.Length + MaxEntryBytes - 1) / MaxEntryBytes;
        if (pieces > MaxPieces)
        {
            return false;
        }

        for (var i = 0; i < pieces; i++)
        {
            var length = Math.Min(MaxEntryBytes, blob.Length - i * MaxEntryBytes);
            var piece = new byte[length];
            Buffer.BlockCopy(blob, i * MaxEntryBytes, piece, 0, length);
            if (!store.Write(Piece(target, i + 1), piece))
            {
                // Half a secret is worse than none: the caller falls back to memory.
                Delete(store, target);
                return false;
            }
        }

        if (!store.Write(target, Encoding.UTF8.GetBytes(HeadPrefix + pieces.ToString(CultureInfo.InvariantCulture))))
        {
            Delete(store, target);
            return false;
        }

        DeletePieces(store, target, pieces + 1);
        return true;
    }

    public static string? Load(IEntryStore store, string target)
    {
        var head = store.Read(target);
        if (head == null || head.Length == 0)
        {
            return null;
        }

        var text = Encoding.UTF8.GetString(head);
        if (!text.StartsWith(HeadPrefix, StringComparison.Ordinal))
        {
            return text;
        }

        if (!int.TryParse(text.Substring(HeadPrefix.Length), NumberStyles.None, CultureInfo.InvariantCulture,
                out var pieces) || pieces < 1 || pieces > MaxPieces)
        {
            return null;
        }

        using var joined = new MemoryStream();
        for (var i = 1; i <= pieces; i++)
        {
            var piece = store.Read(Piece(target, i));
            if (piece == null)
            {
                return null;
            }

            joined.Write(piece, 0, piece.Length);
        }

        return Encoding.UTF8.GetString(joined.ToArray());
    }

    public static void Delete(IEntryStore store, string target)
    {
        store.Delete(target);
        DeletePieces(store, target, 1);
    }

    private static void DeletePieces(IEntryStore store, string target, int from)
    {
        for (var i = from; i <= MaxPieces; i++)
        {
            store.Delete(Piece(target, i));
        }
    }

    private static string Piece(string target, int index)
    {
        return target + "#" + index.ToString(CultureInfo.InvariantCulture);
    }
}
