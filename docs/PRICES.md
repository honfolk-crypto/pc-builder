# Updating prices from a spreadsheet

Store prices live in one file: [`packages/shared/data/prices.csv`](../packages/shared/data/prices.csv).
You can open it in Excel, Google Sheets, Numbers or any text editor. Each row is one part at one store.

| Column | What to write | Example |
| --- | --- | --- |
| `part` | The part's ID (see "Finding a part's ID" below) | `cpu-amd-ryzen-7-9800x3d` |
| `retailer` | The store's name. A store that isn't on the site yet is added automatically | `Scorptec` |
| `price` | Price in Australian dollars | `799.00` |
| `shipping` | Delivery cost in dollars, or leave it empty if you don't know | `9.95` |
| `stock` | `in`, `out`, or leave it empty if you don't know | `in` |
| `checked` | The date you checked the price, as year-month-day | `2026-12-10` |
| `url` | Link to the product on the store's site (optional) | `https://www.scorptec.com.au/...` |
| `note` | Anything worth showing next to the price (optional) | `price match only` |

Keep the first line (the column names) exactly as it is. If you use a spreadsheet app, save or export as **CSV**.

## Seeing your changes

- **Trying the site with `npm run dev:memory`:** stop it (Ctrl + C) and start it again. It reads the file every
  time it starts.
- **Running with a real database:** run `npm run prices`. It saves the prices and keeps a history of every change,
  which the site uses for price history.

## Checking the file for mistakes

```bash
npm run prices -- --check
```

This tells you which line has a problem and what's wrong, for example a misspelled part ID (it suggests the closest
match), a price with letters in it, or the same part and store listed twice. Nothing is saved while there are mistakes.

## Seeing what still needs a price

```bash
npm run prices -- --coverage
```

This shows, for each kind of part, how many have a store price, only a sample price, or no price at all, and how many
have a maker part number (which store feeds need to match a part on their own). It also lists the parts used in the
ready-made builds that have no store price yet: price those first, because every visitor sees them.

```bash
npm run prices -- --todo
```

This prints those ready-made build parts as blank rows, one per store already in the file, ready to paste into
`prices.csv` and fill in.

## Finding a part's ID

```bash
npm run prices -- --parts
```

This prints every part ID next to the product name. IDs are the brand and name in lower case with dashes, so the
AMD Ryzen 7 9800X3D is `cpu-amd-ryzen-7-9800x3d`.

## Good to know

- The site shows the cheapest price that isn't out of stock. Parts with no row here show an estimated price marked
  `~` and "sample".
- Deleting a row from the file does not remove a price that is already in a real database. Set its stock to `out`
  instead.
- When a store gives you a product feed, it can update prices automatically instead. See
  [PRICE_FEEDS.md](PRICE_FEEDS.md).

## Adding a new product

Products are in [`packages/shared/data/parts.json`](../packages/shared/data/parts.json). Copy an existing product of
the same kind, change the name, brand, `slug` (its ID) and `specs`, then restart the site. Optionally add `mpn` (the
maker's part number), `makerUrl` (the maker's product page) and `image` (see [PICTURES.md](PICTURES.md)). The specs are what the
compatibility checker uses, so take them from the maker's spec page:

| Kind | Specs |
| --- | --- |
| Motherboard (`mobo`) | `ff` size (`EATX`, `ATX`, `mATX`, `ITX`), `sk` CPU socket (`AM5`, `AM4`, `LGA1700`, `LGA1851`), `mem` (`DDR4`/`DDR5`), `ram` memory slots |
| CPU (`cpu`) | `sk` socket, `tdp` watts (for Intel, the maximum turbo power) |
| CPU cooler (`cool`) | `h` height in mm for air coolers, or `r` radiator length in mm for liquid coolers, and `tdp` watts it can cool |
| Memory (`ram`) | `gb` total, `k` number of sticks, `mem` type, `c` colour, `rgb` 1 or 0 |
| Graphics card (`gpu`) | `l` length in mm, `tdp` board power in watts, `c` colour |
| Storage (`stor`) | `cap` capacity, `m` 1 for an M.2 drive, 0 otherwise |
| Power supply (`psu`) | `ff` (`ATX`, `SFX`, `SFX-L`), `w` watts, `len` length in mm |

