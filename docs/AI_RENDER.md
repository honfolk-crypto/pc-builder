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

### Photo looks

Above the button, **White studio** (the default) and **Dark studio** stage the build as a product shot, the way PC
makers photograph a case: the browser draws a separate reference picture from the front corner nearest the glass,
camera a little above the middle of the case with a long lens, the case filling about 85% of a portrait frame, on a
pale or dark backdrop. RGB fans and strips glow harder in that picture (fan blades take the fan's colour, and rainbow
memory and card strips take the build's colour when every lit fan has the same one), so the model reads the RGB as the
main light inside the case. The prompt names the glow colours and the case colour outright, because the model
otherwise drifts towards pink and purple glow and pale insides. **This angle** keeps the angle the 3D view is turned to
and the dark backdrop, as before.

To compare prompts without the website, save reference pictures (JPEG plus a JSON file with `description`, `aspect`
and `look`) in a folder and run `npx tsx apps/api/src/aiPhotoLab.ts <folder> [fast|best] [seed]` with
`CF_ACCOUNT_ID` and `CF_AI_TOKEN` set. It writes each photo beside its reference and uses the day's free allowance.

The **Make a realistic AI photo of this view** button sends a small (under 512 px) picture of the current 3D view and
a description of the chosen parts to an image model, which redraws it as a studio photo from the same angle. The 3D
model is the reference, so the photo keeps the layout; AI can still get small details wrong. Guides such as the
airflow arrows are hidden in the picture that is sent.

The description names the case (maker, model, colour, panels, size class and outside size in mm), the board, cooler
(and its pump screen), memory, graphics card and how it is mounted, and every fan row with its frame colour and its
lighting (unlit, rainbow, or the RGB colour picked, in words such as "blue"). The prompt asks for real materials,
softbox lighting and a dark studio backdrop, keeps RGB glow only when the build has RGB, and asks for no text.

It uses [Cloudflare Workers AI](https://developers.cloudflare.com/workers-ai/) with two FLUX.2 [klein] models:

| Choice on the page | Model | Cost per photo | Free photos a day |
| --- | --- | --- | --- |
| Standard detail (default) | `@cf/black-forest-labs/flux-2-klein-4b` | about 110 neurons | about 85 |
| Best detail | `@cf/black-forest-labs/flux-2-klein-9b` | about 1,400 neurons | about 6 |

Cloudflare's free plan includes 10,000 neurons a day, reset at 00:00 UTC (11 am in Sydney during daylight saving).
The server counts what it has used today and stops at `AI_DAILY_NEURONS` (9,500 by default) so the free allowance
is never exceeded. When best detail no longer fits, the photo is made at standard detail and the page says so. When
nothing fits, the page says when photos come back. Each choice shows how many photos are left today. If Cloudflare
itself says the day's allowance is used up, the server stops asking until the next day. The same view asked for twice
is answered from memory without using the allowance again, and **Make another version** asks for a different take.

`GET /api/render/status` tells the page whether AI photos are switched on, what is wrong with the settings if not, and
how many photos are left today.

### Switching it on

1. Make a free Cloudflare account at <https://dash.cloudflare.com/sign-up>.
2. Copy your **Account ID** (Workers & Pages overview, on the right; or search the dashboard for "Account ID").
3. Create an API token: My Profile → API Tokens → Create Token → use the **Workers AI** template.
4. Add both where the site runs (never commit them):
   - **Render:** the `pc-builder-preview` service → Environment → add `CF_ACCOUNT_ID` and `CF_AI_TOKEN` → Save,
     rebuild and deploy.
   - **Docker or local:** put them in `.env` and restart the API (`docker compose up -d` or `npm run dev:api`):

     ```
     CF_ACCOUNT_ID=your-32-character-account-id
     CF_AI_TOKEN=your-token
     ```

Spaces, line breaks, quotes or a leading `Bearer ` pasted with either value are removed. A value that still looks
wrong never stops the site from starting: the AI photo button says which setting to fix instead, and so does the
server log at start-up ("AI photos: ...").

| What the page says | What to do |
| --- | --- |
| AI photos are not switched on | Add `CF_ACCOUNT_ID` and `CF_AI_TOKEN`. |
| The Cloudflare account ID doesn't look right | It must be the 32-character Account ID, not your email or account name. |
| The API token looks incomplete | Copy the whole token again (it is only shown once; make a new one if needed). |
| Cloudflare turned down the API token | Make a new token from the **Workers AI** template and replace `CF_AI_TOKEN`. |
| Today's free AI photos are used up | Wait for the time shown, or raise `AI_DAILY_NEURONS` on a paid Workers plan. |

The key stays on the server: the browser only talks to `/api/render`, which is limited to 4 requests a minute per
visitor.

### Why there is no second provider

Other image services were checked as a fallback for when Cloudflare isn't set up. Google's Gemini image models have
no free API tier (a paid key is needed), and free no-key services take the reference picture only as a public web
link, which would put pictures of this private site on the open internet. Cloudflare's free plan needs no card, so it
stays the only provider.

## AIO pump screens

Coolers with a screen on the pump (NZXT Kraken and Kraken Elite, Lian Li Galahad II LCD and HydroShift II LCD-C/LCD-S,
Thermalright Frozen Warframe) carry the screen's shape, size and pixels in the catalogue (`lcd`). The 3D view and the
flat plan draw it at that size on the pump, showing what the user picked under "Pump screen" (a sample temperature, an
uploaded picture, a short text, or off). The description sent to the image model names the screen, for example
"a 2.72 inch (69 mm) round LCD screen showing a CPU temperature readout", and the prompt then asks the model to keep
the screen as the reference image shows it instead of the usual "no text".
