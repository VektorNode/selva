---
title: Scaling
order: 3
published: true
description: 'Current limits of the compute and data path, and how to tune a deployment against them.'
---

# Scaling

## How a solve flows

The browser posts to `/api/v1/compute`, the Selva server calls Rhino.Compute, and the full JSON result comes back the same way.

- The browser never reaches Rhino.Compute. The Selva server holds its URL and API key.
- The `.gh`, inputs and result are buffered whole in Node memory and serialized with one blocking `JSON.stringify`. V8 caps a string near 512 MB, hence the fixed 300 MB response cap.
- File and geometry data travels as base64 in JSON (about 4/3 larger).
- A solve runs on one compute server: the definition's pin if it has one, else the resolved default. There is no load balancing, and each server's client has its own in-process FIFO queue. Pointer reuse and `cachesolve` are per server ([Caching](../concepts/caching.md)).
- `Server-Timing` and solve metrics show which limit you hit. Measure first.

### What breaks first

| #   | Bottleneck                                            | Symptom                                                     |
| --- | ----------------------------------------------------- | ----------------------------------------------------------- |
| 1   | `JSON.stringify` of ~100 MB bodies on the main thread | One big solve stalls every request on the Node server       |
| 2   | Base64 file outputs                                   | ~1 GB tab memory per solve; server hits the V8 string limit |
| 3   | One compute server per solve                          | Queue buildup                                               |
| 4   | Synchronous request, 100 s deadline                   | Long solves impossible; connections held open               |

## Scale one server first

`rhino.compute` sends each request to an idle `compute.geometry` child, each a full headless Rhino:

- `--childcount`: children (default 4, cap 64).
- `--idlespan`: seconds before an idle child exits and stops billing (default 3600).
- `--spawn-on-startup`: pre-warm children.

Max out cores and children on one VM before adding VMs. Raise `RHINO_COMPUTE_MAX_REQUEST_SIZE` (about 50 MB by default, like `MAX_DEFINITION_FILE_SIZE_BYTES`) for large payloads.

## Cost

[Core-hour billing](https://developer.rhino3d.com/guides/compute/core-hour-billing/) is $0.10 per core per hour on Rhino uptime, not usage: an idle 8-core VM is about $576 a month. One `RHINO_TOKEN` licenses the whole fleet; keep it secret, it bills your card. To cut cost, use `--idlespan` and stop VMs.

## Caching and networking

- With unique outputs a result cache rarely hits. Check the `selva_cache` Server-Timing metric and the `/admin/compute` caching panel before adding one.
- Keep compute servers, the Selva server and storage in one VPC and region. The Selva-to-compute hop carries the largest payloads.

## Memory and the pm2 limit

The Selva server keeps results and definitions in memory. At the defaults, these may hold:

| What                                                       | Limit                                                |
| ---------------------------------------------------------- | ---------------------------------------------------- |
| Solve cache                                                | 256 MB per Compute server (`COMPUTE_SOLVE_CACHE_MB`) |
| Definition cache                                           | 256 MB (`COMPUTE_DEFINITION_CACHE_MB`)               |
| Results waiting for the browser to collect them            | 512 MB, fixed                                        |
| Responses kept to answer a retry with an `Idempotency-Key` | 256 MB, fixed                                        |
| **Together, with one Compute server**                      | **1.25 GB**                                          |

A waiting result goes about 30 seconds after the browser first collects it, or after 10 minutes if nobody does, so that row is usually near zero.

`max_memory_restart` in `ecosystem.config.cjs` must be above the total: when the process passes it, pm2 restarts the app and running solves are lost. The template sets `2G`, which leaves about 750 MB for the app itself, the compressed copies kept beside cached results, and the solves running at that moment.

- **Installed before this default?** Your `ecosystem.config.cjs` is your own file and an update doesn't change it. If it says `1G`, set it to `2G`, then run `npx pm2 delete selva-compute`, `npx pm2 start ecosystem.config.cjs` and `npx pm2 save`. Use your app's own name if you changed it.
- **More than one Compute server:** add `COMPUTE_SOLVE_CACHE_MB` to the limit for each further one.
- **Less than about 3 GB of RAM on the host:** lower the two cache settings rather than letting the process grow to `2G`.

## Running a second instance

**Run one instance.** pm2's cluster mode is not supported, on any provider. The solve queue, running solves and their results, warm-client LRU, caches, rate limiter, live solve-event bus and compute idempotency store all live in process. What breaks on a second instance:

- **Solves fail.** The browser gets a solve ID and asks for the result separately. Another instance doesn't know that ID and answers 404; the browser sends the solve once more, then gives up.
- **Caches** split and only lose hit rate.
- **The rate limiter multiplies**: N instances enforce N times `COMPUTE_RATE_LIMIT_MAX`. Size it for that or move the limiter to a shared store.
- **Live solve events need sticky sessions.** A solve's events reach only the browser stream that is open on the same instance.
- **A retried solve that lands on the other instance re-solves** instead of replaying the first response.

The local provider is single-instance by design.
