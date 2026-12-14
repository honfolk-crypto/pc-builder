import type { Db } from './db';
import { HttpError } from './errors';
import type { Mailer } from './mail';

/**
 * Posting things other people see (gallery listings, part reviews) needs a confirmed email address, but only when
 * the site can send email; without it nobody could ever confirm, so the check is skipped.
 */
export async function requireVerifiedEmail(db: Db, sendMail: Mailer | null | undefined, userId: number, action: string): Promise<void> {
  if (!sendMail) return;
  const row = (await db.query<{ email_verified_at: Date | null }>('select email_verified_at from users where id = $1', [userId]))[0];
  if (!row?.email_verified_at) throw new HttpError(403, `Confirm your email address to ${action}. We sent you a link when you signed up.`);
}
