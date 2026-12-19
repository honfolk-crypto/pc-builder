# The parts catalogue

Every product lives in [`packages/shared/data/parts.json`](../packages/shared/data/parts.json). The site, the
database seed and the compatibility checks all read from it. Prices are kept separately in
[`prices.csv`](../packages/shared/data/prices.csv) (see [PRICES.md](PRICES.md)).

## Rules for adding parts

- **Real, current products only**, with specs taken from the maker's own spec page (or, for CPUs, the maker's
  published spec tables). Put that page in `makerUrl` when you used one.
- **Leave optional fields out rather than guess.** Required fields are the ones the compatibility checks use, so a
  part without them can't be added until they are confirmed.
- Run `npm test`. A test checks every part has the fields below in the right shape, slugs are unique, and every CPU
  socket and memory type has at least one motherboard.

## Fields by category

Required fields are **bold**. Everything else is optional and only used for display.

| Category | Fields |
| --- | --- |
| CPU (`cpu`) | **`sk`** socket (`AM4`, `AM5`, `LGA1700`, `LGA1851`), **`tdp`** watts, `cores`, `threads`, `base` / `boost` GHz, `l3` MB, `igpu` (1 = built-in graphics) |
| Motherboard (`mobo`) | **`ff`** (`EATX`, `ATX`, `mATX`, `ITX`), **`sk`**, **`mem`** (`DDR4`/`DDR5`), **`ram`** slot count, `chipset`, `m2` slot count, `wifi` (1/0); for the 3D view: `look` `{pcb: black/white, hs: black/grey/silver/white}` (board and heatsink colour, read from the maker's product pictures; leave out if not checked) |
| CPU cooler (`cool`) | `type` `Air` with **`h`** height mm, or `AIO` with **`r`** radiator mm (the fan-row size: 240, 280, 360, 420); `rl` the radiator's full length mm from the maker, end tanks included (a 360 is 394 to 402 mm), left out if not published; `t` radiator thickness mm; `tdp` rated watts (only if the maker publishes one; many don't); `sk` list of sockets the maker lists; AIOs with a pump screen: `lcd` `{sh: round/square/rect, in: quoted inches (diameter or diagonal), px: [w, h], curve: 1 for a curved panel wrapping round a corner of the block (in and px for the whole panel), n: 2 for two panels (in and px each)}`; AIO pump block `pump` `{sh: round/square, w, d, h, est: 1 when the maker doesn't publish it and it is read off the maker's photos (say so in notes)}` mm, the whole head where the screen is on a bracket or stand; air coolers' look for the 3D view `air` `{tw: 1, 2 or "down" (towers, or top-down), fans: [sizes mm, middle/front first], col: alu/alu-black/black/white, fc: noctua/black/white/grey/argb, scr: 1 if the top has a display}` |
| Memory (`ram`) | **`gb`** total, **`k`** sticks, **`mem`**, **`rgb`** (1/0), **`c`** colour hex, `speed` MT/s, `cas` |
| Video card (`gpu`) | **`l`** length mm, **`tdp`** board power watts, **`c`** colour hex, `chip`, `vram` GB, `psu` maker's recommended PSU watts; for the 3D view: `fans` fan count, `led` (`rgb` or `white`) only if it has lighting, `fe: 1` for NVIDIA Founders Edition; `c` white (`#e6e7ea`) for white cards |
| Storage (`stor`) | **`cap`** (e.g. `2TB`), **`m`** (1 = M.2 NVMe, 0 = SATA), `if` (`PCIe 4.0`, `PCIe 5.0`, `SATA`) |
| Power supply (`psu`) | **`ff`** (`ATX`, `SFX`, `SFX-L`), **`w`** watts, **`len`** depth mm, `eff` 80 Plus rating, `mod` (`Full`, `Semi`, `None`) |
| Case fans (`fan`) | **`size`** mm, **`n`** fans in the box, `t` thickness mm (if not 25), `rpm` top speed, `cfm` top airflow, `led` (`ARGB`, `RGB`), `conn` connector, `rev: 1` for reverse-blade fans (name says "Reverse"), `col` the item's frame colour (`["White"]`; `Grey` for grey frames such as the Phanteks T30), checked on the maker's page; leave it out when the maker's page doesn't say. Each colour the maker sells is its own item (see Colours below). The pack is checked against the case's fan mounts. |
| Operating system (`os`) | **`fam`** (`Windows`, `Linux`), **`ed`** edition, `media` how it is sold (e.g. `["Download", "USB"]`). Doesn't affect compatibility. |
| Monitor (`mon`) | **`in`** size inches, **`res`** `[width, height]`, **`hz`** refresh rate, **`panel`** (`IPS`, `VA`, `TN`, `OLED`, `Mini-LED`), `curve` (1/0). Monitors don't affect compatibility. |
| Case (`case`) | See the `CaseSpecs` type in `packages/shared/src/types.ts`; cases need fan and radiator positions measured, so they take the most work. Every case also needs **`look`** (`CaseLook`): its one colour (`col`, a single entry: each colour is its own item, see Colours below), what its front, side and top panels are made of, and corner, trim and lighting details, read from the maker's photos. The 3D view draws the case from it. Give a case's picture only to the colour item it shows. Fronts that aren't one plain panel (retro cases with drive bays) list their details in `face` (`FrontPart` in `types.ts`), measured in mm off the maker's straight-on front photo; `sb` is a closed band under the side glass and `rib` ribbed front edges. |

### A note on CPU power

`tdp` is the number the cooler and power supply checks use. For AMD it is the rated TDP. For Intel it is the
**Maximum Turbo Power** from Intel's spec page, because Intel CPUs run at that level for long periods under load.

### A note on video card power

`tdp` on a video card is the board power the card's maker lists (MSI's "power consumption", Sapphire's "typical
board power"). ASUS, ASRock, Gigabyte and XFX don't list it, so their cards use the chip's reference board power from NVIDIA,
AMD or Intel. Cards from makers that list neither board power nor a power supply are left out rather than guessed. `psu` is the
maker's recommended (or minimum) power supply and only feeds a note, not a pass/fail check.

### A note on PSU efficiency

`eff` is the 80 Plus rating. Some makers (Corsair's 2024 RMx, for example) only publish a Cybenetics rating, so
`eff` is left blank for those.

## Colours

Colour versions are sold as separate products, so each colour is its own item: its own entry, name ending in the
colour ("UNI FAN TL 120 White"), and slug with the colour added (`fan-lian-li-uni-fan-tl-120-white`). The first colour
keeps the old slug. List the line in `COLOUR_ITEMS` in `packages/shared/src/colourItems.ts`; the colour items test
checks that every listed colour is in `parts.json` with the same specs. Only add colours the maker sells, give a
colour item its own `mpn` and picture only when they are that colour's, and never copy another colour's price.
Done so far: case fans, screen AIOs, cases, and the colour versions other parts listed in their notes (Noctua
chromax.black and Thermalright Digital White air coolers, white Galahad II Trinity and Aqua Elite AIOs, white memory,
white and ICE graphics cards and boards). The colour shows in the 3D view through the part's own colour fields: `c` on
memory and cards, `air.col` / `air.fc` on air coolers, `fin: "white"` on AIOs, `look` on boards. Noctua's
chromax.black.swap case fans are still one listing with the standard fan (their 3D model is the maker's brown fan).
