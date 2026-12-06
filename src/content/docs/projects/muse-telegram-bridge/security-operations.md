---
title: Security & Operations
description: Single-owner allowlist, fail-closed credentials, atomic I/O, outbound file guard, dead-letter recovery, backoff rules, and media pruning for Muse Bridge.
---

**Muse Telegram Bridge** is designed for single-owner, self-hosted operation with fail-closed authentication, atomic filesystem queues, layered download checks, and explicit operational guardrails.

## Access Control & Fail-Closed Guarantees

### Single-Owner Allowlist (`order: 10`)

Every inbound Telegram update passes through the allowlist middleware registered at `order: 10`:

- **Exact match required:** `ctx.from?.id === allowedUserId && ctx.chat?.id === allowedChatId`.
- **Silent drop:** Unauthorized messages and inline callback queries are dropped silently without replying, leaking bot state, or writing to `state/inbox/`.
- **DM-only default:** When `ALLOWED_CHAT_ID` is omitted from `../bridge.env`, it defaults to `ALLOWED_TELEGRAM_USER_ID`, restricting interaction strictly to direct messages with the owner. Setting a negative group or supergroup ID requires an explicit operator edit.
- **Defense-in-depth secondary checks:** Identity and chat matching are re-verified inside `resolveReplyTarget`, `scripts/telegram-fallback.sh` (via `expected_chat_id.txt`), and trailing album coalescing so mismatched group updates cannot merge into an authorized album.

### Fail-Closed `../bridge.env` & Secret Redaction

- **Fail-closed startup:** If `../bridge.env` is missing, unreadable, or contains malformed values (`TELEGRAM_BOT_TOKEN` missing or non-safe-integer IDs), pollers (`daemon.ts` and `poll.ts`) exit cleanly without calling `getUpdates`, and `reply.ts` exits with code `1`.
- **No Bash credential exposure:** Operational Bash scripts (`start-daemon.sh`, `stop-daemon.sh`, `telegram-fallback.sh`) never read or source `bridge.env`.
- **Token redaction (`redact.ts`):** All logged errors, Telegram API bot URLs, `bot<id>:<secret>` patterns, and the active bot token are scrubbed before hitting disk. `/bridge logs [count]` applies redaction a second time before returning lines to Telegram.

## Filesystem & Media Safety Boundaries

### Atomic Local I/O (Zero `/tmp` Usage)

All mutable state lives inside `../state/` with zero `/tmp` scratch writes. Atomic persistence follows a strict sequence:

1. Create an exclusive temporary sibling file (`wx` flag).
2. Write contents and call `fsync` on the file descriptor.
3. Atomically swap into place via `renameSync`.
4. Call `fsync` on the parent directory.

### Inbound Media Download & Path Guards

- **3-stage inbound download guard:** Enforces `<= 20 MB` (`mediaMaxDownloadMb`, max `20`) and a **`60s`** streaming timeout across Telegram file metadata lookup, HTTP headers, and streaming bytes received.
- **Safe filenames & confinement:** `sanitizeMediaFilename` strips unsafe path characters before saving under `state/media/<update_id>/<NN>-<sanitized>.<ext>`. `isExistingFileInsideDir` resolves canonical paths with `realpathSync`, and directory traversal/cleanup routines skip symlinks via `lstatSync`.

### Outbound File Guard & Trust Boundary

`validateAndReadOutboundFile` inspects every `--embed` and `--file` path passed to `src/cli/reply.ts`:

- Resolves symlinks via `realpathSync`.
- **Blocks** `bridge.env`, `.env`, `.env.*`, and `*.env` filenames unconditionally.
- **Rejects** non-regular files (directories, FIFOs, sockets, devices), `0`-byte files, filenames containing `CR`/`LF` characters, and files exceeding **`50 MB`**.

:::caution[Explicit Trust Boundary for Outbound Paths]
The outbound file guard is **not** workspace-jailed. Aside from blocking `.env` / `bridge.env` files and invalid file types or sizes, `reply.ts` intentionally trusts the woken Muse worker to choose valid filesystem paths when sending `--file` or `--embed` attachments. Run the bridge and Muse under an appropriately scoped Linux user account.
:::

## Operational Resilience & Guardrails

### Remote Lockout Guard

To prevent accidentally severing all Telegram access from inside Telegram, commands that would leave **`daemonDesired=false` AND `fallbackEnabled=false`** simultaneously are blocked by default. This applies to:
- `/bridge daemon stop` (when `fallbackEnabled=false`)
- `/bridge fallback off` (when `daemonDesired=false`)
- `/bridge config set` and `/bridge config reset`

Pass `--force` only when you intentionally want to stop both polling paths and retain shell access on the host to turn them back on.

### Queue Claims, Orphan Cleanup & Dead-Letter Recovery

