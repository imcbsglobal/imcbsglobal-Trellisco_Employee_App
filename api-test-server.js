const http = require('http');
const https = require('https');
const fs = require('fs');
const path = require('path');

const PORT = 8080;
const API_BASE = 'trellisco.in';

const MIME = {
  '.html': 'text/html',
  '.js': 'text/javascript',
  '.css': 'text/css',
  '.json': 'application/json',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.svg': 'image/svg+xml',
};

const server = http.createServer((req, res) => {
  const url = new URL(req.url, `http://localhost:${PORT}`);
  const pathname = url.pathname;

  // ── API Proxy ──────────────────────────────────────────────
  if (pathname.startsWith('/api/') || pathname.startsWith('/proxy/')) {
    const apiPath = pathname.replace(/^\/proxy/, '');
    const opts = {
      hostname: API_BASE,
      port: 443,
      path: apiPath + url.search,
      method: req.method,
      headers: {
        'Content-Type': 'application/json',
        'Accept': 'application/json',
        ...(req.headers['authorization'] ? { 'Authorization': req.headers['authorization'] } : {}),
      },
    };

    const proxyReq = https.request(opts, (proxyRes) => {
      let body = '';
      proxyRes.on('data', (chunk) => { body += chunk; });
      proxyRes.on('end', () => {
        res.setHeader('Access-Control-Allow-Origin', '*');
        res.setHeader('Access-Control-Allow-Headers', '*');
        res.setHeader('Access-Control-Allow-Methods', '*');
        res.writeHead(proxyRes.statusCode, { 'Content-Type': 'application/json' });
        res.end(body);
      });
    });

    proxyReq.on('error', (e) => {
      res.writeHead(500, { 'Content-Type': 'application/json', 'Access-Control-Allow-Origin': '*' });
      res.end(JSON.stringify({ error: e.message }));
    });

    if (req.method !== 'GET' && req.method !== 'HEAD') {
      req.on('data', (chunk) => proxyReq.write(chunk));
    }
    req.on('end', () => proxyReq.end());
    return;
  }

  // ── Handle CORS preflight for API calls ────────────────────
  if (req.method === 'OPTIONS') {
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Access-Control-Allow-Headers', '*');
    res.setHeader('Access-Control-Allow-Methods', '*');
    res.writeHead(204);
    res.end();
    return;
  }

  // ── Static files ───────────────────────────────────────────
  let filePath = pathname === '/' ? '/api-test.html' : pathname;
  filePath = path.join(__dirname, filePath);

  const ext = path.extname(filePath);
  const contentType = MIME[ext] || 'application/octet-stream';

  fs.readFile(filePath, (err, data) => {
    if (err) {
      res.writeHead(404, { 'Content-Type': 'text/plain' });
      res.end('Not Found');
      return;
    }
    res.writeHead(200, { 'Content-Type': contentType });
    res.end(data);
  });
});
n
server.listen(PORT, () => {
  console.log(`\n  🚀 Trellisco API Test Server`);
  console.log(`  ───────────────────────────`);
  console.log(`  Open: http://localhost:${PORT}\n`);
});
