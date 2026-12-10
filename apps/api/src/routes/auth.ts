import type { FastifyPluginAsync, FastifyReply } from 'fastify';
import { z } from 'zod';
import { hashPassword, SESSION_COOKIE, SESSION_MAX_AGE, signSession, verifyPassword } from '../auth';
import type { AppDeps } from '../app';
import { HttpError } from '../errors';

const credentials = z.object({
  email: z.string().trim().toLowerCase().email().max(254),
  password: z.string().min(8, 'Password must be at least 8 characters').max(200),
});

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
    const { email, password } = credentials.parse(req.body);
    if ((await db.query('select 1 from users where email = $1', [email])).length) throw new HttpError(409, 'An account with that email already exists');
    const row = (await db.query<{ id: number }>('insert into users (email, password_hash) values ($1, $2) returning id', [email, await hashPassword(password)]))[0]!;
    await startSession(reply, row.id);
    return reply.status(201).send({ id: row.id, email });
  });

  app.post('/api/auth/login', limit, async (req, reply) => {
    const { email, password } = credentials.parse(req.body);
    const user = (await db.query<{ id: number; password_hash: string }>('select id, password_hash from users where email = $1', [email]))[0];
    const ok = await verifyPassword(password, user?.password_hash ?? DUMMY_HASH);
    if (!user || !ok) throw new HttpError(401, 'Wrong email or password');
    await startSession(reply, user.id);
    return { id: user.id, email };
  });

  app.post('/api/auth/logout', async (_req, reply) => {
    reply.clearCookie(SESSION_COOKIE, { path: '/' });
    return { ok: true };
  });

  app.get('/api/auth/me', async (req) => {
    if (!req.userId) return { user: null };
    const user = (await db.query<{ id: number; email: string }>('select id, email from users where id = $1', [req.userId]))[0];
    return { user: user ?? null };
  });
};
