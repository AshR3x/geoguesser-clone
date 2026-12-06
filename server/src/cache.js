import fs from 'node:fs';
import fsp from 'node:fs/promises';
import path from 'node:path';
import crypto from 'node:crypto';
import { config } from './config.js';
import { logger } from './logger.js';

const log = logger('cache');

// key -> { url, file, size, contentType, lastUsed, attribution, license }
let registry = {};
let totalBytes = 0;
const inflight = new Map();

const indexPath = () => path.join(config.cacheDir, 'index.json');

export function initCache() {
  fs.mkdirSync(config.cacheDir, { recursive: true });
  try {
    registry = JSON.parse(fs.readFileSync(indexPath(), 'utf8'));
  } catch {
    registry = {};
  }
  totalBytes = Object.values(registry).reduce((sum, e) => sum + (e.size || 0), 0);
  log.info(`${Object.keys(registry).length} entries, ${(totalBytes / 1024 / 1024).toFixed(1)} MB on disk`);
}

function persist() {
  try {
    fs.writeFileSync(indexPath(), JSON.stringify(registry));
  } catch (err) {
    log.warn('could not persist index:', err.message);
  }
}

export function registerImage(key, url, meta = {}) {
  registry[key] = {
    ...registry[key],
    url,
    ...meta,
    lastUsed: registry[key]?.lastUsed ?? Date.now(),
  };
  log.debug(`registered ${key} -> ${url}`);
  persist();
}

export function getEntry(key) {
  return registry[key] || null;
}

const fileFor = (key) =>
  path.join(config.cacheDir, `${crypto.createHash('sha256').update(key).digest('hex')}.jpg`);

const mimeFor = (entry) =>
  entry.contentType?.startsWith('image/') ? entry.contentType : 'image/jpeg';

// Returns { file, contentType } or null if the key was never registered.
// `quality: 'thumb'` serves the small fallback image (fast first paint).
export async function getImage(key, quality = 'full') {
  const entry = registry[key];
  if (!entry?.url) return null;

  if (quality === 'thumb') {
    if (!entry.fallbackUrl) return getImage(key, 'full');
    const thumbKey = `${key}:thumb`;
    if (!registry[thumbKey]) {
      registerImage(thumbKey, entry.fallbackUrl, { attribution: entry.attribution });
    }
    return getImage(thumbKey, 'full');
  }

  const file = fileFor(key);
  if (fs.existsSync(file)) {
    entry.lastUsed = Date.now();
    log.debug(`hit ${key} (${((entry.size || 0) / 1024).toFixed(0)} KB)`);
    return { file, contentType: mimeFor(entry) };
  }

  log.debug(`miss ${key} - downloading ${entry.url}`);
  if (!inflight.has(key)) {
    inflight.set(
      key,
      download(key, entry, file).finally(() => inflight.delete(key)),
    );
  }
  await inflight.get(key);
  return { file, contentType: mimeFor(entry) };
}

async function download(key, entry, file) {
  const started = Date.now();
  let image;
  try {
    image = await fetchImage(entry.url, config.imageTimeoutMs);
  } catch (err) {
    if (!entry.fallbackUrl) throw err;
    log.warn(`primary failed for ${key} (${err.message}) - falling back to thumbnail`);
    image = await fetchImage(entry.fallbackUrl, config.imageTimeoutMs);
  }
  const { buf, contentType } = image;

  await fsp.writeFile(`${file}.tmp`, buf);
  await fsp.rename(`${file}.tmp`, file);

  entry.size = buf.length;
  entry.contentType = contentType;
  entry.lastUsed = Date.now();
  totalBytes += buf.length;
  log.info(
    `downloaded ${key} ${(buf.length / 1024).toFixed(0)} KB ${entry.contentType} in ${Date.now() - started}ms`,
  );
  evict();
  persist();
}

async function fetchImage(url, timeoutMs) {
  const res = await fetch(url, {
    headers: { 'User-Agent': config.userAgent, Accept: 'image/*' },
    redirect: 'follow',
    signal: AbortSignal.timeout(timeoutMs),
  });
  if (!res.ok) throw new Error(`image source responded ${res.status}`);
  const buf = Buffer.from(await res.arrayBuffer());
  const rawType = res.headers.get('content-type') || '';
  return { buf, contentType: rawType.startsWith('image/') ? rawType : 'image/jpeg' };
}

function evict() {
  if (totalBytes <= config.cacheMaxBytes) return;
  const oldestFirst = Object.entries(registry).sort(
    (a, b) => (a[1].lastUsed || 0) - (b[1].lastUsed || 0),
  );
  for (const [key, entry] of oldestFirst) {
    if (totalBytes <= config.cacheMaxBytes) break;
    try {
      fs.unlinkSync(fileFor(key));
    } catch {
      // already gone
    }
    totalBytes -= entry.size || 0;
    delete registry[key];
    log.info(`evicted ${key} (${((entry.size || 0) / 1024).toFixed(0)} KB)`);
  }
}
