---
title: Muse Telegram Bridge
description: Overview and hybrid architecture of Muse Telegram Bridge v0.7.1, a self-hosted TypeScript, Bun, and grammY adapter bringing Telegram messaging to Muse.
---

**Muse Telegram Bridge** ([AZiPA/muse-telegram-bridge](https://github.com/AZiPA/muse-telegram-bridge)) is a self-hosted **Telegram Messaging Channel** bridge for **Muse**, bringing full Telegram messaging support alongside Muse's built-in WhatsApp Messaging Channel. Now at **`v0.7.1`** under the `MPL-2.0` license, it runs on **Bun `1.4.4`** with **TypeScript `^5.9.3`** (`strict`, `noUncheckedIndexedAccess`, `exactOptionalPropertyTypes`), **`grammy ^1.48.0`** (`@grammyjs/types@5.2.0`), and Linux **Ubuntu 24.04** Bash operational scripts (`"type": "module"`).

Rather than embedding an HTTP server, webhook listener, or database, the bridge acts as an out-of-process, **filesystem-queued adapter**. Inbound updates land atomically on disk, Muse's external hook supervisor wakes a worker with lease tracking, and completed Markdown replies ship back to Telegram through a dedicated outbound CLI (`src/cli/reply.ts`).

## End-to-End Hybrid Pipeline

```mermaid
flowchart LR
  TG["Telegram Bot API (getUpdates)"] --> Poll["Model B Daemon / Model A Fallback (flock poller.lock)"]
  Poll --> Queue["Atomic File Queue (state/inbox, state/media)"]
  Queue --> Hook["Muse Hook Supervisor (telegram-fallback.sh, claims, dead)"]
  Hook --> Worker["Woken Muse Worker"]
  Worker --> Reply["reply.ts (sendRichMessage, --embed, --file, --react)"]
  Reply --> TG
```

## Hybrid Polling & Supervision Model

The runtime combines two polling modes sharing a single exclusive lock (`../state/poller.lock`) with a hook-driven supervisor:

| Component | Entrypoint / Script | Role in the Pipeline |
| --- | --- | --- |
| **Model B (Long-Polling Daemon)** | `src/cli/daemon.ts` | Primary persistent poller holding `flock -n ../state/poller.lock`. Calls `getUpdates` (`allowed_updates: ["message", "callback_query"]`, default `pollTimeoutSeconds=25` + `15s` hard abort buffer), serves `/bridge` commands and `bridge:md` / `bridge:file` callbacks inline, stages inbound messages and media atomically to `../state/inbox/<update_id>.json`, refreshes the `typing` action every `4s` while inbox items wait (`typingMaxSeconds=300`), and updates `state/daemon_heartbeat.txt`. |
| **Model A (Oneshot Fallback Poller)** | `src/cli/poll.ts` | Bounded single-shot poller executed by the supervisor as `timeout 12 bun run src/cli/poll.ts` whenever `daemonDesired=false` or consecutive daemon failures reach `fail_count >= 2`. Also supports manual verification during setup. |
| **Hook Supervisor** | `scripts/telegram-fallback.sh` | Deployed to `~/hooks/scripts/telegram-fallback.sh` and invoked periodically by Muse's external hook runner (`$HATCH_HOOK_RUNTIME` provides `silent`, `wake`, and `log`). Acquires `flock -n ../state/hook.lock` (FD `200`), checks daemon heartbeat (`daemonStaleHeartbeatSeconds=90`, stopping stale daemons via `stop-daemon.sh`), restarts stopped daemons when desired, cleans orphan claims, writes claim leases to `../state/claims/<update_id>.json` (`claimTtlSeconds=300`), dead-letters items exceeding `attempts > 3` to `../state/dead/<update_id>.json`, and calls `wake` for the lowest pending `update_id` (enforcing `sequentialWake`). |
| **Outbound Reply CLI** | `src/cli/reply.ts` | Reads a complete UTF-8 Markdown reply from `stdin` (`--update-id <id>`, plus optional `--embed`, `--file`, `--media-type`, `--caption`, `--react`, `--react-only`). Deletes `state/inbox/<id>.json` and `state/claims/<id>.json` only after complete delivery, printing structured JSON to `stdout`. |

### Installer, Worker Runbook & Local Overrides (`v0.7.1`)

Alongside the runtime pipeline, `v0.7.1` bundles dedicated onboarding and worker-contract assets:

| Asset | Ownership / Path | Purpose |
| --- | --- | --- |
| **Local Installer & Upgrader** | `scripts/setup.sh` | Idempotent installer and upgrader providing allowlisted file sync, pre-flight `bash -n` checks, a full verification gate before touching the hook script, `.bak.<UTC>` hook backups, crash-safe prompt digest checks, and a 12-key `KEY=value` summary. |
| **Worker Runbook Prompt** | `prompts/worker-prompt.md` | Release-managed prompt registered on the 5-second `telegram-fallback` side-chat hook. Defines normal and alert wake handling, fast-path media inspection rules, prompt-injection boundaries, scratch cleanup, and `state/timing.jsonl` telemetry. |
| **Local Tool Override** | `../TOOLS.local.md` | Optional upgrade-safe operator file stored alongside `../bridge.env` for personal VM recipes (such as local `whisper-cli` STT). Survives upgrades, is blocked from release archives, and overrides `ts/TOOLS.md` on any conflict. |

:::tip[On-Demand Worker Media Inspection]
Woken Muse workers follow `prompts/worker-prompt.md` to read `state/inbox/<update_id>.json` and consult `ts/TOOLS.md` (plus any local overrides in `../TOOLS.local.md`) to run `ffprobe`, `ffmpeg`, or `pdftoppm` against downloaded media inside temporary per-update scratch folders (`state/scratch/<update_id>/`).
:::

## Codebase & Capability Snapshot

- **Modular Runtime (`140` TypeScript modules):** Organized cleanly across `cli/`, `config/`, `core/`, `features/` (`16` `BridgeFeature` vertical slices plus `reply-sender`), `i18n/`, `locales/` (`en`, `fa`), `runtime/`, and `state/`.
- **Automated Verification (`220+` tests):** Covered by **`220+` automated unit and script tests** spanning `29` test suites, paired with strict TypeScript checking (`bun run typecheck`) and Bash syntax validation (`bash -n scripts/*.sh`).
- **Built-In Bilingual UI (`en` & `fa`):** `/bridge` replies and status summaries ship natively in English (`en`, canonical) and Persian (`fa`). Outbound messages automatically detect right-to-left script (`is_rtl` when `>= 30%` strong RTL characters remain after stripping code blocks, URLs, and HTML tags), while `/bridge` responses in `fa` set `is_rtl` explicitly.
- **Rich Messages & Bidirectional Media:** Three-bucket outbound Markdown delivery (`sendRichMessage`, `.md` fallback, surrogate-safe plain chunking), `📄 .md` and `📎 File` export buttons backed by local archives, `8` inbound media kinds with atomic album coalescing (up to `10` items), `--embed` (up to `50` unique IDs including `<tg-collage>`, `<tg-slideshow>`, and `<tg-map>`), repeatable `--file` sends, and validated emoji reactions across all `73` official Telegram `ReactionTypeEmoji` entries.
- **Zero IPC Coupling:** No CLI spawning between daemon and Muse, no HTTP/WebSocket IPC, and no external daemon registry—only atomic filesystem queues (`wx` `.tmp` + `fsync` + `renameSync`).

## Intentional Scope Boundaries

:::note[What This Bridge Does Not Include]
To stay compact, auditable, and easy to self-host on a single Ubuntu VM, the following capabilities are intentionally **not** built into `muse-telegram-bridge`:

- **No webhook or HTTP server:** Outbound-only Telegram long polling (`getUpdates`); no inbound TLS endpoint or public port is required.
- **No SQL or NoSQL database:** All queue items, claims, dead-letter records, overrides, and archives are atomic JSON and media files under `../state/`.
- **No container or init packaging:** No Docker, Docker Compose, `systemd` unit files, or `cron` definitions are bundled; Muse's hook runner supervises the daemon via `scripts/telegram-fallback.sh`.
- **No token streaming:** `reply.ts` buffers the full UTF-8 Markdown payload from `stdin` before choosing the optimal delivery bucket.
- **No local voice or audio transcription:** No bundled `whisper` or speech-to-text engine; raw audio files are saved for the Muse worker to inspect.
- **No inline settings keyboard:** Configuration is managed strictly through `/bridge` text commands and CLI operations (`bridge:md` and `bridge:file` are the only inline callbacks).
- **No Muse session reset:** The bridge transports messages and manages its own queue/media state only; it does not reset Muse's conversation session.
:::

## Next Steps

- [Installation & Deployment](/projects/muse-telegram-bridge/setup/) — `v0.7.1` Muse-first onboarding prompts, install methods A, C, and B, `scripts/setup.sh` flags and 12-key output, credential safety, Acceptance Test #1, and daemon scripts.
- [Rich Messages, Media & Tools](/projects/muse-telegram-bridge/messaging-media/) — Three-bucket outbound delivery ladder, `is_rtl` detection, inbound media & album coalescing, `reply.ts` flags, `../TOOLS.local.md` overrides, and `prompts/worker-prompt.md` contract.
- [Commands & Configuration](/projects/muse-telegram-bridge/commands-config/) — All `12` `/bridge` subcommands, `2` inline callbacks, credential variables, and all `26` runtime configuration keys.
- [Security & Operations](/projects/muse-telegram-bridge/security-operations/) — Single-owner allowlist, fail-closed `bridge.env`, onboarding hygiene, worker prompt-injection boundary, upgrade and CI guardrails, dead-letter recovery, and media pruning.
