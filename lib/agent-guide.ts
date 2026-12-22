export function agentGuide(siteUrl: string) {
  return `# Jev! agent guide

Ask any question about America’s 100 most famous politicians. Jev scores all 100 and returns its pick. Jev’s opinion, not fact.

## Fastest path: JSON

- GET ${siteUrl}/api/v1/ask?q=Best%20president%20ever&top=5
- POST ${siteUrl}/api/v1/ask with JSON {"question": "Who has the best hair?"}

The response has a status of answered, nobody, or refused. An answered response includes the top pick, picks with probabilities, a page link, and a share card. Omit top to return all picks, or set it from 1 to 100 for a smaller response.

## MCP

Connect to ${siteUrl}/api/mcp with Streamable HTTP. Use ask_jev(question) to ask or list_politicians() to see the roster.

## Limits and safety

- Questions can be up to 140 characters.
- The limit is 20 requests a minute per IP.
- Questions about abuse or private traits are refused.
- Accusations only name people Jev scores at 90% or higher.
- The same question returns the same stored answer for 30 days.
`;
}
