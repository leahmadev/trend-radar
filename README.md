# Trend Radar

An AI trend research tool. Type a product, category or topic and get what's rising, what's fading, who's driving it and what it means for a product team, plus the brands leading it and a few to watch. Or upload up to 4 product photos and ask which one is more on trend: you get side-by-side cards with trend scores, plus an audience snapshot comparing age, gender and top markets for each product.

Built by Leah Ma as a portfolio project.

## How it works

- `public/index.html` is the whole front end: plain HTML, CSS and JavaScript, no build step.
- `api/research.js` is a Vercel serverless function. It sends the question (and photos, resized to 1024px in the browser) to Claude with web search turned on, and returns structured JSON that the page renders as cards and charts.
- The prompts live on the server (`api/_prompts.js`), so the endpoint only does trend research and can't be used as a general AI proxy.

Audience numbers are AI estimates, labelled as directional on the page, not measured data.

## Run locally

```bash
cp .env.example .env.local   # then paste your Anthropic API key into it
npm run dev                  # http://localhost:3000
```

No dependencies to install. Node 18 or newer.

## Deploy

1. Import this repo in Vercel (no framework, default settings).
2. Add `ANTHROPIC_API_KEY` under Settings → Environment Variables, then redeploy.
3. In the Anthropic Console, set a monthly spend limit. The per-IP rate limit in the API is best-effort only.
