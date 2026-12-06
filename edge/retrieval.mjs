// Build a small BM25 index in memory from the complete active profile. There
// are no external databases, embeddings, telemetry, caches, or network calls.
const stop = new Set(
  "a an and are as at be by do does for from how i in is it me of on or s t that the their this to was what which who with you your".split(
    " ",
  ),
);
const words = (s) =>
  s
    .toLowerCase()
    .normalize("NFKD")
    .match(/[\p{L}\p{N}]+/gu)
    ?.filter((w) => w.length > 1 && !stop.has(w)) ?? [];
export function passages(text) {
  const chunks = [];
  let current = "";
  const flush = () => {
    if (current.trim()) chunks.push(current.trim());
    current = "";
  };
  for (const line of text.split(/\r?\n/)) {
    if (!line.trim()) {
      flush();
      continue;
    }
    for (const word of line.trim().split(/\s+/)) {
      if (current.length && current.length + word.length + 1 > 650) flush();
      current += (current ? " " : "") + word;
    }
  }
  flush();
  return chunks;
}
export function retrieve(query, profile) {
  const docs = passages(profile.knowledgeBase);
  if (!docs.length) return [];
  const terms = Array.from(new Set(words(query)));
  if (!terms.length) return [];
  const rows = docs.map((text, i) => {
    const tokens = words(text),
      freq = new Map();
    for (const w of tokens) freq.set(w, (freq.get(w) || 0) + 1);
    return { text, i, freq, len: tokens.length, score: 0 };
  });
  const avg = Math.max(1, rows.reduce((t, r) => t + r.len, 0) / rows.length);
  for (const term of terms) {
    const df = rows.reduce((t, r) => t + Number(r.freq.has(term)), 0);
    if (!df) continue;
    const idf = Math.log(1 + (rows.length - df + 0.5) / (df + 0.5));
    for (const r of rows) {
      const f = r.freq.get(term) || 0;
      if (f)
        r.score += (idf * f * 2.2) / (f + 1.2 * (0.25 + (0.75 * r.len) / avg));
    }
  }
  return rows
    .filter((r) => r.score > 0)
    .sort((a, b) => b.score - a.score || a.i - b.i)
    .slice(0, 5)
    .map((r) => r.text);
}
