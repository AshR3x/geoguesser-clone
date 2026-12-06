import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express from 'express';
import { config } from './config.js';
import { initCache, getImage } from './cache.js';
import { createGame, getGame, requestHint, submitGuess, toPublicGame } from './game.js';
import { describeProviders } from './providers/index.js';
import { initLogging, logger } from './logger.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const log = logger('server');

initCache();
initLogging();

const app = express();
app.use(express.json());

// One debug line per HTTP request with status and duration.
app.use((req, res, next) => {
  const started = process.hrtime.bigint();
  res.on('finish', () => {
    const ms = Number(process.hrtime.bigint() - started) / 1e6;
    log.debug(`${req.method} ${req.originalUrl} -> ${res.statusCode} ${ms.toFixed(1)}ms`);
  });
  next();
});

app.get('/api/health', (_req, res) => {
  res.json({ ok: true, providers: describeProviders() });
});

// Browser logs are appended to the same daily txt log, prefixed [web:*].
const ALLOWED_LEVELS = new Set(['debug', 'info', 'warn', 'error']);
app.post('/api/log', (req, res) => {
  const { level, scope, message, data } = req.body || {};
  const lvl = ALLOWED_LEVELS.has(level) ? level : 'debug';
  const safeScope = String(scope || 'client').slice(0, 60);
  const safeMessage =
    typeof message === 'string' ? message.slice(0, 2000) : String(message ?? '').slice(0, 2000);
  logger(`web:${safeScope}`)[lvl](safeMessage, data === undefined ? '' : data);
  res.status(204).end();
});

app.post('/api/game', async (req, res) => {
  try {
    const requested = Number(req.body?.rounds);
    const game = await createGame({ rounds: Number.isFinite(requested) ? requested : undefined });
    res.json(toPublicGame(game));
  } catch (err) {
    log.error('[game] create failed:', err);
    res.status(503).json({ error: 'Could not start a game right now. Try again.' });
  }
});

app.get('/api/game/:id', (req, res) => {
  const game = getGame(req.params.id);
  if (!game) return res.status(404).json({ error: 'Game not found' });
  res.json(toPublicGame(game));
});

app.post('/api/game/:id/guess', async (req, res) => {
  const { lat, lng } = req.body || {};
  if (!Number.isFinite(lat) || !Number.isFinite(lng) || Math.abs(lat) > 90 || Math.abs(lng) > 180) {
    return res.status(400).json({ error: 'Invalid guess coordinates' });
  }
  try {
    res.json(await submitGuess(req.params.id, lat, lng));
  } catch (err) {
    log.warn(`guess rejected: ${err.message}`);
    res.status(400).json({ error: err.message });
  }
});

app.post('/api/game/:id/hint', async (req, res) => {
  try {
    res.json(await requestHint(req.params.id));
  } catch (err) {
    log.warn(`hint rejected: ${err.message}`);
    if (err.message === 'Game not found') return res.status(404).json({ error: err.message });
    if (err.message === 'Game is already finished' || err.message === 'Round not ready') {
      return res.status(400).json({ error: err.message });
    }
    res.status(502).json({
      error: 'AI hint unavailable. Is Ollama running with the model pulled?',
    });
  }
});

app.get('/api/image/:key', async (req, res) => {
  try {
    const quality = req.query.quality === 'thumb' ? 'thumb' : 'full';
    const image = await getImage(req.params.key, quality);
    if (!image) return res.status(404).json({ error: 'Unknown image' });
    res.setHeader('Content-Type', image.contentType);
    res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
    fs.createReadStream(image.file)
      .on('error', () => res.destroy())
      .pipe(res);
  } catch (err) {
    log.error('[image] proxy failed:', err);
    res.status(502).json({ error: 'Image source unavailable' });
  }
});

// Serve the built frontend when it exists (npm run build + npm start).
const distDir = path.resolve(__dirname, '../../web/dist');
if (fs.existsSync(distDir)) {
  app.use(express.static(distDir));
  app.use((req, res, next) => {
    if (req.method !== 'GET' || req.path.startsWith('/api')) return next();
    res.sendFile(path.join(distDir, 'index.html'));
  });
}

app.listen(config.port, () => {
  log.info(
    `listening on http://localhost:${config.port} providers=${describeProviders()} cache=${config.cacheDir}`,
  );
});
