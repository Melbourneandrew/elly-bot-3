import { test } from "node:test";
import assert from "node:assert/strict";
import { retrieve, rebuild } from "./retrieval.mjs";
test("staging only uses fixture text and cannot write to Pinecone", async () => {
  const env = { ENVIRONMENT: "staging" },
    profile = { knowledgeBase: "hello\n\nworld" };
  assert.deepEqual(await retrieve(env, "?", profile), ["hello", "world"]);
  assert.equal(await rebuild(env, "replacement"), "fixture");
});
test("production retrieval fails closed without the original provider configuration", async () => {
  await assert.rejects(
    retrieve({ ENVIRONMENT: "production" }, "?", { knowledgeBase: "fixture" }),
  );
  await assert.rejects(rebuild({ ENVIRONMENT: "production" }, "knowledge"));
});
test("legacy vector space and namespace are preserved", async (t) => {
  const seen = [];
  t.mock.method(globalThis, "fetch", async (url, options) => {
    seen.push([url, JSON.parse(options.body)]);
    return Response.json(
      seen.length === 1
        ? { data: [{ index: 0, embedding: Array(1536).fill(0) }] }
        : { matches: [{ metadata: { text: "from original namespace" } }] },
    );
  });
  const env = {
    ENVIRONMENT: "production",
    PINECONE_HOST: "index.example.pinecone.io",
    PINECONE_API_KEY: "fixture",
    OPENAI_API_KEY: "fixture",
    PINECONE_NAMESPACE: "original",
  };
  assert.deepEqual(await retrieve(env, "hello", {}), [
    "from original namespace",
  ]);
  assert.equal(seen[0][1].model, "text-embedding-ada-002");
  assert.equal(seen[1][1].namespace, "original");
});
