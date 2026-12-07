---
title: نصب و راه‌اندازی
description: راهنمای نصب و ارتقای پل تلگرام Muse نسخه v0.7.1 شامل پرامپت‌های Muse، روش‌های نصب A، C و B، پرچم‌های setup.sh، امنیت اعتبارنامه و مدیریت دیمن.
---

این راهنما مراحل نصب جدید و ارتقای idempotent **پل تلگرام Muse** (**`v0.7.1`**) در مسیر `~/workspace/telegram-bridge/ts/` را با استفاده از پرامپت‌های آماده Muse، سه روش نصب قفل‌شده روی نسخه (`A`، `C` و `B`)، اسکریپت `scripts/setup.sh`، تامین امن `../bridge.env` و عملیات دستی دیمن شرح می‌دهد.

## پیش‌نیازها و محافظ‌های امنیتی

| پیش‌نیاز | نسخه / جزئیات مورد انتظار |
| --- | --- |
| **سیستم‌عامل** | لینوکس (**Ubuntu 24.04** در ماشین مجازی Muse). ابزارهای پیش‌نصب معمولاً شامل `bun`، `git`، `curl`، `tar`، `sha256sum`، `jq` و `flock` هستند. |
| **زمان اجرای جاوااسکریپت** | **Bun `1.4.4`** پیشنهادی، در دسترس در `PATH` یا داخل `$HOME/.bun/bin`. |
| **حداقل ابزارهای `scripts/setup.sh`** | این اسکریپت **فقط** به `bash`، `bun`، `jq`، `flock`، `sha256sum` و `tar` نیاز دارد. ابزارهای `git` و `curl` برای روش آفلاین C لازم **نیستند**. |
| **ابزارهای لینوکس زمان اجرا** | `setsid`، `nohup`، `timeout`، `stat`، `seq`، `tr`، `date`، `mv`، `rm`، `kill`. |
| **زمان‌بند هوک Muse** | اجراکننده هوک خارجی Muse که `~/hooks/scripts/telegram-fallback.sh` را (در پیکربندی عادی هر `5s`) صدا می‌زند و `$HATCH_HOOK_RUNTIME` (`silent`، `wake`، `log`) را تنظیم می‌کند. |
| **توکن ربات تلگرام** | صادرشده از `@BotFather` **بدون وب‌هوک فعال**. |
| **ابزارهای اختیاری رسانه در VM** | `ffprobe`، `ffmpeg` و `pdftoppm` برای بررسی درخواستی رسانه‌ها توسط ورکرهای بیدارشده Muse (`ts/TOOLS.md` / `../TOOLS.local.md`). |

:::caution[پیش از شروع هر وب‌هوک فعال را غیرفعال کنید]
تابع `createBridgeBot` **هرگز** به صورت خودکار `deleteWebhook` را صدا نمی‌زند. اگر توکن `@BotFather` پیش‌تر به یک وب‌هوک متصل بوده است، تلگرام درخواست‌های `getUpdates` را تا زمان پاک‌سازی خارجی وب‌هوک (مثلاً با متد `deleteWebhook` در API ربات تلگرام) رد می‌کند.
:::

:::danger[امنیت اعتبارنامه — هرگز توکن را در متن چت نچسبانید]
هرگز `TELEGRAM_BOT_TOKEN` را به صورت متن ساده در چت نچسبانید، زیرا پیام‌های چت در رونوشت‌ها (transcript) باقی می‌مانند. به جای آن، `bridge.env.example` را روی دستگاه خود کپی و تکمیل کنید و فایل `bridge.env` را به عنوان **فایل پیوست** در Muse آپلود نمایید تا Muse آن را بدون خواندن محتوا با `install -m 600` نصب کند.
:::

