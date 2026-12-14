import type { FastifyPluginAsync, FastifyReply } from 'fastify';
import { z } from 'zod';
import { hashPassword, SESSION_COOKIE, SESSION_MAX_AGE, signSession, verifyPassword } from '../auth';
import type { AppDeps } from '../app';
import { HttpError } from '../errors';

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

export const authRoutes: FastifyPluginAsync<AppDeps> = async (app, { db, env }) => {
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
    return reply.status(201).send({ id: row.id, email, username });
  });

  app.post('/api/auth/login', limit, async (req, reply) => {
    const { email, password } = credentials.parse(req.body);
    const user = (await db.query<{ id: number; password_hash: string; username: string | null }>('select id, password_hash, username from users where email = $1', [email]))[0];
    const ok = await verifyPassword(password, user?.password_hash ?? DUMMY_HASH);
    if (!user || !ok) throw new HttpError(401, 'Wrong email or password');
    await startSession(reply, user.id);
    return { id: user.id, email, username: user.username };
  });

  app.post('/api/auth/logout', async (_req, reply) => {
    reply.clearCookie(SESSION_COOKIE, { path: '/' });
    return { ok: true };
  });

  app.get('/api/auth/me', async (req) => {
    if (!req.userId) return { user: null };
    const user = (await db.query<{ id: number; email: string; username: string | null }>('select id, email, username from users where id = $1', [req.userId]))[0];
    return { user: user ?? null };
  });
};
