// Keep the original canonical BSON document untouched in storage. Format JSON views
// like the Mongoose JSON that the old client consumes.
export function apiDocument(value) {
  if (Array.isArray(value)) return value.map(apiDocument);
  if (!value || typeof value !== "object") return value;
  const keys = Object.keys(value);
  if (keys.length === 1) {
    if (typeof value.$oid === "string") return value.$oid;
    if (value.$date !== undefined) {
      const date = new Date(
        typeof value.$date === "object"
          ? Number(value.$date.$numberLong)
          : value.$date,
      );
      return date.toISOString();
    }
    for (const key of ["$numberInt", "$numberLong", "$numberDouble"])
      if (typeof value[key] === "string") {
        const n = Number(value[key]);
        return Number.isFinite(n) &&
          (key !== "$numberLong" || Number.isSafeInteger(n))
          ? n
          : value[key];
      }
  }
  return Object.fromEntries(
    Object.entries(value).map(([k, v]) => [k, apiDocument(v)]),
  );
}
