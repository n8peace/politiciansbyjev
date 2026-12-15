import assert from "node:assert/strict";
import test from "node:test";
import { questionDescription, questionTitle } from "../lib/question-meta.ts";

test("question metadata names Jev's winner", () => {
  const title = questionTitle("Best president ever", "Abraham Lincoln");
  const description = questionDescription("Abraham Lincoln", "94%", "normal", ["George Washington"]);

  assert.equal(title, "Best president ever? Jev picks Abraham Lincoln");
  assert.equal(
    description,
    "Jev’s pick: Abraham Lincoln, 94% sure. Then George Washington. A silly free game: Jev scored all 100 US politicians. Its opinion, not fact.",
  );
});

test("question metadata keeps Jev says without a verdict", () => {
  assert.equal(questionTitle("Best president ever?", null), "Jev says: Best president ever?");
  assert.equal(
    questionDescription(null, null, null),
    "Jev’s answer to a question people ask a lot, scored across 100 famous US politicians. Jev’s opinion, not fact.",
  );
});

test("public-record metadata omits certainty", () => {
  assert.equal(
    questionDescription("Pete Buttigieg", "100%", "out"),
    "Jev’s pick: Pete Buttigieg, on the public record. A silly free game: Jev scored all 100 US politicians. Its opinion, not fact.",
  );
});

test("question metadata ends with the fixed sentence and has no long dashes", () => {
  const outputs = [
    questionTitle("Best president ever", "Abraham Lincoln"),
    questionTitle("Best president ever?", null),
    questionDescription("Abraham Lincoln", "94%", "normal", ["George Washington", "Barack Obama", "Joe Biden"]),
    questionDescription("Pete Buttigieg", "100%", "out"),
    questionDescription(null, null, null),
  ];

  assert.equal(
    outputs[2].endsWith("A silly free game: Jev scored all 100 US politicians. Its opinion, not fact."),
    true,
  );
  for (const output of outputs) assert.doesNotMatch(output, /[\u2013\u2014]/);
});
