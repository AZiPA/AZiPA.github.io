---
title: دستورها و تنظیمات اجرایی
description: مرجع کامل ۱۲ زیردستور /bridge، ۲ کالبک خروجی درون‌خطی، متغیرهای bridge.env و هر ۲۶ کلید پیکربندی زمان اجرا در پل تلگرام Muse.
---

تمام دستورهای کنترلی پل به صورت درون‌خطی در پولر (هم مدل B `daemon.ts` و هم مدل A `poll.ts`) برای مالک مجاز اجرا می‌شوند—بدون ایجاد ورودی در `inbox` و بدون بیدار کردن ورکر Muse. هر دو پیشوند `/bridge` و `/bridge@<bot_username>` پشتیبانی می‌شوند.

## زیردستورهای `/bridge` (`12` مورد)

| # | قالب دستور | رفتار و نکات |
| --- | --- | --- |
| ۱ | `/bridge` یا `/bridge help` | نمایش راهنمای بومی‌سازی‌شده دستورها و خلاصه سریع. |
| ۲ | `/bridge ping` | پاسخ فوری درون‌خطی برای بررسی زنده بودن پل (مورد استفاده در آزمون پذیرش شماره ۱). |
| ۳ | `/bridge status` | گزارش حالت پولینگ، سن ضربان دیمن، تعداد آیتم‌های `inbox`/`claims`/`dead`، زبان فعال و پرچم‌های کلیدی زمان اجرا. |
| ۴ | `/bridge fallback <on\|off> [--force]` | تغییر وضعیت `fallbackEnabled` (`true` / `false` نیز پذیرفته می‌شود). اگر خاموش کردن آن باعث غیرفعال شدن هم‌زمان دیمن و پولر پشتیبان شود، به `--force` نیاز دارد. |
| ۵ | `/bridge lang <en\|fa>` | تغییر زبان رابط کاربری `/bridge` بین انگلیسی (`en`، زبان مرجع) و فارسی (`fa`، با `is_rtl` صریح). |
| ۶ | `/bridge daemon <stop\|start> [--force]` | تنظیم `daemonDesired` و شروع/توقف دیمن. اگر هنگام `fallbackEnabled=false` دستور توقف داده شود، به دلیل محافظ قفل‌شدگی از راه دور به `--force` نیاز است. |
| ۷ | `/bridge config list\|get <key>\|set <key> <value> [--force]\|reset <key\|all> [--force]` | فهرست‌کردن هر `26` کلید، نمایش یک کلید، ثبت بازنویسی معتبر در فایل پراکنده، یا بازنشانی یک/همه کلیدها به مقدار پیش‌فرض. `--force` هنگام غیرفعال کردن هر دو مسیر پولینگ، محافظ قفل‌شدگی را دور می‌زند. |
| ۸ | `/bridge logs [count]` | بازگرداندن `count` خط آخر `state/daemon.log` (`1..50`، پیش‌فرض `15`) با سانسور مجدد اسرار و قالب HTML-escaped `<pre>...</pre>` هنگام `richMessagesEnabled=true`. |
| ۹ | `/bridge queue` و `/bridge queue retry <update_id>` | نمایش صف ورودی منتظر، claimهای فعال و آیتم‌های dead-letter، یا بازگرداندن یک `<update_id>` از `state/dead/` به صف فعال `inbox`. |
| ۱۰ | `/bridge md [filename]` | با ریپلای روی پیام ربات، Markdown آرشیوشده (یا متن/کپشن قابل‌دسترس به عنوان جایگزین) را به شکل فایل `.md` و در صورت تمایل با نام دلخواه ارسال می‌کند. |
| ۱۱ | `/bridge file` | با ریپلای روی پیام رسانه‌ای ربات، فایل‌های اصلی و فشرده‌نشده آرشیوشده را دوباره به صورت Document می‌فرستد. |
| ۱۲ | `/bridge media [status\|clean]` | نمایش مصرف ترکیبی `state/media/` + `state/sent-media/` در برابر سقف‌های نگهداری (`status`، پیش‌فرض) یا اجرای دستی هرس (`clean`). |

## کالبک‌های درون‌خطی (`2` مورد)

کیبورد شیشه‌ای برای تنظیمات وجود ندارد و پیکربندی تماماً دستوری است. پل دقیقاً دو کالبک درون‌خطی را پردازش می‌کند:

| داده کالبک | برچسب دکمه | رفتار |
| --- | --- | --- |
| `bridge:md` | `📄 .md` | ارسال Markdown خام پیام از `state/sent-archive/<message_id>.json` (در صورت هرس شدن، بازگشت به متن یا کپشن پیام). |
| `bridge:file` | `📎 File` | ارسال مجدد بایت‌های اصلی و فشرده‌نشده از `state/sent-media/<message_id>/` با `sendDocument` (`1` فایل) یا `sendMediaGroup` (`2..10` فایل). |

