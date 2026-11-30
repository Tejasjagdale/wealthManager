import { readFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { extname, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { GrowwError, readGrowwBalances } from './groww.mjs';

const origin = 'http://localhost:3000';
const output = fileURLToPath(new URL('../out', import.meta.url));
const publicFiles = new Set(['/index.html', '/manifest.webmanifest', '/icon-192.png', '/icon-512.png', '/icon-maskable.png', '/sw.js']);
const contentTypes = {
  '.html': 'text/html; charset=utf-8',
  '.webmanifest': 'application/manifest+json',
  '.png': 'image/png',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.woff2': 'font/woff2',
};

function respond(response, status, body, contentType = 'text/plain; charset=utf-8') {
  response.writeHead(status, {
    'Content-Type': contentType,
    'Cache-Control': 'no-store',
    'X-Content-Type-Options': 'nosniff',
  });
  response.end(body);
}

function respondJson(response, status, body) {
  respond(response, status, JSON.stringify(body), 'application/json');
}

async function syncGroww(request, response) {
  if (request.method === 'GET') return respond(response, 204);
  if (request.method !== 'POST') return respond(response, 405);
  if (request.headers.origin !== origin || request.headers['content-type'] !== 'application/json') {
    return respond(response, 403);
  }
  if (Number(request.headers['content-length']) > 4096) return respond(response, 413);
  let token;
  try {
    let body = '';
    request.setEncoding('utf8');
    for await (const chunk of request) {
      body += chunk;
      if (Buffer.byteLength(body) > 4096) return respond(response, 413);
    }
    token = JSON.parse(body)?.token;
  } catch {
    return respondJson(response, 400, { error: 'Enter a Groww access token.' });
  }
  if (typeof token !== 'string' || !/^[a-zA-Z0-9._~+/=-]{1,4000}$/.test(token)) {
    return respondJson(response, 400, { error: 'Enter a valid Groww access token.' });
  }
  try {
    respondJson(response, 200, await readGrowwBalances(token));
  } catch (error) {
    respondJson(response, 502, {
      error: error instanceof GrowwError ? error.message : 'Could not read balances from Groww. Check your connection and try again.',
    });
  }
}

try {
  await readFile(resolve(output, 'index.html'));
} catch {
  console.error('Run npm run build before starting the local connector.');
  process.exit(1);
}

const server = createServer({ requestTimeout: 15_000 }, async (request, response) => {
  if (request.headers.host !== 'localhost:3000') return respond(response, 403);
  try {
    const { pathname } = new URL(request.url, origin);
    if (pathname === '/api/groww') return await syncGroww(request, response);
    if (request.method !== 'GET') return respond(response, 405);
    const asset = pathname === '/' ? '/index.html' : pathname;
    const file = resolve(output, `.${asset}`);
    const isStaticAsset = /^\/_next\/static\/[\w./-]+\.(?:css|js|woff2)$/.test(asset);
    if ((!publicFiles.has(asset) && !isStaticAsset) || !file.startsWith(output + sep)) {
      return respond(response, 404, 'Page not found.');
    }
    respond(response, 200, await readFile(file), contentTypes[extname(file)]);
  } catch (error) {
    if (error?.code === 'ENOENT') respond(response, 404, 'Page not found.');
    else respond(response, 500, 'Stillworth could not load this request.');
  }
});
server.on('error', (error) => {
  console.error(error.code === 'EADDRINUSE'
    ? 'Port 3000 is already in use. Stop the dev server before running npm run connect.'
    : 'Could not start the local connector.');
  process.exitCode = 1;
});
server.listen(3000, '127.0.0.1', () => console.log(`Stillworth is ready at ${origin}. Open Settings to connect Groww.`));
