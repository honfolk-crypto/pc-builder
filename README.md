# Pick Me Mate

_Your PC building mate._ A PCPartPicker-style website for Australia: pick parts, see whether they fit together, see a to-scale
side view of the case with editable fans and radiators, and compare retailer prices.

- **Web:** React + Vite (`apps/web`)
- **API:** Fastify + PostgreSQL (`apps/api`), TypeScript run with `tsx`
- **Shared:** compatibility rules and fan logic used by both sides (`packages/shared`)
- **Worker:** refreshes prices from retailer feeds on a schedule (`apps/api/src/worker.ts`)

## Brand (work in progress)

- **Name:** Pick Me Mate (domain: pickmemate.com). The site helps people picture their dream PC; it doesn't sell
  anything. Headline: "See your dream PC before you buy a thing."
- **Logo:** an orange speech bubble with an ink outline and tick, like a mate saying "yep, that fits"
  (`apps/web/public/favicon.svg`, also drawn in the header in `apps/web/src/Builder.tsx`). The wordmark is
  "pick me mate" in lower case, set in Bricolage Grotesque.
- **Looks:** light mode is *Workshop by day* (kraft paper `#F3EAD8`, ink `#1D1B16`, burnt orange `#B93C0B`);
  dark mode is *Garage at night* (near-black `#0F0E13`, cream `#F3EAD8`, orange `#FF7A2E`). Hi-vis orange `#FF6B1A`
  and the RGB gradient (cyan `#22E1FF`, pink `#FF3DF0`, gold `#FFC72C`) are only for the logo, headline and the
  big "Start imagining" button. Tokens live at the top of `apps/web/src/styles.css`.
- **Fonts:** Bricolage Grotesque for headings, Inter for everything else (both bundled with `@fontsource`).
- **Still to polish:** the brand isn't final. Ideas still open: a mascot, a picture or live 3D build in the hero
  instead of the empty preview, the RGB glow around the 3D stage, a proper social share image, and a check of the
  .com.au domain and trade marks.

## Try it in two minutes (no Docker, no database)

```bash
npm install
npm run dev:memory      # API on :3001 with an in-memory database (data is lost on restart)
npm run dev:web         # in a second terminal: http://localhost:5173
```

In GitHub Codespaces (or any time the site is opened from another machine), start the web app with
`npm run dev:web -- --host` so the forwarded port can reach it.

## Develop with a real Postgres

```bash
cp .env.example .env    # then edit the secrets
docker compose up -d db
npm run dev:api         # applies migrations and seeds the catalogue on first start
npm run dev:worker      # optional: scheduled price ingestion
npm run dev:web
```

`DATABASE_URL` in `.env` must point at the database (the example matches the compose `db` service on localhost:5432,
which you would need to publish with a `ports:` entry in a local override).

## Private preview on Render (free)

`render.yaml` deploys the whole site as one free Render web service, locked with `SITE_PASSWORD`, hidden from
search engines and redeployed on every merge to `main`. See [docs/PREVIEW_HOSTING.md](docs/PREVIEW_HOSTING.md).

## Deploy on a VPS

```bash
cp .env.example .env    # set POSTGRES_PASSWORD, JWT_SECRET (32+ chars), ADMIN_API_KEY
docker compose up -d --build
```

The site is served on `WEB_PORT` (default 8080). Put a TLS terminator in front (Caddy, nginx or Cloudflare) and then set
`COOKIE_SECURE=true` in `.env` so login cookies are marked Secure. Only the `web` container is exposed; the API and
database are reachable only inside the compose network. Back up the `pgdata` volume.

> The Docker images were written but **not built in the environment this project was generated in** (no Docker daemon
> was available). Run `docker compose build` once and fix anything environment-specific. The install step and the API
> against real Postgres 16 were tested outside Docker.

## Scripts

| Command | What it does |
| --- | --- |
| `npm run dev:memory` | API on an in-memory database, for trying things out |
| `npm run dev:api` / `dev:worker` / `dev:web` | Run each part with reload |
| `npm run migrate` / `seed` | Apply SQL migrations / load the starter catalogue (only fills an empty database) |
| `npm run ingest -- <retailer-slug>` | Run a price feed once from the command line |
| `npm run images -- --user <name>` | Download part pictures from Open Icecat (free account). See [docs/PICTURES.md](docs/PICTURES.md) |
| `npm run prices` | Save the prices in `packages/shared/data/prices.csv` to the database (`-- --check` only checks the file, `-- --parts` lists part IDs). See [docs/PRICES.md](docs/PRICES.md) |
| `npm test` | Shared and API tests (API tests use in-memory Postgres) |
| `npm run typecheck` / `build` | Type-check every package / build the web app |

