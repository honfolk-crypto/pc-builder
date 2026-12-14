import { createHash, randomBytes } from 'node:crypto';
import type { FastifyPluginAsync, FastifyReply, FastifyRequest } from 'fastify';
import { z } from 'zod';
import { hashPassword, SESSION_COOKIE, SESSION_MAX_AGE, signSession, verifyPassword } from '../auth';
import type { AppDeps } from '../app';
import { HttpError } from '../errors';
import { resetPasswordMail, verifyEmailMail } from '../mail';

const email = z.string().trim().toLowerCase().email('Enter a valid email address').max(254);
const password = z.string().min(8, 'Password must be at least 8 characters').max(200);
const credentials = z.object({ email, password });

/** Usernames are shown publicly, so keep them short and plain: letters, numbers, _ and -. */
export const USERNAME_RE = /^[A-Za-z0-9_-]{3,20}$/;
const registration = z
  .object({
    username: z.string().trim().regex(USERNAME_RE, 'Username must be 3 to 20 letters, numbers, _ or -'),
    email,
    password,
    confirmPassword: z.string(),
    acceptTerms: z.literal(true, { errorMap: () => ({ message: 'You need to agree to the Terms of Service' }) }),
    acceptConduct: z.literal(true, { errorMap: () => ({ message: 'You need to agree to the Code of Conduct' }) }),
  })
  .refine((b) => b.password === b.confirmPassword, { message: 'The passwords do not match', path: ['confirmPassword'] });

// Used to spend the same time on unknown emails as on wrong passwords.
const DUMMY_HASH = 'scrypt$AAAAAAAAAAAAAAAAAAAAAA==$' + Buffer.alloc(64).toString('base64');
const limit = { config: { rateLimit: { max: 10, timeWindow: '1 minute' } } };
// Each of these sends an email, so they are held back much harder.
const mailLimit = { config: { rateLimit: { max: 5, timeWindow: '15 minutes' } } };

const VERIFY_HOURS = 48;
const RESET_HOURS = 1;
/** No second email of the same kind to the same account within this many seconds. */
const RESEND_GAP_SECONDS = 60;

const tokenBody = z.object({ token: z.string().trim().min(20).max(200) });
const resetBody = z
  .object({ token: z.string().trim().min(20).max(200), password, confirmPassword: z.string() })
  .refine((b) => b.password === b.confirmPassword, { message: 'The passwords do not match', path: ['confirmPassword'] });

const usernameBody = z.object({ username: z.string().trim().regex(USERNAME_RE, 'Username must be 3 to 20 letters, numbers, _ or -') });
const changePasswordBody = z
  .object({ currentPassword: z.string().min(1, 'Type your current password').max(200), password, confirmPassword: z.string() })
  .refine((b) => b.password === b.confirmPassword, { message: 'The passwords do not match', path: ['confirmPassword'] });
const changeEmailBody = z.object({ email, currentPassword: z.string().min(1, 'Type your current password').max(200) });

const hashToken =(t: string) => createHash('sha256').update(t).digest('hex');

type UserRow = { id: number; email: string; username: string | null; email_verified_at: Date | null };
const userDto = (u: UserRow) => ({ id: u.id, email: u.email, username: u.username, emailVerified: !!u.email_verified_at });

