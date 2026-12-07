---
title: Installation & Deployment
description: Muse Telegram Bridge v0.7.1 setup and upgrade guide covering Muse prompts, methods A, C, and B, setup.sh flags, credential safety, and daemon controls.
---

This guide covers fresh installation and idempotent upgrades of **Muse Telegram Bridge** (**`v0.7.1`**) into `~/workspace/telegram-bridge/ts/`, using Muse-first onboarding prompts, three pinned install methods (`A`, `C`, and `B`), `scripts/setup.sh`, safe `../bridge.env` provisioning, and manual daemon operations.

## Prerequisites & Security Guardrails

| Requirement | Expected Version / Details |
| --- | --- |
| **Operating System** | Linux (**Ubuntu 24.04** Muse VM). Pre-installed tools typically include `bun`, `git`, `curl`, `tar`, `sha256sum`, `jq`, and `flock`. |
| **JavaScript Runtime** | **Bun `1.4.4`** recommended, available on `PATH` or inside `$HOME/.bun/bin`. |
| **`scripts/setup.sh` Minimum Tools** | Requires **only** `bash`, `bun`, `jq`, `flock`, `sha256sum`, and `tar`. Both `git` and `curl` are **not** required for offline Method C. |
| **Runtime Linux Utilities** | `setsid`, `nohup`, `timeout`, `stat`, `seq`, `tr`, `date`, `mv`, `rm`, `kill`. |
| **Muse Hook Scheduler** | External Muse hook runner invoking `~/hooks/scripts/telegram-fallback.sh` (every `5s` in normal configuration) and exporting `$HATCH_HOOK_RUNTIME` (`silent`, `wake`, `log`). |
| **Telegram Bot Token** | Issued by `@BotFather` with **no active webhook** configured. |
| **Optional VM Media Tools** | `ffprobe`, `ffmpeg`, and `pdftoppm` for on-demand media inspection by woken Muse workers (`ts/TOOLS.md` / `../TOOLS.local.md`). |

:::caution[Disable Any Existing Webhook First]
`createBridgeBot` **never** calls `deleteWebhook` automatically. If the `@BotFather` token previously used a webhook, Telegram rejects `getUpdates` polling until you clear the webhook externally (for example via the Telegram Bot API `deleteWebhook` method).
:::

:::danger[Credential Safety — Never Paste Tokens in Chat]
Never paste `TELEGRAM_BOT_TOKEN` as plain chat text, because chat messages persist in transcripts. Instead, copy `bridge.env.example` locally on your machine, fill in your credentials, and upload `bridge.env` to Muse as a **file attachment** so Muse installs it unread via `install -m 600`.
:::

:::note[Host-Scoped Network Approval Cards]
When running **Method A** inside Muse, the VM may display one-time host-scoped network approval cards for `github.com`, `release-assets.githubusercontent.com`, and `api.telegram.org`. Use **Method C** if you want **zero GitHub egress** from the VM (only `api.telegram.org` is needed at runtime).
:::

:::caution[Why No `curl | bash`?]
Piping remote scripts directly into `bash` is intentionally unsupported: it skips version pinning, executes remote code before SHA-256 verification, and trips Muse runtime safety checks. Every supported path stages exclusively under `~/workspace/telegram-bridge/.staging/` (never system temporary directories) and verifies a pinned release before running `scripts/setup.sh`.
:::

## Directory Layout

`scripts/telegram-fallback.sh` and `scripts/setup.sh` use `BRIDGE_ROOT="$HOME/workspace/telegram-bridge"`:

```text
~/workspace/telegram-bridge/
├── bridge.env              # Owner credentials (chmod 600; read from ../bridge.env)
├── TOOLS.local.md          # Optional upgrade-safe local VM tool overrides
├── .staging/               # Temporary staging folder (deleted after setup.sh)
├── state/                  # Atomic inbox, claims, dead, media, archives, logs, locks,
│                           # worker-prompt.sha256, timing.jsonl, scratch/
└── ts/                     # Release-managed app code (package.json, src/, scripts/,
                            # prompts/worker-prompt.md, TOOLS.md)

~/hooks/scripts/
└── telegram-fallback.sh    # Hook supervisor installed by setup.sh (.bak.<UTC> on change)
```

