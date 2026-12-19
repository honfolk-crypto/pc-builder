# Memory looks

The 3D view draws every memory kit in its line's own look instead of a plain slab: two heatspreader plates with the
line's top outline (flat, stepped ends, raised middle, slanted, or the Ripjaws V's row of fins), the finish and any
insert on the side, the board between the plates, and the light bar where the kit has RGB. Heights still come from each
kit's catalogue entry (`ht`, from the maker's spec page).

- Models: `apps/web/src/lib/ramStyles.ts`. Which line each kit belongs to and what each look has:
  `apps/web/src/lib/ramLookList.ts` (matched on brand and name).
- Test: `apps/web/src/lib/ramStyles.test.ts`. It checks that every catalogue kit has a look, that every stick stays
  inside its length, height and 7 mm thickness, and that only RGB kits are lit.

## Light bars

| Kind | Lines | What it shows |
| --- | --- | --- |
| `bar` | Trident Z5 / Z5 Neo, Trident Z Neo, Ripjaws M5, Vengeance RGB (and RGB Pro), FURY Beast RGB, Lancer Blade RGB, ARES RGB | A diffuser across the top, between the plates |
| `leds` | Dominator Platinum (12), Dominator Titanium (11) | A metal top bar with separate LEDs along it |
| `wide` | T-Force Delta RGB | The diffuser on top plus a wide-angle diffuser coming down each side in a V |

## Sources

- Trident Z5 Neo RGB: [KitGuru](https://www.kitguru.net/components/memory/simon-crisp/g-skill-trident-z5-neo-rgb-ddr5-6000mt-s-cl26-32gb-review/2): aluminium spreaders with a brushed insert, an eight-zone diffuser on top.
- Dominator Titanium: [Corsair](https://www.corsair.com/us/en/explorer/diy-builder/memory/everything-to-know-about-dominator-titanium/): aluminium, a removable top bar, 11 RGB LEDs.
- FURY Beast RGB DDR5: [Club386](https://www.club386.com/?p=26227): black anodised aluminium with indents on the sides, a full-width diffused light bar.

The other outlines, inserts and the Dominator Platinum's 12 LEDs come from general knowledge of these kits. They have
not been checked against a written description or maker photo, so they are best guesses: Vengeance and LPX outlines,
Ripjaws S5/V, Flare X5, Renegade's silver and black split, Lancer, ARES, Viper Venom, Delta and Vulcan Z. The plain
Crucial kit is a bare green board with chips, as sold.

## Known limits

- Logos and printed text are left out.
- The light shows as one rainbow-cycling colour, like the other RGB parts in the scene, not as separate zones.
