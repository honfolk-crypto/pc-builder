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
| Motherboard (`mobo`) | **`ff`** (`EATX`, `ATX`, `mATX`, `ITX`), **`sk`**, **`mem`** (`DDR4`/`DDR5`), **`ram`** slot count, `chipset`, `m2` slot count, `wifi` (1/0) |
| CPU cooler (`cool`) | `type` `Air` with **`h`** height mm, or `AIO` with **`r`** radiator mm; `tdp` rated watts (only if the maker publishes one; many don't); `sk` list of sockets the maker lists |
| Memory (`ram`) | **`gb`** total, **`k`** sticks, **`mem`**, **`rgb`** (1/0), **`c`** colour hex, `speed` MT/s, `cas` |
| Video card (`gpu`) | **`l`** length mm, **`tdp`** board power watts, **`c`** colour hex, `chip`, `vram` GB, `psu` maker's recommended PSU watts |
| Storage (`stor`) | **`cap`** (e.g. `2TB`), **`m`** (1 = M.2 NVMe, 0 = SATA), `if` (`PCIe 4.0`, `PCIe 5.0`, `SATA`) |
| Power supply (`psu`) | **`ff`** (`ATX`, `SFX`, `SFX-L`), **`w`** watts, **`len`** depth mm, `eff` 80 Plus rating, `mod` (`Full`, `Semi`, `None`) |
| Monitor (`mon`) | **`in`** size inches, **`res`** `[width, height]`, **`hz`** refresh rate, **`panel`** (`IPS`, `VA`, `TN`, `OLED`, `Mini-LED`), `curve` (1/0). Monitors don't affect compatibility. |
| Case (`case`) | See the `CaseSpecs` type in `packages/shared/src/types.ts`; cases need fan and radiator positions measured, so they take the most work. |

### A note on CPU power

`tdp` is the number the cooler and power supply checks use. For AMD it is the rated TDP. For Intel it is the
**Maximum Turbo Power** from Intel's spec page, because Intel CPUs run at that level for long periods under load.
