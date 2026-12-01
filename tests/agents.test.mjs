import assert from "node:assert/strict";
import test from "node:test";
import { recordAgentUse } from "../lib/agents.ts";

test("an agent door hit records agent_use, but a monitor hit does not", () => {
  const events = [];
  const emit = (name, props) => events.push({ name, props });

  recordAgentUse(
    new Request("https://politiciansbyjev.vercel.app/api/mcp", {
      headers: { "user-agent": "Claude-User (claude-code/2.1)" },
    }),
    "mcp",
    emit,
  );
  recordAgentUse(
    new Request("https://politiciansbyjev.vercel.app/api/v1/ask", {
      headers: { "user-agent": "Spooky Particles monitor" },
    }),
    "api",
    emit,
  );

  assert.deepEqual(events, [{ name: "agent_use", props: { door: "mcp", agent: "claude" } }]);
});
