# Fan looks (popular RGB and premium fans)

The 3D view draws these fans in their own look instead of the plain fan: the frame outline, blade count and colour,
the hub cap, and where the lights are. They are built in code (`apps/web/src/lib/fanStyles.ts`), not from CAD files.
Which catalogue fans use which look is in `apps/web/src/lib/fanLookList.ts`. Fans with a maker CAD model
(`docs/CAD_MODELS.md`) use that model instead.

Sources: the maker's own product pages and product renders, and TechPowerUp reviews where the maker gives no figure.
No shop photos. Sizes are from the maker's spec. Proportions read off product renders (hub cap size, corner chamfers)
are close estimates, not measurements.

| Look | Fans | What it shows | Best guesses |
| --- | --- | --- | --- |
| `sl-v2` | Lian Li UNI FAN SL V2 120 (and 3 pack) | Square frame with chamfered corners, lit top and bottom edges (the row's rails) with 45° ends that wrap onto the side, silver side trim, brushed aluminium hub disc, dark unlit blades | Blade count (9) is not published |
| `sl-inf` | Lian Li UNI FAN SL-INF 120, 140, 3 pack, Reverse Blade | 7 milky blades lit as one glowing disc (a colour wheel in rainbow), infinity-mirror tunnel in the hub, lit "< >" side edges with layered mirror lines on the side faces | |
| `tl` | Lian Li UNI FAN TL 120, 140, 3 pack | Big chamfered corners with rubber screw covers, lit joining edges with 45° ends, layered infinity-mirror lines on the side faces, grey hub cap with a frosted centre, 9 dark blades | |
| `tl-lcd` | Lian Li UNI FAN TL LCD 120, 3 pack | As TL, with a big hub holding a round 1.6" screen that stays still while the blades turn | That the screen doesn't spin is worked out, not stated by Lian Li |
| `rota-sl` | TRYX ROTA SL ARGB 120, Reverse | Square frame with big grey triangular corner pads, 9 milky blades lit from the hub, spun aluminium cap in a frosted LED ring | |
| `rota-pro` | TRYX ROTA Pro 120 | Same frame and pads, 9 grey (white fan) or black blades, reflective hub sticker, no lights | |
| `air-fusion` | Formula V Line Air Fusion 1, Reverse | Soft rounded block with no visible screws, thin lit outline on the front, three stacked light lines in a slot on each side face, dark spun-metal hub with a lit ring, 9 blades | Blade count (about 9) read off renders |
| `light-wings` | be quiet! Light Wings 120 PWM high-speed (3 pack) | Bright light ring round the duct at the front, a softer one at the back, 9 blades | |
| `fobr` | TRYX FOBR ARGB 360 | One plain frame holding three fans, one thin light loop round all three on the front (straight along the top and bottom, turning round the end fans, as on TRYX's photos), a long light bar on each long side, scimitar blades in the frame colour, small hub cap with a lit ring | The TRYX "X" logo in the middle of the side bars is left as a gap |
| `air-fusion-3` | Formula V Line Air Fusion 3, Reverse | The Air Fusion block for three fans: rounded-square openings, one lit outline round all three, stacked side lines on the long sides and both ends, spun-metal hubs with lit rings | Blade count (about 9) read off renders |
| `rx120` | Corsair iCUE LINK RX120 RGB (the fans of the iCUE LINK TITAN 360 RX RGB) | Plain square frame, 7 frosted blades lit from 8 hub LEDs, black cap, 9 vanes at the back | The back vanes are drawn straight, not curved |
| `d30` | Phanteks D30-120 D-RGB | 30 mm frame, 7 blades, a lit ring round the duct front and back and a lit band round the side faces | Phanteks' page says the light is in the frame and seen from every side but shows no layout we could read: the band is a best guess |
| `p12-argb` | ARCTIC P12 PWM PST A-RGB 0dB, P14 PWM PST A-RGB (27 mm) | Standard frame (not lit), milky blades lit from 12 hub LEDs, white hub | Blade count isn't published: 5, as on the plain P12 / P14 |

## Colours

Each colour a fan is sold in is its own catalogue item (for example UNI FAN TL 120 Black and UNI FAN TL 120 White),
since the colours are sold as separate products. Each item's `col` in `parts.json` holds its one frame colour, and the
3D view draws the frame and blades in it. The lines and their colours are listed in `COLOUR_ITEMS`
(`packages/shared/src/colourItems.ts`); the looks in `fanLookList.ts` are listed once, by the first colour's slug.
Formula V Line sells every Air Fusion model, the 360 included, in black and white only (no rose gold as of Dec 2026).
Fans without `col` take their colour from their name, as before. Builds saved with the old colour choice open on the
matching colour item.

## Lighting

- **Off**: the light strips show as their frosted diffusers.
- **One colour**: every strip, ring and lit blade disc in the picked colour.
- **Rainbow**: a hue gradient, as addressable LEDs show it, not one flat colour. Strips carry a hue ramp along their
  length, offset fan by fan so a row reads as one long gradient; lit blade discs show a colour wheel round the hub.
  The viewer drifts both slowly (and not at all with reduced motion).

## Known limits

- Thickness: fans are drawn at their real thickness (the catalogue's `t`, or an AIO's `ft`: 28 mm TL, Air Fusion,
  SL V2 120 and Grand Vision fans, 30 mm Phanteks T30 and D30). A fan thicker than its position's outline moves into
  the case so its outer face stays against the wall or 1 mm off the radiator; `fit3d.test.ts` checks they add no fit
  problem that 25 mm fans in the same build don't have. The flat plan still draws every fan 25 mm.
- Width: the extra 2 to 4 mm of slide-in connectors on SL-INF and TL frames is left out, so fans sit in the usual
  120 / 140 mm slots.
- One-piece frames (FOBR 360, Air Fusion 3): the 3D view places case fans one by one, so each of the three fan
  positions draws its share of the frame and the shares meet as one piece. They only show as one piece where a
  position takes exactly three 120 mm fans, all switched on, and either all on a radiator or none; anywhere else the
  3D view draws plain fans, and the fan editor says why. Catalogue fans with `uni` can't be picked for a position
  that doesn't take exactly that many fans, and the compatibility check stops one picked under Case Fans when no
  position in the case does (a 2-fan spot is too short, a 4-fan spot's holes are spaced for single fans).
- Not yet drawn: Lian Li TL Wireless, SL Wireless and P28 (not researched). The RX120 is drawn only as the TITAN's
  fans: the single fan isn't in the catalogue.
