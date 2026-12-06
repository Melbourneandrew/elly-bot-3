// Keep the original canonical BSON document untouched in storage. Format JSON views
// like the Mongoose JSON that the old client consumes.
const isDocument = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);
export function apiDocument(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(apiDocument);
  if (!isDocument(value)) return value;
  const record = value;
  const keys = Object.keys(record);
  if (keys.length === 1) {
    if (typeof record.$oid === 'string') return record.$oid;
    const date = record.$date;
    if (typeof date === 'string' || typeof date === 'number') return new Date(date).toISOString();
    if (isDocument(date) && typeof date.$numberLong === 'string')
      return new Date(Number(date.$numberLong)).toISOString();
    for (const key of ['$numberInt', '$numberLong', '$numberDouble'])
      if (typeof record[key] === 'string') {
        const n = Number(record[key]);
        return Number.isFinite(n) && (key !== '$numberLong' || Number.isSafeInteger(n))
          ? n
          : record[key];
      }
  }
  return Object.fromEntries(Object.entries(record).map(([k, v]) => [k, apiDocument(v)]));
}
