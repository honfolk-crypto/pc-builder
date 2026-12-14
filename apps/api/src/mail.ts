/**
 * Outgoing email (verify-your-address and password-reset links), sent through Resend (https://resend.com).
 * Set RESEND_API_KEY to turn it on. Without it no email is sent: sign-up still works, nobody is asked to verify,
 * and "Forgot password" says resets aren't set up yet. See docs/EMAIL.md.
 */
import type { Env } from './env';

export interface Mail {
  to: string;
  subject: string;
  text: string;
  html: string;
}

export type Mailer = (mail: Mail) => Promise<void>;

export class MailError extends Error {}

/** Resend mailer, or null when no key is set. */
export function resendMailer(env: Pick<Env, 'RESEND_API_KEY' | 'MAIL_FROM'>, fetchImpl: typeof fetch = fetch): Mailer | null {
  const key = env.RESEND_API_KEY;
  if (!key) return null;
  return async (mail) => {
    const res = await fetchImpl('https://api.resend.com/emails', {
      method: 'POST',
      headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ from: env.MAIL_FROM, to: [mail.to], subject: mail.subject, text: mail.text, html: mail.html }),
      signal: AbortSignal.timeout(15_000),
    });
    if (!res.ok) {
      const detail = (await res.text().catch(() => '')).slice(0, 300);
      throw new MailError(`Resend refused the email (${res.status}): ${detail}`);
    }
  };
}

/** Development only: print the email to the terminal instead of sending it, so the links can be clicked locally. */
export const consoleMailer: Mailer = async (mail) => {
  console.log(`\n--- email to ${mail.to} (not sent: development) ---\nSubject: ${mail.subject}\n\n${mail.text}\n---\n`);
};

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);

/** The site's colours (light theme in apps/web/src/styles.css). Email clients ignore CSS variables, so they're written out. */
const C = { bg: '#f3ead8', card: '#fbf6ea', soft: '#f6efdf', line: '#e2d6bd', text: '#1d1b16', muted: '#5e574a', accent: '#b93c0b', brand: '#ff6b1a' };
const FONT = "'Inter','Segoe UI',Roboto,Helvetica,Arial,sans-serif";
const HEAD = "'Bricolage Grotesque','Inter','Segoe UI',Helvetica,Arial,sans-serif";

export interface LinkMailContent {
  subject: string;
  /** Hidden line most inboxes show beside the subject. */
  preview: string;
  heading: string;
  hello: string;
  lines: string[];
  button: string;
  url: string;
  /** Short note under the button, for example how long the link works. */
  expiry: string;
  /** Why they got this, and what to do if it wasn't them. */
  footer: string;
}

/**
 * The look shared by every account email: the Pick Me Mate badge, a cream card, one big orange button and the plain
 * link under it. Tables and inline styles only, so it holds together in Gmail, Outlook and phone mail apps. The
 * logo is drawn with HTML (no picture), so it shows even where images are blocked or the site is password-locked.
 */
