// POST /api/research
//   { kind: "topic",   q }                      -> trend report JSON
//   { kind: "compare", q, n, images: [base64] } -> product comparison JSON
// Calls Claude with web search, and with the product photos for comparisons.

import { topicPrompt, cmpPrompt } from './_prompts.js';

const MAX_IMAGES = 4;
const MAX_IMAGE_B64 = 2_000_000; // ~1.5 MB per photo (the page resizes to 1024px first)

// Best-effort per-IP limit. Serverless instances don't share memory, so this only slows abuse down;
// set a monthly spend limit in the Anthropic Console as the real safety net.
const hits = new Map();
const LIMIT = Number(process.env.RATE_LIMIT_PER_HOUR) || 20;
function limited(ip) {
  const now = Date.now(), list = (hits.get(ip) || []).filter(t => now - t < 3600_000);
  list.push(now); hits.set(ip, list);
  return list.length > LIMIT;
}

export default async function handler(req, res) {
  if (req.method !== 'POST') return res.status(405).json({ error: 'method_not_allowed' });
  if (!process.env.ANTHROPIC_API_KEY) return res.status(500).json({ error: 'missing_api_key' });

  const ip = String(req.headers['x-forwarded-for'] || req.socket?.remoteAddress || '').split(',')[0].trim();
  if (limited(ip)) return res.status(429).json({ error: 'rate_limited' });

  const b = req.body || {};
  const q = typeof b.q === 'string' ? b.q.trim().slice(0, 200) : '';
  const images = Array.isArray(b.images) ? b.images : [];
  let prompt, content = [];

  if (b.kind === 'compare') {
    if (!images.length || images.length > MAX_IMAGES ||
        images.some(x => typeof x !== 'string' || x.length > MAX_IMAGE_B64 || !/^[A-Za-z0-9+/=]+$/.test(x))) {
      return res.status(400).json({ error: 'bad_images' });
    }
    content = images.map(data => ({ type: 'image', source: { type: 'base64', media_type: 'image/jpeg', data } }));
    prompt = cmpPrompt(q || (images.length > 1 ? 'Which of these is more on trend?' : 'Is this on trend?'), images.length);
  } else if (b.kind === 'topic') {
    if (q.length < 2) return res.status(400).json({ error: 'bad_query' });
    prompt = topicPrompt(q);
  } else {
    return res.status(400).json({ error: 'bad_kind' });
  }
  content.push({ type: 'text', text: prompt });

  const r = await fetch('https://api.anthropic.com/v1/messages', {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      'x-api-key': process.env.ANTHROPIC_API_KEY.trim(),
      'anthropic-version': '2023-06-01',
    },
    body: JSON.stringify({
      model: process.env.ANTHROPIC_MODEL || 'claude-sonnet-5-5',
      max_tokens: 3000,
      tools: process.env.WEB_SEARCH === 'off' ? undefined
        : [{ type: 'web_search_20250305', name: 'web_search', max_uses: 4 }],
      messages: [{ role: 'user', content }],
    }),
  });

  if (r.status === 429) return res.status(429).json({ error: 'rate_limited' });
  if (!r.ok) {
    console.error('Anthropic error', r.status, await r.text());
    return res.status(502).json({ error: 'ai_failed' });
  }

  const data = await r.json();
  // With web search the reply mixes tool blocks and text; the JSON is in the text blocks.
  const text = (data.content || []).filter(c => c.type === 'text').map(c => c.text).join('');
  const a = text.indexOf('{'), z = text.lastIndexOf('}');
  try {
    return res.status(200).json(JSON.parse(text.slice(a, z + 1)));
  } catch {
    console.error('Unparseable reply', text.slice(0, 500));
    return res.status(502).json({ error: 'bad_reply' });
  }
}
