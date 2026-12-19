# AIO pump looks (popular screen AIOs)

The 3D view draws these AIOs' pump heads in their own look instead of the plain block: the block's shape and
finish, the screen's shape and bezel, and where the lights are. They are built in code
(`apps/web/src/lib/pumpStyles.ts`), not from CAD files. Which catalogue coolers use which look, and the colours each
is sold in, is in `apps/web/src/lib/pumpLookList.ts`. Test: `apps/web/src/lib/pumpStyles.test.ts`.

Source sheet: the project's AIO looks research (`aio-looks.md`, 18 Dec 2026), built from the makers' own spec pages,
line drawings and product renders, plus Tom's Hardware and APH Networks reviews where the maker gives no figure. No
shop photos. Sizes come from the maker's spec; proportions read off renders (bezel widths, strip positions) are close
estimates. The TRYX HOLO's layout was checked against the line drawing in TRYX's own user manual.

| Look | Coolers | What it shows | Best guesses |
| --- | --- | --- | --- |
| `holo` | TRYX HOLO ARGB 360 | Matched to TRYX's product photo: an open display box with no pump showing. Thick side plates with rounded corners and screws, front edge sloping back 30°; a top bar with a brushed panel in a thin dark frame and a spaced TRYX wordmark; a 45° glass in a thin dark frame; a rounded lip along the bottom front; a dark grooved back wall; the picture floating inside behind the opening. Tube fittings come out underneath | Drawn in a fixed pose over the CPU, lifted clear of the memory. On the real cooler the box sits on a hinge (up to 60°) |
| `panorama` | TRYX PANORAMA ARGB 240 / 280 / 360 | Near-cube; 6.67" AMOLED wrapping from the face round a smooth corner onto the side facing the front of the case, framed on its long edges only; thin ARGB line and TRYX name by the mounting ears | Corner radius (0.15 of the width) from renders |
| `panorama-se` | TRYX PANORAMA SE 360, SE V2 360 | Faceted pump box with the TRYX label, and a separate L-folded screen module beside it in the cooler's colour with a brace behind | Pump box about 45 mm wide and module about 80 mm, from renders |
| `stage` | TRYX STAGE ARGB 360 | Two 4.0" square screens standing on a mirror base, meeting at a corner towards the glass like an open book; one picture across both | Whole head size (118 × 90 × 90) estimated from the 4" panels: TRYX doesn't publish it |
| `magfloe` | Thermaltake MAGFloe 360 / 420 Ultra | Square box, 3.95" screen to the edge on three sides with a deeper strip at the bottom, thin copper line along the sides | Pump size estimated (Thermaltake doesn't publish it) |
| `magcurve` | Thermaltake MAGCurve 360 Ultra | Curved AMOLED on the front wrapping back over the top edge, on a dark plinth; picture painted upright, readings stacked | Pump size estimated |
| `th-v3` | Thermaltake TH360 V3 Ultra | Square block, screen behind a thin bezel, rainbow strip along the top front edge | Pump size estimated |
| `lb-ultra` | Thermaltake LB360 Ultra | Low fluted pump under a square screen slab bigger than the block | Pump size estimated |
| `warframe` | Thermalright Frozen Warframe 240 / 360 | Armoured block with cut corners and side grip panels, screen in a gold rounded frame with a gold tab above, THERMALRIGHT on a black band below. White version: black frame and tab, dark slate grips, white band | |
| `warframe-pro` | Thermalright Frozen Warframe Pro 360 | Same block, bigger squarer screen in a cyan (white) or dark inner frame, cyan grips on white | Screen size (2.8" 480 × 480) read off photos: Thermalright doesn't print it |
| `grand-vision` | Thermalright Grand Vision 240 / 360 | Tall square block, black glass (white on the white version) over the whole front, rainbow strip round the edge between glass and body | |
| `hyper-vision` | Thermalright Hyper Vision 360 | Screen slab on top of an open U-frame with perforated sides, lit strip between them | |
| `trofeo` | Thermalright Trofeo Vision 360 | 187 mm wide 6.86" screen panel with a thin bezel and a THERMALRIGHT chin, on a small pump under its middle | |
| `wonder-vision` | Thermalright Wonder Vision 360 | Curved screen wrapping front to side in a black frame | |
| `core-matrix` | Thermalright Core Matrix 240 / 360 Vision | Small block, 2" screen in the top half, gold plate in one corner (silver on white) | |
| `galahad-lcd` | Lian Li Galahad II LCD 280 / 360 / 360 SL-INF | Soft-edged near-cube, brushed silver face on white, inset 2.88" screen, ARGB strips down the left and right front corners | |
| `hs2-lcd-c` | Lian Li HydroShift II LCD-C 360TL / CL | Round cap: screen, black mask, rainbow ring, polished turning dial (silver on white, gunmetal on black) | |
| `hs2-lcd-s` | Lian Li HydroShift II LCD-S 360TL / CL | Square slab screen with a thin rainbow-lit frame on a low skirted block | |
| `hs2-oled` | Lian Li HydroShift II OLED Curved 360TL | Curved OLED wrapping front to side with a lit edge line, on a separate low base | |

## Default screens

Every look starts on its own default screen ("Maker's screen" in the pump screen controls), drawn in code in the
style the maker's renders show (`apps/web/src/lib/screenArt.ts`): TRYX HOLO's floating grey rock with lime
highlights and HUD labels, Panorama's 3D "X" on pale teal across the curved corner, Stage's yellow-green starburst
tunnel across both panels, Thermaltake's temperatures over space or landscape pictures, Thermalright's clocks (hex
pattern, hexagon frame, Earth on the Trofeo, gold cube on the Wonder Vision, FROZEN WARFRAME), and Lian Li's sensor
pages. They are our own drawings, not the makers' pictures. The temperature gauge, text, your own picture and off are
still there to pick. The flat plan shows the same picture.

## Colours

Each look lists the colours its maker sells (black and white; Thermaltake calls white "Snow"; the Frozen Warframe
and Warframe Pro also come in Red/Black, drawn as black with red grip panels). Each colour is its own catalogue item
(for example HOLO ARGB 360 Black and HOLO ARGB 360 White), listed in `COLOUR_ITEMS`
(`packages/shared/src/colourItems.ts`), and the 3D view draws the item's colour. Builds saved with the old colour
choice (`lcd.finish`) open on the matching colour item. Every white (Snow) version listed ships with white tube
sleeves (checked on each maker's own photos, Dec 2026), so they get white tubes too.

## Fit

Heads wider than the pump block are laid out so nothing below 46 mm reaches past 52 mm in front of the socket (where
memory starts) and nothing far behind it comes down onto the I/O cover and VRM heatsinks. `pumpStyles.test.ts` holds
every look to its catalogue size and to that rule, and the 3D overlap test builds the HOLO, Wonder Vision and Trofeo
Vision in every case against the memory and graphics card.

## Known limits

- The pump is always drawn with its screen facing the glass and the wrap towards the front of the case; the real
  coolers can be turned.
- The AIO's own fans are drawn on its radiator in their own look (`AIO_FAN_LOOKS` in `fanLookList.ts`, models in
  `fanStyles.ts`), from the sheet's maker spec and photos: TRYX FOBR (HOLO, PANORAMA SE V2) and ROTA SL (PANORAMA,
  STAGE); Thermaltake SWAFAN EX (MAGFloe, dual lit rings), TOUGHFAN EX (MAGCurve, lit face outline) and the TH360 V3 /
  LB360 one-piece frame (lit milky blades); Thermalright TL-P12 (Frozen Warframe, lit hub ring), TL-H12-X28 (Grand
  Vision, 28 mm, lit blades), Hyper Vision fans (corner arcs), the TL-UB36 / Wonder Vision one-piece frame (corner
  strips) and TL-M12Q (Core Matrix, dashed edge lines); Lian Li Galahad II LCD RGB fans (lit blades), SL-INF and TL;
  Corsair RX120 (TITAN 360 RX RGB). A fan model picked for that position replaces them. PANORAMA SE and HydroShift II
  CL keep plain fans (their fans aren't sheeted). The Core Matrix's 4 mm light bar on the TL-M12Q is left out.
- TRYX HOLO: the display box is drawn straight. Its hinge (three knuckles along the pump's side, from TRYX's manual
  drawing; mostly hidden under the box) is drawn, and the pump controls say it turns up to 60°. Drawing it turned
  would need the swing axis measured, so it isn't offered.
- Not drawn: NZXT Kraken (keeps the plain round pump), Thermaltake ST360 Ultra (sold out), Lian Li Galahad II Trinity
  (no screen).
