import { compare } from 'bcryptjs';
import { SignJWT, jwtVerify, type JWTPayload } from 'jose';
import { Effect } from 'effect';
import { body } from './request';
import { Store, external, fail, find, res, str, decodeDoc, type Env } from './runtime';

const secret = (env: Env) => new TextEncoder().encode(env.JWT_SECRET);
export const signed = Effect.fn('Elly.signSession')(function* (env: Env, claims: JWTPayload) {
  if (!env.JWT_SECRET) return yield* fail(503, 'Signing configuration unavailable');
  return yield* external(() =>
    new SignJWT(claims)
      .setProtectedHeader({ alg: 'HS256' })
      .setIssuedAt()
      .setExpirationTime('30d')
      .sign(secret(env)),
  );
});
export function verified(env: Env, token: unknown) {
  if (typeof token !== 'string' || !env.JWT_SECRET) return Effect.succeed(null);
  return Effect.tryPromise({
    try: () => jwtVerify(token, secret(env), { algorithms: ['HS256'] }),
    catch: () => null,
  }).pipe(Effect.match({ onSuccess: (v) => v.payload, onFailure: () => null }));
}
export const identity = Effect.fn('Elly.identity')(function* (env: Env, req: Request) {
  const token = req.headers
    .get('cookie')
    ?.split(';')
    .map((s) => s.trim())
    .find((s) => s.startsWith('token='))
    ?.slice(6);
  const claims = yield* verified(env, token);
  if (
    !claims ||
    typeof claims.id !== 'string' ||
    !claims.id ||
    claims.scope ||
    !(yield* find('users', claims.id))
  )
    return yield* fail(401, 'Login required');
  return claims.id;
});
export const login = Effect.fn('Elly.login')(function* (env: Env, req: Request) {
  const input = yield* body(req);
  if (!str(input.username, 128) || !str(input.password, 128))
    return yield* fail(400, 'Invalid login');
  const password = input.password;
  const store = yield* Store;
  const row = yield* store.first(
    "SELECT id,doc FROM documents WHERE collection='users' AND json_extract(doc,'$.username')=?",
    input.username,
  );
  if (!row) return yield* fail(401, 'Invalid login');
  const { password: digest } = yield* decodeDoc(row.doc);
  if (typeof digest !== 'string' || !(yield* external(() => compare(password, digest))))
    return yield* fail(401, 'Invalid login');
  const token = yield* signed(env, { id: row.id });
  return res({ success: true }, 200, {
    'set-cookie': `token=${token}; Path=/; Secure; HttpOnly; SameSite=Strict; Max-Age=2592000`,
  });
});
