---
title: Commands & Configuration
description: Complete reference for all 12 /bridge subcommands, 2 inline export callbacks, bridge.env variables, and all 26 runtime config keys in Muse Telegram Bridge.
---

All bridge controls run inline inside the poller (both Model B `daemon.ts` and Model A `poll.ts`) for the allowlisted owner—without queuing an inbox entry or waking a Muse worker. Both `/bridge` and `/bridge@<bot_username>` prefixes are accepted.

## `/bridge` Subcommands (`12`)

| # | Command Syntax | Behavior & Notes |
| --- | --- | --- |
| 1 | `/bridge` or `/bridge help` | Displays localized command usage and quick summary. |
| 2 | `/bridge ping` | Responds immediately with an inline liveness check (used during Acceptance Test #1). |
| 3 | `/bridge status` | Reports polling mode, daemon heartbeat age, queue/claim/dead counts, locale, and key runtime flags. |
| 4 | `/bridge fallback <on\|off> [--force]` | Toggles `fallbackEnabled` (also accepts `true` / `false`). Requires `--force` if turning it off would leave both daemon and fallback disabled. |
| 5 | `/bridge lang <en\|fa>` | Switches `/bridge` UI locale between English (`en`, canonical) and Persian (`fa`, explicit `is_rtl`). |
| 6 | `/bridge daemon <stop\|start> [--force]` | Sets `daemonDesired` and starts/stops the daemon. Requires `--force` if stopping while `fallbackEnabled=false` (remote lockout guard). |
| 7 | `/bridge config list\|get <key>\|set <key> <value> [--force]\|reset <key\|all> [--force]` | Lists all `26` keys, inspects one key, updates a validated sparse override, or resets one/all keys back to defaults. `--force` overrides the remote lockout guard when disabling both pollers. |
| 8 | `/bridge logs [count]` | Returns the last `count` lines of `state/daemon.log` (`1..50`, default `15`), re-redacted for secrets and wrapped in HTML-escaped `<pre>...</pre>` when `richMessagesEnabled=true`. |
| 9 | `/bridge queue` & `/bridge queue retry <update_id>` | Lists pending inbox, active claims, and dead-letter items, or moves a dead-lettered `<update_id>` back into the active inbox queue. |
| 10 | `/bridge md [filename]` | Reply to a bot message to export its archived Markdown (or accessible text/caption fallback) as a `.md` document, optionally overriding the filename. |
| 11 | `/bridge file` | Reply to a bot media message to resend its archived original un-recompressed files as Document(s). |
| 12 | `/bridge media [status\|clean]` | Displays combined `state/media/` + `state/sent-media/` usage against retention caps (`status`, default) or runs manual pruning (`clean`). |

## Inline Callbacks (`2`)

There is no inline settings keyboard; configuration stays command-driven. The bridge handles strictly two inline callbacks:

| Callback Data | Button Label | Behavior |
| --- | --- | --- |
| `bridge:md` | `📄 .md` | Exports the message's raw Markdown from `state/sent-archive/<message_id>.json` (falling back to message text or caption if pruned). |
| `bridge:file` | `📎 File` | Re-sends original un-recompressed bytes from `state/sent-media/<message_id>/` via `sendDocument` (`1` file) or `sendMediaGroup` (`2..10` files). |

## Environment & Credential Variables

:::caution[Strict `../bridge.env` Separation]
Credentials live in `../bridge.env` (`chmod 600`) and are **never** read from `process.env`. Only `$HATCH_HOOK_RUNTIME` is read from the external hook process environment.
:::

| Variable | Source | Required | Validation & Behavior |
| --- | --- | --- | --- |
| `TELEGRAM_BOT_TOKEN` | `../bridge.env` | Yes | Bot token issued by `@BotFather`. Missing or malformed file fails closed (pollers exit cleanly without polling; `reply.ts` exits `1`). |
| `ALLOWED_TELEGRAM_USER_ID` | `../bridge.env` | Yes | Strict safe integer identifying the single authorized Telegram user (`ctx.from?.id`). |
| `ALLOWED_CHAT_ID` | `../bridge.env` | No | Strict safe integer for the authorized chat (`ctx.chat?.id`). Defaults to `ALLOWED_TELEGRAM_USER_ID` (DM-only); supports negative group or supergroup IDs. |
| `HATCH_HOOK_RUNTIME` | Process env (hook) | Yes (hook) | Path sourced by `scripts/telegram-fallback.sh` providing Muse's `silent`, `wake`, and `log` runtime helpers. |

## Runtime Configuration Files

Runtime keys are persisted in two separate JSON files under `../state/`:

- **`state/config-overrides.json`:** Sparse override file holding **only** the keys changed from code defaults (via `/bridge config set`, `/bridge lang`, `/bridge daemon`, or `/bridge fallback`).
- **`state/bridge-config.json`:** Full materialized snapshot merged from defaults plus overrides so both TypeScript modules and `scripts/telegram-fallback.sh` (`jq`) read consistent values.

Built-in localization ships for **English (`en`)** and **Persian (`fa`)** under `src/locales/`. Changing `locale` immediately localizes all `/bridge` output and sets explicit `is_rtl` for `fa` responses.

## All 26 Runtime Configuration Keys

### General & Polling (`8` keys)

| Key | Type & Bounds | Default | Behavior |
| --- | --- | --- | --- |
| `locale` | `"en"\|"fa"` | `"en"` | UI language for `/bridge` responses (`en` is canonical; `fa` sets explicit `is_rtl`). |
| `fallbackEnabled` | `boolean` | `true` | Allows `telegram-fallback.sh` to invoke oneshot `src/cli/poll.ts` when the daemon is off or failing. |
| `daemonDesired` | `boolean` | `true` | Controls whether the hook supervisor keeps the Model B long-polling daemon running. |
| `pollTimeoutSeconds` | `integer (5..50)` | `25` | Telegram `getUpdates` long-poll timeout in `daemon.ts` (paired with a `15s` hard abort buffer). |
| `oneShotTimeoutSeconds` | `integer (3..11)` | `10` | Telegram `getUpdates` timeout used by oneshot `poll.ts` inside the `timeout 12` shell wrapper. |
| `daemonWakeCooldownSeconds` | `integer (60..3600)` | `600` | Cooldown window controlling repeated daemon wake/restart notifications or retries. |
| `daemonStaleHeartbeatSeconds` | `integer (30..600)` | `90` | Maximum age of `state/daemon_heartbeat.txt` before `telegram-fallback.sh` treats the daemon as stale and stops it. |
| `idleResetDays` | `integer (1..14)` | `6` | Idle threshold (days) before stale polling state resets cleanly. |

### Delivery, Formatting & Archives (`9` keys)

| Key | Type & Bounds | Default | Behavior |
| --- | --- | --- | --- |
| `maxChunkLength` | `integer (256..4096)` | `4096` | Upper bound (UTF-16 code units) for the Short bucket and plain `sendMessage` chunks. |
| `typingEnabled` | `boolean` | `true` | Enables periodic `typing` chat action refreshes every `4s` while inbox items await a reply. |
| `typingMaxSeconds` | `integer (10..900)` | `300` | Maximum duration the daemon refreshes `typing` for waiting inbox items. |
| `replyToMaxChars` | `integer (100..4096)` | `1500` | Maximum characters retained for single-hop `reply_to.text` before setting `truncated: true`. |
| `richMessagesEnabled` | `boolean` | `true` | Enables `sendRichMessage` formatting (and HTML-escaped `<pre>` blocks in `/bridge logs`). Set `false` for plain-only chunked delivery. |
| `richMessageMaxChars` | `integer (4096..32768)` | `32768` | Upper bound (Unicode scalar values) for the Medium bucket before promoting directly to `.md` `sendDocument`. |
| `mdButtonEnabled` | `boolean` | `true` | Attaches the `📄 .md` (`bridge:md`) inline export button when message length meets `mdButtonMinChars`. |
| `mdButtonMinChars` | `integer (0..32768)` | `300` | Minimum Unicode character count required before attaching the `📄 .md` button. |
| `sentArchiveMaxEntries` | `integer (20..2000)` | `200` | Maximum archived outbound Markdown records retained under `state/sent-archive/`. |

### Queue & Claims (`2` keys)

| Key | Type & Bounds | Default | Behavior |
| --- | --- | --- | --- |
| `sequentialWake` | `boolean` | `true` | When `true`, wakes only the lowest pending `update_id` at a time while an active claim lease exists. |
| `claimTtlSeconds` | `integer (120..900)` | `300` | Lease TTL for `state/claims/<update_id>.json` before an unanswered claim expires for retry. |

### Media & Storage (`7` keys)

| Key | Type & Bounds | Default | Behavior |
| --- | --- | --- | --- |
| `mediaEnabled` | `boolean` | `true` | Enables downloading inbound Telegram media attachments into `state/media/`. |
| `mediaMaxDownloadMb` | `integer (1..20)` | `20` | Per-file inbound download size ceiling (MiB), aligned with the Telegram Bot API `20 MB` file download limit. |
| `mediaRetentionHours` | `integer (1..720)` | `48` | Age limit (hours) for unified auto-pruning across `state/media/` and `state/sent-media/`. |
| `mediaMaxStorageMb` | `integer (50..10240)` | `500` | Combined storage ceiling (MiB) across both inbound and outbound media stores. |
| `mediaMaxEntries` | `integer (10..2000)` | `200` | Maximum combined media entry count retained across `state/media/` and `state/sent-media/`. |
| `mediaGroupWindowMs` | `integer (200..5000)` | `1200` | Initial coalescing wait window (ms) before re-polling `getUpdates` for trailing album items. |
| `fileButtonEnabled` | `boolean` | `true` | Attaches the `📎 File` (`bridge:file`) inline button on rich embeds and standalone non-document `--file` sends. |

## Next Steps

- [Security & Operations](/projects/muse-telegram-bridge/security-operations/) — Understand the remote lockout guard, secret redaction, dead-letter retries, and troubleshooting workflows.
- [Rich Messages, Media & Tools](/projects/muse-telegram-bridge/messaging-media/) — See how formatting, embeds, and album coalescing use these configuration keys in practice.
