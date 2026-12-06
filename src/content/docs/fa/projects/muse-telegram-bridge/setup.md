---
title: نصب و راه‌اندازی
description: راهنمای گام‌به‌گام پیش‌نیازها، نصب از آرشیو یا rsync، تنظیم bridge.env، آزمون پذیرش اولیه و مدیریت سرویس دیمن در پل تلگرام Muse.
---

این راهنما مراحل استقرار **پل تلگرام Muse** (`v0.7.0`) در مسیر `~/workspace/telegram-bridge/ts/`، پیکربندی اعتبارنامه‌ها در `../bridge.env`، تایید عملکرد با آزمون پذیرش شماره ۱ و نصب ناظر هوک را شرح می‌دهد.

## پیش‌نیازها

| پیش‌نیاز | نسخه / جزئیات مورد انتظار |
| --- | --- |
| **سیستم‌عامل** | لینوکس (**Ubuntu 24.04**). |
| **زمان اجرای جاوااسکریپت** | **Bun `1.4.4`** در دسترس در `PATH` یا داخل `$HOME/.bun/bin`. |
| **ابزارهای استاندارد لینوکس** | `bash`، `flock`، `setsid`، `nohup`، `timeout`، `jq`، `stat`، `seq`، `tr`، `date`، `mv`، `rm`، `kill`. |
| **زمان‌بند هوک Muse** | اجراکننده هوک خارجی Muse که `~/hooks/scripts/telegram-fallback.sh` را صدا می‌زند و `$HATCH_HOOK_RUNTIME` (شامل `silent`، `wake` و `log`) را در محیط فرآیند تنظیم می‌کند. |
| **توکن ربات تلگرام** | صادرشده از `@BotFather` **بدون وب‌هوک فعال**. |
| **ابزارهای اختیاری رسانه در VM** | `ffprobe`، `ffmpeg` و `pdftoppm` برای بررسی درخواستی رسانه‌ها توسط ورکرهای بیدارشده Muse (`TOOLS.md`). |

:::caution[پیش از شروع هر وب‌هوک فعال را غیرفعال کنید]
تابع `createBridgeBot` **هرگز** به صورت خودکار `deleteWebhook` را صدا نمی‌زند. اگر توکن `@BotFather` پیش‌تر به یک وب‌هوک متصل بوده است، تلگرام درخواست‌های `getUpdates` را تا زمان پاک‌سازی خارجی وب‌هوک (مثلاً با متد `deleteWebhook` در API ربات تلگرام) رد می‌کند.
:::

## ساختار پوشه‌ها

اسکریپت `scripts/telegram-fallback.sh` مسیر ریشه را برابر `BRIDGE="$HOME/workspace/telegram-bridge"` فرض می‌کند:

```text
~/workspace/telegram-bridge/
├── bridge.env          # اعتبارنامه‌های مالک (chmod 600؛ از مسیر ../bridge.env خوانده می‌شود)
├── state/              # inbox اتمی، claims، dead، media، آرشیوها، لاگ‌ها و قفل‌ها
└── ts/                 # کد برنامه پل (package.json، src/، scripts/)

~/hooks/scripts/
└── telegram-fallback.sh  # ناظر هوک کپی‌شده از ts/scripts/
```

## گام ۱: استقرار فایل‌های منبع

یکی از دو روش آرشیو تاییدشده GitHub Releases یا کپی تمیز `rsync` به مسیر `~/workspace/telegram-bridge/ts/` را انتخاب کنید.

### روش ۱: آرشیو تاییدشده GitHub Release (پیشنهادی)

