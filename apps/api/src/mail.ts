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

/** A plain, single-button email in both text and HTML. */
function linkMail(to: string, subject: string, hello: string, lines: string[], button: string, url: string, footer: string): Mail {
  const text = [hello, '', ...lines, '', `${button}: ${url}`, '', footer, '', 'Pick Me Mate'].join('\n');
  const html = `<!doctype html><html><body style="margin:0;padding:24px;background:#f4f5f7;font-family:Inter,Segoe UI,Arial,sans-serif;color:#1d2230">
<div style="max-width:480px;margin:0 auto;background:#fff;border-radius:12px;padding:28px">
<p style="margin:0 0 18px;font-weight:700;font-size:18px">pick me mate</p>
<p style="margin:0 0 12px">${esc(hello)}</p>
${lines.map((l) => `<p style="margin:0 0 12px;line-height:1.5">${esc(l)}</p>`).join('\n')}
<p style="margin:22px 0"><a href="${esc(url)}" style="display:inline-block;background:#2f6bff;color:#fff;text-decoration:none;padding:11px 20px;border-radius:8px;font-weight:600">${esc(button)}</a></p>
<p style="margin:0 0 12px;font-size:13px;color:#5b6272;line-height:1.5">If the button doesn't work, copy this address into your browser:<br><a href="${esc(url)}" style="color:#2f6bff;word-break:break-all">${esc(url)}</a></p>
<p style="margin:18px 0 0;font-size:13px;color:#5b6272;line-height:1.5">${esc(footer)}</p>
</div></body></html>`;
  return { to, subject, text, html };
}

export function verifyEmailMail(to: string, username: string | null, url: string): Mail {
  return linkMail(
    to,
    'Confirm your email for Pick Me Mate',
    `Hi ${username ?? 'there'},`,
    ['Thanks for making a Pick Me Mate account. Confirm this is your email address so you can share builds in the gallery and review parts.', 'The link works for 2 days.'],
    'Confirm my email',
    url,
    "If you didn't make an account, you can ignore this email.",
  );
}

export function resetPasswordMail(to: string, username: string | null, url: string): Mail {
  return linkMail(
    to,
    'Reset your Pick Me Mate password',
    `Hi ${username ?? 'there'},`,
    ['Someone (hopefully you) asked to reset the password for your Pick Me Mate account.', 'The link works for 1 hour and can be used once.'],
    'Choose a new password',
    url,
    "If you didn't ask for this, ignore this email. Your password stays the same.",
  );
}
