# Adding a case from photos

When someone's case isn't in the list, they can add it themselves:

1. In **Choose Case**, click **Case not listed? Add it from photos** (they need to be logged in).
2. Upload up to 4 photos. The browser shrinks them to 1280 px before sending.
3. The AI (Google Gemini) works out the make and model, gives the maker's published figures and fills in a form:
   size, board sizes, longest graphics card, tallest cooler, power supply, and where fans and radiators fit. If it can't
   name the exact model it estimates the figures from the photos (using the height the person measured, if given) and
   marks those boxes **estimate**.
4. The person checks the figures against a to-scale drawing that updates as they type, then saves. The case goes
   straight into their build.

The AI only supplies plain facts. The fan and radiator positions in millimetres are placed by
`buildCaseTemplate` (`packages/shared/src/caseTemplate.ts`) using the same layout as the hand-made catalogue cases, so
the compatibility checker and the preview treat an added case exactly like any other.

## Not checked until reviewed

An added case is saved with status `pending`:

- it shows in the case list only for the person who added it, tagged "Added by you · not checked";
- anyone can still open a saved build that uses it, and its case details say it hasn't been checked;
- it is never matched to retailer price feeds.

Approve it to list it for everyone, or reject it to hide it from lists.

```bash
# Cases waiting for review, with their photos (base64) and what the AI said
curl -H "x-admin-key: $ADMIN_API_KEY" https://your-site/api/admin/cases
# Approve (optionally fix the name, brand or full specs at the same time)
curl -H "x-admin-key: $ADMIN_API_KEY" -H 'content-type: application/json' \
  -d '{"action":"approve","note":"Checked against the maker page"}' https://your-site/api/admin/cases/<slug>/review
# Reject
curl -H "x-admin-key: $ADMIN_API_KEY" -H 'content-type: application/json' \
  -d '{"action":"reject","note":"Duplicate of the Lancool 216"}' https://your-site/api/admin/cases/<slug>/review
```

## Turning the AI on (free)

1. Sign in at <https://aistudio.google.com/apikey> with a Google account and create an API key. No card is needed for
   the free tier.
2. Put it in `.env` on the server (never in git): `GEMINI_API_KEY=...`
3. Restart the API.

Without a key the feature still works: people go straight to the form and type the figures in from the spec sheet.

`GEMINI_MODEL` defaults to `gemini-3.8-flash`, which is free. (`gemini-2.5-flash` is no longer offered to new keys.)
Each photo check uses one request. To protect the free allowance, checks need a login and are limited to 10 an hour
per visitor, and each account can have at most 10 cases waiting for review.

**Live Google Search:** with `GEMINI_SEARCH=auto` (the default) the AI looks the case up on Google when the key is
allowed to. Free keys currently aren't on current models (Google answers "quota exceeded"), so after the first refusal
the site stops asking and the AI gives the figures from what it already knows about the model. For well-known cases
that is usually right, but it can't see new releases or revisions, which is one more reason every case is reviewed.
A paid key gets live search.

**Privacy:** on Google's free tier, what is sent (here, the case photos and the hint text) may be used by Google to
improve its products. Tell users on the site's privacy page before going live, or move to a paid key, which doesn't.
