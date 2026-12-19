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

   It downloads each picture it finds into `apps/web/public/parts/icecat/` and adds an `"image"` line to the part in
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

## Second source: the makers' own product pages

```bash
npm run images:maker
```

For parts that still have no picture, this opens the part's `makerUrl` page and saves the product picture the page
advertises for link previews (`og:image`, `twitter:image` or its product data) into `apps/web/public/parts/maker/`.
It says who it is, follows each maker's robots.txt, and skips sites that refuse it. Add part IDs to do only some, or
`--force` to fetch maker pictures again (Icecat pictures are never replaced).

**This is a grey area.** These are the makers' own marketing pictures, but unlike Open Icecat they come with no
written licence. That's why they're kept in their own folder and credited ("Picture: <brand>'s product page") on the
part page. The site is private, which keeps the risk low. To drop them all, delete `apps/web/public/parts/maker/` and
remove the `"image": "/parts/maker/..."` lines from `parts.json`.

Both scripts shrink pictures to at most 600 px and save them as WebP when the optional `sharp` package is installed
(`npm install --no-save sharp`). Without it they keep the original file.

## Hand-picked maker photos (GPUs, boards, RAM, drives, PSUs, monitors)

When neither lookup above finds a picture, a person (or Claude) picks the product photo by hand from the maker's own
product page or the maker's own picture server, never from a shop. `tools/pictures/maker-picks.json` lists one
picture per part (`{ "<slug>": { "url": ..., "page": ... } }`). Write `maker-picks.mjs fetch` into
`tools/pictures/request.txt` on a `claude/*` branch and the "Picture tools" workflow downloads them, puts them on white,
shrinks them to 600 px and saves them under `/parts/maker/` (credited as the maker's website, like the others).

- `maker-picks.mjs candidates` opens the pages in `maker-candidates.json` and saves small previews of every product
  picture on them into `tools/pictures/candidates/`, to choose the right one by eye (the right model and colour).
- `maker-picks.mjs check-robots` takes away any pick whose picture the maker's robots.txt asks robots not to fetch.

Each picture is checked by eye before it goes in: same model, same colour (a white item gets the white photo). Some
makers only show the card or board next to its retail box (ASRock, MSI, Gigabyte); those are kept, as they are the
maker's own main picture.

**Still without a picture** (no maker photo we may fetch): G.Skill RAM (robots.txt says no), Sapphire cards (its
picture server's robots.txt says no), ZOTAC cards (the site refuses automated visits), Crucial RAM and SSDs (the site
refuses automated visits), SK hynix P41 (robots.txt says no), Seagate BarraCuda, Super Flower Leadex III white,
Thermaltake Smart BX1, Patriot Viper Venom and Lexar ARES RGB (only photos of another version or colour), and the
Intel Arc B580 Limited Edition (only a launch banner).

## Free-licence photos from Wikimedia Commons (CPUs)

Neither source above had CPU photos, so CPU families without a retail box picture (below) use one free-licence photo from Wikimedia Commons (CC0,
CC BY or CC BY-SA), credited on the part page with its author and licence. `tools/pictures/commons-searches.json` lists
what to look for and `commons-picks.json` which file goes with which parts. Change the first word of
`tools/pictures/commons-request.txt` to `search` or `apply` on a `claude/*` branch and the "Commons pictures" workflow
runs it (`node tools/pictures/commons.mjs search|apply`). Credits are saved in `apps/web/public/parts/commons/credits.json`.

## CPU retail box pictures

To match what shops show, CPUs use the maker's retail box picture, one per family and tier (the box is the same for
every CPU in it):

- **AMD:** Ryzen 9000, 9000 X3D, 7000 X3D and 8000G boxes from AMD's own online store (shop-us-en.amd.com); Ryzen
  5000, 5000 X3D, 7000 and Ryzen 5 7000 X3D boxes from the product pictures on amd.com's processor pages.
- **Intel:** box fronts from Intel's newsroom launch pictures (14th gen line-up for 13th and 14th gen i5, i7, i9;
  12th gen line-up for 12th gen i5, i7; the 12th gen i9 box), and Intel's own product badges from its spec pages for
  Core Ultra 5, 7, 9 and Core i3 (the box front is the same design).

`tools/pictures/box-fetch.json` lists every source. Write `cpu-boxes.mjs fetch` into `tools/pictures/request.txt` on a
`claude/*` branch and the "Picture tools" workflow saves them to `tools/pictures/raw/` to cut out and crop. amd.com
doesn't answer GitHub's servers, so its pictures were downloaded from a Claude session with www.amd.com allowed.

A few CPUs have no official box picture and keep a Wikimedia Commons chip photo (below): Ryzen 3 8300G, Ryzen 5 8400F,
Ryzen 7 8700F and Ryzen 5 5500X3D.

## Part pages

Click a part's picture or name (in the build list or the parts picker) to open its page: the picture and where it came
from, every spec, whether it fits the rest of the build, whether the 3D view has the maker's detailed model, and store
prices. The page's address ends in `?part=<part-id>`, so it can be linked to and the Back button closes it.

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
- **"View product"** (the maker's page) comes from `"makerUrl"` in `parts.json`. Use the maker's product or spec page.