:::note[کارت‌های تایید شبکه محدود به میزبان]
هنگام اجرای **روش A** درون Muse، ممکن است ماشین مجازی کارت‌های تایید یک‌باره شبکه را برای میزبان‌های `github.com`، `release-assets.githubusercontent.com` و `api.telegram.org` نمایش دهد. اگر می‌خواهید **هیچ ترافیک خروجی به GitHub** از VM برقرار نشود، از **روش C** استفاده کنید (در زمان اجرا فقط `api.telegram.org` مورد نیاز است).
:::

:::caution[چرا از `curl | bash` پشتیبانی نمی‌شود؟]
ارسال مستقیم اسکریپت‌های راه دور به `bash` عمداً پشتیبانی نمی‌شود؛ این کار قفل کردن نسخه را دور می‌زند، کد راه دور را پیش از راستی‌آزمایی SHA-256 اجرا می‌کند و بررسی‌های ایمنی زمان اجرای Muse را فعال می‌سازد. تمام مسیرهای پشتیبانی‌شده فایل‌ها را منحصراً زیر `~/workspace/telegram-bridge/.staging/` (هرگز در پوشه‌های موقت سیستم) آماده می‌کنند و پیش از اجرای `scripts/setup.sh` نسخه قفل‌شده را راستی‌آزمایی می‌نمایند.
:::

## ساختار پوشه‌ها

اسکریپت‌های `scripts/telegram-fallback.sh` و `scripts/setup.sh` مسیر ریشه را برابر `BRIDGE_ROOT="$HOME/workspace/telegram-bridge"` در نظر می‌گیرند:

```text
~/workspace/telegram-bridge/
├── bridge.env              # اعتبارنامه‌های مالک (chmod 600؛ از ../bridge.env خوانده می‌شود)
├── TOOLS.local.md          # بازنویسی‌های اختیاری و ایمن در برابر ارتقا برای ابزارهای VM
├── .staging/               # پوشه موقت آماده‌سازی (پس از setup.sh حذف می‌شود)
├── state/                  # inbox اتمی، claims، dead، media، آرشیوها، لاگ‌ها، قفل‌ها،
│                           # worker-prompt.sha256، timing.jsonl و scratch/
└── ts/                     # کد مدیریت‌شده توسط نسخه (package.json، src/، scripts/،
                            # prompts/worker-prompt.md و TOOLS.md)

~/hooks/scripts/
└── telegram-fallback.sh    # ناظر هوک نصب‌شده توسط setup.sh (در تغییر به .bak.<UTC> پشتیبان می‌شود)
```

## پرامپت‌های آماده کپی برای Muse

هر دو پرامپت زیر عمداً به زبان انگلیسی باقی مانده‌اند تا Muse نام دقیق ابزارها، مسیرهای فایل و پرچم‌های خط‌فرمان را بدون خطای دوجهته (Bidi) اجرا کند؛ پس از نصب می‌توانید زبان رابط تلگرام را با دستور `/bridge lang fa` به فارسی تغییر دهید.

برای نصب جدید، فایل `bridge.env` تکمیل‌شده را به همین پیام پیوست کنید (و در صورت انتخاب روش آفلاین C، فایل‌های `.tar.gz` و `.sha256` را نیز پیوست نمایید).

### پرامپت نصب جدید (Fresh Install)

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

### پرامپت ارتقا (Upgrade)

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

## روش‌های نصب (`v0.7.1`)

هر سه روش نسخه `VERSION="v0.7.1"` را درون `~/workspace/telegram-bridge/.staging/` آماده و قفل می‌کنند، `scripts/setup.sh --install-to` را اجرا کرده و در پایان `.staging/` را پاک می‌کنند:

| روش | نقش | ترافیک خروجی GitHub از VM | ابزارهای لازم آماده‌سازی | سازوکار راستی‌آزمایی |
| --- | --- | --- | --- | --- |
| **`A`** | روش اصلی پیشنهادی | `github.com`، `release-assets.githubusercontent.com` | `curl`، `sha256sum`، `tar` | آرشیو `.tar.gz` نسخه قفل‌شده با تایید `.sha256` |
| **`C`** | جایگزین بدون خروج به GitHub | **هیچ** | `sha256sum`، `tar` (بدون `git` یا `curl`) | پیوست `.tar.gz` در چت + فایل `.sha256` یا خلاصه hex چسبانده‌شده |
| **`B`** | گزینه توسعه‌دهندگان | `github.com` | `git` | کلون کم‌عمق روی تگ انتشار؛ همگام‌سازی مجاز بدون `.git/` و `.github/` |

