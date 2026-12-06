---
title: Rich Messages, Media & Tools
description: Three-bucket outbound Markdown delivery, RTL detection, export buttons, 8 inbound media kinds, atomic album coalescing, and reply CLI embeds for Muse.
---

**Muse Telegram Bridge** buffers each complete Markdown reply from `stdin`, detects text direction automatically, selects the best Telegram delivery strategy across a three-bucket fallback ladder, attaches optional archive-backed export buttons, and handles bidirectional media—including atomic multi-photo albums and inline Rich Markdown embeds.

## 3-Bucket Outbound Delivery Ladder

```mermaid
flowchart TD
  Start["Complete UTF-8 Markdown from stdin"] --> Mode{"richMessagesEnabled?"}
  Mode -- "false (Plain-Only)" --> PlainDirect["Surrogate-safe chunked plain sendMessage"]
  Mode -- "true" --> Bucket{"Measure message length"}

  Bucket -- "Short (<= maxChunkLength, default 4096 UTF-16)" --> S1["sendRichMessage"]
  S1 -- "fallback" --> S2["Plain sendMessage"]
  S2 -- "fallback" --> S3[".md sendDocument"]

  Bucket -- "Medium (> 4096 UTF-16 and <= richMessageMaxChars, 32768 scalars)" --> M1["sendRichMessage"]
  M1 -- "fallback" --> M2[".md sendDocument"]
  M2 -- "fallback" --> M3["Chunked plain sendMessage"]

  Bucket -- "Oversize (> 32768 Unicode scalar values)" --> O1[".md sendDocument"]
  O1 -- "fallback" --> O2["Chunked plain sendMessage"]

  S1 --> Buttons["Archive & attach inline buttons (📄 .md / 📎 File)"]
  M1 --> Buttons
  S2 --> Buttons
  O1 --> Buttons
  PlainDirect --> Buttons
```

### Delivery Thresholds & Units

- **Short (`<= maxChunkLength`, default `4096` UTF-16 code units):** Attempts `sendRichMessage` first, falls back to plain `sendMessage`, and finally sends a `.md` `sendDocument`.
- **Medium (`> 4096` UTF-16 code units and `<= richMessageMaxChars`, default `32768` Unicode scalar values):** Attempts `sendRichMessage`, falls back to `.md` `sendDocument`, and finally falls back to chunked plain `sendMessage`.
- **Oversize (`> 32768` Unicode scalar values):** Sends directly as a `.md` `sendDocument`, falling back to chunked plain `sendMessage` if document delivery fails.
- **Plain-Only Mode (`richMessagesEnabled=false`):** Bypasses `sendRichMessage` and uses surrogate-safe chunked plain `sendMessage` directly.

### Automatic `is_rtl` Detection & Surrogate-Safe Chunking

- **Automatic RTL detection:** Before sending, the formatter strips fenced/inline code blocks, URLs, and HTML tags, then counts strong directional characters. When **`>= 30%`** are strong RTL letters, `is_rtl` is enabled automatically. Built-in `/bridge` replies in `fa` always set `is_rtl` explicitly.
- **Surrogate-safe splitting:** When plain text must be chunked, split boundaries are chosen strictly in preference order: `"\n\n"` → `"\n"` → `" "` → surrogate-safe cut (never splitting a UTF-16 surrogate pair in half).

## Export Buttons & Universal Archives

Two inline callback buttons can be attached automatically to delivered outbound messages (combined into a single row `[📄 .md, 📎 File]` when both apply):

| Button | Callback Data | Trigger Condition | Backing Store & Fallback |
| --- | --- | --- | --- |
| `📄 .md` | `bridge:md` | `mdButtonEnabled=true` and length `>= mdButtonMinChars` (default `300` Unicode chars). | Stored in `state/sent-archive/<message_id>.json` (pruned to `sentArchiveMaxEntries=200`). Falls back to accessible message text or caption when an entry is pruned. |
| `📎 File` | `bridge:file` | `fileButtonEnabled=true` on embedded rich media and standalone non-document `--file` sends. | Re-sends original un-recompressed bytes from `state/sent-media/<message_id>/` as Document albums (`sendMediaGroup` for `2..10` items; `sendDocument` for `1`). |

Users can also trigger the same exports manually on any replied-to message via `/bridge md [filename]` and `/bridge file`.

## Inbound Media & Atomic Album Coalescing

### 8 Supported Inbound Media Kinds

When an inbound message carries multiple candidate media fields, the extractor resolves the kind using strict precedence:

| Precedence | `MediaKind` | Extraction Notes |
| --- | --- | --- |
| 1 | `photo` | Automatically selects the highest-resolution variant from Telegram's photo array. |
| 2 | `animation` | Animated GIFs / MP4 animations (checked ahead of `video` because Telegram populates both fields). |
| 3 | `video` | Standard video attachments. |
| 4 | `video_note` | Circular Telegram video messages. |
| 5 | `voice` | OGG/Opus voice messages (stored raw; no local `whisper` transcription). |
| 6 | `audio` | Music / audio files with metadata. |
| 7 | `sticker` | Preserves `.tgs`, `.webm`, and `.webp` sticker formats. |
| 8 | `document` | Generic document fallback. |

Missing MIME types are inferred from **`22` known file extensions**. Downloaded files are written atomically to `state/media/<update_id>/<NN>-<sanitized>.<ext>` along with a reverse index at `state/media/by-message/<message_id>.json` so later replies can reference surviving media.

