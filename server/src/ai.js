import { config } from './config.js';
import { logger } from './logger.js';

const log = logger('ai');

const SYSTEM_PROMPT = 'You give terse, helpful geographic hints.';

function buildPrompt({ locationLabel, lat, lon }) {
  return [
    'You are a geography hint assistant in a GeoGuessr-like game.',
    `The real location is: ${locationLabel} (approximate coordinates ${lat.toFixed(3)}, ${lon.toFixed(3)}).`,
    'The player sees a street-level image and does not know where it is.',
    'Give ONE short, vague hint that nudges them toward the right part of the world.',
    'Do not name the exact city, street, or coordinates. Stay at continent/region level',
    '(for example "Northern Europe", "the Mediterranean coast", "the Pacific Northwest").',
    'If the image is unclear, rely on the real location and keep the hint broad.',
    'Answer in at most two sentences.',
  ].join('\n');
}

async function callOllama(body) {
  const res = await fetch(`${config.ollamaUrl}/api/chat`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(config.ollamaTimeoutMs),
  });
  if (!res.ok) {
    const text = await res.text().catch(() => '');
    throw new Error(`Ollama responded ${res.status}${text ? `: ${text.slice(0, 200)}` : ''}`);
  }
  const data = await res.json();
  const hint = data.message?.content?.trim();
  if (!hint) throw new Error('Ollama returned an empty hint');
  return hint;
}

// Asks a local Ollama model for a vague hint. The image is optional: if the
// model does not support vision, the request is retried text-only.
export async function generateHint({ imageBase64, locationLabel, lat, lon }) {
  const body = {
    model: config.ollamaModel,
    stream: false,
    // Reasoning models otherwise spend the whole token budget in `thinking`
    // and return empty content.
    think: false,
    messages: [
      { role: 'system', content: SYSTEM_PROMPT },
      { role: 'user', content: buildPrompt({ locationLabel, lat, lon }) },
    ],
    options: { temperature: 0.7, num_predict: 120 },
  };
  if (imageBase64) body.messages[1].images = [imageBase64];

  const started = Date.now();
  try {
    const hint = await callOllama(body);
    log.info(`hint generated in ${Date.now() - started}ms model=${config.ollamaModel}`);
    return hint;
  } catch (err) {
    if (!imageBase64) throw err;
    log.warn(`vision request failed (${err.message}) - retrying without image`);
    delete body.messages[1].images;
    const hint = await callOllama(body);
    log.info(`hint generated without image in ${Date.now() - started}ms`);
    return hint;
  }
}
