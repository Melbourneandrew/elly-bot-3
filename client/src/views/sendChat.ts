import { Data, Effect, Schema } from 'effect';

const replySchema = Schema.Struct({
  _id: Schema.String,
  continuation: Schema.String,
  history: Schema.Array(
    Schema.Struct({ role: Schema.Literals(['user', 'assistant']), content: Schema.String }),
  ),
});
export type Message = (typeof replySchema.Type.history)[number];
export interface Conversation {
  readonly chatId: string;
  readonly continuation: string;
}

class ChatUnavailable extends Data.TaggedError('ChatUnavailable') {}
const unavailable = () => new ChatUnavailable();

// Continuation credentials stay in component memory and are sent only to the same-origin endpoint.
export const sendChat = Effect.fn('Elly.sendChat')(function* (
  message: string,
  conversation: Conversation | null,
  request: typeof fetch = fetch,
) {
  const response = yield* Effect.tryPromise({
    try: (signal) =>
      request('/api/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal,
        body: JSON.stringify({ message, ...conversation }),
      }),
    catch: unavailable,
  });
  if (!response.ok) return yield* unavailable();
  const body = yield* Effect.tryPromise({
    try: (): Promise<unknown> => response.json(),
    catch: unavailable,
  });
  return yield* Schema.decodeUnknownEffect(replySchema)(body).pipe(Effect.mapError(unavailable));
});
