import type { Db } from './db';
import { HttpError } from './errors';
import type { Mailer } from './mail';

/**
 * Posting things other people see (gallery listings, part reviews) needs a logged-in account that still exists, and a
 * confirmed email address. The email check only applies when the site can send email; without it nobody could ever
 * confirm, so it is skipped.
 */
export async function requireVerifiedEmail(db: Db, sendMail: Mailer | null | undefined, userId: number | null, action: string): Promise<void> {
  const row = userId == null ? undefined : (await db.query<{ email_verified_at: Date | null }>('select email_verified_at from users where id = $1', [userId]))[0];
  // A session cookie can outlive its account (the account was removed): treat that like being logged out.
  if (!row) throw new HttpError(401, `Log in to ${action}`);
  if (!sendMail) return;
  if (!row.email_verified_at) throw new HttpError(403, `Confirm your email address to ${action}. We sent you a link when you signed up.`);
}
