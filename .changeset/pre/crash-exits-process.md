---
'@selvajs/platform': minor
'@selvajs/server': minor
'@selvajs/selva': patch
---

A crashed server exits again, so pm2 restarts it. Selva's own `uncaughtException` listener had turned off Node's exit, and the process kept serving requests in an unknown state. The error is logged first and has up to 2 seconds to reach Sentry. An unhandled promise rejection is still only logged and reported.

`@selvajs/platform`: `IErrorReporter` gains an optional `flush(timeoutMs)`. `@selvajs/server`: `SentryErrorReporter` implements it.
