import { useCallback, useEffect, useState } from 'react';
import PanoramaViewer from './components/PanoramaViewer.jsx';
import GuessMap from './components/GuessMap.jsx';
import FloatingPanel from './components/FloatingPanel.jsx';
import ResultCard from './components/ResultCard.jsx';
import { startGame, submitGuess, requestHint } from './api.js';
import { debug, info, warn } from './logger.js';

const ROUNDS = 5;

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
        <div className="card menu-card">
          <p className="eyebrow">Open street imagery</p>
          <h1>
            GeoGuess <span>Clone</span>
          </h1>
          <p>Explore street-level imagery from open sources and drop a pin where you think it is.</p>
          <button className="primary" onClick={start} disabled={loading}>
            {loading ? 'Starting…' : `Play ${ROUNDS} rounds`}
          </button>
          {error && <p className="error">{error}</p>}
          <p className="attribution">
            Imagery: Panoramax contributors · Map: Esri / OpenStreetMap
          </p>
        </div>
      </div>
    );
  }

  if (screen === 'summary') {
    return (
      <div className="menu">
        <div className="card menu-card summary">
          <p className="eyebrow">Run complete</p>
          <h1 className="summary-score">
            {totalScore.toLocaleString()}
            <span>pts</span>
          </h1>
          <ul>
            {results.map((r, i) => (
              <li key={i}>
                <span>Round {i + 1}</span>
                <span>{Math.round(r.distanceKm).toLocaleString()} km</span>
                <span>+{r.score.toLocaleString()}</span>
              </li>
            ))}
          </ul>
          <button className="primary" onClick={start} disabled={loading}>
            Play again
          </button>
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
        <button
          className={`ai-button ${hint ? 'used' : ''}`}
          onClick={askAi}
          disabled={hintLoading || Boolean(hint) || screen !== 'playing'}
          title="Ask the local AI for a vague hint (score penalty)"
        >
          {hint ? 'AI help used' : hintLoading ? 'Thinking…' : '🤖 AI hint'}
        </button>
      </div>

      {hint && (
        <div className="hint-card">
          <div className="hint-head">
            <span>🤖 AI hint</span>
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
              <span className="muted small">{game?.round?.attribution}</span>
              <button className="primary" onClick={handleGuess} disabled={!guess || loading}>
                {loading ? 'Scoring…' : 'Guess'}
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
