# Politicians by Jev

**Ask a question and watch 100 famous American politicians float up or sink.** It's a silly game: an AI model called Jev scores all 100, and the top picks rise out of the pile.

**[Play it](https://www.natepeace.com/games/politicians-by-jev)** · [How it works](https://www.natepeace.com/games/politicians-by-jev/how-it-works)

<img src="preview/share-card.png" alt="A chart of politicians' faces under the question Who was America's best president? Abraham Lincoln is near the top, then George Washington and Franklin D. Roosevelt." width="720">

*Layout preview with sample scores. Real answers are Jev's opinion, not fact.*

It's for anyone who wants to play, and for developers who want a working example of [Jev](https://vercel.com/ai-gateway/models/jev), TypeSafe AI's decision model, on Vercel AI Gateway.

## Try it without installing anything

Ask from your terminal:

```bash
curl -s "https://politiciansbyjev.vercel.app/api/v1/ask?q=Best%20president%20ever&top=3"
```

You get back Jev's top picks with a score for each. On December 22, 2026, that was Abraham Lincoln (0.94), George Washington (0.9), and Franklin D. Roosevelt (0.88).

## Use it from an agent

- JSON API: `GET https://politiciansbyjev.vercel.app/api/v1/ask?q=Best%20president%20ever` (or `POST {"question": "..."}`)
- MCP server (Streamable HTTP): `https://politiciansbyjev.vercel.app/api/mcp`, tools `ask_jev` and `list_politicians`
- Same guardrails and rate limit (20 a minute) as the site; see [llms.txt](https://politiciansbyjev.vercel.app/llms.txt)

## Run it on your computer

You need [Node.js](https://nodejs.org). The page opens without a key, but asking a question needs one (see below):

```bash
git clone https://github.com/n8peace/politiciansbyjev
cd politiciansbyjev
npm install
npm run dev
```

Open http://localhost:3000. Asking a question needs access to Vercel AI Gateway, billed to your own Vercel account. Without it, you'll see "Jev didn't answer." There are two ways to add it:

- Put your own [AI Gateway key](https://vercel.com/docs/ai-gateway) in a file named `.env.local`, as `AI_GATEWAY_API_KEY=...`. Never commit that file.
- Or link the folder to a Vercel project of yours with `npx vercel link`, then run `npx vercel env pull .env.local`.

Run the tests with `npm test`. They don't need a key.

## Where things are

- Thresholds and verdict rules: `lib/verdict.ts` (80% sure, 55% thinks so, 40% best guess)
- Jev calls, question sorting, guardrails, and the shared 30-day answer store: `lib/answer.ts`
- Per-question share card: `app/og/route.tsx`
- The people: `data/politicians.json`; portraits saved by `node scripts/fetch-faces.mjs`

The live site serves its pages under natepeace.com, at the path in `lib/site.ts` (`BASE`). If you host your own copy, change that and the redirect in `next.config.ts`.

Something unclear or broken? [Open an issue](https://github.com/n8peace/politiciansbyjev/issues).

## License

Code: MIT (see `LICENSE`). Portraits: each under its own license, credited in [`CREDITS.md`](./CREDITS.md).
