# Politicians by Jev Roadmap

## Up next
Last refreshed: 2026-11-04

<!-- roadmap:matrix:start -->
| # | Item | Value / use case | Depends on | Owner | Status |
|---|---|---|---|---|---|
| 1 | Check and preview the first-screen branch: settled faces and a real example answer on the empty screen, tested on phone, tablet and desktop, plus reduced motion | A first-time visitor sees a real answer and a calm pile instead of an empty one, so more of them ask a question | none | Agent | done 2026-11-02 |
| 7 | A headless way in: a JSON API and an MCP server so agents can ask Jev and get the verdict, with the same guardrails and rate limit | Other people's agents (and Claude) can use Jev without the page; a second way questions get asked | none | Agent | done 2026-11-02 |
| 2 | Look at the preview (first screen, agent API, shared answer store) and say "go live" | The deploy rule is that Nate approves every production deploy | none | Nate | done 2026-11-02 |
| 3 | Ship it: merge to main, deploy to production, run the live guardrail checks, push to GitHub; $20/month AI budget and firewall rate limit (30/min per IP) set first | The live site and the open-source repo match, and the guardrails are proven on production | #2 | Agent | done 2026-11-02 |
| 8 | The weigh-in: after an answer, the pile pours into ten columns by score, a histogram made of all 100 faces with the picks in color at the top end; the share card shows the same | The moment only Jev has, at the payoff: every politician weighed at once, in one screenshot worth sending; lifts the design score from 7 toward 8 | none | Agent | done 2026-11-02 |
| 4 | Share Jev once with real people (default: the LinkedIn post the CMO drafted for Fri Nov 6) | Questions asked is "under 10, mostly tests"; the value rating reaches 7 when people share it | #3 | Nate | next |
| 10 | A method page (how Jev scores a question, with real numbers) and a public release log, for search and AI answers | AI assistants and Google cite specific, sourced pages; gives the site something only it has | none | Agent | done 2026-11-03 |
<!-- roadmap:matrix:end -->

## Headless plan

- **What:** agents ask Jev without the page. `GET/POST /api/v1/ask` returns JSON (status, top pick, every pick with probability and photo, the link, the share card); `/api/mcp` is an MCP server with `ask_jev` and `list_politicians`; `/llms.txt` describes both. Built and checked on preview (#7); live after Nate's yes.
- **Same rules as the site:** abuse and private-trait questions are refused, accusations only name people at 90% or higher, "openly gay" answers come only from the public-record list, and refusals never echo the question onto a card.
- **Cost per call:** about $0.00024 in Jev calls for a new question (5.6k input tokens); $0 for a repeat, since one answer per question is stored for 30 days and shared by the page, the API, MCP and share cards.
- **Abuse limits:** 20 requests a minute per IP, 140 characters per question, the daily cache. The per-IP limit is per server instance, not global. A bot sending 1 million distinct questions a day would cost about $240, so the backstop is a spend cap on Jev calls in the Vercel AI Gateway (Nate's account) plus a Vercel firewall rate-limit rule if traffic ever looks automated.
- **Not counted yet:** API and MCP asks don't fire the browser "Ask" event; count them server-side once the API sees real use.

## Later
- Listed in the official MCP Registry 2026-11-03 (io.github.n8peace/politiciansbyjev, Nate published it).
- Google Connected Apps (Search and Gemini): waitlist form submitted 2026-11-04 from nate@bananaintelligence.ai. Google writes only if Jev is picked. If picked, the listing fields and steps are in launch/LISTINGS.md.
- Dropped 2026-11-02: #9 "set up with your agent" (setup page, copy prompt, Cursor link). Nate: no real use case.
- Submit Jev! to madewithjev.com, the public gallery of Jev builds (Nate's call; it's public)

- Turbopack build breaks because the node_modules symlink points outside the repo; likely fix is setting `turbopack.root` in next.config. Webpack (`next build --webpack`) works.

## Shipped
| # | Item | Value / use case | Depends on | Owner | Status |
|---|---|---|---|---|---|
| 5 | Share cards, a how-it-works page, photo credits, SEO and a polish pass from four design critiques | Every answer is worth sharing and every claim on the page is one we can stand behind | none | Agent | done 2026-10-27 |
| 6 | Questions-asked counter (no cookies) and web analytics with a Share event | The north star number, questions asked, is now counted | none | Agent | done 2026-10-27 |
