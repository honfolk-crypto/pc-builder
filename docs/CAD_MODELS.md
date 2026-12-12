# Maker CAD models in the 3D view

The 3D view draws every part from simple shapes (`apps/web/src/lib/scene3d.ts`). Where a maker publishes a free CAD
model of a part, and its terms allow showing it, we convert it to a small `.glb` file and the 3D view uses it in place
of the drawn shape. Parts without a model, and any model that fails to load, keep the drawn shape.

We never use models taken from other builder sites (BuildCores' FAQ forbids reuse) or paid model stores.

## How it works

- Models live in `apps/web/public/models/` and are served as static files. Each is fetched only when a build uses
  that part, so they don't slow down the first page load.
- `apps/web/src/lib/cadModels.ts` maps catalogue slugs to files. `Viewer3D.tsx` loads the model in the background and
  rebuilds the scene when it arrives; `scene3d.ts` uses it only if it is already loaded, so tests and the first frame
  are unchanged.
- Case fans: each fan position (front, top, rear, bottom, side brackets) has a "Fan model shown in 3D" choice in the
  fan editor. Left on "Same as Case Fans", it shows the fans picked under Case Fans, or the same line's fan in the
  other size where the position is 120 mm and the pick is 140 mm (or the other way round), using the pairs in
  `cadList.ts`. A fan with no partner (NF-A12x15, NF-F12, NF-S12A, NF-A15) keeps the drawn fan in other-size positions. "Use in every position" copies the choice everywhere, using the same line's 120 or 140 mm fan where the size
  differs (pairs are in `cadList.ts`). The choice is saved with the build (`model` on each fan zone).
- The parts picker and the build's parts list tag every part the 3D view draws as "3D model" or "No model", and the
  picker can filter on it, so it is easy to see what still needs a model. The list of parts with models is
  `apps/web/src/lib/cadList.ts` (kept free of three.js so the picker stays light).

## Models in use

| Maker | Models | Catalogue parts | Source | Terms |
| --- | --- | --- | --- | --- |
| Noctua | 14 fan models: NF-A12x25, NF-A12x25 G2, NF-A12x15, NF-A14, NF-A14 iPPC, NF-A14x25 G2, NF-A15, NF-F12, NF-F12 iPPC, NF-P12 redux, NF-P14s redux, NF-S12A (plus chromax.black versions of the G2s) | 18 fans | Each fan's Downloads tab on noctua.at, "STEP" (zip from cdn.noctua.at) | [noctua.at/en/3d-cad-models](https://www.noctua.at/en/3d-cad-models): free for "renderings, animations, and other visual outputs" and visualisation; not for 3D printing, performance simulations, or making or selling the product. Showing them in our private 3D view is visualisation. |

Noctua's terms also say the impeller shapes are slightly changed from the real fans, so they look right but are not
exact.

## Checked, not used yet

| Maker | What exists | Why not used |
| --- | --- | --- |
| Noctua coolers (NH-D15, NH-U12A and others) | No CAD on their download pages (checked all 18 in our catalogue) | Nothing published |
| Cooler Master | Full STEP models of the Qube 500, Qube 540 and MasterFrame 600 cases on its Printables account | None of these cases is in our catalogue, the licence did not show on the pages, and Printables blocks automated downloads. To use one: add the case to the catalogue, check the licence on the model page, and download it by hand. |
| Fractal Design, Lian Li, NZXT, Corsair, Phanteks, HYTE, Montech, DeepCool, Antec, be quiet!, Thermaltake | No official case CAD found | Ask the brand (below) |
| Thermalright, Arctic, be quiet!, DeepCool, Lian Li, NZXT coolers and fans | No official CAD found | Ask the brand |
| GPU makers (ASUS, MSI, Gigabyte, Sapphire, PNY, ZOTAC, XFX, ASRock, NVIDIA Founders Edition) | No public CAD; models on 3D stores and GrabCAD are made by users | User uploads have no clear right to redistribute, so they are skipped |

## Brands to ask

The most useful, by how many of our parts they cover: Lian Li (17 cases, 12 coolers), Fractal Design (15 cases),
Thermalright (21 coolers), ASUS (21 GPUs), Sapphire (22 GPUs), MSI (18 GPUs), Gigabyte (15 GPUs), DeepCool (13 coolers),
be quiet! (10 coolers). Ask for an outer-shape STEP model per product and written permission to show it in a private,
non-commercial web 3D viewer (the file is sent to the browser, so say that it is downloadable in simplified form).

## Adding a model

1. Check the maker's terms allow visual use. Record the source and terms in the table above.
2. Convert it (fans):

   ```bash
   cd tools/cad && npm install        # separate from the site, not a workspace
   node fan2glb.mjs path/to/Model.stp ../../apps/web/public/models/fans/maker-model.glb
   ```

   The script finds the fan's axis, turns it to the 3D view's frame (axis z, air towards +z, centred), keeps about
   20% of the triangles, and compresses it with meshopt (no extra decoder download beyond three.js's own). Aim for
   under 150 KB per file.
3. Add the slug, file, size and name to `CAD_MODELS` in `apps/web/src/lib/cadList.ts` (and its 120/140 mm partner to
   `PAIRS` if there is one).
