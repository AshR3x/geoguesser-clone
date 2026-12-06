import crypto from 'node:crypto';
import fsp from 'node:fs/promises';
import { config } from './config.js';
import { providers } from './providers/index.js';
import { pickRegion, REGIONS } from './regions.js';
import { getImage, registerImage } from './cache.js';
import { haversineKm, scoreForDistance } from './scoring.js';
import { generateHint } from './ai.js';
import { logger } from './logger.js';

const log = logger('game');
const games = new Map();
const SEARCH_LIMIT = 40;
const POOL_MAX_PER_REGION = 30;

// Leftover images from earlier bbox searches, ready to be reused instantly.
const pool = new Map(); // region name -> candidate[]

function stashCandidates(regionName, candidates, usedKeys) {
  let list = pool.get(regionName);
  if (!list) {
    list = [];
    pool.set(regionName, list);
  }
  for (const candidate of candidates) {
    if (list.length >= POOL_MAX_PER_REGION) break;
    if (usedKeys.has(candidate.key)) continue;
    if (!list.some((p) => p.key === candidate.key)) list.push(candidate);
  }
}

function takeFromPool(usedKeys, preferredRegion) {
  const tryRegion = (name) => {
    const list = pool.get(name);
    while (list?.length) {
      const candidate = list.pop();
      if (!usedKeys.has(candidate.key)) return candidate;
    }
    return null;
  };
  if (preferredRegion) {
    const hit = tryRegion(preferredRegion.name);
    if (hit) return { ...hit, region: preferredRegion.name };
  }
  // Otherwise pick a random region that still has pooled images.
  const available = [...pool.entries()].filter(([, list]) => list.length);
  while (available.length) {
    const index = Math.floor(Math.random() * available.length);
    const [name] = available.splice(index, 1)[0];
    const hit = tryRegion(name);
    if (hit) return { ...hit, region: name };
  }
  return null;
}

function hostOf(url) {
  try {
    return new URL(url).host;
  } catch {
    return 'unknown';
  }
}

function describeCandidate(candidate) {
  return (
    `${candidate.key} source=${hostOf(candidate.imageUrl)} region="${candidate.region}" ` +
    `pano=${candidate.pano} coords=(${candidate.lat.toFixed(4)}, ${candidate.lon.toFixed(4)})`
  );
}

function shuffledRegions() {
  const list = [...REGIONS];
  for (let i = list.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [list[i], list[j]] = [list[j], list[i]];
  }
  return list;
}

function registerRound(candidate) {
  registerImage(candidate.key, candidate.imageUrl, {
    fallbackUrl: candidate.fallbackUrl || null,
    attribution: candidate.attribution,
    license: candidate.license,
  });
}

// Sequential background downloads, so later rounds are cached before needed
// without competing with the round the player is looking at.
function enqueuePrefetch(game, round) {
  game.prefetchChain = (game.prefetchChain || Promise.resolve())
    .then(() => getImage(round.key))
    .catch((err) => log.warn(`prefetch failed for ${round.key}: ${err.message}`));
}

async function pickCandidate(usedKeys, preferredRegion) {
  const pooled = takeFromPool(usedKeys, preferredRegion);
  if (pooled) {
    log.debug(`pooled ${describeCandidate(pooled)}`);
    return pooled;
  }

  const attempts = 8;
  for (let i = 0; i < attempts; i++) {
    const region = i === 0 && preferredRegion ? preferredRegion : pickRegion();
    const provider = providers[i % providers.length];
    let results = [];
    try {
      results = await provider.search({ bbox: region.bbox, limit: SEARCH_LIMIT });
    } catch (err) {
      log.warn(`[${provider.name}] search failed: ${err.message}`);
      continue;
    }
    const usable = results.filter((r) => r.imageUrl && !usedKeys.has(r.key));
    if (!usable.length) {
      log.debug(`no usable imagery in "${region.name}" (${results.length} results)`);
      continue;
    }
    const pick = usable[Math.floor(Math.random() * usable.length)];
    stashCandidates(
      region.name,
      usable.filter((c) => c.key !== pick.key),
      usedKeys,
    );
    const candidate = { ...pick, region: region.name };
    log.debug(`searched ${describeCandidate(candidate)} provider=${provider.name}`);
    return candidate;
  }
  throw new Error('No imagery found - check your connection or add more regions.');
}

function toPublicRound(game, index) {
  const r = game.rounds[index];
  if (!r) return null;
  const imageUrl = `/api/image/${encodeURIComponent(r.key)}`;
  return {
    index,
    total: game.roundsTotal,
    imageUrl,
    thumbUrl: r.fallbackUrl ? `${imageUrl}?quality=thumb` : null,
    pano: r.pano,
    heading: r.heading,
    attribution: r.attribution,
    sourceUrl: r.sourceUrl,
  };
}

// Generates the remaining rounds in the background after round 1 is playable.
async function fillRounds(game, regions) {
  try {
    while (game.rounds.length < game.roundsTotal) {
      const used = new Set(game.rounds.map((r) => r.key));
      const candidate = await pickCandidate(used, regions[game.rounds.length % regions.length]);
      registerRound(candidate);
      game.rounds.push(candidate);
      enqueuePrefetch(game, candidate);
      log.debug(`round ${game.rounds.length}/${game.roundsTotal} picked ${describeCandidate(candidate)}`);
    }
    log.info(`game ${game.id} fully generated`);
  } catch (err) {
    log.warn(`could not fill all rounds for ${game.id}: ${err.message}`);
    game.roundsTotal = game.rounds.length;
  }
}