## How it fits together

```
browser ── nginx (web) ──/api──► Fastify API ──► PostgreSQL
                                     ▲
                       worker (cron) ┘── retailer feeds (JSON/CSV) ─► offers + price_history
```

- **Parts** (`parts`): one row per product with category-specific `specs` JSON. Cases carry their fan and radiator
  positions in millimetres (`zones`), which both the checker and the SVG preview use.
- **Prices** (`offers`, `price_history`): typed into [`prices.csv`](packages/shared/data/prices.csv) (see
  [docs/PRICES.md](docs/PRICES.md)) or loaded from retailer feeds; one current offer per part and retailer, plus a history row whenever the price
  or stock changes. The "best" price is the cheapest offer that is not out of stock. Money is stored in cents.
- **Compatibility** (`packages/shared/src/compat.ts`): board size, GPU length (including radiator-dependent limits),
  cooler height, radiator mounts, PSU size and length, CPU socket, memory type and slots, cooler and PSU wattage.
- **Cases added from photos:** a logged-in user uploads photos of a case that isn't listed; Gemini (free tier) identifies
  it, gives its specs and fills a form the user checks. It stays "not checked" until an admin approves it. See
  [docs/CASE_UPLOADS.md](docs/CASE_UPLOADS.md).
- **Accounts and builds:** anyone can save a build and share `/b/<code>`; logging in lists builds under your account and
  lets you edit and delete them. Sessions are a signed httpOnly cookie; passwords use scrypt.
- **Admin API** (`/api/admin/*`, `x-admin-key` header): configure retailers, run or import prices, fix unmatched products,
  add parts. See [docs/PRICE_FEEDS.md](docs/PRICE_FEEDS.md).

## Adding parts

```bash
curl -X PUT http://localhost:3001/api/admin/parts/gpu-acme-12gb \
  -H "x-admin-key: $ADMIN_API_KEY" -H "content-type: application/json" \
  -d '{"category":"gpu","name":"Acme 12 GB","brand":"Acme","mpn":"ACME-12","samplePriceCents":79900,
       "specs":{"l":305,"tdp":220,"c":"#223"}}'
```

Spec fields by category: `mobo {ff, sk, mem, ram}`, `cpu {tdp, sk}`, `cool {h | r, tdp}` (type `Air` or `AIO`),
`ram {gb, k, c, rgb, mem}`, `gpu {l, tdp, c}`, `stor {cap, m}`, `psu {ff, w, len}`. Cases are larger; copy a seeded
one from `GET /api/parts/<slug>` as a template. Specs are validated and rejected if they would break the checker.

## What is real and what is placeholder

- **Case data** (8 cases) came from manufacturer pages and reviews. Fan and radiator positions drawn inside each case are
  schematic approximations. Check specs against the maker before relying on them.
- **Other parts** (59) are real products. Sockets, memory types, sizes and lengths come from the makers' published
  specs; graphics card lengths are for the exact model named, since other versions of the same chip differ. Cooler
  wattage ratings are rough guides (makers rate them differently). 43 of the 67 parts have MPNs (maker part numbers), checked against maker or store listings.
- **Pictures:** none yet. Parts show a drawn icon until a picture is added; see [docs/PICTURES.md](docs/PICTURES.md).
- **Prices:** only the Lian Li Lancool 216 has real retailer prices (checked 8 Dec 2026). Every other part uses an
  estimated sample price, shown with a `~` and the word "sample", until a row is added to `prices.csv` or a feed.
- **Retailers** are created disabled with no feed. Nothing is scraped; see the price feeds guide.

## Security notes

- Use long random values for `JWT_SECRET` (the app requires 32+ characters), `ADMIN_API_KEY` and `POSTGRES_PASSWORD`.
- Keep `/api/admin/*` private if you can (for example restrict it in your reverse proxy to your own IP).
- Login and registration are rate limited per IP. Behind a proxy, make sure it sets `X-Forwarded-For`
  (the bundled nginx config does).
- The sample secrets in `.env.example` and the dev keys in `dev-memory.ts` are for local use only.

## 3D view and AI photos

The preview shows the build as a 3D model you can turn to any angle. An optional button turns the current view into a realistic AI photo using Cloudflare's free tier. See [docs/AI_RENDER.md](docs/AI_RENDER.md).
