import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { agentGuide } from "../lib/agent-guide.ts";

test("agents.md gives agents a direct path to ask Jev", () => {
  const guide = agentGuide("https://politiciansbyjev.vercel.app");

  assert.match(guide, /\/api\/v1\/ask\?q=/);
  assert.match(guide, /POST .*\/api\/v1\/ask with JSON \{"question":/);
  assert.match(guide, /\/api\/mcp/);
  assert.match(guide, /20 requests a minute/);
});

test("the game HTML advertises agents.md", () => {
  const layout = readFileSync(new URL("../app/layout.tsx", import.meta.url), "utf8");

  assert.match(layout, /"text\/markdown": at\("\/agents\.md"\)/);
});
