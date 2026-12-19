# Graphics card looks

The 3D view draws every graphics card in its line's own look instead of a plain box: the fan side of the shroud with
round openings and the line's trim, fans with or without an outer ring and the maker's hub, fins showing along the top
edge between the shroud's wraps (or a closed edge), the backplate with its blow-through cut-out, the power plugs on the
top edge, and the lights where the card has them. Sizes (length, height, thickness) and fan counts still come from each
card's catalogue entry, from the maker's spec page.

- Models: `apps/web/src/lib/gpuStyles.ts`. Which line each card belongs to, and what each look has:
  `apps/web/src/lib/gpuLookList.ts` (matched on brand and name, so a new card in a known line gets its look).
- Test: `apps/web/src/lib/gpuStyles.test.ts` (every catalogue card has a look, stays inside its size, has lights only
  when the catalogue says it does, and gets the right power plugs for the checked cards).
- Lights follow the catalogue's `led`: a card the catalogue lists without lighting draws none, even where its look has
  places for lights.

## Sources

Maker spec pages give sizes, connectors and slot widths but not the look, so the look is taken from reviews that
describe the card in words (no shop photos):

| Look | Cards | Source | Checked | Best guesses |
| --- | --- | --- | --- | --- |
| `fe` | NVIDIA Founders Edition | [LanOC RTX 5080 FE](https://lanoc.org/review/video-cards/nvidia-rtx-5080-founders-edition?start=2) | Dark grey cast frame, both fans on the front with rings (7 blades), fins behind each fan on the back, white V lights and backlit logo, 12V-2x6 in the middle | Shape of the centre X is drawn as a plain dark panel |
| `asus-tuf` | ASUS TUF Gaming | [LanOC TUF RTX 5070 Ti](https://lanoc.org/review/video-cards/asus-tuf-gaming-rtx-5070-ti-oc?start=2), [TechPowerUp](https://techpowerup.com/review/asus-geforce-rtx-5070-ti-tuf-oc/4.html) | Brushed black aluminium, bare aluminium end strips, thick fan rings, backlit TUF logo at the end of the top edge, 16-pin on the top edge, striped grey backplate with blow-through | Blade count |
| `asus-prime` | ASUS Prime | [LanOC Prime RTX 5070 Ti](https://lanoc.org/review/video-cards/asus-prime-rtx-5070-ti?start=2) | Flat plastic, white accent lines, 11 blades joined by a ring, no lights, recessed 16-pin, blow-through | |
| `asus-dual` | ASUS Dual | Prime review above (same style) | | Trim colour and ring |
| `rog-astral` | ROG Astral | [OC3D Astral RTX 5080](https://overclock3d.net/reviews/gpu_displays/asus-rog-rtx-5080-astral-review/2/) | Three front fans with chrome rings, a fourth fan on the back over the cut-out, soft light bar on the top edge | Shroud facets left flat |
| `msi-gaming` | MSI Gaming Trio / Gaming | [HWCooling Gaming Trio RTX 5070 Ti](https://www.hwcooling.net/en/msi-geforce-rtx-5070-ti-gaming-trio-oc-plus-review-for-picky-users/2/) | Metallic grey base, black accents, lit side sections and logo, 16-pin on the edge, cut-out | Light lengths |
| `msi-ventus` | MSI Ventus, Shadow | [TechPowerUp Ventus 3X](https://techpowerup.com/review/msi-geforce-rtx-5070-ti-ventus-3x/4.html) | Plastic, black with greys, no lights, cut-out | Shadow drawn as Ventus |
| `msi-suprim` | MSI Suprim | [TechPowerUp Suprim SOC](https://techpowerup.com/review/msi-geforce-rtx-5090-suprim/4.html) | Silver metal, grey highlights, RGB near the fans, lit logos, cut-out | |
| `msi-vanguard` | MSI Vanguard | [LanOC Vanguard RTX 5080](https://lanoc.org/review/video-cards/msi-rtx-5080-vanguard-soc-launch-edition?start=2) | Black with dark aluminium panels, full-length recessed lights, lit logo over the third fan, brushed silver backplate | Carbon pattern left out |
| `sapphire-pulse` | Sapphire Pulse | [LanOC Pulse RX 9070 XT](https://lanoc.org/review/video-cards/sapphire-rx-9070-xt-pulse?start=2) | Black with red lines, 7-blade fans with a ring, red hub ring, grey raised middle of the top edge, no lights, 8-pin plugs on the edge, big cut-out | Pulse RX 7000 cards drawn the same |
| `sapphire-pure` | Sapphire Pure | Pulse review, [HWCooling Pure](https://www.hwcooling.net/en/?p=226726) | White Pulse cooler, white backplate | Trim colour |
| `sapphire-nitro` | Sapphire Nitro+ (and Vapor-X) | [TechPowerUp Nitro+ RX 9070 XT](https://techpowerup.com/review/sapphire-radeon-rx-9070-xt-nitro/4.html) | Grey, RGB along the top edge, magnetic backplate cover hiding the power plug | Nitro+ RX 7000 cards drawn the same |
| `gb-windforce` | Gigabyte WINDFORCE, Low Profile | [The FPS Review EAGLE](https://www.thefpsreview.com/2025/07/10/gigabyte-geforce-rtx-5070-eagle-oc-ice-sff-12g-video-card-review/) | Cut-out ("screen cooling") | Trim; no lights |
| `gb-eagle` | Gigabyte EAGLE | same | Raised textured areas, LED strip on the top edge, 16-pin | |
| `gb-gaming` | Gigabyte GAMING (OC) | [HWCooling GAMING OC RX 9070 XT](https://www.hwcooling.net/en/radeon-rx-9070-xt-gaming-oc-gigabytes-affordable-choice/2/) | Black with grey, ARGB strip under a sliding logo near the edge's end, three 8-pin set in | |
| `aorus` | AORUS Master, Elite | none found in words | | Lit fan rings and edge light; the Master's side screen isn't drawn |
| `zotac-solid` | ZOTAC SOLID | [ThinkComputers SOLID OC](https://thinkcomputers.org/zotac-gaming-geforce-rtx-5070-solid-oc-graphics-card-review/2/) | Gunmetal with slits, BladeLink ringed fans, gold centres and accents, lit logo the only light, 12VHPWR mid-card, cut-out | |
| `zotac-twin` | ZOTAC Twin Edge, AMP | none found in words | | Plain dark with ringed fans |
| `pny`, `pny-argb` | PNY | none found in words | | Grey bars; ARGB bars on the EPIC-X |
| `xfx-swift` | XFX Swift | [TechPowerUp Swift RX 9060 XT](https://www.techpowerup.com/review/xfx-radeon-rx-9060-xt-swift-oc-16-gb/4.html) | Mostly black soft plastic, lit XFX logo at the end of the top edge, big cut-out | |
| `xfx-quicksilver`, `xfx-mercury` | XFX | none found in words | | Silver front; light bars on the Mercury |
| `asrock-steel-legend` | ASRock Steel Legend | [LanOC Steel Legend RX 9070 XT](https://lanoc.org/review/video-cards/asrock-rx-9070-xt-steel-legend?start=2) | Grey and white split at an angle, see-through ringed fans lit from the hub, backlit logo between the first two fans, white backplate with cut-outs, two 8-pin set in | |
| `asrock-challenger`, `asrock-taichi` | ASRock | none found in words | | Challenger plain; Taichi metal trim and an edge light |
| `intel-le` | Intel Arc Limited Edition | [KitGuru B580 LE](https://kitguru.net/components/graphic-cards/dominic-moass/intel-arc-b580-limited-edition-review/2) | All matte black, white-lit Arc logo, cut-out, one 8-pin | |

## Power plugs

Cards checked in a review use what the review says. The rest follow the usual rule: GeForce cards of 240 W or more a
16-pin, under that one 8-pin; Arc one 8-pin; Radeon up to 160 W one 8-pin, under 320 W two, more three. Nitro+ and
Taichi Radeon cards use a 16-pin (hidden under the cover on the Nitro+).

## Known limits

- Maker logos and printed text are left out.
- Shroud shapes are flat plates; facets, slits and carbon patterns are not modelled.
- Display outputs on the bracket aren't drawn.
- White cards (White Edition, Pure, Steel Legend) take their colours from the catalogue colour.
