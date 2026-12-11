# Private preview on Render

The site can run on Render's free plan as a private preview: one link that works on any device, locked with a
password, hidden from search engines, and updated automatically every time something is merged into `main`.

## What is in the repository

- `render.yaml` is a Render Blueprint: one free Docker web service built from `deploy/preview.Dockerfile`,
  redeployed on every push to `main`.
- `deploy/preview.Dockerfile` builds the web app and runs it from the API server (no nginx), so the whole site is
  one container.
- `SITE_PASSWORD` turns on the lock (`apps/api/src/siteGate.ts`): every page, picture and API call shows a
  password page until the password has been typed once on that device (it stays unlocked for 90 days). Search
  engines get `X-Robots-Tag: noindex` and a `robots.txt` that disallows everything. Only `/api/health` stays open
  so Render can check the server is up.

## Setting it up (once)

1. Sign up at https://render.com with **Sign in with GitHub** (free, no card needed for the free plan).
2. In the Render dashboard choose **New > Blueprint**, allow Render to see the `pc-builder` repository, and pick it.
3. Render reads `render.yaml` and asks for two values:
   - `SITE_PASSWORD`: the password you want for the site.
   - `GEMINI_API_KEY`: your Gemini key (optional; leave empty to fill in case details by hand).
4. Click **Deploy Blueprint**. The first build takes about 5 to 10 minutes. The site address is shown at the top of
   the service page, like `https://pc-builder-preview.onrender.com`.

To change the password or key later: service page > **Environment** > edit > **Save, rebuild and deploy**.
Changing the password logs every device out.

## Free plan limits

- The server sleeps after 15 minutes with no visitors. The next visit takes about a minute to wake it.
- The database is in memory (`DATABASE_URL=memory`): the part catalogue is loaded fresh on every start, but
  accounts, saved builds and added cases are lost whenever the server sleeps, restarts or redeploys. To keep them,
  create a free Postgres database (for example on Neon) and set its connection string as `DATABASE_URL` in the
  Render environment; migrations and the first seed run automatically.
- The price-update worker does not run on the preview.

## Going public later

Delete `SITE_PASSWORD` from the Render environment. That removes the password page and the noindex headers.
