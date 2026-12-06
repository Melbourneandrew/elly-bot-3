import assert from 'node:assert/strict';
import test from 'node:test';
import { Effect } from 'effect';
import { sendChat } from '../src/views/sendChat.ts';
test('sends a continuation only to the same-origin chat endpoint and validates the reply', async () => {
  const prior = { chatId: 'id', continuation: 'fixture-token' };
  const data = {
    _id: 'id',
    continuation: 'new-fixture',
    history: [{ role: 'assistant', content: 'Hello' }],
  };
  const result = await Effect.runPromise(
    sendChat('Hi', prior, async (url, init) => {
      assert.equal(url, '/api/chat');
      assert.deepEqual(JSON.parse(init.body), { message: 'Hi', ...prior });
      return Response.json(data);
    }),
  );
  assert.deepEqual(result, data);
  for (const response of [
    new Response(null, { status: 403 }),
    Response.json({ ...data, history: [{ role: 'system', content: 'private' }] }),
  ]) {
    const failure = await Effect.runPromise(
      Effect.flip(sendChat('Hi', null, async () => response)),
    );
    assert.equal(failure._tag, 'ChatUnavailable');
  }
});
