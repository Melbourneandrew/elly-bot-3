import test from "node:test";
import assert from "node:assert/strict";
import { passages, retrieve } from "./retrieval.mjs";
test("all normalized source text survives chunking, including the tail", () => {
  const text =
    "One garden.\n\n" +
    "Copper leaves in the autumn. ".repeat(60) +
    "\n\nThe final garden grows blue orchids.";
  assert.equal(passages(text).join(" "), text.trim().split(/\s+/).join(" "));
  assert.match(
    retrieve("Which garden grows orchids?", { knowledgeBase: text })[0],
    /blue orchids/,
  );
});
test("term frequency and specificity rank relevant passages; an unrelated query has no result", () => {
  const profile = {
    knowledgeBase:
      "The road makes a bend.\n\nBananas on the road.\n\nA road with silver leaves.",
  };
  assert.deepEqual(retrieve("Where are the bananas?", profile), [
    "Bananas on the road.",
  ]);
  assert.deepEqual(retrieve("unicorn", profile), []);
});

test("an exact legacy Q&A stays paired even when its answer spans multiple passages", () => {
  const text =
    "Q: Where is the trail?\nA: Beyond the orchard. " +
    "More details. ".repeat(90);
  assert.match(
    retrieve("Where is the trail", { knowledgeBase: text })[0],
    /Beyond the orchard/,
  );
});
