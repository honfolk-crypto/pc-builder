# Guide for AI coding assistants

Read this file first, before anything else in the repo. Keep it open as your map.

## What the site is

Pick Me Mate (pickmemate.com), a private PC part builder for Australia. People pick parts, the site checks that they fit together, shows the
build in a to-scale flat plan and a 3D view, and compares prices. Cases not in the catalogue can be added from
photos (Google Gemini reads them). An optional "AI photo" button turns the 3D view into a realistic picture
(Cloudflare Workers AI).

Stack: TypeScript everywhere. React + Vite for the web app, Fastify + PostgreSQL for the API, three.js for 3D,
Vitest for tests. npm workspaces, Node 20 or newer.

## Where things live

| What | Where |
| --- | --- |
| Parts catalogue (all ~860 parts) | `packages/shared/data/parts.json` |
| Sample prices | `packages/shared/data/prices.csv` |
| Field rules per part type | `docs/CATALOGUE.md` (read before adding parts) |
| Part types and spec fields | `packages/shared/src/types.ts` |
| Compatibility checks | `packages/shared/src/compat.ts` (tests: `compat.test.ts`) |
| Power use estimate | `packages/shared/src/power.ts`, `apps/web/src/components/PowerUse.tsx` |
| CPU cooler airflow (flat plan, 3D, sentence) | `apps/web/src/lib/coolerFlow.ts`, `renderSvg.ts`, `scene3d.ts` |
| Fans and radiator mounts | `packages/shared/src/fans.ts`, `radiator.test.ts` |
| Catalogue tests (duplicates, sizes) | `packages/shared/src/catalog.test.ts` |
| Main builder page | `apps/web/src/Builder.tsx`, state in `apps/web/src/store.ts` |
| Flat plan drawing | `apps/web/src/lib/renderSvg.ts`, `components/Preview.tsx` |
| 3D view | `apps/web/src/lib/scene3d.ts` (scene), `components/Viewer3D.tsx`, `lib/fanModel.ts`, `lib/gpuPlace.ts` |
| 3D overlap and fit tests | `apps/web/src/lib/scene3d.test.ts` (no part through another), `fit3d.test.ts` (parts inside the case, radiator in every position; known problems listed in it) |
| AIO tube routing (tubes find their way round parts) | `apps/web/src/lib/tubeRoute.ts`, used by `addTubes` in `scene3d.ts`; test `tubes.test.ts` |
| Popular fans drawn in their own look (Lian Li, TRYX, Formula V, be quiet!: frame, blades, hub, RGB) | `apps/web/src/lib/fanStyles.ts` (models), `fanLookList.ts` (which fans), test `fanStyles.test.ts`; sources and limits in `docs/FAN_LOOKS.md` |
| Power supplies drawn as real units (fan grille, vent and AC socket, cable sockets, label; SHIFT side sockets, Crystal window, EDGE L-shape, ROG lights) | `apps/web/src/lib/psuStyles.ts` (models), `psuLookList.ts` (which line), test `psuStyles.test.ts`; sources in `docs/PSU_LOOKS.md` |
| Maker CAD models (real fan models etc.) | `apps/web/public/models/`, `apps/web/src/lib/cadList.ts` (which parts have one), `cadModels.ts` (loader); converter in `tools/cad/`; sources and licences in `docs/CAD_MODELS.md` |
| AIO pump screens | `apps/web/src/lib/pumpScreen.ts`, `packages/shared/src/pump.ts` |
| Popular screen AIOs drawn in their own pump-head look (TRYX HOLO / Panorama / Stage, Thermaltake, Thermalright, Lian Li: block, curved or flat screen, lights, colour) | `apps/web/src/lib/pumpStyles.ts` (models), `pumpLookList.ts` (which coolers, colours), test `pumpStyles.test.ts`; sources and limits in `docs/AIO_LOOKS.md` |
| Case from photos | `apps/api/src/caseVision.ts`, `apps/api/src/routes/cases.ts`, `apps/web/src/components/AddCaseDialog.tsx`, `packages/shared/src/caseTemplate.ts`; docs in `docs/CASE_UPLOADS.md` |
| AI photo | `apps/api/src/routes/render.ts`; docs in `docs/AI_RENDER.md` |
| Build gallery and shared build pages | `apps/api/src/routes/gallery.ts` (share, likes, cover picture), `buildPrice.ts`, `migrations/0008_build_gallery.sql`; `apps/web/src/Gallery.tsx`, `BuildPage.tsx`, `components/ShareDialog.tsx`; tests in `apps/api/test/gallery.test.ts` |
| Part reviews (star ratings on part pages) | `apps/api/src/routes/reviews.ts`, `migrations/0009_part_reviews.sql`; `apps/web/src/components/PartReviews.tsx`; tests in `apps/api/test/reviews.test.ts` |
| Products pages (browse by category) | `apps/web/src/Products.tsx`, category names and addresses in `apps/web/src/lib/productCats.ts`; "Add to build" goes to the builder as `?add=<slug>`, and `lib/draft.ts` keeps the build on screen while visitors look at other pages |
| Build kept between visits, and the build summary (Build button) | `apps/web/src/lib/draft.ts` (in-tab copy plus a copy in `localStorage` under `pmm-draft`, restored by `Builder.tsx` on `/`), `apps/web/src/Summary.tsx` at `/summary`, parts table shared with the build page in `components/BuildParts.tsx` |
| Sign-up, log-in and usernames | `apps/api/src/routes/auth.ts`, `migrations/0010_usernames.sql`; pages `apps/web/src/Account.tsx` (`/login`, `/register`, `/forgot-password`, `/reset-password`, `/verify-email`), forms in `components/AuthForms.tsx`, pop-up `components/AuthDialog.tsx`; tests in `apps/api/test/api.test.ts` (use `signUp()` from `test/helpers.ts` to register in tests) |
| Account settings (change username, email, password) | page `apps/web/src/Settings.tsx` at `/account`; routes `PATCH /api/auth/account`, `POST /api/auth/change-password`, `POST /api/auth/change-email` in `apps/api/src/routes/auth.ts`; tests in `apps/api/test/account.test.ts` |
| Email verification and password resets | `apps/api/src/mail.ts` (Resend), `verified.ts` (who may post publicly), `migrations/0011_email_verification.sql`; tests in `apps/api/test/email.test.ts`; set-up in `docs/EMAIL.md` |
| Terms of Service, Code of Conduct, Privacy Policy pages | `apps/web/src/Legal.tsx` at `/terms`, `/conduct`, `/privacy`; set `VITE_CONTACT_EMAIL` to show a contact address on them |
| API server and routes | `apps/api/src/app.ts`, `apps/api/src/routes/` |
| Password lock for the private site | `apps/api/src/siteGate.ts` |
| Prices and retailer feeds | `apps/api/src/prices.ts`, `apps/api/src/ingest/`; `docs/PRICES.md` |
| Price history chart on part pages | `packages/shared/src/priceHistory.ts` (daily lowest price), `GET /api/parts/:slug/history?days=` in `apps/api/src/routes/parts.ts`, `apps/web/src/components/PriceHistory.tsx` |
| Price history page (Pgrid's 90-day prices for every Pgrid-priced part) | `apps/web/src/PriceHistoryPage.tsx` at `/price-history`; data in `packages/shared/data/pgrid-history.csv`, read by `packages/shared/src/pgridHistory.ts` (tests: `pgridHistory.test.ts`); `GET /api/price-history` in `apps/api/src/routes/parts.ts` |
| Daily Pgrid update (prices and price history, once a day) | `apps/api/src/pgrid.ts` (started in `server.ts`), `migrations/0012_pgrid_snapshots.sql`, `.github/workflows/daily-prices.yml` (wakes the sleeping free server); tests in `apps/api/test/pgrid.test.ts`; docs in `docs/PRICES.md` |
| Part pictures and part pages | `apps/api/src/images.ts` (Open Icecat), `makerImages.ts` (maker pages), `apps/web/public/parts/`, `components/PartImage.tsx`, `components/PartDetails.tsx`; docs in `docs/PICTURES.md` |
| Hosting | `render.yaml`, `deploy/`, `docs/PREVIEW_HOSTING.md` |
| Claude Code helper agents (3D, screenshots, review, tests) | `.claude/agents/`; when to use each in `docs/CLAUDE_AGENTS.md` |

## Saving context (you have a small window)

- **Never open `parts.json` whole.** It is over 500 KB. Search it for a slug or name (for example
  `case-lian-li-lancool-216`) and read only the lines around the match. Copy the shape of a similar part.
- `scene3d.ts`, `compat.ts` and `admin.ts` are long. Search for the function you need and read that part only.
- Don't read `package-lock.json`, `node_modules/` or `dist/`.

## Run it and test it

```bash
npm install
npm run dev:memory        # API on port 3001, in-memory database, no setup needed
npm run dev:web           # second terminal, then open http://localhost:5173
npm test                  # every test in every workspace
npm run typecheck         # TypeScript errors
```

Run one test file from the repo root, for example:

```bash
npx vitest run packages/shared/src/catalog.test.ts
cd apps/web && npx vitest run src/lib/scene3d.test.ts    # 3D overlap test, takes about 30 s
```

Before saying a change is done, `npm test` and `npm run typecheck` must both pass. Never delete, skip or weaken
a test to make it pass. Fix the code or the data instead.

## Adding or changing parts

1. Read `docs/CATALOGUE.md` for the fields each part type needs.
2. Use real, current products only. Take every size from the maker's own spec page and put that page in
   `makerUrl`. If a number is not published, leave the optional field out. Never guess a size.
3. Search `parts.json` for the name and maker part number first. **No duplicates:** RGB or factory overclock
   versions of the same product are one entry, with the others listed in its `notes` ("Also sold as ...").
   **Colours are separate items**, because they are sold as separate products: each colour gets its own entry
   (name ending in the colour, slug with the colour added), listed in `COLOUR_ITEMS` in
   `packages/shared/src/colourItems.ts`. Only add colours the maker actually sells. The first colour keeps the old
   slug so saved builds and prices still find it.
4. The `slug` is the category plus the name in lowercase with dashes, for example `gpu-...`, and must be unique.
5. Run the catalogue test and the 3D overlap test (commands above), then `npm test`.

## Standing rules

- **The site stays private.** Don't remove or weaken the `SITE_PASSWORD` lock in `siteGate.ts`, the
  search-engine blocking, or `render.yaml`'s private setup. Don't add public links, analytics or sharing.
- **Secrets never go into git.** Keys live only in `.env` (which git ignores) or in Render's settings. That covers
  `GEMINI_API_KEY`, `CF_AI_TOKEN`, `RESEND_API_KEY`, `JWT_SECRET`, `ADMIN_API_KEY`, database passwords and `SITE_PASSWORD`. Never
  write a real key into code, tests, docs or `.env.example`. If you see one in a file, stop and tell the user.
- **Work on a branch and open a pull request.** Never commit straight to `main`. Every merge to `main` redeploys
  the live private site.

  ```bash
  git checkout main && git pull
  git checkout -b fix/short-description
  # make the change, run the tests
  git add -A && git commit -m "Say what changed"
  git push -u origin fix/short-description
  ```

  Then open the pull request on GitHub and describe what changed and how it was tested.
- Keep changes small and focused on what the user asked. Ask the user before big rewrites, new dependencies, or
  anything that changes how the 3D view or compatibility checks work across all parts.
