---
title: Installation & Deployment
description: Step-by-step installation, prerequisites, tarball or rsync deployment, bridge.env setup, acceptance testing, and daemon scripts for Muse Telegram Bridge.
---

This guide walks through deploying **Muse Telegram Bridge** (`v0.7.0`) into `~/workspace/telegram-bridge/ts/`, configuring credentials in `../bridge.env`, verifying delivery with Acceptance Test #1, and installing the hook supervisor.

## Prerequisites

| Requirement | Expected Version / Details |
| --- | --- |
| **Operating System** | Linux (**Ubuntu 24.04**). |
| **JavaScript Runtime** | **Bun `1.4.4`** available on `PATH` or inside `$HOME/.bun/bin`. |
| **Standard Linux Utilities** | `bash`, `flock`, `setsid`, `nohup`, `timeout`, `jq`, `stat`, `seq`, `tr`, `date`, `mv`, `rm`, `kill`. |
| **Muse Hook Scheduler** | External Muse hook runner that invokes `~/hooks/scripts/telegram-fallback.sh` and exports `$HATCH_HOOK_RUNTIME` (providing `silent`, `wake`, and `log`). |
| **Telegram Bot Token** | Issued by `@BotFather` with **no active webhook** configured. |
| **Optional VM Media Tools** | `ffprobe`, `ffmpeg`, and `pdftoppm` for on-demand media inspection by woken Muse workers (`TOOLS.md`). |

:::caution[Disable Any Existing Webhook First]
`createBridgeBot` **never** calls `deleteWebhook` automatically. If the `@BotFather` token previously used a webhook, Telegram rejects `getUpdates` polling until you clear the webhook externally (for example via the Telegram Bot API `deleteWebhook` method).
:::

## Directory Layout

`scripts/telegram-fallback.sh` expects the root directory at `BRIDGE="$HOME/workspace/telegram-bridge"`:

```text
~/workspace/telegram-bridge/
├── bridge.env          # Owner credentials (chmod 600; read from ../bridge.env)
├── state/              # Atomic inbox, claims, dead, media, archives, logs, locks
└── ts/                 # Bridge application code (package.json, src/, scripts/)

~/hooks/scripts/
└── telegram-fallback.sh  # Hook supervisor copied from ts/scripts/
```

## Step 1: Deploy Source Files

Choose either the verified GitHub Release tarball or a clean `rsync` copy into `~/workspace/telegram-bridge/ts/`.

### Option 1: Verified GitHub Release Tarball (Recommended)

