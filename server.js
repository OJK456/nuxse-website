const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');

const ROOT = path.join(__dirname, 'public');
const PORT = Number(process.env.PORT || 3000);
const HOST = process.env.HOST || '0.0.0.0';
const MODEL = process.env.OPENAI_MODEL || 'gpt-6.2-sol';
const MAX_BODY = 24_000;
const sessions = new Map();
const mime = { '.html':'text/html; charset=utf-8', '.css':'text/css; charset=utf-8', '.js':'text/javascript; charset=utf-8', '.svg':'image/svg+xml', '.png':'image/png', '.jpg':'image/jpeg', '.ico':'image/x-icon', '.json':'application/json; charset=utf-8', '.webp':'image/webp', '.exe':'application/vnd.microsoft.portable-executable' };

function send(res, status, data, headers={}) {
  res.writeHead(status, { 'Content-Type':'application/json; charset=utf-8', 'Cache-Control':'no-store', 'X-Content-Type-Options':'nosniff', 'Referrer-Policy':'strict-origin-when-cross-origin', ...headers });
  res.end(JSON.stringify(data));
}
function readBody(req) {
  return new Promise((resolve, reject) => {
    let body='';
    req.on('data', chunk => { body += chunk; if (body.length > MAX_BODY) { reject(new Error('Request too large')); req.destroy(); } });
    req.on('end', () => { try { resolve(JSON.parse(body || '{}')); } catch { reject(new Error('Invalid JSON')); } });
    req.on('error', reject);
  });
}
function extractText(response) {
  if (typeof response.output_text === 'string' && response.output_text.trim()) return response.output_text.trim();
  const parts=[];
  for (const item of response.output || []) for (const content of item.content || []) if (content.type === 'output_text' && content.text) parts.push(content.text);
  return parts.join('\n').trim();
}
const systemPrompt = `You are NUXSE Support, the friendly support agent for NUXSE BOOSTER, a Windows gaming optimization utility. Be concise, practical, and honest. Help with installation, Windows troubleshooting, app navigation, safe optimization, backups and undo. Never claim a tweak guarantees FPS gains. Warn users before risky system changes; recommend creating a restore point and changing one setting at a time. Do not tell users to disable Microsoft Defender, firewall, or essential security updates. If asked about unsupported features, say so. The current public app version is 1.2.4. Direct users to the official Discord configured on the website for human support; do not invent an invite URL. You cannot remotely control their PC or inspect their hardware.`;

async function chat(req, res) {
  const ip = (req.headers['x-forwarded-for'] || req.socket.remoteAddress || 'unknown').split(',')[0].trim();
  const now = Date.now();
  const bucket = sessions.get(ip) || { count:0, reset:now+60_000 };
  if (now > bucket.reset) { bucket.count=0; bucket.reset=now+60_000; }
  bucket.count++; sessions.set(ip,bucket);
  if (bucket.count > 18) return send(res, 429, { error:'Too many messages. Please wait a minute and try again.' });
  let body;
  try { body = await readBody(req); } catch (e) { return send(res, 400, { error:e.message }); }
  const messages = Array.isArray(body.messages) ? body.messages.slice(-12) : [];
  const clean = messages.map(m => ({ role: m.role === 'assistant' ? 'assistant' : 'user', content: String(m.content || '').slice(0,3000) })).filter(m => m.content.trim());
  if (!clean.length || clean[clean.length-1].role !== 'user') return send(res, 400, { error:'Please enter a message.' });
  if (!process.env.OPENAI_API_KEY) return send(res, 503, { error:'The AI agent is not connected yet. The site owner must add OPENAI_API_KEY on the website server.' });
  try {
    const upstream = await fetch('https://api.openai.com/v1/responses', {
      method:'POST',
      headers:{ 'Authorization':`Bearer ${process.env.OPENAI_API_KEY}`, 'Content-Type':'application/json' },
      body:JSON.stringify({ model:MODEL, instructions:systemPrompt, input:clean, max_output_tokens:700 })
    });
    const data = await upstream.json().catch(() => ({}));
    if (!upstream.ok) {
      console.error('AI provider error:', upstream.status, data.error?.message || 'unknown');
      return send(res, 502, { error:'The AI service could not answer right now. Please try again shortly.' });
    }
    const answer = extractText(data);
    if (!answer) return send(res, 502, { error:'The AI service returned an empty answer. Please try again.' });
    return send(res, 200, { answer });
  } catch (e) {
    console.error('AI request failed:', e.message);
    return send(res, 502, { error:'Could not reach the AI service. Check the server connection and try again.' });
  }
}

const server = http.createServer(async (req,res) => {
  if (req.method === 'POST' && req.url === '/api/chat') return chat(req,res);
  if (req.method === 'GET' && req.url === '/api/status') return send(res,200,{ ok:true, aiConfigured:Boolean(process.env.OPENAI_API_KEY), version:'1.0.0' });
  if (req.method !== 'GET' && req.method !== 'HEAD') return send(res,405,{ error:'Method not allowed' });
  let pathname;
  try { pathname = decodeURIComponent(new URL(req.url,'http://localhost').pathname); } catch { res.writeHead(400); return res.end('Bad request'); }
  if (pathname === '/') pathname = '/index.html';
  const file = path.resolve(ROOT, '.' + pathname);
  if (!file.startsWith(ROOT + path.sep) && file !== path.join(ROOT,'index.html')) { res.writeHead(403); return res.end('Forbidden'); }
  fs.stat(file,(err,stat) => {
    if (err || !stat.isFile()) { res.writeHead(404,{'Content-Type':'text/plain; charset=utf-8'}); return res.end('Not found'); }
    res.writeHead(200, { 'Content-Type':mime[path.extname(file).toLowerCase()] || 'application/octet-stream', 'X-Content-Type-Options':'nosniff', 'Referrer-Policy':'strict-origin-when-cross-origin', 'Cache-Control':path.extname(file)==='.html'?'no-cache':'public, max-age=3600' });
    if (req.method === 'HEAD') return res.end();
    fs.createReadStream(file).pipe(res);
  });
});
server.listen(PORT,HOST,() => console.log(`NUXSE website running at http://localhost:${PORT}`));
