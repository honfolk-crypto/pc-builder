# Getting real prices in

The site does not scrape retailer websites. Scraping breaks whenever a page changes, is often against a retailer's
terms, and gets you blocked. Use one of these instead, roughly in order of effort:

1. **Affiliate programs and product feeds.** Many Australian retailers publish a product feed (CSV, JSON or XML) to
   affiliates, usually through a network such as Commission Factory or Impact, or directly on request. Apply as a
   publisher, ask for the product feed URL, and note the column names. This is the intended source for Mwave, Scorptec,
   Umart, Centrecom and PCCaseGear.
2. **Amazon Australia:** the Product Advertising API (needs an Associates account). It returns JSON, so you would write a
   small script that calls it and pushes results to `/api/admin/import`.
3. **Manual or scripted import:** push prices yourself with `POST /api/admin/import` (below). Good for the first few
   parts and for a retailer that gives you a spreadsheet.

If a feed is XML, convert it to JSON or CSV in a small script first; the built-in reader handles JSON and CSV.

## 0. Check a feed before turning it on

When a retailer or affiliate network gives you a feed (a URL or a downloaded file), do a dry run first. It needs no
database and changes nothing:

```bash
npm run ingest -- --check https://feeds.example.com/umart.csv
npm run ingest -- --check ~/Downloads/mwave-feed.csv
npm run ingest -- --check feed.json --items data.products          # JSON where the products sit under data.products
npm run ingest -- --check feed.csv --mpn "Manufacturer Code"        # name a column it could not guess
```

It lists the feed's columns, guesses which is the SKU, name, part number, price, stock, link and shipping (it knows
the usual Awin, Commission Factory, Impact and Google Merchant column names), says how many products match our parts,
and prints the `feedConfig` to save in step 1.

## 1. Configure a retailer feed

Retailers are pre-created (disabled). Set a feed URL and tell the importer which columns mean what:

```bash
curl -X PUT http://localhost:3001/api/admin/retailers/umart \
  -H "x-admin-key: $ADMIN_API_KEY" -H "content-type: application/json" \
  -d '{
    "feedUrl": "https://example.com/umart-feed.csv",
    "enabled": true,
    "feedConfig": {
      "format": "csv",
      "delimiter": ",",
      "fields": { "sku": "SKU", "title": "Title", "mpn": "MPN", "price": "Price",
                  "stock": "Availability", "url": "URL", "shipping": "Shipping" },
      "priceUnit": "dollars"
    }
  }'
```

`feedConfig` options:

| Field | Meaning |
| --- | --- |
| `format` | `csv` or `json` |
| `itemsPath` | JSON only: dot path to the product array, e.g. `data.products` (omit if the file is the array) |
| `delimiter` | CSV only, default `,` |
| `fields.sku`, `fields.title`, `fields.price` | required; `mpn`, `stock`, `url`, `shipping` optional. JSON accepts dot paths such as `price.amount` |
| `priceUnit` | `dollars` (default) or `cents` |
| `inStock`, `outOfStock` | lists of lowercase words that mean in/out of stock. Anything else is "unknown", which counts as available |
| `headers` | extra request headers, for example an API key the retailer gave you |

Prices like `$1,299.50` are understood. Rows without a SKU or a usable price are skipped and counted.

## 2. Run it

```bash
curl -X POST http://localhost:3001/api/admin/ingest/umart -H "x-admin-key: $ADMIN_API_KEY"
npm run ingest -- umart        # same thing from the command line
npm run ingest                 # every enabled retailer with a feed
```

The worker does this for all enabled retailers on `INGEST_CRON` (default every 6 hours). Each run is recorded:
`GET /api/admin/ingest-runs`. A failed download leaves existing prices untouched and records the error.

## 3. Matching products to parts

For each feed row the importer tries, in order:

1. a **saved mapping** for that retailer SKU (`retailer_products`),
2. the part's **MPN** against the feed's `mpn` field. Case, spaces, dashes, dots and underscores are ignored, so
   `CP-9020293-AU` and `cp 9020293 au` are the same. A code that differs only by a region ending (`-NA`, `-AU`, `-EU`,
   `-WW` ...) also matches, as long as only one part has that code,
3. a **part number written in the product title**, for feeds without an MPN column (for example
   "Intel Core i5-14600K (BX8071514600K)"). Only one-word codes of 6+ characters with letters and digits are looked
   for, and only when exactly one part matches, so model names such as "B650 AORUS ELITE AX" never catch the
   "B650 AORUS ELITE AX ICE".

A part's `mpn` can list several codes separated by commas: colour versions (`CS-HYTE-Y60-B, CS-HYTE-Y60-WW`), or a
maker code plus the model name stores put in their MPN column. The matching code is in `apps/api/src/ingest/match.ts`.

In `parts.json`, most parts have an MPN. Where the maker's model name is its part number (Gigabyte, ASRock, MSI,
Noctua, Seasonic, monitors), the model name is used. About 60 parts still have none, mostly Thermalright coolers and fans (Thermalright publishes no
part numbers) and Montech, Antec and Corsair cases; the unmatched queue and `PATCH /api/admin/parts/:slug` fill those in as feeds arrive.

Anything else goes to the **unmatched queue** instead of being guessed at:

```bash
curl http://localhost:3001/api/admin/unmatched?retailer=umart -H "x-admin-key: $ADMIN_API_KEY"

# link a retailer SKU to one of your parts; its price is applied now and matched automatically from then on
curl -X POST http://localhost:3001/api/admin/match -H "x-admin-key: $ADMIN_API_KEY" -H "content-type: application/json" \
  -d '{"retailer":"umart","retailerSku":"UM-1234","partSlug":"case-lian-li-lancool-216"}'

# give a part its manufacturer part number so future feeds match it without help
curl -X PATCH http://localhost:3001/api/admin/parts/case-hyte-y60 -H "x-admin-key: $ADMIN_API_KEY" \
  -H "content-type: application/json" -d '{"mpn":"CS-Y60-BW"}'
```

If a retailer lists several variants that map to one part (colours, for example), the best one is kept: in stock first,
then cheapest.

## 4. Pushing prices from your own script

```bash
curl -X POST http://localhost:3001/api/admin/import -H "x-admin-key: $ADMIN_API_KEY" -H "content-type: application/json" \
  -d '{"retailer":"mwave","offers":[
        {"partSlug":"case-lian-li-lancool-216","priceCents":14900,"stock":"in","shippingCents":1095,"url":"https://..."}]}'
```

Unknown part slugs are returned in `unknownParts` instead of being stored.

## What the site shows

- The **lowest price** per part is the cheapest offer that is not out of stock. Shipping is shown but not added in.
- Prices older than 3 days get a "may be out of date" warning.
- Every price change or stock change is kept in `price_history` (`GET /api/parts/<slug>/history`), ready for a price
  chart or "lowest in 90 days" badge.

## Good next steps

- Real GPU, CPU, board, cooler, RAM, SSD and PSU products (instead of the generic seed parts) with MPNs. A feed from a
  retailer is the fastest way to bulk-create these: write a one-off script that reads the feed and calls
  `PUT /api/admin/parts/:slug`.
- Add shipping to the price comparison once you decide on a postcode input.
- Respect each program's rules about how often you may fetch a feed and how prices may be displayed.
