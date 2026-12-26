import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { reasonForWinner } from "../lib/reason.ts";

const roster = JSON.parse(readFileSync(new URL("../data/politicians.json", import.meta.url), "utf8"));
const byId = new Map(roster.map((person) => [person.id, person]));
const scores = { "abraham-lincoln": 0.94, "george-washington": 0.89 };

test("explains a winner only when the question matches a roster fact", () => {
  assert.equal(
    reasonForWinner("Best president ever", byId.get("abraham-lincoln"), scores, "normal", "opinion"),
    "Why: Jev scored this 16th President 5 points above the next closest politician.",
  );
  assert.equal(
    reasonForWinner("Who would be funniest at dinner?", byId.get("abraham-lincoln"), scores, "normal", "opinion"),
    "Why: Jev scored Abraham Lincoln 5 points above the next closest politician.",
  );
});

test("explains a tied top score without inventing a margin", () => {
  assert.equal(
    reasonForWinner(
      "Best president ever",
      byId.get("abraham-lincoln"),
      { ...scores, "george-washington": 0.94 },
      "normal",
      "opinion",
    ),
    "Why: This 16th President tied for Jev’s top score.",
  );
});

test("never explains sensitive or private-trait answers", () => {
  const winner = byId.get("abraham-lincoln");
  assert.equal(reasonForWinner("Which president committed a crime?", winner, scores, "strict", "crime"), null);
  assert.equal(reasonForWinner("Which president is racist?", winner, scores, "strict", "bigotry"), null);
  assert.equal(reasonForWinner("Which president was openly gay?", winner, scores, "out", "out"), null);
  assert.equal(reasonForWinner("Which president is secretly gay?", winner, scores, "normal", "private"), null);
  assert.equal(reasonForWinner("Best president ever", undefined, {}, "normal", "opinion"), null);
});
