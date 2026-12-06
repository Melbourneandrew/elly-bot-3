import { Effect, Schema } from 'effect';
import { fail } from './runtime';

const parse = Schema.decodeUnknownEffect(
  Schema.fromJsonString(Schema.Record(Schema.String, Schema.Unknown)),
);
const invalid = () => fail(400, 'Invalid JSON');
export const body = Effect.fn('Elly.readBody')(function* (req: Request) {
  if (!req.headers.get('content-type')?.startsWith('application/json'))
    return yield* fail(415, 'Expected JSON');
  const stream = req.body;
  if (!stream) return yield* fail(400, 'Missing body');
  return yield* Effect.acquireUseRelease(
    Effect.try({ try: () => stream.getReader(), catch: invalid }),
    (reader) =>
      Effect.gen(function* () {
        let n = 0,
          text = '';
        const decoder = new TextDecoder();
        for (;;) {
          const part = yield* Effect.tryPromise({ try: () => reader.read(), catch: invalid });
          if (part.done) break;
          const value: unknown = part.value;
          if (!(value instanceof Uint8Array)) return yield* invalid();
          n += value.byteLength;
          if (n > 160000) {
            yield* Effect.tryPromise({ try: () => reader.cancel(), catch: invalid });
            return yield* fail(413, 'Request too large');
          }
          text += decoder.decode(value, { stream: true });
        }
        return yield* parse(text + decoder.decode()).pipe(Effect.mapError(invalid));
      }),
    (reader) => Effect.sync(() => reader.releaseLock()),
  );
});