فایل `muse-telegram-bridge-<version>.tar.gz` (برای مثال `v0.7.0`) و فایل کنترلی `.sha256` متناظر را از [GitHub Releases](https://github.com/AZiPA/muse-telegram-bridge/releases) دانلود کرده، اصالت آن را بررسی و استخراج کنید:

```bash
VERSION="v0.7.0"
mkdir -p "$HOME/workspace/telegram-bridge/ts"
sha256sum -c "muse-telegram-bridge-${VERSION}.tar.gz.sha256"
tar -xzf "muse-telegram-bridge-${VERSION}.tar.gz" -C "$HOME/workspace/telegram-bridge/ts" --strip-components=1
```

### روش ۲: استقرار تمیز با `rsync`

هنگام استقرار از یک کپی محلی، پوشه‌های غیرمرتبط با زمان اجرا و فایل‌های محلی اعتبارنامه یا وضعیت را مستثنی کنید تا `../state/` و `../bridge.env` دست‌نخورده باقی بمانند:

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

## گام ۲: نصب وابستگی‌ها و بررسی‌های ایستا

وارد `~/workspace/telegram-bridge/ts/` شوید، وابستگی‌های دقیق را از فایل قفل نصب کنید، مجوز اجرای اسکریپت‌ها را تنظیم کرده و بررسی نحوی، تایپ‌چک و تست‌ها را اجرا کنید:

```bash
cd "$HOME/workspace/telegram-bridge/ts"
bun install --frozen-lockfile
chmod +x scripts/*.sh
bash -n scripts/*.sh
bun run typecheck
bun test
```

پیش از اجرای پولر باید تمام **`220+` تست خودکار** در `29` مجموعه تست و بررسی سخت‌گیرانه TypeScript با موفقیت عبور کنند.

## گام ۳: ساخت فایل `../bridge.env`

فایل اعتبارنامه‌های زمان اجرا را یک سطح بالاتر از `ts/` از روی `bridge.env.example` بسازید و سطح دسترسی آن را فقط به مالک (`0600`) محدود کنید:

```bash
cp bridge.env.example ../bridge.env
chmod 600 ../bridge.env
```

سپس `../bridge.env` را با توکن ربات و شناسه‌های عددی تلگرام ویرایش کنید:

```dotenv
TELEGRAM_BOT_TOKEN=123456789:replace-with-botfather-token
ALLOWED_TELEGRAM_USER_ID=123456789
# اختیاری: به صورت پیش‌فرض برابر ALLOWED_TELEGRAM_USER_ID است (فقط چت خصوصی).
# برای مجاز کردن یک گروه یا سوپرگروه خاص، شناسه عددی منفی آن را وارد کنید.
# ALLOWED_CHAT_ID=-1001234567890
```

:::note[بارگذاری صرفاً از فایل]
زمان اجرای TypeScript **هرگز** متغیرهای `TELEGRAM_BOT_TOKEN`، `ALLOWED_TELEGRAM_USER_ID` یا `ALLOWED_CHAT_ID` را از `process.env` نمی‌خواند و منحصراً از `../bridge.env` بارگذاری می‌کند. اسکریپت‌های Bash نیز هرگز `bridge.env` را نمی‌خوانند یا source نمی‌کنند. برای جزئیات بیشتر [دستورها و تنظیمات اجرایی](/fa/projects/muse-telegram-bridge/commands-config/) را ببینید.
:::

## گام ۴: آزمون پذیرش شماره ۱ (بررسی دستی سرتاسری)

پیش از نصب ناظر هوک خودکار، پاسخ‌دهی درون‌خطی دستورها، صف‌بندی ورودی و ارسال پاسخ خروجی را در حالت تک‌مرحله‌ای بررسی کنید:

1. از حساب تلگرام مجاز خود، پیام `/bridge ping` را برای ربات بفرستید.
2. یک چرخه پولینگ تک‌مرحله‌ای درون `ts/` اجرا کنید:
   ```bash
   bun run poll
   ```
   مطمئن شوید ربات بدون ایجاد فایل در `inbox` مستقیماً به `/bridge ping` پاسخ می‌دهد.
3. یک پیام متنی ساده (مثلاً `hello bridge`) از همان حساب ارسال کرده و دوباره پول کنید:
   ```bash
   bun run poll
   ls -la ../state/inbox/
   ```
   شناسه `<update_id>` فایل ساخته‌شده (`../state/inbox/<update_id>.json`) را یادداشت کنید.
4. یک پاسخ آزمایشی Markdown را با آن `<update_id>` به `reply.ts` ارسال کنید:
   ```bash
   printf '**Bridge reply test** succeeded.\n' | bun run reply -- --update-id <update_id>
   ```
   بررسی کنید که:
   - تلگرام پیام قالب‌بندی‌شده را نمایش دهد.
   - ابزار `reply.ts` خروجی JSON تحویل را روی `stdout` چاپ کند.
   - فایل `../state/inbox/<update_id>.json` (و هر فایل claim متناظر) حذف شده باشد.

## گام ۵: نصب ناظر هوک

اسکریپت `scripts/telegram-fallback.sh` را در پوشه هوک‌های Muse کپی کرده و قابل‌اجرا کنید:

```bash
mkdir -p "$HOME/hooks/scripts"
cp "$HOME/workspace/telegram-bridge/ts/scripts/telegram-fallback.sh" "$HOME/hooks/scripts/telegram-fallback.sh"
chmod +x "$HOME/hooks/scripts/telegram-fallback.sh"
```

در تیک بعدی هوک، `telegram-fallback.sh` قفل `flock -n ../state/hook.lock` (FD `200`) را می‌گیرد، در صورت `daemonDesired=true` دیمن long-polling را راه‌اندازی می‌کند، `state/daemon_heartbeat.txt` را می‌پاید و اگر `daemonDesired=false` یا `fail_count >= 2` باشد به `timeout 12 bun run src/cli/poll.ts` بازگشت می‌زند.

## مرجع دیمن و عملیات اجرایی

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
نیازی به نوشتن دستی فایل‌های واحد `systemd` یا crontab نیست. دیمن را یک بار با `./scripts/start-daemon.sh` روشن کنید یا بگذارید اجراکننده هوک Muse در اولین اجرای `~/hooks/scripts/telegram-fallback.sh` آن را به صورت خودکار بالا بیاورد.
:::

## گام‌های بعدی

- [پیام‌های غنی، رسانه و ابزارها](/fa/projects/muse-telegram-bridge/messaging-media/) — آشنایی با مسیریابی سه‌سطحی پیام‌های خروجی و مدیریت رسانه‌های ورودی و خروجی.
- [دستورها و تنظیمات اجرایی](/fa/projects/muse-telegram-bridge/commands-config/) — بررسی دستورهای عملیاتی `/bridge` و تنظیم `26` کلید پیکربندی زمان اجرا.
- [امنیت، نگهداری و عیب‌یابی](/fa/projects/muse-telegram-bridge/security-operations/) — مرور مرزهای فهرست مجاز، محافظت در برابر قفل‌شدگی از راه دور، بازیابی صف خطا و سانسور لاگ‌ها.
