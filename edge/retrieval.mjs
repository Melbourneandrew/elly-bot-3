// Existing Pinecone vectors were embedded with ada-002. Keep using that embedding space.
async function send(url, headers, data) {
  const res = await fetch(url, {
    method: "POST",
    headers: { ...headers, "content-type": "application/json" },
    body: JSON.stringify(data),
    signal: AbortSignal.timeout(25000),
  });
  if (!res.ok) throw Error("Retrieval provider unavailable");
  return res.json();
}
function pine(env) {
  const host = env.PINECONE_HOST || "";
  if (
    !/^[a-z0-9-]+(?:\.[a-z0-9-]+)*\.pinecone\.io$/.test(host) ||
    !env.PINECONE_API_KEY ||
    !env.OPENAI_API_KEY ||
    !env.PINECONE_NAMESPACE
  )
    throw Error("Retrieval settings unavailable");
  return "https://" + host;
}
async function embed(env, input) {
  const r = await send(
    "https://api.openai.com/v1/embeddings",
    { Authorization: "Bearer " + env.OPENAI_API_KEY },
    { input, model: "text-embedding-ada-002" },
  );
  const vectors = r.data
    .sort((a, b) => a.index - b.index)
    .map((x) => x.embedding);
  if (vectors.length !== input.length || vectors.some((v) => v.length !== 1536))
    throw Error("Embedding mismatch");
  return vectors;
}
export async function retrieve(env, query, profile, ns) {
  if (env.ENVIRONMENT === "staging")
    return profile.knowledgeBase.split(/\n\s*\n/).slice(0, 5);
  const host = pine(env),
    [vector] = await embed(env, [query]);
  const r = await send(
    host + "/query",
    { "Api-Key": env.PINECONE_API_KEY },
    {
      namespace: ns || env.PINECONE_NAMESPACE,
      vector,
      topK: 5,
      includeMetadata: true,
    },
  );
  return r.matches
    .map((m) => m.metadata?.text)
    .filter((x) => typeof x === "string");
}
export async function rebuild(env, knowledge) {
  if (env.ENVIRONMENT === "staging") return "fixture";
  const host = pine(env),
    ns = env.PINECONE_NAMESPACE + "-elly-" + crypto.randomUUID();
  const chunks = knowledge.split(/\n\s*\n/).filter((s) => s.trim());
  if (
    !chunks.length ||
    chunks.length > 100 ||
    chunks.some((t) => t.length > 12000)
  )
    throw Error("Unsupported knowledge size");
  for (let i = 0; i < chunks.length; i += 10) {
    const texts = chunks.slice(i, i + 10),
      values = await embed(env, texts);
    await send(
      host + "/vectors/upsert",
      { "Api-Key": env.PINECONE_API_KEY },
      {
        namespace: ns,
        vectors: texts.map((text, j) => ({
          id: String(i + j),
          values: values[j],
          metadata: { text },
        })),
      },
    );
  }
  // Change the serving namespace only once this new namespace becomes readable in full.
  for (let attempt = 0; attempt < 8; attempt++) {
    const r = await send(
      host + "/describe_index_stats",
      { "Api-Key": env.PINECONE_API_KEY },
      {},
    );
    if (
      r.namespaces?.[ns]?.vectorCount === chunks.length ||
      r.namespaces?.[ns]?.recordCount === chunks.length
    )
      return ns;
    await new Promise((r) => setTimeout(r, 750));
  }
  throw Error("Replacement index is not ready");
}