export const authRoutes: FastifyPluginAsync<AppDeps> = async (app, { db, env, sendMail }) => {
  /**
   * Where emailed links point. PUBLIC_URL (or Render's own RENDER_EXTERNAL_URL) in production; the request's own
   * address only during development, since a forged Host header must never end up in a password-reset link.
   */
  const siteUrl = (req: FastifyRequest): string => {
    const base = env.PUBLIC_URL ?? env.RENDER_EXTERNAL_URL ?? (env.NODE_ENV !== 'production' ? `${req.protocol}://${req.host}` : null);
    if (!base) throw new HttpError(503, 'Email links are not set up on this site yet (PUBLIC_URL is missing).');
    return base.replace(/\/+$/, '');
  };

  /** Make a one-time link token, keeping only its hash. Returns null if one was sent moments ago. */
  const newToken = async (userId: number, purpose: 'verify' | 'reset', hours: number): Promise<string | null> => {
    const recent = await db.query(
      `select 1 from email_tokens where user_id = $1 and purpose = $2 and created_at > now() - make_interval(secs => $3)`,
      [userId, purpose, RESEND_GAP_SECONDS],
    );
    if (recent.length) return null;
    const token = randomBytes(32).toString('base64url');
    await db.query(`insert into email_tokens (user_id, purpose, token_hash, expires_at) values ($1, $2, $3, now() + make_interval(hours => $4))`, [userId, purpose, hashToken(token), hours]);
    return token;
  };

  /** Find an unused, unexpired token and mark it used. Throws a friendly 400 otherwise. */
  const useToken = async (token: string, purpose: 'verify' | 'reset'): Promise<number> => {
    const row = (
      await db.query<{ user_id: number }>(
        `update email_tokens set used_at = now() where token_hash = $1 and purpose = $2 and used_at is null and expires_at > now() returning user_id`,
        [hashToken(token), purpose],
      )
    )[0];
    if (!row) throw new HttpError(400, purpose === 'verify' ? 'This confirmation link has expired or was already used. Log in and ask for a new one.' : 'This reset link has expired or was already used. Ask for a new one.');
    return row.user_id;
  };

  const sendVerification = async (req: FastifyRequest, user: { id: number; email: string; username: string | null }): Promise<boolean> => {
    if (!sendMail) return false;
    const token = await newToken(user.id, 'verify', VERIFY_HOURS);
    if (!token) return false;
    await sendMail(verifyEmailMail(user.email, user.username, `${siteUrl(req)}/verify-email?token=${token}`));
    return true;
  };

  const getUser = async (id: number) => (await db.query<UserRow>('select id, email, username, email_verified_at from users where id = $1', [id]))[0];

  const startSession = async (reply: FastifyReply, userId: number) => {
    reply.setCookie(SESSION_COOKIE, await signSession(userId, env.JWT_SECRET), {
      httpOnly: true,
      sameSite: 'lax',
      secure: env.COOKIE_SECURE,
      path: '/',
      maxAge: SESSION_MAX_AGE,
    });
  };

  app.post('/api/auth/register', limit, async (req, reply) => {
    const { username, email, password } = registration.parse(req.body);
    if ((await db.query('select 1 from users where email = $1', [email])).length) throw new HttpError(409, 'An account with that email already exists');
    if ((await db.query('select 1 from users where lower(username) = lower($1)', [username])).length) throw new HttpError(409, 'That username is taken');
    const hash = await hashPassword(password);
    const row = (
      await db
        .query<{ id: number }>('insert into users (email, password_hash, username, terms_accepted_at) values ($1, $2, $3, now()) returning id', [email, hash, username])
        .catch((err) => {
          // Two sign-ups racing for the same email or username.
          if ((err as { code?: string }).code === '23505') throw new HttpError(409, 'That username or email is already taken');
          throw err;
        })
    )[0]!;
    await startSession(reply, row.id);
    // The account is made either way; a failed email can be sent again from the site.
    const verificationSent = await sendVerification(req, { id: row.id, email, username }).catch((err) => {
      req.log.error(err, 'verification email failed');
      return false;
    });
    return reply.status(201).send({ id: row.id, email, username, emailVerified: false, verificationSent });
  });

  app.post('/api/auth/login', limit, async (req, reply) => {
    const { email, password } = credentials.parse(req.body);
    const user = (await db.query<UserRow & { password_hash: string }>('select id, email, username, email_verified_at, password_hash from users where email = $1', [email]))[0];
    const ok = await verifyPassword(password, user?.password_hash ?? DUMMY_HASH);
    if (!user || !ok) throw new HttpError(401, 'Wrong email or password');
    await startSession(reply, user.id);
    return userDto(user);
  });

  app.post('/api/auth/logout', async (_req, reply) => {
    reply.clearCookie(SESSION_COOKIE, { path: '/' });
    return { ok: true };
  });

  app.get('/api/auth/me', async (req) => {
    if (!req.userId) return { user: null, emailEnabled: !!sendMail };
    const user = await getUser(req.userId);
    return { user: user ? userDto(user) : null, emailEnabled: !!sendMail };
  });

  /** Whether this site can send email (and so whether "Forgot password" and verification work). */
  app.get('/api/auth/config', async () => ({ emailEnabled: !!sendMail }));

  // Send the confirm-your-email link again, for the logged-in user.
  app.post('/api/auth/resend-verification', mailLimit, async (req) => {
    if (!req.userId) throw new HttpError(401, 'Log in first');
    if (!sendMail) throw new HttpError(503, 'This site cannot send email yet.');
    const user = await getUser(req.userId);
    if (!user) throw new HttpError(401, 'Log in first');
    if (user.email_verified_at) return { ok: true, alreadyVerified: true };
    const sent = await sendVerification(req, user).catch((err) => {
      req.log.error(err, 'verification email failed');
      throw new HttpError(502, "The email couldn't be sent. Try again in a few minutes.");
    });
    if (!sent) throw new HttpError(429, 'We just sent you one. Wait a minute, and check your spam folder.');
    return { ok: true };
  });

  // The link in the email lands on /verify-email, which posts its token here. It also logs that person in.
  app.post('/api/auth/verify-email', limit, async (req, reply) => {
    const { token } = tokenBody.parse(req.body);
    const userId = await useToken(token, 'verify');
    await db.query('update users set email_verified_at = coalesce(email_verified_at, now()) where id = $1', [userId]);
    await startSession(reply, userId);
    return userDto((await getUser(userId))!);
  });

  // Always answers the same way, so it can't be used to find out who has an account.
  app.post('/api/auth/forgot-password', mailLimit, async (req) => {
    const body = z.object({ email }).parse(req.body);
    if (!sendMail) throw new HttpError(503, "Password reset emails aren't set up on this site yet. Ask the person who runs Pick Me Mate to reset it for you.");
    const base = siteUrl(req);
    const user = (await db.query<UserRow>('select id, email, username, email_verified_at from users where email = $1', [body.email]))[0];
    if (user) {
      const token = await newToken(user.id, 'reset', RESET_HOURS);
      if (token) {
        // Not awaited, so a known address answers as quickly as an unknown one.
        void sendMail(resetPasswordMail(user.email, user.username, `${base}/reset-password?token=${token}`)).catch((err) => {
          req.log.error(err, 'reset email failed');
        });
      }
    }
    return { ok: true };
  });

  // ----- Account settings (the /account page). Each needs a logged-in user. -----

  const me = async (req: FastifyRequest) => {
    const user = req.userId ? await getUser(req.userId) : undefined;
    if (!user) throw new HttpError(401, 'Log in first');
    return user;
  };
  /** Changing the email or password needs the current password, so a left-open session can't take the account. */
  const checkPassword = async (userId: number, given: string) => {
    const row = (await db.query<{ password_hash: string }>('select password_hash from users where id = $1', [userId]))[0];
    if (!row || !(await verifyPassword(given, row.password_hash))) throw new HttpError(400, 'Your current password is wrong');
  };

  app.patch('/api/auth/account', limit, async (req) => {
    const user = await me(req);
    const { username } = usernameBody.parse(req.body);
    if (username !== user.username) {
      const taken = await db.query('select 1 from users where lower(username) = lower($1) and id <> $2', [username, user.id]);
      if (taken.length) throw new HttpError(409, 'That username is taken');
      await db.query('update users set username = $2 where id = $1', [user.id, username]).catch((err) => {
        if ((err as { code?: string }).code === '23505') throw new HttpError(409, 'That username is taken');
        throw err;
      });
    }
    return userDto((await getUser(user.id))!);
  });

  app.post('/api/auth/change-password', limit, async (req) => {
    const user = await me(req);
    const body = changePasswordBody.parse(req.body);
    await checkPassword(user.id, body.currentPassword);
    await db.query('update users set password_hash = $2 where id = $1', [user.id, await hashPassword(body.password)]);
    return { ok: true };
  });

  app.post('/api/auth/change-email', mailLimit, async (req) => {
    const user = await me(req);
    const body = changeEmailBody.parse(req.body);
    await checkPassword(user.id, body.currentPassword);
    if (body.email === user.email) return { ...userDto(user), verificationSent: false };
    if ((await db.query('select 1 from users where email = $1', [body.email])).length) throw new HttpError(409, 'An account with that email already exists');
    await db.transaction(async (tx) => {
      // The new address needs confirming, but only when the site can send the link; otherwise nobody could.
      await tx.query(`update users set email = $2${sendMail ? ', email_verified_at = null' : ''} where id = $1`, [user.id, body.email]);
      // Links already sent to the old address must not confirm the new one.
      await tx.query(`update email_tokens set used_at = now() where user_id = $1 and purpose = 'verify' and used_at is null`, [user.id]);
    }).catch((err) => {
      if ((err as { code?: string }).code === '23505') throw new HttpError(409, 'An account with that email already exists');
      throw err;
    });
    const updated = (await getUser(user.id))!;
    let verificationSent = false;
    if (sendMail) {
      // Skip the one-a-minute hold: the earlier link went to a different address.
      await db.query(`delete from email_tokens where user_id = $1 and purpose = 'verify' and used_at is not null and created_at > now() - make_interval(secs => $2)`, [user.id, RESEND_GAP_SECONDS]);
      verificationSent = await sendVerification(req, updated).catch((err) => {
        req.log.error(err, 'verification email failed');
        return false;
      });
    }
    return { ...userDto(updated), verificationSent };
  });

  // Set a new password from a reset link. Proves the email address too, and logs the person in.
  app.post('/api/auth/reset-password', limit, async (req, reply) => {
    const body = resetBody.parse(req.body);
    const userId = await useToken(body.token, 'reset');
    const hash = await hashPassword(body.password);
    await db.transaction(async (tx) => {
      await tx.query('update users set password_hash = $2, email_verified_at = coalesce(email_verified_at, now()) where id = $1', [userId, hash]);
      // Any other reset links for this account stop working.
      await tx.query(`update email_tokens set used_at = now() where user_id = $1 and purpose = 'reset' and used_at is null`, [userId]);
    });
    await startSession(reply, userId);
    return userDto((await getUser(userId))!);
  });
};
