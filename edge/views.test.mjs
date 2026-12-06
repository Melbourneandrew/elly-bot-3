import test from "node:test";
import assert from "node:assert/strict";
import { apiDocument } from "./views.mjs";
test("public view uses legacy ObjectId and ISO date strings without mutating canonical stored data", () => {
  const raw = {
    _id: { $oid: "a".repeat(24) },
    initiatedAt: { $date: { $numberLong: "1704067200000" } },
    history: [{ _id: { $oid: "b".repeat(24) }, content: "hi" }],
    __v: { $numberInt: "7" },
  };
  const copy = JSON.stringify(raw);
  assert.deepEqual(apiDocument(raw), {
    _id: "a".repeat(24),
    initiatedAt: "2024-01-01T00:00:00.000Z",
    history: [{ _id: "b".repeat(24), content: "hi" }],
    __v: 7,
  });
  assert.equal(JSON.stringify(raw), copy);
});
