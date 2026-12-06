import { Effect } from 'effect';
import { hash } from 'bcryptjs';
import { body } from './request';
import { identity } from './session';
import { apiDocument } from './views';
import { retrieve } from './retrieval';
import {
  Store,
  decodeDoc,
  profileRow,
  external,
  fail,
  insert,
  oid,
  reserve,
  res,
  str,
  unavailable,
  type Env,
} from './runtime';
export const admin = Effect.fn('Elly.admin')(function* (p: string, req: Request, env: Env) {
  const uid = yield* identity(env, req);
  if (p === '/protected' && req.method === 'GET') return res({ authenticated: true });
  const db = yield* Store;
  if (!(yield* db.first('SELECT user_id FROM admin_grants WHERE user_id=?', uid)))
    return yield* fail(403, 'Explicit admin grant required');
  if (p === '/knowledge' && req.method === 'GET') {
    const row = yield* profileRow();
    return res(apiDocument(row ? yield* decodeDoc(row.doc) : null));
  }
  if (p === '/history' && req.method === 'GET') {
    const rows = yield* db.all(
      "SELECT doc FROM documents WHERE collection='chathistories' AND imported=0 ORDER BY id",
    );
    return res(
      yield* Effect.forEach(rows, (row) => decodeDoc(row.doc).pipe(Effect.map(apiDocument))),
    );
  }
  if (p === '/clear-history') {
    if (req.method !== 'POST') return yield* fail(405, 'Explicit POST required');
    if ((yield* body(req)).confirm !== 'clear-history')
      return yield* fail(400, 'Confirmation required');
    yield* db.run("DELETE FROM documents WHERE collection='chathistories' AND imported=0");
    return res({ deleted: true });
  }
  if (p === '/signup' && req.method === 'POST') {
    const b = yield* body(req);
    if (!str(b.username, 128) || !str(b.password, 128) || b.password.length < 12)
      return yield* fail(400, 'Invalid account details');
    const id = oid(),
      password = b.password;
    yield* insert('users', id, {
      _id: { $oid: id },
      username: b.username,
      password: yield* external(() => hash(password, 10)),
    });
    return res({ success: true });
  }
  if (p === '/retrieve' && req.method === 'POST') {
    const b = yield* body(req);
    if (!str(b.query, 2000)) return yield* fail(400, 'Invalid query');
    yield* reserve(env.DAILY_LIMIT);
    const row = yield* profileRow();
    if (!row) return yield* unavailable();
    const doc = yield* decodeDoc(row.doc);
    if (typeof doc.knowledgeBase !== 'string') return yield* unavailable();
    return res(retrieve(b.query, { knowledgeBase: doc.knowledgeBase }));
  }
  if ((p === '/upsert' || p === '/add-knowledge') && req.method === 'POST') {
    const b = yield* body(req),
      row = yield* profileRow();
    if (!row) return yield* fail(404, 'Profile missing');
    const doc = yield* decodeDoc(row.doc);
    const kb = p === '/upsert' ? b.knowledge || doc.knowledgeBase : b.knowledgeBase;
    if (!str(kb, 120000) || (p === '/add-knowledge' && !str(b.persistentMessage, 6000)))
      return yield* fail(400, 'Invalid knowledge');
    yield* reserve(env.DAILY_LIMIT);
    const updated = {
      ...doc,
      knowledgeBase: kb,
      ...(p === '/add-knowledge' ? { persistentMessage: b.persistentMessage } : {}),
    };
    yield* db.run(
      "UPDATE documents SET doc=?,revision=revision+1 WHERE collection='knowledgeprofiles' AND id=?",
      JSON.stringify(updated),
      row.id,
    );
    return res({ success: true });
  }
  return yield* fail(404, 'Unknown endpoint');
});
