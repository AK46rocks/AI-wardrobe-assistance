@AGENTS.md

# Wardrobe app: notes for Claude Code

Read README.md first. It explains what the app does, the setup and how outfits are chosen.

## Commands

- `npm run dev`: dev server on http://localhost:3000
- `npm run build`: production build (also runs the type check)
- `npm run lint`: ESLint
- `npx tsc --noEmit`: type check only
- `npx next typegen`: regenerate route types (`PageProps`, `RouteContext`) after adding routes

## Architecture in one minute

- Next.js 16 App Router with `cacheComponents: true`. Data reads in server components must sit inside
  `<Suspense>`, and client hooks like `usePathname()` too, or the build fails with a blocking-route error.
  Next.js 16 renamed `middleware.ts` to `proxy.ts` (see `src/proxy.ts`).
- Next.js 16 has breaking changes from older versions. Check `node_modules/next/dist/docs/` before using an API you are unsure about.
- All database and storage access is server-only, in `src/lib/data.ts`, using the Supabase service role key.
  Never import `src/lib/supabase.ts` or `src/lib/data.ts` from a client component.
- Mutations go through route handlers in `src/app/api/*`, validated with zod. Client components call them
  with `fetch` and then `router.refresh()`.
- Tagging: `src/lib/ai/clip.ts` `analysePhoto()` is the single entry point. Gemini (`gemini.ts`) is optional and
  falls back to local CLIP. The CLIP embedding is always computed locally.
- Outfit logic: `src/lib/outfits/engine.ts`. Pure functions with no I/O, so it can be tested with fake items.
- Shared colour maths: `src/lib/color.ts` (used on the server and in the UI).
- Schema: `supabase/schema.sql`. If you change a table, update this file, `src/lib/types.ts` and `src/lib/data.ts` together.

## Conventions

- TypeScript strict, 2-space indent, single quotes, no semicolons.
- Tailwind for styling, stone palette, rounded-full buttons, lucide-react icons.
- Strip `embedding` from items before sending them to the browser (large and not needed client-side).
- Keep README.md up to date when you change setup steps, env vars, the scoring weights or the rules.
