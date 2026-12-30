import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

test("a shared question starts when the settled pile is ready, without a fixed wait", () => {
  const page = readFileSync(new URL("../app/components/Pile.tsx", import.meta.url), "utf8");
  const start = page.indexOf("// Shared links (?q=...)");
  const end = page.indexOf("// Tooltips from a tap", start);
  const initialAsk = page.slice(start, end);
  assert.ok(initialAsk.includes("if (!initialQuestion || !ready) return;"));
  assert.ok(!initialAsk.includes("setTimeout"));
});