Download the release archive `muse-telegram-bridge-<version>.tar.gz` (for example, `v0.7.0`) and its matching `.sha256` checksum from [GitHub Releases](https://github.com/AZiPA/muse-telegram-bridge/releases), verify integrity, and extract it:

```bash
VERSION="v0.7.0"
mkdir -p "$HOME/workspace/telegram-bridge/ts"
sha256sum -c "muse-telegram-bridge-${VERSION}.tar.gz.sha256"
tar -xzf "muse-telegram-bridge-${VERSION}.tar.gz" -C "$HOME/workspace/telegram-bridge/ts" --strip-components=1
```

### Option 2: Clean `rsync` Deployment

When deploying from a local checkout, exclude non-runtime directories and local credential or state files so `../state/` and `../bridge.env` remain isolated:

```bash
mkdir -p "$HOME/workspace/telegram-bridge/ts"
rsync -av --delete \
  --exclude 'node_modules/' \
  --exclude '.git/' \
  --exclude '.github/' \
  --exclude 'state/' \
  --exclude 'bridge.env' \
  --exclude '*.env' \
  ./ "$HOME/workspace/telegram-bridge/ts/"
```

## Step 2: Install Dependencies & Run Static Checks

Enter `~/workspace/telegram-bridge/ts/`, install exact dependencies from the lockfile, mark shell scripts executable, and run syntax, type, and test checks:

```bash
cd "$HOME/workspace/telegram-bridge/ts"
bun install --frozen-lockfile
chmod +x scripts/*.sh
bash -n scripts/*.sh
bun run typecheck
bun test
```

All **`220+` automated tests** across `29` test suites and strict TypeScript verification should pass before starting the poller.

## Step 3: Create `../bridge.env`

Create the runtime credential file one level above `ts/` using `bridge.env.example` and lock down permissions to owner-only (`0600`):

```bash
cp bridge.env.example ../bridge.env
chmod 600 ../bridge.env
```

Edit `../bridge.env` with your bot token and numeric Telegram IDs:

```dotenv
TELEGRAM_BOT_TOKEN=123456789:replace-with-botfather-token
ALLOWED_TELEGRAM_USER_ID=123456789
# Optional: defaults to ALLOWED_TELEGRAM_USER_ID (DM-only).
# Set a negative integer to allow a specific group or supergroup chat.
# ALLOWED_CHAT_ID=-1001234567890
```

:::note[File-Only Credential Loading]
The TypeScript runtime **never** reads `TELEGRAM_BOT_TOKEN`, `ALLOWED_TELEGRAM_USER_ID`, or `ALLOWED_CHAT_ID` from `process.env`—it reads them exclusively from `../bridge.env`. Bash scripts never read or source `bridge.env`. See [Commands & Configuration](/projects/muse-telegram-bridge/commands-config/) for full details.
:::

## Step 4: Acceptance Test #1 (Manual End-to-End Check)

Before installing the automated hook supervisor, confirm inline command handling, inbound queuing, and outbound reply delivery in oneshot mode:

1. From your allowlisted Telegram account, send `/bridge ping` to your bot.
2. Run a single oneshot poll inside `ts/`:
   ```bash
   bun run poll
   ```
   Confirm the bot replies directly to `/bridge ping` without queuing an inbox item.
3. Send a plain text test message (for example, `hello bridge`) from your allowlisted account and poll again:
   ```bash
   bun run poll
   ls -la ../state/inbox/
   ```
   Note the generated `<update_id>` filename (`../state/inbox/<update_id>.json`).
4. Pipe a test Markdown reply through `reply.ts` using that `<update_id>`:
   ```bash
   printf '**Bridge reply test** succeeded.\n' | bun run reply -- --update-id <update_id>
   ```
   Verify that:
   - Telegram displays the formatted message.
   - `reply.ts` prints structured delivery JSON to `stdout`.
   - `../state/inbox/<update_id>.json` (and any matching claim file) has been removed.

## Step 5: Install the Hook Supervisor

Copy `scripts/telegram-fallback.sh` into Muse's hooks directory and make it executable:

```bash
mkdir -p "$HOME/hooks/scripts"
cp "$HOME/workspace/telegram-bridge/ts/scripts/telegram-fallback.sh" "$HOME/hooks/scripts/telegram-fallback.sh"
chmod +x "$HOME/hooks/scripts/telegram-fallback.sh"
```

On the next hook tick, `telegram-fallback.sh` acquires `flock -n ../state/hook.lock` (FD `200`), starts the long-polling daemon if `daemonDesired=true`, monitors `state/daemon_heartbeat.txt`, and falls back to `timeout 12 bun run src/cli/poll.ts` if `daemonDesired=false` or `fail_count >= 2`.

## Daemon & Operations Reference

| Command / File | Purpose & Behavior |
| --- | --- |
| `./scripts/start-daemon.sh` | Rotates `../state/daemon.log` when larger than **`1 MiB`** at startup, then spawns the detached daemon via `setsid nohup flock -n state/poller.lock`. |
| `./scripts/stop-daemon.sh` | Sends `SIGTERM`, waits up to **`3s`** for a clean shutdown, and escalates to `SIGKILL` if the process is still alive. |
| `bun run daemon` | Runs `src/cli/daemon.ts` directly in the foreground (local debugging). |
| `bun run poll` | Runs `src/cli/poll.ts` for one bounded oneshot `getUpdates` cycle. |
| `bun run reply -- --update-id <id>` | Runs `src/cli/reply.ts`, reading complete UTF-8 Markdown from `stdin`. |
| `../state/daemon.log` | Daemon stdout/stderr log file (rotated above `1 MiB` on daemon start). Also viewable remotely with `/bridge logs [count]`. |
| `/bridge status` | Checks live daemon heartbeat, polling mode, queue depths, and runtime health from Telegram. |

:::tip[No `systemd` or `cron` Needed]
You do not need to author `systemd` units or crontab entries manually. Start the daemon once with `./scripts/start-daemon.sh` or let Muse's hook runner bring it up automatically on the first invocation of `~/hooks/scripts/telegram-fallback.sh`.
:::

## Next Steps

- [Rich Messages, Media & Tools](/projects/muse-telegram-bridge/messaging-media/) — Learn how outbound replies are routed across buckets and how inbound/outbound media are handled.
- [Commands & Configuration](/projects/muse-telegram-bridge/commands-config/) — Inspect `/bridge` operational commands and tune the `26` runtime configuration keys.
- [Security & Operations](/projects/muse-telegram-bridge/security-operations/) — Review allowlist boundaries, lockout protection, dead-letter recovery, and log redaction.
