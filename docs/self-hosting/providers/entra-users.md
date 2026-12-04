---
title: Entra ID for users
order: 5
published: true
description: 'For the people using a Selva that signs in with Microsoft Entra ID: the browser sign-in, connecting an MCP client, and what each refusal means.'
---

# Entra ID for users

This page is for the people who use a Selva instance that signs in with Microsoft Entra ID. Operators set it up with [Microsoft Entra ID](./entra.md) and can hand this page on as it is. Where it says "your admin", that is whoever runs your instance.

## Signing in to the web app

1. Open your Selva address, for example `https://selva.example.com`.
2. Click **Continue with Microsoft**. If your browser is already signed in to Microsoft, you're in without a prompt.
3. Your session lasts 8 hours. After that, the next page you open signs you in again through Microsoft, again without a prompt while your browser's Microsoft sign-in lasts.

If your browser holds several Microsoft accounts, Microsoft asks which one to use. Pick your work account.

What you can see and do comes from your groups in Entra, which your admin links to Selva groups. A new account with no rights yet means nobody linked a group for you: ask your admin.

There are no invitation links. To get access, ask your admin to add you to the right Entra group.

There are no personal API tokens on such an instance. **Team → API tokens** isn't in the menu, and a token from before the switch no longer works. Apps sign in with Microsoft instead, as below.

## Connecting an MCP client

An MCP client, such as Claude Code, works with Selva on your behalf: it finds definitions, solves them and reads the results. It acts as you, with what your account may see.

**Before you start:**

- Your account needs the option **MCP allowed**. Your admin grants it, usually through an app role in Entra.
- Ask your admin which address to use. Some instances sign everyone in through a proxy first, for example Microsoft Entra Application Proxy, and an MCP client can't get through that. Those instances have a second address for apps, often one that works only on the company network or VPN.

**Connect Claude Code:**

```bash
claude mcp add --transport http selva https://selva.example.com/mcp
```

Then type `/mcp` in Claude Code, pick `selva` and choose to authenticate. Your browser opens:

1. Selva shows what the app may do: read, run solves and make changes, in your current organization.
2. Click **Allow**. Selva sends you on to Microsoft, which confirms your account, usually without a prompt.
3. The browser hands back to Claude Code, which is now connected.

The connection renews itself about once an hour. It ends when your admin takes the option away (at your next request) or removes you from Selva in Entra (within the hour). To end it yourself, remove the server from your client:

```bash
claude mcp remove selva
```

Selva keeps nothing that it would need to revoke: removing it from the client is enough.

If your instance uses a certificate from your company's own certificate authority, Node-based clients such as Claude Code may refuse the connection with a certificate error. Point `NODE_EXTRA_CA_CERTS` at that CA's certificate file before you start the client. Your admin can give you the file.

## When something is refused

| What you see                                                                          | What it means                                                                              |
| ------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------ |
| "Your account isn't allowed to connect MCP clients. Ask an admin for “MCP allowed”."  | You lack the option. An admin grants it; afterwards, connect again.                        |
| "This account signs in with a password. Connecting an app needs a Microsoft sign-in." | You're signed in to Selva with a password account. Sign out, then sign in with Microsoft.  |
| "The Microsoft account you used is not the one signed in to Selva."                   | Microsoft used a different account than your Selva session. Pick the same account in both. |
| "Your account can't give an app this access in your current organization."            | You're in no organization. Ask your admin to add you.                                      |
| The client gets "Ask an admin" on a request that worked before                        | Your option was taken away. Signing in again won't help.                                   |
| The client asks you to sign in again after a quiet period                             | Normal after Selva restarts or your Microsoft sign-in expired. Authenticate once more.     |
| Microsoft shows an error starting with `AADSTS`                                       | Something in the app registration. Send your admin the code and the time.                  |

## Next

- [Microsoft Entra ID](./entra.md): setting up the instance
- [MCP server](../../packages/build/mcp.md): what the MCP tools do
