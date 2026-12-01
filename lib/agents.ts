export type AgentClient = "claude" | "chatgpt" | "gemini" | "cursor" | "grok" | "perplexity" | "other";
export type AgentDoor = "mcp" | "api" | "agents_md" | "llms_txt" | "setup_md" | "md_twin" | "feed";
export type AgentUseProps = { door: AgentDoor; agent: AgentClient };

/** Which AI app a request came from, read from its User-Agent. */
export function agentClient(userAgent: string | null): AgentClient {
  const ua = userAgent ?? "";
  if (/claude|anthropic/i.test(ua)) return "claude";
  if (/openai|chatgpt/i.test(ua)) return "chatgpt";
  if (/gemini|google/i.test(ua)) return "gemini";
  if (/cursor/i.test(ua)) return "cursor";
  if (/grok|xai/i.test(ua)) return "grok";
  if (/perplexity/i.test(ua)) return "perplexity";
  return "other";
}

/** Team checks and uptime monitors should not look like agent use. */
export function shouldCountAgentUse(req: Request): boolean {
  if (new URL(req.url).searchParams.get("notrack") === "1") return false;
  return !/spooky|monitor|uptime|healthcheck/i.test(req.headers.get("user-agent") ?? "");
}

/** Records one event for one counted agent door hit. */
export function recordAgentUse(
  req: Request,
  door: AgentDoor,
  emit: (name: "agent_use", props: AgentUseProps) => void,
) {
  if (!shouldCountAgentUse(req)) return;
  emit("agent_use", { door, agent: agentClient(req.headers.get("user-agent")) });
}
