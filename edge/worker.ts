import { Effect } from 'effect';
import { admin } from './admin';
import { chat } from './chat';
import { login } from './session';
import { external, fail, profileRow, res, storeLayer, type Env } from './runtime';
const api = Effect.fn('Elly.api')(function* (req: Request, url: URL, env: Env) {
  const p = url.pathname.slice(4),
    m = req.method;
  if (p === '/health' && m === 'GET') {
    const profile = yield* profileRow();
    return res(
      { database: 'connected', profile: !!profile, environment: env.ENVIRONMENT },
      profile ? 200 : 503,
    );
  }
  if (p === '/' && m === 'GET') return new Response('Hello World!');
  if (m !== 'GET') {
    if (req.headers.get('origin') && req.headers.get('origin') !== url.origin)
      return yield* fail(403, 'Origin mismatch');
    const { success } = yield* external(() =>
      env.RATE.limit({ key: req.headers.get('cf-connecting-ip') || 'unknown' }),
    );
    if (!success) return yield* fail(429, 'Slow down');
  }
  if (p === '/login' && m === 'POST') return yield* login(env, req);
  if (p === '/chat' && m === 'POST') return yield* chat(env, req);
  return yield* admin(p, req, env);
});
export default {
  async fetch(req: Request, env: Env) {
    if (!['staging', 'candidate', 'production'].includes(env.ENVIRONMENT))
      return res({ error: 'Unconfigured environment' }, 503);
    if (
      env.ENVIRONMENT !== 'production' &&
      (!env.STAGING_KEY || req.headers.get('authorization') !== 'Bearer ' + env.STAGING_KEY)
    )
      return res({ error: 'Private staging' }, 401);
    const url = new URL(req.url);
    if (!url.pathname.startsWith('/api/')) {
      const asset = await env.ASSETS.fetch(req);
      const result = new Response(asset.body, asset);
      if (result.headers.get('content-type')?.startsWith('text/html'))
        result.headers.set('Cache-Control', 'public, max-age=0, must-revalidate, no-transform');
      result.headers.set('Referrer-Policy', 'no-referrer');
      return result;
    }
    return api(req, url, env).pipe(
      Effect.provide(storeLayer(env.DB)),
      Effect.catchTag('ApiError', (e) => Effect.succeed(res({ error: e.message }, e.status))),
      Effect.runPromise,
    );
  },
} satisfies ExportedHandler<Env>;
