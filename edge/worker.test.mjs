import test from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { readFileSync } from 'node:fs';
import { hash } from 'bcryptjs';
import { SignJWT } from 'jose';
import worker from './worker.ts';

async function fixture(t) {
  const db = new DatabaseSync(':memory:');
  t.after(() => db.close());
  for (const name of ['0001.sql', '0002_access.sql'])
    db.exec(readFileSync(new URL('../migrations/' + name, import.meta.url), 'utf8'));
  const put = (c, id, doc, imported = 0) =>
    db
      .prepare('INSERT INTO documents(collection,id,doc,imported) VALUES(?,?,?,?)')
      .run(c, id, JSON.stringify(doc), imported);
  const ordinary = 'a'.repeat(24),
    admin = 'b'.repeat(24),
    archived = 'c'.repeat(24);
  const password = 'fixture-password-only',
    digest = await hash(password, 4);
  put('users', ordinary, { username: 'ordinary', password: digest });
  put('users', admin, { username: 'admin', password: digest });
  db.prepare('INSERT INTO admin_grants VALUES(?)').run(admin);
  put('knowledgeprofiles', 'd'.repeat(24), {
    profileName: 'Elle',
    persistentMessage: 'Answer briefly',
    knowledgeBase: 'The garden is cobalt.',
  });
  put(
    'chathistories',
    archived,
    { history: [{ role: 'user', content: 'Offline archived user fixture' }] },
    1,
  );
  const bind = (q, vals = []) => ({
    bind: (...args) => bind(q, args),
    first: async () => db.prepare(q).get(...vals) ?? null,
    all: async () => ({ results: db.prepare(q).all(...vals) }),
    run: async () => ({ meta: db.prepare(q).run(...vals) }),
  });
  const env = {
    ENVIRONMENT: 'staging',
    STAGING_KEY: 'test-only',
    JWT_SECRET: 'test-only-local-signing-secret',
    DAILY_LIMIT: '3',
    DB: { prepare: bind },
    RATE: { limit: async () => ({ success: true }) },
    AI: { run: async () => ({ choices: [{ message: { content: 'Cobalt' } }] }) },
  };
  const req = (path, { payload, cookie, gate = true, origin } = {}) => {
    const headers = {};
    if (gate) headers.Authorization = 'Bearer test-only';
    if (cookie) headers.Cookie = cookie;
    if (origin) headers.Origin = origin;
    if (payload) headers['content-type'] = 'application/json';
    return worker.fetch(
      new Request('https://elly.example/api' + path, {
        method: payload ? 'POST' : 'GET',
        headers,
        body: payload ? JSON.stringify(payload) : undefined,
      }),
      env,
    );
  };
  const login = async (name) => {
    const r = await req('/login', { payload: { username: name, password } });
    assert.equal(r.status, 200);
    const cookie = r.headers.get('set-cookie');
    assert.match(cookie, /Secure; HttpOnly; SameSite=Strict/);
    return cookie.split(';')[0];
  };
  return { req, login, db, env, archived };
}
test('anonymous, logged-in, and admin views maintain separate access', async (t) => {
  const { req, login } = await fixture(t);
  assert.equal((await req('/health', { gate: false })).status, 401);
  assert.equal((await req('/history')).status, 401);
  const ordinary = await login('ordinary');
  assert.equal((await req('/protected', { cookie: ordinary })).status, 200);
  assert.equal((await req('/history', { cookie: ordinary })).status, 403);
  const admin = await login('admin');
  assert.deepEqual(await (await req('/history', { cookie: admin })).json(), []);
  assert.equal((await req('/clear-history', { cookie: admin })).status, 405);
  assert.equal(
    (await req('/clear-history', { cookie: admin, payload: { confirm: 'no' } })).status,
    400,
  );
});
test('continuations are scoped per chat and imported conversations are unreachable', async (t) => {
  const { req, env, db, archived } = await fixture(t);
  const first = await (await req('/chat', { payload: { message: 'garden' } })).json();
  assert.equal(first.history.length, 2);
  const next = { chatId: first._id, message: 'again' };
  assert.equal((await req('/chat', { payload: next })).status, 403);
  assert.equal((await req('/protected', { cookie: 'token=' + first.continuation })).status, 401);
  const continuation = await new SignJWT({ scope: 'chat', chat: archived })
    .setProtectedHeader({ alg: 'HS256' })
    .sign(new TextEncoder().encode(env.JWT_SECRET));
  assert.equal(
    (await req('/chat', { payload: { message: 'again', chatId: archived, continuation } })).status,
    404,
  );
  assert.equal(
    (
      await req('/chat', {
        payload: { ...next, continuation },
        origin: 'https://elsewhere.example',
      })
    ).status,
    403,
  );
  const row = db.prepare('SELECT doc FROM documents WHERE id=?').get(first._id);
  const doc = JSON.parse(row.doc);
  doc.history[0]._id = { $oid: 'e'.repeat(24) };
  db.prepare('UPDATE documents SET doc=? WHERE id=?').run(JSON.stringify(doc), first._id);
  const last = await (
    await req('/chat', { payload: { ...next, continuation: first.continuation } })
  ).json();
  assert.equal(last.history.length, 4);
  assert.deepEqual(last.history[0]._id, doc.history[0]._id);
  assert.equal(db.prepare('SELECT calls FROM budget').get().calls, 2);
});