### آماده‌سازی `../bridge.env` (نصب پیوست بدون خواندن)

پیش از آپلود در Muse، فایل `bridge.env` را روی دستگاه خود از روی `bridge.env.example` بسازید:

```dotenv
TELEGRAM_BOT_TOKEN=123456789:replace-with-botfather-token
ALLOWED_TELEGRAM_USER_ID=123456789
# اختیاری: به صورت پیش‌فرض برابر ALLOWED_TELEGRAM_USER_ID است (فقط چت خصوصی).
# برای مجاز کردن یک گروه یا سوپرگروه خاص، شناسه عددی منفی آن را وارد کنید.
# ALLOWED_CHAT_ID=-1001234567890
```

فایل پیوست‌شده را **بدون خواندن محتوا** با مجوز `0600` نصب کنید (هرگز محتوای آن را چاپ نکنید):

```bash
install -d -m 700 "$HOME/workspace/telegram-bridge"
install -m 600 "<path>" "$HOME/workspace/telegram-bridge/bridge.env"
```

:::note[بارگذاری صرفاً از فایل]
زمان اجرای TypeScript **هرگز** متغیرهای `TELEGRAM_BOT_TOKEN`، `ALLOWED_TELEGRAM_USER_ID` یا `ALLOWED_CHAT_ID` را از `process.env` نمی‌خواند و منحصراً از `../bridge.env` بارگذاری می‌کند. اسکریپت‌های Bash نیز هرگز `bridge.env` را source نمی‌کنند و مقادیر محرمانه را چاپ نمی‌نمایند. برای جزئیات بیشتر [دستورها و تنظیمات اجرایی](/fa/projects/muse-telegram-bridge/commands-config/) را ببینید.
:::

### روش A: آرشیو تاییدشده GitHub Release (روش اصلی پیشنهادی)

