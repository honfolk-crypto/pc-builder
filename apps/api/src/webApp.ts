import fastifyStatic from '@fastify/static';
import type { FastifyInstance } from 'fastify';
import type { Env } from './env';

/**
 * Serves the built web app from WEB_DIST, so one server runs the whole site (used for hosted previews; the
 * Docker Compose setup uses nginx instead). Unknown non-API paths such as /b/abc123 get index.html.
 */
export async function installWebApp(app: FastifyInstance, env: Env): Promise<void> {
  const root = env.WEB_DIST;
  if (!root) return;

  app.addHook('onSend', async (_req, reply) => {
    reply.header('X-Content-Type-Options', 'nosniff');
    reply.header('Referrer-Policy', 'strict-origin-when-cross-origin');
    reply.header('X-Frame-Options', 'SAMEORIGIN');
  });

  await app.register(fastifyStatic, {
    root,
    wildcard: true,
    index: 'index.html',
    cacheControl: false,
    setHeaders(res, filePath) {
      // Hashed build assets never change; everything else is checked on each visit.
      const immutable = /[\\/]assets[\\/]/.test(filePath);
      res.header('Cache-Control', immutable ? 'public, max-age=31536000, immutable' : 'no-cache');
    },
  });
}

/** For the not-found handler: should this request get the web app's index.html? */
export function wantsWebApp(env: Env, method: string, url: string): boolean {
  return !!env.WEB_DIST && (method === 'GET' || method === 'HEAD') && !url.startsWith('/api/') && !url.startsWith('/assets/');
}
