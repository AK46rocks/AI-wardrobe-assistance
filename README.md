# Wardrobe

A personal wardrobe app. Upload a photo of each piece of clothing, it tags them automatically,
and suggests outfits for an occasion and the weather. Rate suggestions and it learns your taste.

No paid AI API: tagging runs locally with CLIP inside the Next.js server, colours are read from the pixels,
and the outfit logic is plain TypeScript. Optionally, add a free Gemini API key for more accurate tags.

## Stack

- Next.js 16 (App Router, Cache Components), TypeScript, Tailwind CSS 4
- Supabase: Postgres + pgvector for items and embeddings, private Storage bucket for photos
- CLIP (`Xenova/clip-vit-base-patch16`) through `@huggingface/transformers` on onnxruntime-node
- Optional Gemini (`@google/genai`) for tagging, free tier works
- sharp for image processing, zod for validation
- Open-Meteo for the "use my weather" button (free, no key)

## Setup

1. Install dependencies

   ```bash
   npm install
   ```

2. Create a free Supabase project, open **SQL Editor**, paste `supabase/schema.sql` and run it.
   This creates the tables and the private `wardrobe` storage bucket.

3. Copy `.env.example` to `.env.local` and fill in `SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY`
   (Supabase Dashboard > Project Settings > API). The service role key stays on the server only.

   Optional: add `GEMINI_API_KEY` (free from https://aistudio.google.com) for better tags.
   Without it everything is tagged locally with CLIP.

4. Run it

   ```bash
   npm run dev
   ```

   Open http://localhost:3000, go to **Wardrobe** and add photos.
   The first upload downloads the CLIP model (about 150 MB, quantised) and caches it, so it takes a minute.
   After that each photo takes a second or two.

Clean photos: each upload is cut out with a local background-removal model (RMBG-1.4, about 45 MB, downloaded on first use) and placed on a white background, cropped and centred. Set `CLEAN_PHOTOS=false` to keep photos as taken. RMBG-1.4 is licensed for non-commercial use.

Outfit preview: suggested outfits are shown on a simple male or female mannequin (pick one on the Outfits page, it is remembered in your browser). It is a free collage made from your own cleaned photos, no AI image generation. Photos uploaded before the white-background cleanup show their old background, re-upload them for a tidy preview.

Photo tips: one item per photo, laid flat or on a hanger, plain background, good light. iPhone HEIC photos work too (converted to JPEG in the browser before upload).

## Project structure

```
src/
  app/
    page.tsx                  Outfit generator (home)
    wardrobe/page.tsx         Wardrobe grid + upload
    wardrobe/[id]/page.tsx    Edit or delete one item
    api/items/route.ts        POST: upload a photo, tag it, store it
    api/items/[id]/route.ts   PATCH: edit tags, DELETE: remove item and photo
    api/outfits/route.ts      POST: generate outfits for an occasion and temperature
    api/feedback/route.ts     POST: thumbs up or down on an outfit
    api/wear/route.ts         POST: log an outfit as worn today
  components/                 Client UI (upload panel, grid, item editor, outfit cards, nav)
  lib/
    ai/clip.ts                analysePhoto(): CLIP embedding + tags (Gemini first if configured)
    ai/gemini.ts              Optional Gemini tagging with a JSON schema
    ai/catalogue.ts           Garment types with default formality and warmth
    ai/photo-colors.ts        Colour extraction from pixels (k-means in Lab space)
    outfits/engine.ts         Rules, scoring, feedback and variety (pure functions)
    color.ts                  Colour palette and maths shared by server and UI
    data.ts                   All Supabase queries and storage calls (server only)
    supabase.ts               Supabase client with the service role key (server only)
    types.ts                  Shared types, categories, occasions
  proxy.ts                    Optional password protection (APP_PASSWORD)
supabase/schema.sql           Tables, pgvector, storage bucket
CLAUDE.md                     Notes for Claude Code
```

## Environment variables

| Variable | Required | What it is |
| --- | --- | --- |
| `SUPABASE_URL` | Yes | Your Supabase project URL |
| `SUPABASE_SERVICE_ROLE_KEY` | Yes | Server-only key, never prefix with `NEXT_PUBLIC_` |
| `GEMINI_API_KEY` | No | Better tagging with Gemini, free tier works. Without it CLIP tags locally |
| `GEMINI_MODEL` | No | Defaults to `gemini-3.1-flash-lite` |
| `APP_PASSWORD` | No | Password prompt for the whole app. Set it before deploying |

## How outfits are chosen

**1. Tagging on upload** (`src/lib/ai/clip.ts`, `src/lib/ai/gemini.ts`, `src/lib/ai/photo-colors.ts`)

With `GEMINI_API_KEY` set, Gemini (`gemini-3.1-flash-lite` by default) reads the photo and returns
category, type, colours, pattern, formality, warmth and style tags as JSON matching a schema. Its colours are
snapped to the app palette. If Gemini errors or hits its free-tier limit, the upload falls back to CLIP below,
so uploads never fail because of Gemini. On the free tier Google may use the photos to improve its products.

Without a key (or as the fallback):

- CLIP compares the photo with text prompts ("a photo of a blazer", "a photo of chinos", ...) and picks the
  closest garment type. Each type in `src/lib/ai/catalogue.ts` has a default formality (1 lounge to 5 formal)
  and warmth (1 very light to 5 heavy).
- Pattern and two style tags come from the same zero-shot trick.
- Colours: shrink the photo, estimate the background from the border pixels, drop pixels close to it,
  k-means the rest in Lab colour space, snap clusters to a named palette with a "neutral" flag.
- The CLIP image embedding (512 numbers) is always computed locally, with or without Gemini, and stored
  in pgvector for style matching.

Anything wrong can be fixed on the item page. Low confidence uploads are flagged.

**2. Rules** (`src/lib/outfits/engine.ts`)

- One top + one bottom, or a dress, plus shoes.
- Outerwear required below 12°C, optional up to 20°C, skipped above.
- Every piece within 1 formality step of the occasion, and the pieces within 2 steps of each other.
- At most one patterned piece. No shorts below 14°C, no heavy pieces above 22°C.
- Outfits you gave a thumbs down are never suggested again.

**3. Score** for each valid outfit

| Part | Weight | How |
| --- | --- | --- |
| Colour harmony | 0.30 | Neutrals go with anything, one accent colour scores best, two accents scored by hue distance (analogous and complementary good, in between likely clash) |
| Style match | 0.25 | Cosine similarity of CLIP embeddings between pieces, plus shared style tags |
| Formality fit | 0.20 | How close each piece is to the occasion |
| Warmth | 0.15 | Layered warmth of the outfit against the temperature |
| Freshness | 0.10 | Penalty for pieces worn in the last week |
| Your feedback | +0.15 | Pairs of items from outfits you liked get a bonus, disliked pairs a penalty |

**4. Variety**: the top 5 are picked so each differs from the others by at least 2 pieces.

Every suggestion comes with a plain-English reason built from these scores.

## Tweaking

- Weights: `WEIGHTS` in `src/lib/outfits/engine.ts`
- Occasions and their formality: `OCCASIONS` in `src/lib/types.ts`
- Garment types CLIP chooses from: `src/lib/ai/catalogue.ts` (add your own if something keeps getting mislabelled)
- Colour palette and neutrals: `PALETTE` in `src/lib/color.ts`

## Deploying

Set `APP_PASSWORD` before putting it online. The whole app then asks for a password (any username),
because uploads and your wardrobe are otherwise open to anyone with the URL.

CLIP runs on onnxruntime-node, which is large. It works well locally, on a small VPS, Railway or Render.
On Vercel the function bundle may go over the size limit. If that happens, move tagging into a small
Python or Node service and call it from `src/app/api/items/route.ts`.

## Working on it with Claude Code

`CLAUDE.md` gives Claude Code the commands, architecture and conventions. Useful first prompts:

- "Read README.md and CLAUDE.md, then run the app and tell me what you would improve first"
- "Add accessories to outfits in src/lib/outfits/engine.ts, keep the README scoring table in sync"
- "Write Vitest tests for generateOutfits with a fake wardrobe"

## Putting it on GitHub

```bash
cd wardrobe
git init
git add .
git commit -m "Wardrobe app: upload, auto-tagging, outfit suggestions"
gh repo create wardrobe --private --source=. --push   # or create the repo on github.com and git push
```

`.env.local` is gitignored, so your keys are not pushed. `.env.example` is committed as the template.

## Ideas for v2

- Accessories in outfits (belt matching shoes, a watch for smart occasions)
- Outfit calendar from the wear log
- Background removal on upload for cleaner photos and better colour reading
- Train a small compatibility model on your own likes once you have enough feedback