## Ready-to-Copy Muse Prompts

Copy the matching prompt into Muse when installing or upgrading `v0.7.1`. For a fresh install, attach your locally filled `bridge.env` file to the same message (and optionally attach the `.tar.gz` and `.sha256` files if using offline Method C).

### Fresh Install Prompt

```text
Install Muse Telegram Bridge version <VERSION> (e.g. v0.7.1) from AZiPA/muse-telegram-bridge using Method [A | C | B].

Rules:
- Never use system temp directories; stage exclusively under ~/workspace/telegram-bridge/.staging/ and delete it when finished.
- Never print, log, or read secret values inside bridge.env.

Steps:
1. Credentials (if I attached bridge.env in this message): install it unread BEFORE running setup.sh so setup.sh validates it in one pass:
   mkdir -p ~/workspace/telegram-bridge
   install -m 600 <attached_bridge_env_path> ~/workspace/telegram-bridge/bridge.env
   (Do NOT open, cat, or print its contents — only key names will be checked.)
2. Obtain and stage <VERSION> into ~/workspace/telegram-bridge/.staging/:
   - Method A: download muse-telegram-bridge-<VERSION>.tar.gz and .sha256 from https://github.com/AZiPA/muse-telegram-bridge/releases/download/<VERSION>/, verify with `sha256sum -c`, and extract into .staging/extract.
   - Method C: copy my attached .tar.gz into .staging/ and verify completely offline using either my attached .sha256 file (`sha256sum -c`) or the expected SHA-256 hash I pasted below, then extract into .staging/extract.
   - Method B: run `git clone --depth 1 --branch <VERSION> https://github.com/AZiPA/muse-telegram-bridge.git ~/workspace/telegram-bridge/.staging/repo`.
3. Run the installer and stop immediately if verification fails:
   bash <staged_dir>/scripts/setup.sh --install-to ~/workspace/telegram-bridge/ts
   Remove ~/workspace/telegram-bridge/.staging/ once setup succeeds.
4. Check the setup.sh KEY=value summary:
   - If BRIDGE_ENV_PRESENT=false or BRIDGE_ENV_VALID=false (for example, if I have not attached bridge.env yet), pause before enabling the hook and ask me to attach bridge.env as a file (never pasted in chat), then install it unread with `install -m 600` and re-run `cd ~/workspace/telegram-bridge/ts && ./scripts/setup.sh`.
5. Once BRIDGE_ENV_PRESENT=true and BRIDGE_ENV_VALID=true:
   - Read ~/workspace/telegram-bridge/ts/prompts/worker-prompt.md verbatim.
   - Register a 5-second hook via hooks.add named `telegram-fallback` pointing to ~/hooks/scripts/telegram-fallback.sh in a dedicated side chat, using the contents of prompts/worker-prompt.md as the worker prompt.
   - Run hooks dry_run, verify clean output, then enable the hook.
   - Only after hooks.add succeeds, record the synced prompt hash:
     cd ~/workspace/telegram-bridge/ts && ./scripts/setup.sh --mark-prompt-synced
6. Report SETUP_STATUS, HOOK_SCRIPT_UPDATED, BRIDGE_ENV_PRESENT, BRIDGE_ENV_VALID, WORKER_PROMPT_SHA256, and confirm readiness for a `/bridge ping` smoke test on Telegram.
```

### Upgrade Prompt

```text
Upgrade my existing Muse Telegram Bridge installation to version <VERSION> (e.g. v0.7.1) from AZiPA/muse-telegram-bridge using Method [A | C | B].

