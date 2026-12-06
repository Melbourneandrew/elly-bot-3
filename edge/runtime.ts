import { Context, Data, Effect, Layer, Schema } from 'effect';

export interface Env {
  readonly DB: D1Database;
  readonly AI: Ai;
  readonly ASSETS: Fetcher;
  readonly RATE: RateLimit;
  readonly MODEL: '@cf/google/gemma-4-26b-a4b-it';
  readonly DAILY_LIMIT: string;
  readonly ENVIRONMENT: string;
  readonly GATEWAY: string;
  readonly JWT_SECRET: string;
  readonly STAGING_KEY?: string;
}
export class ApiError extends Data.TaggedError('ApiError')<{
  readonly status: number;
  readonly message: string;
}> {}
export const fail = (status: number, message: string) => new ApiError({ status, message });
export const unavailable = () => fail(503, 'Temporarily unavailable');
export const external = <A>(operation: () => Promise<A>) =>
  Effect.tryPromise({ try: operation, catch: unavailable });
export const str = (x: unknown, max: number): x is string =>
  typeof x === 'string' && x.trim().length > 0 && x.length <= max;
export const res = (data: unknown, status = 200, headers: Record<string, string> = {}) =>
  Response.json(data, {
    status,
    headers: { 'cache-control': 'no-store', 'x-content-type-options': 'nosniff', ...headers },
  });
export const oid = () =>
  Array.from(crypto.getRandomValues(new Uint8Array(12)), (v) =>
    v.toString(16).padStart(2, '0'),
  ).join('');
export interface Row {
  id: string;
  doc: string;
  revision: number;
  imported: number;
}
const record = Schema.Record(Schema.String, Schema.Unknown);
export const decodeDoc = (doc: string) =>
  Schema.decodeUnknownEffect(Schema.fromJsonString(record))(doc).pipe(Effect.mapError(unavailable));
export class Store extends Context.Service<
  Store,
  {
    readonly first: <A = Row>(
      sql: string,
      ...params: (string | number)[]
    ) => Effect.Effect<A | null, ApiError>;
    readonly all: <A = Row>(
      sql: string,
      ...params: (string | number)[]
    ) => Effect.Effect<A[], ApiError>;
    readonly run: (sql: string, ...params: (string | number)[]) => Effect.Effect<number, ApiError>;
  }
>()('@elly/Store') {}
export function storeLayer(db: D1Database) {
  const stmt = (sql: string, params: (string | number)[]) =>
    params.length ? db.prepare(sql).bind(...params) : db.prepare(sql);
  return Layer.succeed(Store, {
    first: <A>(sql: string, ...params: (string | number)[]) =>
      external(() => stmt(sql, params).first<A>()),
    all: <A>(sql: string, ...params: (string | number)[]) =>
      external(() => stmt(sql, params).all<A>()).pipe(Effect.map((r) => r.results)),
    run: (sql: string, ...params: (string | number)[]) =>
      external(() => stmt(sql, params).run()).pipe(Effect.map((r) => r.meta.changes)),
  });
}
export const profileRow = Effect.fn('Elly.getProfile')(function* () {
  const db = yield* Store;
  return yield* db.first(
    "SELECT id,doc,revision FROM documents WHERE collection='knowledgeprofiles' AND json_extract(doc,'$.profileName')='Elle' LIMIT 1",
  );
});
export const find = Effect.fn('Elly.findDocument')(function* (collection: string, id: string) {
  const db = yield* Store;
  return yield* db.first(
    'SELECT doc,revision,imported FROM documents WHERE collection=? AND id=?',
    collection,
    id,
  );
});
export const insert = Effect.fn('Elly.insertDocument')(function* (
  collection: string,
  id: string,
  doc: unknown,
) {
  const db = yield* Store;
  return yield* db.run(
    'INSERT INTO documents(collection,id,doc) VALUES(?,?,?)',
    collection,
    id,
    JSON.stringify(doc),
  );
});
export const reserve = Effect.fn('Elly.reserveGeneration')(function* (limit: string) {
  const db = yield* Store;
  const changes = yield* db.run(
    "INSERT INTO budget VALUES(date('now'),1) ON CONFLICT(day) DO UPDATE SET calls=calls+1 WHERE calls<?",
    Number(limit),
  );
  if (!changes) return yield* fail(429, 'Daily usage reached');
});
