import { agentGuide } from "@/lib/agent-guide";
import { countAgentDoor } from "@/lib/count";
import { SITE_URL } from "@/lib/site";

export function GET(req: Request) {
  countAgentDoor(req, "agents_md");
  return new Response(agentGuide(SITE_URL), {
    headers: {
      "Content-Type": "text/markdown; charset=utf-8",
      "Cache-Control": "public, max-age=3600",
    },
  });
}
