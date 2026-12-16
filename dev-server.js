// Local dev server: `npm run dev`, then open http://localhost:3000
// Put ANTHROPIC_API_KEY in .env.local (see .env.example) to get real results.

import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.dirname(fileURLToPath(import.meta.url));
const PORT = Number(process.env.PORT) || 3000;

const envFile = path.join(root, '.env.local');
if (fs.existsSync(envFile)) {
  for (const line of fs.readFileSync(envFile, 'utf8').split('\n')) {
    const m = line.match(/^\s*([A-Z_]+)\s*=\s*(.*?)\s*$/);
    if (m && m[2] && !process.env[m[1]]) process.env[m[1]] = m[2];
  }
}
const research = (await import('./api/research.js')).default;

http.createServer(async (req, res) => {
  res.status = c => { res.statusCode = c; return res; };
  res.json = b => { res.setHeader('content-type', 'application/json'); res.end(JSON.stringify(b)); return res; };
  try {
    if (req.url.startsWith('/api/research')) {
      let raw = ''; for await (const c of req) raw += c;
      try { req.body = raw ? JSON.parse(raw) : {}; } catch { req.body = {}; }
      return await research(req, res);
    }
    const file = path.join(root, 'public', req.url === '/' ? 'index.html' : path.normalize(req.url).replace(/^(\.\.[/\\])+/, ''));
    if (!file.startsWith(path.join(root, 'public')) || !fs.existsSync(file)) { res.statusCode = 404; return res.end('Not found'); }
    res.setHeader('content-type', file.endsWith('.html') ? 'text/html; charset=utf-8' : 'application/octet-stream');
    fs.createReadStream(file).pipe(res);
  } catch (e) { console.error(e); res.statusCode = 500; res.end('error'); }
}).listen(PORT, () => {
  console.log(`Trend Radar running at http://localhost:${PORT}`);
  if (!process.env.ANTHROPIC_API_KEY) console.log('No ANTHROPIC_API_KEY found: add it to .env.local to get real results.');
});
