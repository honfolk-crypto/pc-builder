# Power supply looks

The 3D view draws every power supply as a unit rather than a plain box. Each one has:

- the casing;
- the fan grille underneath;
- the vent, AC socket and switch on the end against the case wall;
- the cable sockets on the end facing into the case, or a cable grommet on non-modular units;
- the maker's label on the glass-facing side.

Lengths still come from each unit's catalogue entry. Height and width are the ATX (86 × 150 mm) and SFX (64 × 125 mm)
standard sizes.

Some lines have their own look (`apps/web/src/lib/psuLookList.ts`, models in `psuStyles.ts`, test `psuStyles.test.ts`):

| Look | Units | What it shows | Source |
| --- | --- | --- | --- |
| `shift` | Corsair RMx SHIFT | Cable sockets on the side facing the glass | [Corsair](https://www.corsair.com/us/cf/explorer/diy-builder/power-supply-units/hx1000i-shift-crystal-everything-you-need-to-know/) ("side-cable connector design of the RMx SHIFT") |
| `shift-crystal` | Corsair HX1000i SHIFT Crystal | Clear panels on the glass side and top, with heatsinks, transformer and capacitors inside; side sockets | Same page: "polycarbonate windows on three sides" |
| `edge` | Lian Li EDGE Gold / Platinum | L-shaped casing, with the sockets on the step facing along the unit | [Tom's Hardware](https://www.tomshardware.com/pc-components/power-supplies/lian-li-edge-gold-eg1000g-atx-3-1-psu-review): L-shaped chassis, 182 mm, horizontal connectors |
| `rog-aura` | ASUS ROG Strix 1000W Gold Aura | Aluminium casing with an ARGB strip on the side | [ASUS](https://rog.asus.com/au/power-supply-units/rog-strix/rog-strix-1000g-aura-gaming-model): built-in ARGB, aluminium chassis |
| `white` | White units (Leadex III White) | White casing and label | Catalogue name |

## Best guesses

- The ROG strip's position and the EDGE step's depth (about 32 mm) are read from what the sources say, not measured.
- The insides of the SHIFT Crystal are typical parts, not that unit's layout.
- Units in the rear chamber of dual-chamber cases, and units standing at the front of small cases, are still drawn as
  plain boxes. They are behind the tray or hidden by the card there.
