# GeoGuess Clone

A GeoGuessr-style game built entirely on open data. Look at street-level imagery,
drop a pin on the map, and score points based on how close you are.

No API keys required: imagery comes from [Panoramax](https://panoramax.fr), a
federated open street-level imagery catalogue. An optional Mapillary token adds
extra worldwide coverage.

## Screenshots

A distinctive dark visual system: one mint accent, layered surfaces, and
purposeful motion — from the asymmetric run briefing to the end-of-run debrief.
Street imagery, a draggable guess map, and a local AI hint that costs 25% of the
round's score:

<p align="center">
  <img src="docs/screenshots/gameplay.png" width="49%" alt="Gameplay: street imagery with the draggable guess map" />
  <img src="docs/screenshots/ai-hint.png" width="49%" alt="AI hint card showing a 25% score penalty" />
</p>
<p align="center">
  <img src="docs/screenshots/result.png" width="49%" alt="Round result with the distance line and score badge on the map" />
  <img src="docs/screenshots/summary.png" width="49%" alt="End-of-run debrief with rank, accuracy bars, and per-round scores" />
</p>
<p align="center">
  <img src="docs/screenshots/menu.png" width="49%" alt="Start screen with the field briefing and run setup" />
  <img src="docs/screenshots/map-result.png" width="49%" alt="Close-up of the guess map with the distance line and score badge" />
</p>

## Features

- 5-round games with GeoGuessr-style distance scoring (5000 pts at the exact spot)
- 360° panorama viewer (Photo Sphere Viewer) with a flat-photo fallback
- Leaflet guess map with a keyless Esri dark basemap and a guess-vs-truth result line
- Lazy imagery fetching: images are downloaded from the source **on request**
  and cached on disk with an LRU size cap - no bulk downloads
- Coordinates never reach the browser before the guess
- Runs with zero configuration; Docker/production polish can come later

## Stack

```
Panoramax / Mapillary APIs
        │  bbox search (metadata only)
        ▼
[Express API] ──► [Round generator] ──► [Image proxy + disk cache]
        │                                   ▲
        ▼                                   │ on-demand fetch
[React + Vite] ──► [Photo Sphere Viewer]
        │
        └──► [Leaflet + Esri dark tiles]
```

| Layer     | Choice                                             |
| --------- | -------------------------------------------------- |
| Frontend  | React 19 + Vite 6                                  |
| Viewer    | `@photo-sphere-viewer/core`                        |
| Map       | Leaflet + Esri dark canvas tiles (no key)           |
| Backend   | Node.js + Express 5                                |
| Cache     | Filesystem + JSON index, LRU eviction (2 GB default) |
| Imagery   | Panoramax (free), Mapillary (optional token)       |

## Quick start

Requires Node.js 21.7+ (uses `process.loadEnvFile`). Tested on Node 26.

```powershell
npm run install:all
npm run dev
```

Then open http://localhost:5173. The API runs on http://localhost:3001.

Production-style run (Express serves the built frontend):

```powershell
npm run build
npm start
# open http://localhost:3001
```

## Configuration

Copy `.env.example` to `.env` if you want to change defaults.

| Variable          | Default   | Description                                              |
| ----------------- | --------- | -------------------------------------------------------- |
| `MAPILLARY_TOKEN` | _(empty)_ | Optional. Enables Mapillary as an extra imagery provider. |
| `PORT`            | `3001`    | API server port.                                          |
| `ROUNDS_PER_GAME` | `5`       | Default rounds per game.                                  |
| `CACHE_MAX_BYTES` | `2 GB`    | Max disk space for cached imagery before LRU eviction.     |
| `IMAGE_TIMEOUT_MS` | `8000`   | Abort slow image downloads and fall back to the thumbnail. |
| `OLLAMA_URL`      | `http://localhost:11434` | Local Ollama server for AI hints.        |
| `OLLAMA_MODEL`    | Qwen3.5-9B Defiant Fable | Model used for AI hints.                           |
| `OLLAMA_TIMEOUT_MS` | `120000` | Max wait for an AI hint.                          |
| `AI_PENALTY_PCT`  | `25`      | Score penalty when AI help is used in a round.     |
| `CACHE_DIR`       | `server/cache` | Where fetched images and `index.json` live.           |

A Mapillary token is free at
<https://www.mapillary.com/dashboard/developers>. Without it, the game runs on
Panoramax only.

## API

| Method | Route                     | Description                                |
| ------ | ------------------------- | ------------------------------------------ |
| `GET`  | `/api/health`             | Status + active imagery providers          |
| `POST` | `/api/game`               | Start a game (`{ "rounds": 5 }` optional)   |
| `GET`  | `/api/game/:id`           | Current game state                         |
| `POST` | `/api/game/:id/guess`      | Submit `{ lat, lng }`, returns score + truth |
| `GET`  | `/api/image/:key`         | Cached image proxy                         |

## Project structure

```
server/
  src/
    index.js          Express app + routes
    game.js           Sessions, round generation, guess scoring
    scoring.js        Haversine distance + score curve
    regions.js        Bounding boxes used to pick rounds (edit me!)
    cache.js          On-demand image cache with LRU eviction
    providers/
      panoramax.js    Keyless provider
      mapillary.js    Optional provider (env token)
web/
  src/
    App.jsx           Screen state machine
    components/       PanoramaViewer, GuessMap, ResultCard
    styles.css        Dark game theme
```

## AI assist (local Ollama)

Each round has a **🤖 AI hint** button. It sends the round's image thumbnail and
the real location to a local [Ollama](https://ollama.com) model, which returns a
vague hint ("Southern Europe, on a Mediterranean coastline"). Using it marks the
round as *AI help used* and cuts that round's score by `AI_PENALTY_PCT`
(default 25%).

Everything stays on your machine - no image or location leaves it.

Setup:

```powershell
ollama pull hf.co/DavidAU/Qwen3.5-9B-The-Defiant-Fable-Uncensored-Heretic-NEO-IMATRIX-MAX-MTP-GGUF:Q4_K_M
ollama serve
```

The model is a reasoning model, so requests set `think: false`; otherwise the
token budget is consumed by internal reasoning and the hint comes back empty.
If the model doesn't support images, the request is automatically retried
text-only.

## Adding regions

Rounds are picked from bounding boxes in `server/src/regions.js`. Panoramax
coverage is strongest in France and Belgium right now - add any
`[minLon, minLat, maxLon, maxLat]` boxes for areas you want to include.

## Attribution & licenses

- **Panoramax imagery**: open licenses per instance (e.g. Etalab 2.0,
  CC BY-SA). The photographer/license is shown in the game UI.
- **Mapillary imagery** (optional): CC BY-SA 4.0, © Mapillary contributors.
- **Map tiles**: Esri World Dark Gray Canvas (keyless, attribution shown in the
  map corner). Esri's terms apply; for a public or high-traffic deployment,
  self-host tiles (e.g. Protomaps `.pmtiles`) or use a commercial provider.

## Roadmap

- [ ] Self-hosted map tiles (Protomaps `.pmtiles`) for truly unlimited play
- [ ] Thin metadata index so round generation survives source outages
- [ ] Country bonus scoring and per-country stats
- [ ] Prefetch the next round while the player is guessing
- [ ] Docker Compose deployment
