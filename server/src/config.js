import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

// Load the project root .env if present (Node 21.7+).
try {
  process.loadEnvFile(path.resolve(__dirname, '../../.env'));
} catch {
  // No .env file - defaults apply.
}

export const config = {
  port: Number(process.env.PORT || 3001),
  roundsPerGame: Number(process.env.ROUNDS_PER_GAME || 5),
  cacheDir: process.env.CACHE_DIR || path.resolve(__dirname, '../cache'),
  cacheMaxBytes: Number(process.env.CACHE_MAX_BYTES || 2 * 1024 * 1024 * 1024),
  mapillaryToken: process.env.MAPILLARY_TOKEN || '',
  sessionTtlMs: 2 * 60 * 60 * 1000,
  userAgent: 'GeoGuessClone/0.1 (open-source demo)',
  logDir: process.env.LOG_DIR || path.resolve(__dirname, '../logs'),
  logLevel: process.env.LOG_LEVEL || 'debug',
  logToFile: process.env.LOG_TO_FILE !== 'false',
  imageTimeoutMs: Number(process.env.IMAGE_TIMEOUT_MS || 8000),
  ollamaUrl: process.env.OLLAMA_URL || 'http://localhost:11434',
  ollamaModel:
    process.env.OLLAMA_MODEL ||
    'hf.co/DavidAU/Qwen3.5-9B-The-Defiant-Fable-Uncensored-Heretic-NEO-IMATRIX-MAX-MTP-GGUF:Q4_K_M',
  ollamaTimeoutMs: Number(process.env.OLLAMA_TIMEOUT_MS || 120000),
  aiPenaltyPct: Number(process.env.AI_PENALTY_PCT || 25),
};