export async function createGame({ rounds } = {}) {
  const started = Date.now();
  const total = Math.max(1, Math.min(10, rounds || config.roundsPerGame));
  log.info(`create game rounds=${total}`);

  const regions = shuffledRegions();
  // Race two regions: whichever search answers first becomes round 1, and the
  // loser still stashes its results in the pool for later rounds.
  const first = await Promise.any([
    pickCandidate(new Set(), regions[0]),
    pickCandidate(new Set(), regions[1]),
  ]);
  registerRound(first);

  const game = {
    id: crypto.randomUUID(),
    createdAt: Date.now(),
    rounds: [first],
    roundsTotal: total,
    fillPromise: null,
    prefetchChain: null,
    current: 0,
    guesses: [],
    totalScore: 0,
    aiUsed: new Set(),
    hints: new Map(),
  };
  games.set(game.id, game);
  log.debug(`round 1/${total} picked ${describeCandidate(first)}`);
  log.info(`game ${game.id} playable in ${Date.now() - started}ms`);

  enqueuePrefetch(game, first);
  game.fillPromise = fillRounds(game, regions);
  return game;
}

export function getGame(id) {
  return games.get(id) || null;
}

export function toPublicGame(game) {
  return {
    gameId: game.id,
    rounds: game.roundsTotal,
    current: game.current,
    totalScore: game.totalScore,
    round: game.current < game.roundsTotal ? toPublicRound(game, game.current) : null,
  };
}

export async function submitGuess(gameId, lat, lng) {
  const game = games.get(gameId);
  if (!game) throw new Error('Game not found');
  if (game.current >= game.roundsTotal) throw new Error('Game is already finished');

  const round = game.rounds[game.current];
  const distanceKm = haversineKm({ lat, lon: lng }, { lat: round.lat, lon: round.lon });
  const rawScore = scoreForDistance(distanceKm);
  const index = game.current;
  const aiHelpUsed = game.aiUsed.has(index);
  const penalty = aiHelpUsed ? Math.round((rawScore * config.aiPenaltyPct) / 100) : 0;
  const score = rawScore - penalty;

  game.guesses.push({ index, lat, lng, distanceKm, score, rawScore, aiHelpUsed, penalty });
  game.totalScore += score;
  game.current += 1;

  // The next round may still be generating - wait for it before replying.
  if (game.current < game.roundsTotal && game.rounds.length <= game.current && game.fillPromise) {
    await game.fillPromise;
  }

  log.info(
    `game ${gameId} round ${index + 1}/${game.roundsTotal} guess=(${lat.toFixed(4)}, ${lng.toFixed(4)}) ` +
      `truth=(${round.lat.toFixed(4)}, ${round.lon.toFixed(4)}) distance=${distanceKm.toFixed(1)}km ` +
      `score=${score}${aiHelpUsed ? ` (AI help -${penalty})` : ''} total=${game.totalScore}`,
  );

  const done = game.current >= game.roundsTotal;
  if (done) log.info(`game ${gameId} finished total=${game.totalScore}`);

  return {
    round: index,
    distanceKm,
    score,
    rawScore,
    aiHelpUsed,
    penalty,
    penaltyPct: config.aiPenaltyPct,
    trueLocation: { lat: round.lat, lng: round.lon, label: round.region },
    attribution: round.attribution,
    sourceUrl: round.sourceUrl,
    totalScore: game.totalScore,
    done,
    next: done ? null : toPublicRound(game, game.current),
  };
}

// AI assist: sends a small image snippet plus the real location to a local
// Ollama model and returns a vague hint. The round is flagged so the score
// takes a penalty, whether or not the player ends up using the hint.
export async function requestHint(gameId) {
  const game = games.get(gameId);
  if (!game) throw new Error('Game not found');
  if (game.current >= game.roundsTotal) throw new Error('Game is already finished');

  const index = game.current;
  const round = game.rounds[index];
  if (!round) throw new Error('Round not ready');

  if (game.hints.has(index)) {
    return { hint: game.hints.get(index), aiHelpUsed: true, penaltyPct: config.aiPenaltyPct };
  }

  let imageBase64 = null;
  try {
    const image = await getImage(round.key, 'thumb');
    if (image) imageBase64 = (await fsp.readFile(image.file)).toString('base64');
  } catch (err) {
    log.warn(`could not load image for AI hint: ${err.message}`);
  }

  let hint;
  try {
    hint = await generateHint({
      imageBase64,
      locationLabel: round.region,
      lat: round.lat,
      lon: round.lon,
    });
  } catch (err) {
    log.warn(`AI hint failed: ${err.message}`);
    throw err;
  }

  game.aiUsed.add(index);
  game.hints.set(index, hint);
  log.info(`game ${gameId} round ${index + 1} AI hint used - penalty ${config.aiPenaltyPct}%`);
  return { hint, aiHelpUsed: true, penaltyPct: config.aiPenaltyPct };
}

const cleanup = setInterval(() => {
  const now = Date.now();
  for (const [id, game] of games) {
    if (now - game.createdAt > config.sessionTtlMs) games.delete(id);
  }
}, 10 * 60 * 1000);
cleanup.unref?.();

export { toPublicRound };
