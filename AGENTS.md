# AGENTS.md

Instructions for AI coding agents updating this project. Agentic updates are authorized (see README).

## What this is

A static page plus a Discord embed image: for each video codec, the minimum Intel platform that can hardware encode or decode it with Quick Sync. The image (`card.png`) is the primary output; people click through to the page for the full table.

- Hosting: Cloudflare Pages project `discord-embed-qsv`, Git integration. See **Branches and deploys** below.

## Branches and deploys

- Repo: `rebrch/discord-embed-qsv`. One embed per repo; other embeds live in their own `discord-embed-*` repos.
- **`dev`**: all work goes here. Pushes deploy a preview to https://dev.discord-embed-qsv.pages.dev.
- **`main`**: the live site, https://qsv.embed.homelab.place (Cloudflare Pages project `discord-embed-qsv`). Direct pushes are blocked: open a pull request from `dev` to `main`. Merging deploys in about a minute.
- Never force-push or delete `main`; the repo rules block both.

## Layout

| Path | Purpose |
|---|---|
| `src/content.mjs` | All content. `platforms` is the source of truth. |
| `src/build.mjs` | Builds `dist/index.html` and `dist/card.png` (satori + resvg, no browser) |
| `docs/wikipedia-table.wiki` | Snapshot of the Wikipedia table the data came from, with its revision id |
| `public/_headers` | Cloudflare Pages headers, copied into `dist/` |
| `wrangler.toml` | Pages config (`pages_build_output_dir = "dist"`) |

## Rules

- **Edit data, not prose.** The encode/decode sentences and headlines are generated from `platforms[].s` by `rule()` in `build.mjs`. Never hard-code a platform name into a sentence.
- Keep `platforms` **oldest first within each `line`** (`core`, `low`, `arc`); `rule()` relies on that order.
- Support values: `'full'` (encode + decode), `'dec'` (decode only), `'hyb'` (Linux hybrid only, treated as unsupported), or leave the codec out.
- `cpuGen` (Core line only) drives the yellow generation superscripts (small, not bold) in the encode/decode table (`genTags()` in `build.mjs`; the tag sits on the platform name: "Meteor Lake ᵁˡᵗʳᵃ ¹⁺ or newer") and in "Which platform is my CPU?". The summary sentences at the top show no generation tags. Keep it on every Core platform. `gpu` is the graphics generation: never show it as if it were the CPU generation.
- "Which platform is my CPU?" groups neighbouring platforms with the same `cpuGen` (`platformGroups()`), and lists `cpus` one form factor per line (label left out when there is only one).
- Text wrapping in the image (`segText()`): lines only break after a space, so commas and superscripts stay with the word before them, and each rule part (`part` id from `joinParts()`) never wraps inside: "Tiger Lake ¹¹ᵗʰ – Alder/Raptor Lake ¹⁴ᵗʰ" stays on one line. The table columns must be wide enough for the longest part. Don't position superscripts with `top` offsets; they overlap when a line wraps.
- When a Core range ends before the newest platform, `rule()` adds a `why` line under it: "Encode support removed after Alder/Raptor Lake", or for a gap "No decode on …". Generated from the data; don't hand-write these.
- Each cell: one line per platform range (`partLines()`), then `Low-power:` and `Arc:` on their own lines. A merged row's low-power difference goes on a second line under the low-power text (`low.more`).
- Neighbouring rows of one codec family (`<name> <n>-bit`) are merged automatically by `mergeRows()` when their Core and Arc requirements match for encode and decode (e.g. "VP9 8/10-bit"); a low-power difference is shown on its own line. Keep codec names in the `<name> <n>-bit` form so this keeps working. The full table on the page always keeps every codec as its own column.
- Colours are fixed in `P` in `build.mjs`: encode = green, decode = blue (`link`), CPU generation = yellow (`gen`), sub-section headers = pink (`section`). Keep the headlines' "encode"/"decode" words in the same colours as the table.
- `PROD_URL` in `build.mjs` is the production URL. Cloudflare **ignores dashboard environment variables** because `wrangler.toml` exists, so change the default there if the domain changes.
- Keep `meta.source.url` pointing at the exact Wikipedia revision (`oldid`) the data matches, and keep the CC BY-SA attribution on the page and image.

## Refreshing from Wikipedia

1. Fetch the current wikitext: `https://en.wikipedia.org/w/index.php?title=Intel_Quick_Sync_Video&action=raw`. Get the revision id from `https://en.wikipedia.org/w/api.php?action=query&prop=revisions&titles=Intel_Quick_Sync_Video&rvprop=ids|timestamp&format=json`.
2. Diff the table section against `docs/wikipedia-table.wiki`. If nothing changed, stop.
3. The table uses heavy `rowspan`. Expand it into a full platform × codec grid with a script rather than reading it by eye, then spot-check a few cells.
4. Map cells: `{{Yes}}` → `'full'`; `{{Partial|Decode}}` → `'dec'`; anything "on Linux only" (hybrid driver) → `'hyb'`; `{{No}}` → omit. Chroma limits and footnotes (4:2:0 only, "Encode 4:2:0 only") go in `notes`, not in `s`.
5. Columns map to ids: MPEG-2 `mpeg2`, AVC 8/10-bit `h264`/`h264_10`, VC-1 `vc1`, JPEG `jpeg`, VP8 `vp8`, HEVC 8/10/12-bit `hevc8`/`hevc10`/`hevc12`, VP9 8/10/12-bit `vp9_8`/`vp9_10`/`vp9_12`, AV1 `av1`, VVC `vvc`. Cantiga and Clarkdale/Arrandale are left out on purpose (pre-Quick Sync).
6. Update `platforms`, the snapshot in `docs/wikipedia-table.wiki` (keep its header comment) and the `oldid` in `meta.source.url`.
7. If a new platform appears, add example CPUs to `cpus` from Intel's own specs. Only list models that have integrated graphics: for Xeons that means E3-12x5/12x6 or E-2xxxG, never series names.

## Build and check

```sh
npm ci
npm run build
```

- Look at `dist/card.png` after every change; the build doesn't check the layout. The image is 1800 px wide and grows in height.
- Satori gotchas: every element with children needs `display: 'flex'`; the padded root needs `boxSizing: 'border-box'`; the bundled Inter font is Latin-only, so emoji and symbols like ⚠ or ✓ won't render (`≈` is mapped to `~`).
- Discord caches previews per URL. The `?v=<hash>` on `og:image` changes when the image changes, but already-posted links keep the old preview.

## Commits

- Author as `rebrch <30938747+rebrch@users.noreply.github.com>`. **Never commit a personal email address**; the repo is public.
- Add a `Co-Authored-By` trailer for the agent.
- Commit and push to `dev`, then open a pull request to `main`. Don't force-push unless the owner asks.