Rules:
- Strictly preserve ~/workspace/telegram-bridge/bridge.env, ~/workspace/telegram-bridge/state/, and ~/workspace/telegram-bridge/TOOLS.local.md.
- Never use system temp directories; stage exclusively under ~/workspace/telegram-bridge/.staging/ and delete it when finished.
- Never print, log, or read secret values inside bridge.env.

Steps:
1. Temporarily disable the 5-second `telegram-fallback` hook so it does not restart the old daemon mid-upgrade.
2. Stage <VERSION> into ~/workspace/telegram-bridge/.staging/:
   - Method A: download muse-telegram-bridge-<VERSION>.tar.gz and .sha256 from https://github.com/AZiPA/muse-telegram-bridge/releases/download/<VERSION>/, verify with `sha256sum -c`, and extract into .staging/extract.
   - Method C: copy my attached .tar.gz into .staging/ and verify completely offline using either my attached .sha256 file or the expected SHA-256 hash I pasted below, then extract into .staging/extract.
   - Method B: shallow clone `git clone --depth 1 --branch <VERSION> https://github.com/AZiPA/muse-telegram-bridge.git ~/workspace/telegram-bridge/.staging/repo`.
3. Run the upgrader (stops the old daemon best-effort, syncs allowlisted files, runs typecheck + tests, and backs up the hook script before replacing if changed):
   bash <staged_dir>/scripts/setup.sh --install-to ~/workspace/telegram-bridge/ts
   If it fails, report the error without re-enabling broken changes. If it succeeds, remove ~/workspace/telegram-bridge/.staging/.
4. Inspect WORKER_PROMPT_CHANGED in the setup.sh output:
   - If WORKER_PROMPT_CHANGED=true: read ~/workspace/telegram-bridge/ts/prompts/worker-prompt.md, call hooks.update to update the `telegram-fallback` worker prompt, and ONLY after hooks.update succeeds run:
     cd ~/workspace/telegram-bridge/ts && ./scripts/setup.sh --mark-prompt-synced
   - If WORKER_PROMPT_CHANGED=false: skip hooks.update and --mark-prompt-synced.
5. Re-enable the 5-second `telegram-fallback` hook, wait a few seconds, and verify health:
   - Confirm the daemon process is running (`ps` showing src/cli/daemon.ts).
   - Check the tail of ~/workspace/telegram-bridge/state/daemon.log for clean startup (no secrets).
   - Confirm state/inbox/, state/claims/, and state/dead/ queues are empty (or report any pending items).
6. Summarize the upgrade version, HOOK_SCRIPT_UPDATED, WORKER_PROMPT_CHANGED, TOOLS_LOCAL_PRESENT, and health check result.
```

## Installation Methods (`v0.7.1`)

All three methods verify or pin `VERSION="v0.7.1"` inside `~/workspace/telegram-bridge/.staging/`, invoke `scripts/setup.sh --install-to`, and delete `.staging/` afterward:

| Method | Role | GitHub Egress from VM | Required Staging Tools | Verification Mechanism |
| --- | --- | --- | --- | --- |
| **`A`** | Recommended Primary | `github.com`, `release-assets.githubusercontent.com` | `curl`, `sha256sum`, `tar` | Pinned release `.tar.gz` verified via `.sha256` |
| **`C`** | Zero-Egress Fallback | **None** | `sha256sum`, `tar` (no `git` or `curl`) | Chat-attached `.tar.gz` + `.sha256` file or pasted hex digest |
| **`B`** | Developer Alternative | `github.com` | `git` | Shallow clone pinned to release tag; allowlisted sync drops `.git/` & `.github/` |

### Prepare `../bridge.env` (Unread Attachment Install)

Create `bridge.env` locally from `bridge.env.example` before uploading it to Muse:

```dotenv
TELEGRAM_BOT_TOKEN=123456789:replace-with-botfather-token
ALLOWED_TELEGRAM_USER_ID=123456789
# Optional: defaults to ALLOWED_TELEGRAM_USER_ID (DM-only).
# Set a negative integer to allow a specific group or supergroup chat.
# ALLOWED_CHAT_ID=-1001234567890
```

Install the uploaded attachment **unread** with `0600` permissions (never print the file contents):

```bash
install -d -m 700 "$HOME/workspace/telegram-bridge"
install -m 600 "<path>" "$HOME/workspace/telegram-bridge/bridge.env"
```

:::note[File-Only Credential Loading]
The TypeScript runtime **never** reads `TELEGRAM_BOT_TOKEN`, `ALLOWED_TELEGRAM_USER_ID`, or `ALLOWED_CHAT_ID` from `process.env`—it reads them exclusively from `../bridge.env`. Bash scripts never source `bridge.env` or echo secret values. See [Commands & Configuration](/projects/muse-telegram-bridge/commands-config/) for full details.
:::

### Method A: Verified GitHub Release Tarball (Recommended Primary)

Downloads the pinned `v0.7.1` tarball and checksum from [GitHub Releases](https://github.com/AZiPA/muse-telegram-bridge/releases), verifies `sha256sum -c`, runs `scripts/setup.sh`, and removes `.staging/`:

```bash
set -euo pipefail
VERSION="v0.7.1"
BRIDGE_ROOT="$HOME/workspace/telegram-bridge"
STAGE="${BRIDGE_ROOT}/.staging"
ASSET="muse-telegram-bridge-${VERSION}.tar.gz"
BASE_URL="https://github.com/AZiPA/muse-telegram-bridge/releases/download/${VERSION}"

