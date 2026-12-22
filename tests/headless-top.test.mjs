import assert from "node:assert/strict";
import test from "node:test";
import { compactHeadless } from "../lib/headless-top.ts";

const answered = {
  status: "answered",
  top: { id: "a" },
  picks: [{ id: "a" }, { id: "b" }, { id: "c" }],
};

test("top limits answered picks without changing the default response", () => {
  assert.equal(compactHeadless(answered, "2").picks.length, 2);
  assert.equal(compactHeadless(answered, null).picks.length, 3);
  assert.equal(compactHeadless(answered, "0").picks.length, 3);
  assert.equal(compactHeadless(answered, "101").picks.length, 3);
});

test("top leaves non-answer responses unchanged", () => {
  const refused = { status: "refused", note: "No." };
  assert.equal(compactHeadless(refused, "2"), refused);
});