آرشیو نسخه قفل‌شده `v0.7.1` و فایل کنترلی آن را از [GitHub Releases](https://github.com/AZiPA/muse-telegram-bridge/releases) دانلود کرده، با `sha256sum -c` بررسی می‌کند، `scripts/setup.sh` را اجرا کرده و `.staging/` را حذف می‌نماید:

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

### روش C: آرشیو آفلاین بدون ترافیک خروجی (جایگزین Zero-Egress)

فایل `muse-telegram-bridge-v0.7.1.tar.gz` را در چت Muse پیوست کنید (همراه با `.sha256` یا با وارد کردن رشته hex مورد انتظار SHA-256). در این روش هیچ نیازی به `git` یا `curl` داخل VM نیست:

```bash
set -euo pipefail
VERSION="v0.7.1"
BRIDGE_ROOT="$HOME/workspace/telegram-bridge"
STAGE="${BRIDGE_ROOT}/.staging"
ASSET="muse-telegram-bridge-${VERSION}.tar.gz"

rm -rf "${STAGE}"
mkdir -p "${STAGE}/extract"

cp "<path>" "${STAGE}/${ASSET}"

# گزینه ۱: راستی‌آزمایی با فایل پیوست‌شده .sha256
cp "<sha256_path>" "${STAGE}/${ASSET}.sha256"
(cd "${STAGE}" && sha256sum -c "${ASSET}.sha256")

# گزینه ۲: یا راستی‌آزمایی با خلاصه hex چسبانده‌شده SHA-256
# printf '%s  %s\n' "<EXPECTED_SHA256>" "${STAGE}/${ASSET}" | sha256sum -c -

tar -xzf "${STAGE}/${ASSET}" -C "${STAGE}/extract" --strip-components=1

bash "${STAGE}/extract/scripts/setup.sh" --install-to "${BRIDGE_ROOT}/ts"
rm -rf "${STAGE}"
```

### روش B: کلون کم‌عمق تگ Git (گزینه توسعه‌دهندگان)

تنها تگ قفل‌شده را در `.staging/repo` کلون می‌کند و با `setup.sh --install-to` صرفاً فایل‌های تولیدی مجاز را کپی می‌نماید؛ بنابراین **هیچ** پوشه `.git/` یا `.github/` در `~/workspace/telegram-bridge/ts/` باقی نمی‌ماند:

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

## مرجع `scripts/setup.sh`

### پرچم‌های خط‌فرمان

| پرچم | آرگومان | رفتار و محدودیت‌ها |
| --- | --- | --- |
| `--install-to` | `<target_dir>` | همگام‌سازی مبتنی بر فهرست مجاز به `<target_dir>`. در صورت یکی بودن مبدا و مقصد به صورت درجا (in-place) ایمن است؛ مسیر `/` و مسیرهای تودرتوی مبدا/مقصد را رد می‌کند. |
| `--hook-script-dest` | `<path>` | مسیر مقصد `telegram-fallback.sh` (پیش‌فرض: `~/hooks/scripts/telegram-fallback.sh`). هنگام جایگزینی اسکریپت تغییریافته، پشتیبان `<path>.bak.<UTC>` می‌سازد. |
| `--skip-tests` | — | اجرای `bun test` را در دروازه راستی‌آزمایی رد می‌کند (`bun install --frozen-lockfile` و `bun run typecheck` همچنان اجرا می‌شوند). |
| `--mark-prompt-synced` | — | عملیات مستقل برای ثبت اتمی SHA-256 فایل `prompts/worker-prompt.md` در `../state/worker-prompt.sha256`. با پرچم‌های نصب **قابل‌ترکیب نیست**. |
| `-h`، `--help` | — | راهنمای خط‌فرمان را نمایش داده و با وضعیت موفق خارج می‌شود. |

### چرخه اجرا

1. **بررسی‌های پیش‌ازاجرا:** ساختار پوشه مبدا و وجود ابزارهای لازم (`bash`، `bun`، `jq`، `flock`، `sha256sum`، `tar`) را تایید کرده و بررسی نحوی `bash -n` را روی اسکریپت‌های شل اجرا می‌کند.
2. **توقف best-effort دیمن:** در صورت فعال بودن دیمن قبلی، `stop-daemon.sh` را صدا می‌زند.
3. **همگام‌سازی فهرست مجاز:** پوشه‌های `src`، `scripts`، `prompts` و فایل‌های پیکربندی و مستندات ریشه را به `<target_dir>` کپی می‌کند؛ `.git/` و `.github/` حذف می‌شوند و `../bridge.env`، `../TOOLS.local.md` و `../state/` دست‌نخورده می‌مانند.
4. **دروازه راستی‌آزمایی کامل (پیش از به‌روزرسانی هوک):** دستورهای `bun install --frozen-lockfile`، `bun run typecheck` و `bun test` (مگر با `--skip-tests`) را **پیش از** تغییر اسکریپت هوک نصب‌شده اجرا می‌کند.
5. **استقرار اسکریپت هوک:** فایل `scripts/telegram-fallback.sh` را در `--hook-script-dest` کپی می‌کند و در صورت تغییر فایل قبلی، نسخه پشتیبان `.bak.<UTC>` می‌سازد.
6. **بررسی بدون نشت اعتبارنامه:** تنها نام کلیدهای `../bridge.env` را بررسی می‌کند (بدون چاپ توکن یا شناسه‌ها) و مجوز `chmod 600` را اعمال می‌نماید.
7. **تشخیص بازنویسی محلی:** وجود فایل اختیاری `../TOOLS.local.md` را بررسی می‌کند.
8. **مقایسه ایمن پرامپت در برابر کرش:** خلاصه SHA-256 فایل `prompts/worker-prompt.md` را به صورت فقط‌خواندنی با `../state/worker-prompt.sha256` مقایسه می‌کند (`WORKER_PROMPT_CHANGED`) و فایل نشانه را تغییر نمی‌دهد.
9. **خلاصه ساخت‌یافته:** دقیقا `12` خط `KEY=value` قابل‌پارس روی `stdout` چاپ می‌کند.

### خلاصه خروجی ۱۲کلیدی

| کلید | توضیح |
| --- | --- |
| `SETUP_STATUS` | وضعیت کلی اجرای `setup.sh`. |
| `TARGET_DIR` | مسیر نهایی پوشه برنامه (برای مثال `~/workspace/telegram-bridge/ts`). |
| `BRIDGE_ROOT` | پوشه ریشه والد شامل `bridge.env`، `TOOLS.local.md` و `state/`. |
| `HOOK_SCRIPT_DEST` | مسیر نصب‌شده فایل `telegram-fallback.sh`. |
| `HOOK_SCRIPT_UPDATED` | نشان می‌دهد آیا اسکریپت ناظر هوک نصب یا جایگزین شده است (با ایجاد `.bak.<UTC>` در صورت تغییر). |
| `BRIDGE_ENV_PRESENT` | نشان می‌دهد آیا `../bridge.env` روی دیسک وجود دارد. |
| `BRIDGE_ENV_VALID` | نتیجه بررسی بدون نشت نام کلیدها در `../bridge.env`. |
| `TOOLS_LOCAL_PRESENT` | نشان می‌دهد آیا فایل اختیاری `../TOOLS.local.md` وجود دارد. |
| `WORKER_PROMPT_PATH` | مسیر مطلق فایل `ts/prompts/worker-prompt.md`. |
| `WORKER_PROMPT_SHA256` | خلاصه SHA-256 فعلی فایل `prompts/worker-prompt.md`. |
| `WORKER_PROMPT_RECORDED_SHA256` | مقدار SHA-256 ثبت‌شده قبلی در `../state/worker-prompt.sha256` (در نصب اول خالی است). |
| `WORKER_PROMPT_CHANGED` | مشخص می‌کند آیا پرامپت ورکر هوک نیاز به ثبت (`hooks.add`) یا به‌روزرسانی (`hooks.update`) دارد. |

### ثبت همگام‌سازی پرامپت ورکر

در نصب جدید، هوک ۵ثانیه‌ای `telegram-fallback` را با `hooks.add` ثبت کنید و در ارتقاها هر زمان `WORKER_PROMPT_CHANGED` تغییر را گزارش کرد آن را با `hooks.update` به‌روز نمایید. **تنها پس از** موفقیت `hooks.add` یا `hooks.update`، خلاصه همگام‌شده را ثبت کنید:

```bash
bash "$HOME/workspace/telegram-bridge/ts/scripts/setup.sh" --mark-prompt-synced
```

## عملیات دستی و مدیریت دیمن

### استقرار دستی با `rsync` و بررسی‌های ایستا

اگر بدون `scripts/setup.sh` از یک کپی محلی استقرار می‌دهید، پوشه‌های غیرمرتبط با زمان اجرا، اعتبارنامه‌ها، وضعیت و بازنویسی محلی ابزارها را مستثنی کنید:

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

در صورت نیاز، ناظر هوک را دستی کپی کنید (`mkdir -p "$HOME/hooks/scripts" && cp scripts/telegram-fallback.sh "$HOME/hooks/scripts/telegram-fallback.sh" && chmod +x "$HOME/hooks/scripts/telegram-fallback.sh"`). پیش از اجرای پولر باید تمام **`220+` تست خودکار** در `29` مجموعه تست با موفقیت عبور کنند.

### آزمون پذیرش شماره ۱ (بررسی دستی سرتاسری)

پاسخ‌دهی درون‌خطی دستورها، صف‌بندی ورودی و ارسال پاسخ خروجی را در حالت تک‌مرحله‌ای تایید کنید:

1. از حساب تلگرام مجاز خود `/bridge ping` بفرستید و درون `ts/` دستور `bun run poll` را اجرا کنید. مطمئن شوید ربات بدون ایجاد فایل در `inbox` مستقیماً پاسخ می‌دهد.
2. یک پیام متنی ساده (مثلاً `hello bridge`) ارسال کرده، `bun run poll && ls -la ../state/inbox/` را اجرا کنید و `<update_id>` (`../state/inbox/<update_id>.json`) را یادداشت نمایید.
3. یک پاسخ آزمایشی Markdown را به `reply.ts` هدایت کنید:
   ```bash
   printf '**Bridge reply test** succeeded.\n' | bun run reply -- --update-id <update_id>
   ```
   بررسی کنید که تلگرام پیام قالب‌بندی‌شده را نمایش دهد، `reply.ts` خروجی JSON تحویل را روی `stdout` چاپ کند و `../state/inbox/<update_id>.json` (همراه با هر فایل claim متناظر) حذف شده باشد.

### مرجع دیمن و عملیات اجرایی

| دستور / فایل | کاربرد و رفتار |
| --- | --- |
| `./scripts/start-daemon.sh` | هنگام شروع اگر حجم `../state/daemon.log` بیش از **`1 MiB`** باشد آن را چرخش (rotate) می‌دهد و سپس دیمن جداشده را با `setsid nohup flock -n state/poller.lock` اجرا می‌کند. |
| `./scripts/stop-daemon.sh` | سیگنال `SIGTERM` می‌فرستد، تا **`3s`** برای توقف تمیز صبر می‌کند و در صورت زنده ماندن فرآیند `SIGKILL` ارسال می‌کند. |
| `bun run daemon` | فایل `src/cli/daemon.ts` را مستقیماً در پیش‌زمینه اجرا می‌کند (مناسب اشکال‌زدایی محلی). |
| `bun run poll` | فایل `src/cli/poll.ts` را برای یک چرخه محدود و تک‌باره `getUpdates` اجرا می‌کند. |
| `bun run reply -- --update-id <id>` | فایل `src/cli/reply.ts` را اجرا کرده و متن کامل UTF-8 Markdown را از `stdin` می‌خواند. |
| `../state/daemon.log` | فایل لاگ stdout/stderr دیمن (چرخش بالای `1 MiB` در زمان شروع دیمن). از راه دور با `/bridge logs [count]` نیز قابل‌مشاهده است. |
| `/bridge status` | بررسی زنده ضربان دیمن، حالت پولینگ، عمق صف‌ها و وضعیت سلامت از داخل تلگرام. |

:::tip[بدون نیاز به `systemd` یا `cron`]
نیازی به نوشتن دستی فایل‌های واحد `systemd` یا crontab نیست. دیمن را یک بار با `./scripts/start-daemon.sh` روشن کنید یا بگذارید اجراکننده هوک Muse در اجرای بعدی `~/hooks/scripts/telegram-fallback.sh` آن را به صورت خودکار بالا بیاورد.
:::

## گام‌های بعدی

- [پیام‌های غنی، رسانه و ابزارها](/fa/projects/muse-telegram-bridge/messaging-media/) — سطوح تحویل خروجی، رسانه‌های ورودی و خروجی، بازنویسی `../TOOLS.local.md` و قرارداد `prompts/worker-prompt.md`.
- [دستورها و تنظیمات اجرایی](/fa/projects/muse-telegram-bridge/commands-config/) — بررسی دستورهای عملیاتی `/bridge` و تنظیم `26` کلید پیکربندی زمان اجرا.
- [امنیت، نگهداری و عیب‌یابی](/fa/projects/muse-telegram-bridge/security-operations/) — مرور بهداشت نصب، مرزهای فهرست مجاز، دفاع در برابر تزریق پرامپت ورکر، ایمنی ارتقا و محافظ‌های CI.