rm -rf "${STAGE}"
mkdir -p "${STAGE}/extract"

curl -fL --proto '=https' --tlsv1.2 -o "${STAGE}/${ASSET}" "${BASE_URL}/${ASSET}"
curl -fL --proto '=https' --tlsv1.2 -o "${STAGE}/${ASSET}.sha256" "${BASE_URL}/${ASSET}.sha256"

(cd "${STAGE}" && sha256sum -c "${ASSET}.sha256")
tar -xzf "${STAGE}/${ASSET}" -C "${STAGE}/extract" --strip-components=1

bash "${STAGE}/extract/scripts/setup.sh" --install-to "${BRIDGE_ROOT}/ts"
rm -rf "${STAGE}"
```

### Method C: Zero-Egress Offline Tarball (Fallback)

Attach `muse-telegram-bridge-v0.7.1.tar.gz` in Muse chat (along with `.sha256`, or paste the expected SHA-256 hex digest). Neither `git` nor `curl` is required inside the VM:

```bash
set -euo pipefail
VERSION="v0.7.1"
BRIDGE_ROOT="$HOME/workspace/telegram-bridge"
STAGE="${BRIDGE_ROOT}/.staging"
ASSET="muse-telegram-bridge-${VERSION}.tar.gz"

rm -rf "${STAGE}"
mkdir -p "${STAGE}/extract"

cp "<path>" "${STAGE}/${ASSET}"

# Option 1: verify using the attached .sha256 checksum file
cp "<sha256_path>" "${STAGE}/${ASSET}.sha256"
(cd "${STAGE}" && sha256sum -c "${ASSET}.sha256")

# Option 2: verify using a pasted expected hex digest instead
# printf '%s  %s\n' "<EXPECTED_SHA256>" "${STAGE}/${ASSET}" | sha256sum -c -

tar -xzf "${STAGE}/${ASSET}" -C "${STAGE}/extract" --strip-components=1

bash "${STAGE}/extract/scripts/setup.sh" --install-to "${BRIDGE_ROOT}/ts"
rm -rf "${STAGE}"
```

### Method B: Shallow Git Tag Clone (Developer Alternative)

Clones only the pinned tag into `.staging/repo` and lets `setup.sh --install-to` copy allowlisted production files only—leaving **zero** `.git/` or `.github/` directories in `~/workspace/telegram-bridge/ts/`:

```bash
set -euo pipefail
VERSION="v0.7.1"
BRIDGE_ROOT="$HOME/workspace/telegram-bridge"
STAGE="${BRIDGE_ROOT}/.staging"