export function linkMail(to: string, m: LinkMailContent): Mail {
  const text = [m.heading, '', m.hello, '', ...m.lines.flatMap((l) => [l, '']), `${m.button}:`, m.url, '', m.expiry, '', m.footer, '', '-- ', 'Pick Me Mate', 'See your dream PC before you buy a thing'].join('\n');
  const p = (t: string) => `<p style="margin:0 0 14px;font-family:${FONT};font-size:16px;line-height:1.55;color:${C.text}">${esc(t)}</p>`;
  const html = `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="color-scheme" content="light"><meta name="supported-color-schemes" content="light"><title>${esc(m.subject)}</title></head>
<body style="margin:0;padding:0;background:${C.bg};-webkit-text-size-adjust:100%">
<div style="display:none;max-height:0;overflow:hidden;opacity:0;color:${C.bg}">${esc(m.preview)}&#8199;&#847;&#8199;&#847;&#8199;&#847;&#8199;&#847;&#8199;&#847;</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background:${C.bg}">
<tr><td align="center" style="padding:32px 14px">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="max-width:520px">
    <tr><td style="padding:0 4px 18px">
      <table role="presentation" cellpadding="0" cellspacing="0" border="0"><tr>
        <td width="38" height="38" align="center" valign="middle" style="width:38px;height:38px;background:${C.brand};border:2px solid ${C.text};border-radius:11px;font-family:Arial,sans-serif;font-size:22px;font-weight:700;line-height:38px;color:${C.text}">&#10003;</td>
        <td style="padding-left:11px;font-family:${HEAD};font-size:22px;font-weight:800;letter-spacing:-0.02em;color:${C.text}">pick me mate</td>
      </tr></table>
    </td></tr>
    <tr><td style="background:${C.card};border:1px solid ${C.line};border-radius:18px;padding:34px 30px 28px">
      <h1 style="margin:0 0 18px;font-family:${HEAD};font-size:26px;line-height:1.2;font-weight:800;letter-spacing:-0.02em;color:${C.text}">${esc(m.heading)}</h1>
      ${p(m.hello)}
      ${m.lines.map(p).join('\n      ')}
      <table role="presentation" cellpadding="0" cellspacing="0" border="0" style="margin:24px 0 10px"><tr>
        <td align="center" bgcolor="${C.accent}" style="border-radius:10px;background:${C.accent}">
          <a href="${esc(m.url)}" target="_blank" style="display:inline-block;padding:14px 26px;font-family:${FONT};font-size:16px;font-weight:700;color:#ffffff;text-decoration:none;border-radius:10px">${esc(m.button)} &rarr;</a>
        </td>
      </tr></table>
      <p style="margin:0 0 24px;font-family:${FONT};font-size:13px;color:${C.muted}">${esc(m.expiry)}</p>
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"><tr>
        <td style="background:${C.soft};border:1px solid ${C.line};border-radius:10px;padding:12px 14px;font-family:${FONT};font-size:13px;line-height:1.5;color:${C.muted}">
          Button not working? Copy this into your browser:<br>
          <a href="${esc(m.url)}" target="_blank" style="color:${C.accent};word-break:break-all">${esc(m.url)}</a>
        </td>
      </tr></table>
    </td></tr>
    <tr><td style="padding:20px 8px 0;font-family:${FONT};font-size:12.5px;line-height:1.55;color:${C.muted}" align="center">
      ${esc(m.footer)}<br><br>
      <b style="color:${C.text}">Pick Me Mate</b> &middot; See your dream PC before you buy a thing &middot; Made in Australia
    </td></tr>
  </table>
</td></tr>
</table>
</body></html>`;
  return { to, subject: m.subject, text, html };
}

export function verifyEmailMail(to: string, username: string | null, url: string): Mail {
  return linkMail(to, {
    subject: 'Confirm your email for Pick Me Mate',
    preview: 'One tap and you can share builds and review parts.',
    heading: 'Confirm your email',
    hello: `G'day ${username ?? 'there'},`,
    lines: [
      'Thanks for joining Pick Me Mate. Tap the button below to confirm this is your email address.',
      'Once you have, you can share your builds in the gallery and review parts. Building and saving work already.',
    ],
    button: 'Confirm my email',
    url,
    expiry: 'This link works for 2 days.',
    footer: "You're getting this because someone signed up to Pick Me Mate with this address. If it wasn't you, ignore this email and nothing will happen.",
  });
}

export function resetPasswordMail(to: string, username: string | null, url: string): Mail {
  return linkMail(to, {
    subject: 'Reset your Pick Me Mate password',
    preview: 'Choose a new password. The link works for 1 hour.',
    heading: 'Reset your password',
    hello: `G'day ${username ?? 'there'},`,
    lines: ['Someone (hopefully you) asked to reset the password for your Pick Me Mate account. Tap the button to choose a new one.'],
    button: 'Choose a new password',
    url,
    expiry: 'This link works for 1 hour and only once.',
    footer: "Didn't ask for this? Ignore this email. Your password stays the same, and nobody can change it without this link.",
  });
}
