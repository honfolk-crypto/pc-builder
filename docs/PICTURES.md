# Part pictures

Each part can have a picture. Parts without one show a simple drawn icon, so the site never looks broken.

## Getting pictures automatically from Open Icecat

[Open Icecat](https://icecat.biz) is a free catalogue of product data and pictures that brands approve for shops and
comparison sites to use. The site can look each part up there and download its picture.

1. **Make a free account** at [icecat.biz/register](https://icecat.biz/register) and choose the free
   **Open Icecat** plan. Your user name is all the site needs.
2. **Give each part its maker part number.** Icecat finds products by brand plus the maker's part number (MPN), or by
   barcode. Add it to the part in [`packages/shared/data/parts.json`](../packages/shared/data/parts.json), next to
   `"brand"`:

   ```json
   "brand": "AMD",
   "mpn": "100-100001084WOF",
   ```

   Store product pages list it as "Manufacturer part number", "MPN", "Model" or "Part #". You can use the barcode
   instead with `"gtin": "0730143316361"`. Part numbers also help match store price feeds to the right part later.
3. **Run the lookup:**

   ```bash
   npm run images -- --user YOUR_ICECAT_NAME
   ```

   It downloads each picture it finds into `apps/web/public/parts/` and adds an `"image"` line to the part in
   `parts.json`. It lists the parts it couldn't find. Restart the site to see the pictures, then commit the new files
   so they're saved.

Useful extras:

- Only some parts: `npm run images -- --user NAME cpu-amd-ryzen-7-9800x3d stor-samsung-990-pro-2tb`
- Fetch again and replace pictures you already have: add `--force`
- Put `ICECAT_USERNAME=YOUR_NAME` in a `.env` file to skip `--user`.

**What Icecat covers:** only brands that sponsor Open Icecat are free. Many big brands take part, but some PC brands
may not, and those parts will be listed as not found. You can add their pictures by hand (below).

**Rules to follow** (from the [Open Icecat licence](https://iceclog.com/open-content-license/)): keep the "Product
pictures from the makers via Open Icecat" credit in the site footer, don't sell the data itself, don't download more than
a million data-sheets a month, and don't use the data to train AI models. This is a summary, not legal advice.

## Adding a picture by hand

Put the file in `apps/web/public/parts/`, named after the part ID (for example
`apps/web/public/parts/gpu-nvidia-geforce-rtx-5070-founders-edition.jpg`), and add this to the part in `parts.json`:

```json
"image": "/parts/gpu-nvidia-geforce-rtx-5070-founders-edition.jpg",
```

Only use pictures you have permission for: your own photos, a brand's press or media kit (check its terms), or the
picture links that come in a store's affiliate product feed. Don't copy pictures from store websites.

## Store and maker links

- **"Buy at …"** shows under a part when its cheapest price has a link. Fill in the `url` column in
  [`prices.csv`](PRICES.md) to add one. Store feeds include links automatically.
- **"Maker's page"** comes from `"makerUrl"` in `parts.json`. Use the maker's product or spec page.