rm -rf "${STAGE}"
mkdir -p "${STAGE}"

git clone --depth 1 --branch "${VERSION}" \
  "https://github.com/AZiPA/muse-telegram-bridge.git" \
  "${STAGE}/repo"

bash "${STAGE}/repo/scripts/setup.sh" --install-to "${BRIDGE_ROOT}/ts"
rm -rf "${STAGE}"
```

## `scripts/setup.sh` Reference

### CLI Flags

| Flag | Argument | Behavior & Constraints |
| --- | --- | --- |
| `--install-to` | `<target_dir>` | Performs an allowlisted sync into `<target_dir>`. Safe for in-place execution when source and target match; rejects `/` and nested source/target paths. |
| `--hook-script-dest` | `<path>` | Destination for `telegram-fallback.sh` (default: `~/hooks/scripts/telegram-fallback.sh`). When replacing a changed hook script, saves a backup at `<path>.bak.<UTC>`. |
| `--skip-tests` | — | Skips `bun test` inside the verification gate (still runs `bun install --frozen-lockfile` and `bun run typecheck`). |
| `--mark-prompt-synced` | — | Standalone operation that atomically writes the SHA-256 of `prompts/worker-prompt.md` to `../state/worker-prompt.sha256`. **Cannot** be combined with install flags. |
| `-h`, `--help` | — | Prints CLI usage information and exits cleanly. |

### Execution Lifecycle

1. **Pre-flight checks:** Validates the source tree, verifies required utilities (`bash`, `bun`, `jq`, `flock`, `sha256sum`, `tar`), and runs `bash -n` syntax checks on shell scripts.
2. **Best-effort daemon stop:** Invokes `stop-daemon.sh` if an existing daemon is running.
3. **Allowlisted sync:** Copies `src`, `scripts`, `prompts`, and root configuration and documentation files into `<target_dir>`, omitting `.git/` and `.github/` and leaving `../bridge.env`, `../TOOLS.local.md`, and `../state/` untouched.
4. **Full verification gate (before hook update):** Runs `bun install --frozen-lockfile`, `bun run typecheck`, and `bun test` (unless `--skip-tests`) **before** modifying the installed hook script.
5. **Hook script deployment:** Copies `scripts/telegram-fallback.sh` to `--hook-script-dest`, backing up any changed existing file to `.bak.<UTC>`.
6. **Non-leaking credential check:** Checks `../bridge.env` key names only (never echoing token or ID values) and enforces `chmod 600`.
7. **Local override detection:** Checks whether `../TOOLS.local.md` exists.
8. **Crash-safe prompt diff:** Computes the SHA-256 of `prompts/worker-prompt.md` and compares it read-only against `../state/worker-prompt.sha256` (`WORKER_PROMPT_CHANGED`) without modifying the marker file.
9. **Structured summary:** Emits `12` machine-parseable `KEY=value` lines to `stdout`.

### 12-Key Output Summary

| Key | Description |
| --- | --- |
| `SETUP_STATUS` | Overall outcome of the `setup.sh` run. |
| `TARGET_DIR` | Resolved application target directory (for example, `~/workspace/telegram-bridge/ts`). |
| `BRIDGE_ROOT` | Parent bridge root holding `bridge.env`, `TOOLS.local.md`, and `state/`. |
| `HOOK_SCRIPT_DEST` | Installed path of `telegram-fallback.sh`. |
| `HOOK_SCRIPT_UPDATED` | Whether the hook supervisor script was installed or replaced (with `.bak.<UTC>` created on change). |
| `BRIDGE_ENV_PRESENT` | Whether `../bridge.env` exists on disk. |
| `BRIDGE_ENV_VALID` | Result of the non-leaking key-name validity check on `../bridge.env`. |
| `TOOLS_LOCAL_PRESENT` | Whether optional `../TOOLS.local.md` exists. |
| `WORKER_PROMPT_PATH` | Absolute path to `ts/prompts/worker-prompt.md`. |
| `WORKER_PROMPT_SHA256` | Current SHA-256 digest of `prompts/worker-prompt.md`. |
| `WORKER_PROMPT_RECORDED_SHA256` | Previously recorded SHA-256 from `../state/worker-prompt.sha256` (empty on first install). |
| `WORKER_PROMPT_CHANGED` | Indicates whether the hook worker prompt must be registered (`hooks.add`) or refreshed (`hooks.update`). |

### Marking the Worker Prompt Synced

Register the 5-second `telegram-fallback` hook via `hooks.add` on fresh installs, or refresh it via `hooks.update` whenever `WORKER_PROMPT_CHANGED` reports a change. **Only after** `hooks.add` or `hooks.update` succeeds, record the synced digest:

```bash
bash "$HOME/workspace/telegram-bridge/ts/scripts/setup.sh" --mark-prompt-synced
```

## Manual & Daemon Operations

### Manual `rsync` Deployment & Static Checks

If you deploy manually from a local checkout without `scripts/setup.sh`, exclude non-runtime directories, credentials, state, and local tool overrides:

```bash
mkdir -p "$HOME/workspace/telegram-bridge/ts"
rsync -av --delete \
  --exclude 'node_modules/' \
  --exclude '.git/' \
  --exclude '.github/' \
  --exclude 'state/' \
  --exclude 'bridge.env' \
  --exclude '*.env' \
  --exclude 'TOOLS.local.md' \
  ./ "$HOME/workspace/telegram-bridge/ts/"