## متغیرهای محیطی و اعتبارنامه‌ها

:::caution[جداسازی سخت‌گیرانه `../bridge.env`]
اعتبارنامه‌ها درون `../bridge.env` (`chmod 600`) نگهداری می‌شوند و **هرگز** از `process.env` خوانده نمی‌شوند. تنها `$HATCH_HOOK_RUNTIME` از محیط فرآیند هوک خارجی خوانده می‌شود.
:::

| متغیر | منبع | اجباری | اعتبارسنجی و رفتار |
| --- | --- | --- | --- |
| `TELEGRAM_BOT_TOKEN` | `../bridge.env` | بله | توکن ربات صادرشده از `@BotFather`. در نبود یا خرابی فایل، رفتار fail-closed اعمال می‌شود (پولرها بدون polling تمیز خارج می‌شوند؛ `reply.ts` با کد `1` خارج می‌شود). |
| `ALLOWED_TELEGRAM_USER_ID` | `../bridge.env` | بله | عدد صحیح ایمن (safe integer) سخت‌گیرانه برای شناسایی تنها کاربر مجاز تلگرام (`ctx.from?.id`). |
| `ALLOWED_CHAT_ID` | `../bridge.env` | خیر | عدد صحیح ایمن برای چت مجاز (`ctx.chat?.id`). پیش‌فرض برابر `ALLOWED_TELEGRAM_USER_ID` است (فقط چت خصوصی) و از شناسه‌های منفی گروه و سوپرگروه پشتیبانی می‌کند. |
| `HATCH_HOOK_RUNTIME` | محیط فرآیند (هوک) | بله (هوک) | مسیری که توسط `scripts/telegram-fallback.sh` source می‌شود و توابع `silent`، `wake` و `log` را از سمت Muse فراهم می‌آورد. |

## فایل‌های پیکربندی زمان اجرا

کلیدهای زمان اجرا در دو فایل JSON مجزا زیر `../state/` نگهداری می‌شوند:

- **`state/config-overrides.json`:** فایل بازنویسی پراکنده (sparse) که **فقط** کلیدهای تغییریافته نسبت به مقادیر پیش‌فرض کد (از طریق `/bridge config set`، `/bridge lang`، `/bridge daemon` یا `/bridge fallback`) را ذخیره می‌کند.
- **`state/bridge-config.json`:** تصویر کامل و ادغام‌شده از مقادیر پیش‌فرض به علاوه بازنویسی‌ها تا هم ماژول‌های TypeScript و هم `scripts/telegram-fallback.sh` (از طریق `jq`) مقادیر یکسانی بخوانند.

بومی‌سازی داخلی برای **انگلیسی (`en`)** و **فارسی (`fa`)** در `src/locales/` قرار دارد. تغییر `locale` بلافاصله تمام خروجی‌های `/bridge` را ترجمه می‌کند و برای پاسخ‌های `fa` مقدار `is_rtl` را به صورت صریح فعال می‌سازد.

## هر ۲۶ کلید پیکربندی زمان اجرا

### عمومی و پولینگ (`8` کلید)

| کلید | نوع و بازه مجاز | پیش‌فرض | رفتار |
| --- | --- | --- | --- |
| `locale` | `"en"\|"fa"` | `"en"` | زبان رابط کاربری پاسخ‌های `/bridge` (`en` مرجع است؛ `fa` مقدار `is_rtl` را صراحتاً تنظیم می‌کند). |
| `fallbackEnabled` | `boolean` | `true` | به `telegram-fallback.sh` اجازه می‌دهد هنگام خاموشی یا خطای دیمن، پولر تک‌باره `src/cli/poll.ts` را اجرا کند. |
| `daemonDesired` | `boolean` | `true` | تعیین می‌کند آیا ناظر هوک باید دیمن long-polling مدل B را روشن نگه دارد یا خیر. |
| `pollTimeoutSeconds` | `integer (5..50)` | `25` | تایم‌اوت long-poll متد `getUpdates` در `daemon.ts` (همراه با بافر قطع سخت `15s`). |
| `oneShotTimeoutSeconds` | `integer (3..11)` | `10` | تایم‌اوت `getUpdates` در پولر تک‌باره `poll.ts` درون پوشش `timeout 12` شل. |
| `daemonWakeCooldownSeconds` | `integer (60..3600)` | `600` | پنجره خنک‌سازی (cooldown) برای کنترل تکرار اعلان‌ها یا تلاش‌های بیدارسازی/راه‌اندازی مجدد دیمن. |
| `daemonStaleHeartbeatSeconds` | `integer (30..600)` | `90` | بیشینه سن `state/daemon_heartbeat.txt` پیش از آنکه `telegram-fallback.sh` دیمن را راکد تلقی کرده و متوقف سازد. |
| `idleResetDays` | `integer (1..14)` | `6` | آستانه بیکاری (به روز) پیش از بازنشانی تمیز وضعیت قدیمی پولینگ. |

