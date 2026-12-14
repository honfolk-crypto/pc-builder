import cookie from '@fastify/cookie';
import rateLimit from '@fastify/rate-limit';
import Fastify, { type FastifyInstance } from 'fastify';
import { ZodError } from 'zod';
import { SESSION_COOKIE, verifySession } from './auth';
import type { AnalyseInput, CaseAnalysis } from './caseVision';
import type { Db } from './db';
import type { Env } from './env';
import { HttpError } from './errors';
import { resendMailer, type Mailer } from './mail';
import { adminRoutes } from './routes/admin';
import { authRoutes } from './routes/auth';
import { buildRoutes } from './routes/builds';
import { galleryRoutes } from './routes/gallery';
import { caseRoutes } from './routes/cases';
import { compatRoutes } from './routes/compat';
import { partRoutes } from './routes/parts';
import { renderRoutes } from './routes/render';
import { reviewRoutes } from './routes/reviews';
import { installSiteGate } from './siteGate';
import { installWebApp, wantsWebApp } from './webApp';

export interface AppDeps {
  db: Db;
  env: Env;
  /** Replaces the call to Gemini (tests). */
  analyseCase?: (input: AnalyseInput) => Promise<CaseAnalysis>;
  /**
   * Sends verify-email and password-reset emails. Left out, it is Resend when RESEND_API_KEY is set, otherwise
   * null: no email, and nobody has to verify their address.
   */
  sendMail?: Mailer | null;
}

declare module 'fastify' {
  interface FastifyRequest {
    /** Logged-in user id from the session cookie, or null. */
    userId: number | null;
  }
}

export async function buildApp(input: AppDeps): Promise<FastifyInstance> {
  const deps: AppDeps = { ...input, sendMail: input.sendMail !== undefined ? input.sendMail : resendMailer(input.env) };
  const { db, env } = deps;
  const app = Fastify({
    logger: env.NODE_ENV === 'test' ? false : { level: 'info' },
    trustProxy: true,
    bodyLimit: 5 * 1024 * 1024,
  });

  await app.register(cookie);
  await app.register(rateLimit, { global: true, max: 300, timeWindow: '1 minute' });

  // Private-preview password (only when SITE_PASSWORD is set); runs before anything else is served.
  installSiteGate(app, env);

  app.decorateRequest('userId', null);
  app.addHook('onRequest', async (req) => {
    req.userId = await verifySession(req.cookies[SESSION_COOKIE], env.JWT_SECRET);
  });

  app.setErrorHandler((err, req, reply) => {
    if (err instanceof ZodError) {
      return reply.status(400).send({ error: 'invalid_request', issues: err.issues.map((i) => ({ path: i.path.join('.'), message: i.message })) });
    }
    if (err instanceof HttpError) return reply.status(err.status).send({ error: err.message });
    const status = (err as { statusCode?: number }).statusCode;
    if (status && status < 500) return reply.status(status).send({ error: (err as Error).message });
    req.log.error(err);
    return reply.status(500).send({ error: 'internal_error' });
  });
  app.setNotFoundHandler((req, reply) => {
    if (wantsWebApp(env, req.method, req.url)) return reply.header('Cache-Control', 'no-cache').sendFile('index.html');
    return reply.status(404).send({ error: 'not_found' });
  });

  app.get('/api/health', async () => {
    await db.query('select 1');
    return { ok: true };
  });

  await app.register(partRoutes, deps);
  await app.register(compatRoutes, deps);
  await app.register(authRoutes, deps);
  await app.register(buildRoutes, deps);
  await app.register(galleryRoutes, deps);
  await app.register(caseRoutes, deps);
  await app.register(adminRoutes, deps);
  await app.register(renderRoutes, deps);
  await app.register(reviewRoutes, deps);
  await installWebApp(app, env);
  return app;
}
