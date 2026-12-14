# Account emails (confirm your email, reset your password)

The site sends two kinds of email, both through [Resend](https://resend.com):

- **Confirm your email**, sent at sign-up (link to `/verify-email?token=…`, works for 2 days).
- **Reset your password**, sent from the "Forgot password?" page (link to `/reset-password?token=…`, works for
  1 hour, once).

Only a SHA-256 hash of each link's token is stored (`email_tokens` table, `migrations/0011_email_verification.sql`).

## What changes when email is on

| | Without `RESEND_API_KEY` | With it |
| --- | --- | --- |
| Sign-up | Works, nobody is asked to confirm | Works, and a confirm link is emailed |
| Unconfirmed accounts | n/a | Can build and save, but can't share builds in the gallery or review parts until they confirm |
| Forgot password | Page says resets aren't set up | Emails a reset link |

Accounts made before this change count as confirmed. Following a reset link also confirms the address.

## Setting it up (free tier: 3,000 emails a month, 100 a day)

1. Sign up at <https://resend.com> and make an API key (Sending access is enough).
2. Add and verify your domain (for example `pickmemate.com`) under **Domains**: Resend shows the DNS records to add
   at your domain registrar. Until a domain is verified, Resend only delivers mail from `onboarding@resend.dev`
   to the address you signed up to Resend with, which is fine for a test but not for other people.
3. In Render, open the service's **Environment** settings and add:
   - `RESEND_API_KEY`: the key from step 1. Never put it in git.
   - `MAIL_FROM`: who the email is from, on the verified domain, for example `Pick Me Mate <hello@pickmemate.com>`.
   - `PUBLIC_URL` (optional): the address links should point to, for example `https://pickmemate.com`. Without it,
     links use Render's own `RENDER_EXTERNAL_URL` (the `onrender.com` address).
4. Save; Render redeploys. Sign up with a test address to check the email arrives (and look in spam the first time).

Links in emails never use the address a request came in on in production, so a forged `Host` header can't
redirect a reset link.

## Running locally

`npm run dev:memory` prints each email in its terminal instead of sending it, so the links can be clicked. Set
`RESEND_API_KEY` in `.env` to send real email instead.
