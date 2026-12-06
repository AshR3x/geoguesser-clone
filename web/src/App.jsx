import { useCallback, useEffect, useState } from 'react';
import PanoramaViewer from './components/PanoramaViewer.jsx';
import GuessMap from './components/GuessMap.jsx';
import FloatingPanel from './components/FloatingPanel.jsx';
import ResultCard from './components/ResultCard.jsx';
import {
  ArrowRightIcon,
  CheckIcon,
  CompassIcon,
  GlobeIcon,
  RotateIcon,
  SparklesIcon,
} from './components/Icon.jsx';
import { startGame, submitGuess, requestHint } from './api.js';
import { debug, info, warn } from './logger.js';

const ROUNDS = 5;
const MAX_SCORE = ROUNDS * 5000;

function rankFor(score) {
  const ratio = score / MAX_SCORE;
  if (ratio >= 0.9) return 'Cartographer';
  if (ratio >= 0.7) return 'Pathfinder';
  if (ratio >= 0.5) return 'Navigator';
  if (ratio >= 0.3) return 'Wanderer';
  return 'Getting lost';
}

export default function App() {
  const [screen, setScreen] = useState('menu'); // menu | playing | roundResult | summary
  const [game, setGame] = useState(null);
  const [roundIndex, setRoundIndex] = useState(0);
  const [guess, setGuess] = useState(null);
  const [result, setResult] = useState(null);
  const [results, setResults] = useState([]);
  const [totalScore, setTotalScore] = useState(0);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const [hint, setHint] = useState(null);
  const [hintLoading, setHintLoading] = useState(false);

  const start = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const data = await startGame(ROUNDS);
      info('game', 'game started', { gameId: data.gameId, rounds: data.rounds });
      setGame(data);
      setRoundIndex(0);
      setResults([]);
      setTotalScore(0);
      setGuess(null);
      setResult(null);
      setHint(null);
      setScreen('playing');
    } catch (err) {
      warn('game', 'start failed', err);
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, []);

  // Dev shortcut: http://localhost:5173/?autostart starts a game immediately.
  useEffect(() => {
    if (new URLSearchParams(window.location.search).has('autostart')) start();
  }, [start]);

  async function handleGuess() {
    if (!guess || loading) return;
    setLoading(true);
    setError('');
    try {
      debug('game', 'submitting guess', { round: roundIndex + 1, guess });
      const data = await submitGuess(game.gameId, guess.lat, guess.lng);
      debug('game', 'round scored', {
        round: roundIndex + 1,
        distanceKm: Math.round(data.distanceKm),
        score: data.score,
        total: data.totalScore,
      });
      setResult(data);
      setResults((prev) => [...prev, data]);
      setTotalScore(data.totalScore);
      setScreen('roundResult');
    } catch (err) {
      warn('game', 'guess failed', err);
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }

  function nextRound() {
    if (result?.done) {
      info('game', 'summary shown', { totalScore });
      setScreen('summary');
      return;
    }
    debug('game', 'next round', { round: roundIndex + 2 });
    setGame((g) => ({ ...g, round: result.next }));
    setRoundIndex((i) => i + 1);
    setGuess(null);
    setResult(null);
    setHint(null);
    setScreen('playing');
  }

  async function askAi() {
    if (hint || hintLoading || screen !== 'playing') return;
    setHintLoading(true);
    setError('');
    try {
      const data = await requestHint(game.gameId);
      setHint({ text: data.hint, penaltyPct: data.penaltyPct });
      info('game', 'ai hint used', { round: roundIndex + 1, penaltyPct: data.penaltyPct });
    } catch (err) {
      warn('game', 'ai hint failed', err);
      setError(err.message);
    } finally {
      setHintLoading(false);
    }
  }

  if (screen === 'menu') {
    return (
      <div className="menu">
        <div className="menu-shell">
          <section className="menu-brand">
            <div className="wordmark">
              <GlobeIcon size={15} />
              <span>GeoGuess Clone</span>
            </div>
            <p className="eyebrow">Open street imagery</p>
            <h1>
              Read the street.
              <br />
              <span>Drop the pin.</span>
            </h1>
            <p className="menu-lede">
              Five rounds of street-level imagery from open sources. Study the scene, drop a pin,
              and let the distance decide your score.
            </p>
            <div className="menu-actions">
              <button className="primary" onClick={start} disabled={loading}>
                {loading ? 'Starting…' : `Start ${ROUNDS}-round run`}
                {!loading && <ArrowRightIcon size={17} />}
              </button>
              <span className="menu-note">No signup · Keyless maps · Local AI</span>
            </div>
            {error && <p className="error">{error}</p>}
            <p className="attribution">
              Imagery: Panoramax contributors · Map: Esri / OpenStreetMap
            </p>
          </section>

          <aside className="menu-brief">
            <div className="brief-head">
              <span className="brief-title">Field briefing</span>
              <span className="brief-tag">{String(ROUNDS).padStart(2, '0')} rounds</span>
            </div>
            <ol className="brief-steps">
              <li>
                <span className="brief-num">01</span>
                <div>
                  <strong>Survey</strong>
                  <p>Scan 360° imagery from Panoramax contributors.</p>
                </div>
              </li>
              <li>
                <span className="brief-num">02</span>
                <div>
                  <strong>Pin</strong>
                  <p>Drop a pin where you think the camera is standing.</p>
                </div>
              </li>
              <li>
                <span className="brief-num">03</span>
                <div>
                  <strong>Score</strong>
                  <p>Distance decides the points. The exact spot is 5,000.</p>
                </div>
              </li>
            </ol>
            <div className="brief-stats">
              <div>
                <span>Max score</span>
                <strong>25,000</strong>
              </div>
              <div>
                <span>AI penalty</span>
                <strong>25%</strong>
              </div>
              <div>
                <span>Cost</span>
                <strong>$0</strong>
              </div>
            </div>
            <p className="brief-note">
              <SparklesIcon size={13} />
              <span>AI hints run on a local model — guesses never leave your machine.</span>
            </p>
          </aside>
        </div>
      </div>
    );
  }

  if (screen === 'summary') {
    const bestRound = results.length ? Math.max(...results.map((r) => r.score)) : 0;
    const totalDistance = results.reduce((sum, r) => sum + r.distanceKm, 0);
    const avgDistance = results.length ? Math.round(totalDistance / results.length) : 0;
    const aiCount = results.filter((r) => r.aiHelpUsed).length;

    return (
      <div className="menu">
        <div className="summary-shell">
          <header className="summary-head">
            <div>
              <p className="eyebrow">Run complete</p>
              <h1 className="summary-score">
                {totalScore.toLocaleString()}
                <span>pts</span>
              </h1>
              <p className="summary-rank">
                <CompassIcon size={14} />
                Rank · {rankFor(totalScore)}
              </p>
            </div>
            <div className="summary-metrics">
              <div>
                <span>Best round</span>
                <strong>+{bestRound.toLocaleString()}</strong>
              </div>
              <div>
                <span>Avg distance</span>
                <strong>{avgDistance.toLocaleString()} km</strong>
              </div>
              <div>
                <span>AI assists</span>
                <strong>{aiCount}</strong>
              </div>
            </div>
          </header>

          <div className="summary-table">
            <div className="summary-row summary-row-head">
              <span>Round</span>
              <span>Accuracy</span>
              <span>Distance</span>
              <span>Score</span>
            </div>
            {results.map((r, i) => (
              <div className="summary-row" key={i} style={{ '--delay': `${0.06 * (i + 1)}s` }}>
                <span className="summary-round">Round {i + 1}</span>
                <span className="summary-bar">
                  <span style={{ width: `${Math.max(2, (r.score / 5000) * 100)}%` }} />
                </span>
                <span className="summary-distance">
                  {Math.round(r.distanceKm).toLocaleString()} km
                </span>
                <span className="summary-points">+{r.score.toLocaleString()}</span>
              </div>
            ))}
          </div>

          <div className="summary-actions">
            <button className="primary" onClick={start} disabled={loading}>
              Play again
              <RotateIcon size={16} />
            </button>
            <p className="attribution">
              Imagery: Panoramax contributors · Map: Esri / OpenStreetMap
            </p>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="app">
      <PanoramaViewer round={game?.round} />

      <div className="hud">
        <div className="hud-item">
          <span className="hud-label">Round</span>
          <span className="hud-value">
            {roundIndex + 1} / {game?.rounds}
          </span>
        </div>
        <div className="hud-item">
          <span className="hud-label">Score</span>
          <span className="hud-value">{totalScore.toLocaleString()}</span>
        </div>
        <div className="hud-item hud-pips-item">
          <span className="hud-label">Progress</span>
          <span className="hud-pips" aria-hidden="true">
            {Array.from({ length: game?.rounds || ROUNDS }).map((_, i) => (
              <span
                key={i}
                className={i < roundIndex ? 'done' : i === roundIndex ? 'active' : undefined}
              />
            ))}
          </span>
        </div>
        <button
          className={`ai-button ${hint ? 'used' : ''}`}
          onClick={askAi}
          disabled={hintLoading || Boolean(hint) || screen !== 'playing'}
          title="Ask the local AI for a vague hint (score penalty)"
        >
          {hint ? <CheckIcon size={14} /> : <SparklesIcon size={14} />}
          <span>{hint ? 'AI help used' : hintLoading ? 'Thinking…' : 'AI hint'}</span>
        </button>
      </div>

      {hint && (
        <div className="hint-card">
          <div className="hint-head">
            <span className="hint-tag">
              <SparklesIcon size={13} />
              AI hint
            </span>
            <span className="penalty">−{hint.penaltyPct}% score</span>
          </div>
          <p>{hint.text}</p>
        </div>
      )}

      <FloatingPanel
        title="Guess map"
        footer={
          screen === 'playing' ? (
            <>
              <div className="map-status">
                <span className="map-status-line">
                  <span className={`status-dot ${guess ? 'armed' : ''}`} />
                  {guess ? 'Pin placed — lock it in' : 'Click the map to drop a pin'}
                </span>
                <span className="map-source">{game?.round?.attribution}</span>
              </div>
              <button className="primary" onClick={handleGuess} disabled={!guess || loading}>
                {loading ? 'Scoring…' : 'Lock guess'}
              </button>
            </>
          ) : null
        }
      >
        <GuessMap
          guess={guess}
          onGuess={setGuess}
          disabled={screen !== 'playing'}
          truth={result?.trueLocation}
          distanceKm={result?.distanceKm}
          score={result?.score}
        />
      </FloatingPanel>

      {error && <div className="toast error">{error}</div>}

      {screen === 'roundResult' && result && (
        <ResultCard result={result} onNext={nextRound} />
      )}
    </div>
  );
}