### تحویل، قالب‌بندی و آرشیوها (`9` کلید)

| کلید | نوع و بازه مجاز | پیش‌فرض | رفتار |
| --- | --- | --- | --- |
| `maxChunkLength` | `integer (256..4096)` | `4096` | حد بالای سطل کوتاه و تکه‌های `sendMessage` ساده (بر حسب واحد کد UTF-16). |
| `typingEnabled` | `boolean` | `true` | تازه‌سازی دوره‌ای وضعیت `typing` را هر `4s` هنگام انتظار آیتم‌های `inbox` فعال می‌کند. |
| `typingMaxSeconds` | `integer (10..900)` | `300` | بیشینه مدتی که دیمن وضعیت `typing` را برای آیتم‌های منتظر تمدید می‌کند. |
| `replyToMaxChars` | `integer (100..4096)` | `1500` | بیشینه نویسه‌های حفظ‌شده برای `reply_to.text` تک‌پله‌ای پیش از تنظیم `truncated: true`. |
| `richMessagesEnabled` | `boolean` | `true` | قالب‌بندی `sendRichMessage` (و بلوک‌های `<pre>` ایمن‌شده HTML در `/bridge logs`) را فعال می‌کند. با `false` فقط متن ساده تکه‌بندی‌شده ارسال می‌شود. |
| `richMessageMaxChars` | `integer (4096..32768)` | `32768` | حد بالای سطل متوسط (بر حسب مقدار اسکالر Unicode) پیش از ارتقای مستقیم به `sendDocument` با پسوند `.md`. |
| `mdButtonEnabled` | `boolean` | `true` | در صورت رسیدن طول پیام به `mdButtonMinChars`، دکمه شیشه‌ای `📄 .md` (`bridge:md`) را اضافه می‌کند. |
| `mdButtonMinChars` | `integer (0..32768)` | `300` | کمینه تعداد نویسه Unicode لازم برای نمایش دکمه `📄 .md`. |
| `sentArchiveMaxEntries` | `integer (20..2000)` | `200` | بیشینه تعداد رکوردهای Markdown خروجی آرشیوشده زیر `state/sent-archive/`. |

### صف و Claimها (`2` کلید)

| کلید | نوع و بازه مجاز | پیش‌فرض | رفتار |
| --- | --- | --- | --- |
| `sequentialWake` | `boolean` | `true` | در حالت `true`، تا زمانی که یک claim فعال وجود دارد تنها کوچک‌ترین `update_id` منتظر را بیدار می‌کند. |
| `claimTtlSeconds` | `integer (120..900)` | `300` | مدت اعتبار اجاره `state/claims/<update_id>.json` پیش از انقضا و تلاش مجدد برای پیام بی‌پاسخ. |

### رسانه و ذخیره‌سازی (`7` کلید)

| کلید | نوع و بازه مجاز | پیش‌فرض | رفتار |
| --- | --- | --- | --- |
| `mediaEnabled` | `boolean` | `true` | دانلود پیوست‌های رسانه‌ای ورودی تلگرام به `state/media/` را فعال می‌کند. |
| `mediaMaxDownloadMb` | `integer (1..20)` | `20` | سقف حجم دانلود هر فایل ورودی (MiB)، هماهنگ با محدودیت `20 MB` در API ربات تلگرام. |
| `mediaRetentionHours` | `integer (1..720)` | `48` | محدودیت سنی (ساعت) برای هرس خودکار یکپارچه در `state/media/` و `state/sent-media/`. |
| `mediaMaxStorageMb` | `integer (50..10240)` | `500` | سقف حجم ترکیبی (MiB) در مجموع دو مخزن رسانه ورودی و خروجی. |
| `mediaMaxEntries` | `integer (10..2000)` | `200` | بیشینه تعداد کل ورودی‌های رسانه نگهداری‌شده در `state/media/` و `state/sent-media/`. |
| `mediaGroupWindowMs` | `integer (200..5000)` | `1200` | پنجره انتظار اولیه (میلی‌ثانیه) برای تجمیع پیش از فراخوانی مجدد `getUpdates` جهت دریافت ادامه آلبوم. |
| `fileButtonEnabled` | `boolean` | `true` | دکمه شیشه‌ای `📎 File` (`bridge:file`) را روی رسانه‌های غنی embedشده و فایل‌های مستقل غیرسندی `--file` قرار می‌دهد. |

## گام‌های بعدی

- [امنیت، نگهداری و عیب‌یابی](/fa/projects/muse-telegram-bridge/security-operations/) — بررسی محافظ قفل‌شدگی از راه دور، سانسور اسرار، تلاش مجدد صف خطا و راهنمای عیب‌یابی.
- [پیام‌های غنی، رسانه و ابزارها](/fa/projects/muse-telegram-bridge/messaging-media/) — مشاهده نحوه استفاده قالب‌بندی، embedها و تجمیع آلبوم از این کلیدهای پیکربندی.
