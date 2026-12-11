# 3D view and AI photos

## 3D view (always on, free)

The builder's preview has a **3D view** tab. It is a live 3D model drawn in the browser with
[three.js](https://threejs.org) from the same catalogue measurements as the flat plan: case size, board size and
position, fan and radiator mounts, graphics card length, cooler height and so on. Drag to turn it, scroll or pinch to
zoom, or use the view buttons (3/4, glass side, front, back, top, other side). Nothing is sent anywhere and it costs
nothing to run.

Sizes that makers don't publish (graphics card height, cooler fin depth, the width of each chamber in dual-chamber
cases) use typical values, so treat the 3D model as a close guide rather than a CAD drawing. The flat plan is still
the one that shows the exact clearances.

## AI photo of the current view (optional, free tier)

The **Make a realistic AI photo of this view** button sends a small (500 px) picture of the current 3D view and a
short description of the chosen parts to an image model, which redraws it as a studio photo from the same angle.
The 3D model is the reference, so the photo keeps the layout; AI can still get small details wrong.

It uses [Cloudflare Workers AI](https://developers.cloudflare.com/workers-ai/) with the FLUX.2 [klein] 4B model.
Cloudflare's free plan includes 10,000 "neurons" a day, which is roughly 100 photos a day at this size. Beyond that
Cloudflare charges, or the button reports that it is busy until the allowance resets (00:00 UTC).

### Switching it on

1. Make a free Cloudflare account at <https://dash.cloudflare.com/sign-up>.
2. Copy your **Account ID** (on the account home page, or Workers & Pages overview).
3. Create an API token: My Profile → API Tokens → Create Token → use the **Workers AI** template.
4. Put both in `.env` (never commit this file):

   ```
   CF_ACCOUNT_ID=your-32-character-account-id
   CF_AI_TOKEN=your-token
   ```

5. Restart the API (`docker compose up -d` or `npm run dev:api`).

Without these the button shows "AI photos are not switched on for this site yet" and everything else works.
The key stays on the server: the browser only talks to `/api/render`, which is limited to 4 requests a minute per
visitor so the free allowance can't be used up by one person.

## AIO pump screens

Coolers with a screen on the pump (NZXT Kraken and Kraken Elite, Lian Li Galahad II LCD and HydroShift II LCD-C/LCD-S,
Thermalright Frozen Warframe) carry the screen's shape, size and pixels in the catalogue (`lcd`). The 3D view and the
flat plan draw it at that size on the pump, showing what the user picked under "Pump screen" (a sample temperature, an
uploaded picture, a short text, or off). The description sent to the image model names the screen, for example
"a 2.72 inch (69 mm) round LCD screen showing a CPU temperature readout", and the prompt then asks the model to keep
the screen as the reference image shows it instead of the usual "no text".