### Atomic Album Coalescing (`<= 10` Items)

Telegram sends each item in a media album (`media_group_id`) as a separate update (up to `TELEGRAM_MAX_ALBUM_ITEMS = 10`). Rather than waking Muse prematurely for every single photo:

1. On seeing a `media_group_id`, the daemon waits `mediaGroupWindowMs` (default `1200ms`) and re-polls with `timeout=0` and the **unchanged `initialOffset`**.
2. If additional items arrive, it runs `400ms` follow-up quiet checks up to `maxTotalWaitMs` (default `3000ms`, capped at `4000ms`).
3. `AlbumBatchStager` holds `offset.txt` until the final update in the group is ready, then commits a **single** atomic `state/inbox/<update_id>.json` preserving Photo #1's `message_id`, the first non-empty caption, and the first `reply_to`.

### Single-Hop `reply_to` Context

When the user replies to a previous message, the inbound payload captures single-hop `reply_to` metadata:
- `reply_to.text` capped at `replyToMaxChars` (default `1500` chars) with a `truncated` flag.
- Selected `quote` text when the user quotes a specific snippet.
- Surviving `reply_to.media` descriptors resolved via `state/media/by-message/<message_id>.json`.

## Outbound Media & Reactions (`src/cli/reply.ts`)

Woken Muse workers send replies by piping complete UTF-8 Markdown into `bun run src/cli/reply.ts`:

| Flag | Arguments | Constraints & Behavior |
| --- | --- | --- |
| `--update-id` | `<id>` | Required target inbound update ID (clears `state/inbox/<id>.json` and `state/claims/<id>.json` on full delivery). |
| `--embed` | `<id>=<path>` | Repeatable up to **`50` unique IDs** matching `[A-Za-z0-9_-]{1,64}`. Requires non-empty `stdin` Markdown referencing the IDs via `tg://` URIs or Rich Markdown blocks. |
| `--file` | `<path>` | Repeatable standalone file attachment. Can be combined with `--embed` in the same invocation. |
| `--media-type` | `auto\|photo\|document\|video\|audio\|voice` | Controls how `--file` attachments are sent (default `auto`). |
| `--caption` | `<text>` | Up to **`1024` UTF-16 code units**. Applied to the first `--file` attachment only when `stdin` is empty. |
| `--react` | `<emoji>` | Best-effort reaction applied **after** message delivery and queue cleanup. Validated against all **`73`** official Telegram `ReactionTypeEmoji` emojis. |
| `--react-only` | `<emoji>` | Sends only a validated emoji reaction and leaves `state/inbox/` and `state/claims/` untouched. |

### Rich Markdown Embeds (`--embed`)

Embeds reference declared IDs using `tg://(photo|video|document|audio|animation|voice_note|voice)?id=<id>` as well as Telegram Rich Markdown blocks:

- `<tg-collage>` — Multi-item collage layout.
- `<tg-slideshow>` — Swipeable slideshow carousel.
- `<tg-map lat="51.4769" long="0.0005" zoom="12"/>` — Inline map block (illustrated with Greenwich coordinates).

Automatic promotion and fallback rules keep delivery reliable:
- **Size & MIME promotions:** `photo > 10 MB` auto-promotes to `document`; `.gif` under `tg://video` promotes to `animation`; `.ogg`, `.oga`, and `.opus` under `tg://audio` promote to `voice_note`.
- **Rich `400` fallback:** If Telegram rejects a rich embed with HTTP `400`, `reply.ts` falls back to text plus Document albums (maximum `10` files per group).
- **Standalone `--file` fallback:** `photo > 10 MB` is sent as `document`, and any HTTP `400` cascades directly to `sendDocument`.

```bash
cat <<'EOF' | bun run reply -- --update-id 901234 --embed chart=output/chart.png --react "👍"
Here is the updated latency breakdown:

![Latency Chart](tg://photo?id=chart)

Location preview:
<tg-map lat="51.4769" long="0.0005" zoom="12"/>
EOF
```

## On-Demand VM Media Runbook (`TOOLS.md`)

`TOOLS.md` documents ready-to-use inspection recipes for woken Muse workers when users send video, audio, or PDF documents:

- **`ffprobe`** — Inspect codecs, durations, stream counts, and dimensions before processing.
- **`ffmpeg`** — Extract video keyframes or convert audio/video formats for inspection.
- **`pdftoppm`** — Render PDF pages into raster images when page visuals matter.
- **Scratch convention:** Write all intermediate artifacts under `state/scratch/<update_id>/` and remove the scratch directory once the reply completes.

:::note[No Token Streaming or Local STT]
Because `reply.ts` must evaluate full message length (`4096` / `32768`) and resolve `--embed` references before hitting the Bot API, replies are never streamed token-by-token. Voice notes are delivered to Muse as raw downloaded files without local `whisper` transcription.
:::

## Next Steps

- [Commands & Configuration](/projects/muse-telegram-bridge/commands-config/) — Tune `richMessagesEnabled`, `maxChunkLength`, `mdButtonMinChars`, `mediaGroupWindowMs`, and all other runtime keys.
- [Security & Operations](/projects/muse-telegram-bridge/security-operations/) — See inbound download caps (`20 MB` / `60s`), outbound file guard (`50 MB` & `.env` blocks), duplicate-delivery tradeoffs, and dual-store media pruning.