cd "$HOME/workspace/telegram-bridge/ts"
bun install --frozen-lockfile
chmod +x scripts/*.sh
bash -n scripts/*.sh
bun run typecheck
bun test
```

Copy the hook supervisor manually if needed (`mkdir -p "$HOME/hooks/scripts" && cp scripts/telegram-fallback.sh "$HOME/hooks/scripts/telegram-fallback.sh" && chmod +x "$HOME/hooks/scripts/telegram-fallback.sh"`). All **`220+` automated tests** across `29` test suites should pass before starting the poller.

### Acceptance Test #1 (Manual End-to-End Check)

Confirm inline command handling, inbound queuing, and outbound reply delivery in oneshot mode:

1. From your allowlisted Telegram account, send `/bridge ping` and run `bun run poll` inside `ts/`. Confirm the bot replies inline without queuing an inbox file.
2. Send a plain text message (for example, `hello bridge`), run `bun run poll && ls -la ../state/inbox/`, and note `<update_id>` (`../state/inbox/<update_id>.json`).
3. Pipe a test Markdown reply through `reply.ts`:
   ```bash
   printf '**Bridge reply test** succeeded.\n' | bun run reply -- --update-id <update_id>
   ```
   Confirm Telegram displays the formatted message, `reply.ts` prints structured delivery JSON to `stdout`, and `../state/inbox/<update_id>.json` (plus any matching claim file) is removed.

### Daemon & Operations Reference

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
You do not need to author `systemd` units or crontab entries manually. Start the daemon once with `./scripts/start-daemon.sh` or let Muse's hook runner bring it up automatically on the next invocation of `~/hooks/scripts/telegram-fallback.sh`.
:::

## Next Steps

- [Rich Messages, Media & Tools](/projects/muse-telegram-bridge/messaging-media/) — Outbound delivery buckets, inbound/outbound media, `../TOOLS.local.md` overrides, and `prompts/worker-prompt.md` worker contract.
- [Commands & Configuration](/projects/muse-telegram-bridge/commands-config/) — Inspect `/bridge` operational commands and tune the `26` runtime configuration keys.
- [Security & Operations](/projects/muse-telegram-bridge/security-operations/) — Review onboarding hygiene, allowlist boundaries, worker prompt-injection defenses, upgrade safety, and CI guardrails.
