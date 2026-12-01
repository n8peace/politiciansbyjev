import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

test("the Jev page links to New Earth with its campaign tag", () => {
  const page = readFileSync(new URL("../app/components/Pile.tsx", import.meta.url), "utf8");
  assert.ok(page.includes('href="https://natepeace.com/games/new-earth/?ct=jev-next"'));
});
