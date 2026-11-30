import { createHash } from 'node:crypto';
import { readFile, readdir, writeFile } from 'node:fs/promises';
import { join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

const output = new URL('../out/', import.meta.url);
const staticRoot = fileURLToPath(new URL('_next/static/', output));
const files = await readdir(staticRoot, { withFileTypes: true, recursive: true });
const staticAssets = files.filter((entry) => entry.isFile() && !entry.name.endsWith('.map'))
  .map((entry) => `/_next/static/${relative(staticRoot, join(entry.parentPath, entry.name)).replaceAll('\\', '/')}`)
  .sort();
const appFiles = ['index.html', 'manifest.webmanifest', 'icon-192.png', 'icon-512.png', 'icon-maskable.png'];
const assets = ['/', ...appFiles.slice(1).map((path) => `/${path}`), ...staticAssets];
const template = await readFile(new URL('./worker.js', import.meta.url), 'utf8');
const inputs = await Promise.all(appFiles.map((path) => readFile(new URL(path, output))));
const fingerprint = createHash('sha256').update(template).update(JSON.stringify(assets));
for (const input of inputs) fingerprint.update(input);
const version = fingerprint.digest('hex').slice(0, 16);
const worker = `const CACHE = 'stillworth-shell-${version}';\nconst ASSETS = ${JSON.stringify(assets)};\n\n${template}`;
await writeFile(new URL('sw.js', output), worker);
console.log(`Prepared offline app shell with ${assets.length} assets.`);