## Prices from Pgrid

Rows with the retailer `Pgrid` come from [Pgrid](https://pgrid.app/au), which records the lowest in-stock price across
Australian stores in the last 24 hours. Pgrid doesn't say which store that price came from, so each row links to
Pgrid's comparison page and its note says how many stores carry the part. A few things to know:

- **Graphics cards:** Pgrid prices each GPU chip (for example "RTX 5070"), not each card model, so every card with that
  chip gets the cheapest card's price, and the note says this exact model may cost more.
- **RAM:** Pgrid groups kits by series, size, speed and CL, not colour, so a white or black kit of the same series
  share one price.
- **Left out on purpose:** CPUs and graphics cards that only one store lists at a price far above normal (marketplace
  sellers), and SSD heatsink versions that Pgrid doesn't tell apart.
- **Price history:** each part page has a price history chart (30 days, 90 days or a year) with the lowest, highest,
  usual and today's price, like Pgrid's. It shows the lowest in-stock price across all stores each day, built from the
  history the site keeps whenever a price changes. The chart starts from the first price the site recorded and grows
  each day with the daily update below.
- **Price history page:** `/price-history` (the "Price history" tab) lists every part Pgrid prices with today's price,
  how it compares with the usual price, and its 90-day range; open a part for a graph of Pgrid's dated lows and highs.
  The numbers live in [`packages/shared/data/pgrid-history.csv`](../packages/shared/data/pgrid-history.csv), one row
  per Pgrid product, filled in from Pgrid's product details (`get_product`): today's price, the 30 and 90-day lows
  with their dates, the 90-day high with its date, the usual price and how many days Pgrid has. The `parts` column
  lists our part IDs that use that Pgrid price, matching the `Pgrid` rows in `prices.csv`. A few rows have an empty
  `parts` column: older GPU chips the site doesn't sell (RTX 40 series, RTX 3050, GTX 1650, older Radeons), kept so
  the page shows how their prices moved. Refresh it when you refresh the `Pgrid` rows, and search Pgrid's GPUs
  released before 2025 to pick up older chips that come back or drop out. Pgrid sometimes records an impossible price (like $6 for a 16TB drive); the page leaves
  out anything under 40% or over 250% of the usual price and says so.
- Prices age fast. Refresh them by asking Pgrid again and replacing the `Pgrid` rows; the `checked` column shows when
  they were last pulled.

## Daily Pgrid update (automatic)

The site updates the Pgrid prices and price history on its own once a day (`apps/api/src/pgrid.ts`):

- **What it does:** for every product in `pgrid-history.csv` it asks Pgrid's public MCP server
  (`https://www.pgrid.app/mcp`, no key or account needed) for today's lowest price, the store count, the 90-day
  summary and the last 90 days of daily prices. It updates each part's `Pgrid` price (and keeps the price change in
  the part's history, so part page charts grow by a day), saves the summary in the `pgrid_snapshots` table, and saves
  the daily prices in `pgrid_daily`, which keeps growing past 90 days. A part no store has today keeps its last price
  marked out of stock.
- **When:** the server checks when it starts and every hour, and refreshes when the last refresh is more than 20
  hours old. The free Render plan sleeps the server when nobody visits, so the `Daily prices` GitHub Action
  (`.github/workflows/daily-prices.yml`) opens `/api/health` at 3 am Sydney time to wake it. It needs no secrets.
  Run it by hand from GitHub > Actions > Daily prices > Run workflow. Set a repository variable `SITE_URL` if the
  site moves from `https://pc-builder-preview.onrender.com`.
- **Turn it off:** set `PGRID_DAILY=false` in Render's environment settings.
- **Needs a kept database:** with `DATABASE_URL=memory` the refresh still runs, but everything is lost on restart.
- The CSV files are still the starting point: a new database, or a product the refresh couldn't reach, shows the
  numbers from `prices.csv` and `pgrid-history.csv`. Adding a new Pgrid product still means adding its rows there.