- **Sequential waking (`sequentialWake=true`):** `telegram-fallback.sh` picks the lowest pending `update_id`, creates a claim lease at `state/claims/<update_id>.json` (`claimTtlSeconds=300`), and avoids waking overlapping workers while a live lease exists.
- **Orphan claim cleanup:** Claim files whose corresponding `state/inbox/<update_id>.json` was already completed are cleaned automatically.
- **Dead-letter queue (`attempts > 3`):** After more than `3` failed or expired delivery attempts, the supervisor moves the item to `state/dead/<update_id>.json` so a single poison update cannot block newer messages. Inspect dead items with `/bridge queue` and requeue any item with `/bridge queue retry <update_id>`.

### Delivery Deadlines, Retries & Duplicate-Delivery Tradeoff

- **Shared `180s` outbound deadline:** `reply.ts` applies a single shared **`180s`** delivery deadline across the full reply invocation, retrying transient HTTP `429`, `5xx`, and `HttpError` failures with backoff inside that budget.
- **Daemon `409 Conflict` backoff:** If another process polls the same bot token (`409`), `daemon.ts` backs off **`5s → 10s → 20s`** and exits on the **3rd consecutive conflict** rather than spinning infinitely.

:::danger[Explicit Duplicate-Delivery Tradeoff]
`reply.ts` deletes `state/inbox/<update_id>.json` and `state/claims/<update_id>.json` **only after full, successful delivery** of the entire reply. If a multi-part send (chunked plain text, `--embed` + `--file`, or multi-group album fallback) fails partway through, the inbox item and claim remain on disk—so the next retry can deliver earlier parts **a second time**. This at-least-once design prefers duplicates over silently dropping a partial answer.
:::

### Unified Dual-Store Media Pruning

Automatic pruning (and manual `/bridge media clean`) evaluates **`state/media/`** and **`state/sent-media/`** together against three configurable limits:

| Limit Key | Default | Bounds | Eviction Rule |
| --- | --- | --- | --- |
| `mediaRetentionHours` | `48` hours | `1..720` | Evicts entries older than the retention window. |
| `mediaMaxStorageMb` | `500` MiB | `50..10240` | Evicts oldest entries until combined disk usage fits under the cap. |
| `mediaMaxEntries` | `200` entries | `10..2000` | Evicts oldest entries until combined entry count fits under the cap. |

Outbound text archives (`state/sent-archive/<message_id>.json`) are pruned separately by `sentArchiveMaxEntries` (default `200`, bounds `20..2000`).

## Troubleshooting Quick Reference

| Symptom | Likely Cause | Resolution |
| --- | --- | --- |
| Daemon exits after `5s → 10s → 20s` with `409` | A second poller instance or active webhook is using the same `TELEGRAM_BOT_TOKEN`. | Stop the duplicate poller (check `flock` / running Bun processes) or clear any active Telegram webhook (`deleteWebhook`). |
| Poller exits immediately without calling `getUpdates` | Missing, unreadable, or malformed `../bridge.env`. | Verify `chmod 600 ../bridge.env`, confirm `TELEGRAM_BOT_TOKEN` is set, and ensure user/chat IDs are strict safe integers. |
| Bot ignores all messages silently | `ctx.from?.id` or `ctx.chat?.id` does not match `ALLOWED_TELEGRAM_USER_ID` / `ALLOWED_CHAT_ID`. | Confirm your numeric Telegram ID. For group chats, set the negative `ALLOWED_CHAT_ID` explicitly in `../bridge.env`. |
| Stale daemon repeatedly restarted | Host stalled or `daemon_heartbeat.txt` exceeded `daemonStaleHeartbeatSeconds` (`90s`). | Inspect `../state/daemon.log` or run `/bridge logs 50`; confirm outbound network connectivity to `api.telegram.org`. |
| Message moved to `state/dead/` | Worker failed or claim expired more than `3` times (`attempts > 3`). | Inspect `state/dead/<update_id>.json`, fix the worker issue, and run `/bridge queue retry <update_id>`. |
| `reply.ts` rejects an attachment | File is `.env` / `bridge.env`, empty (`0` B), non-regular, contains `CR`/`LF` in name, or exceeds `50 MB`. | Pass a regular, non-empty, non-`.env` file `<= 50 MB` with a clean filename. |
| `/bridge daemon stop` or `/bridge fallback off` refused | Remote lockout guard prevented disabling both polling paths simultaneously. | Keep one path enabled, or append `--force` if you have direct shell access to re-enable later. |

## License

`muse-telegram-bridge` is released under the **Mozilla Public License 2.0 (`MPL-2.0`)**. See the [GitHub repository](https://github.com/AZiPA/muse-telegram-bridge) for full license terms and release artifacts.
