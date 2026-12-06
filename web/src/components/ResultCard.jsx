import { ArrowRightIcon, MapPinIcon, SparklesIcon } from './Icon.jsx';

export default function ResultCard({ result, onNext }) {
  const headline =
    result.score >= 4500
      ? 'Spot on!'
      : result.score >= 2500
        ? 'Nice one!'
        : result.score >= 1000
          ? 'Not bad'
          : 'Way off';

  const accuracy = Math.max(0, Math.min(100, Math.round((result.score / 5000) * 100)));

  return (
    <div className="overlay">
      <div className="card result-card">
        <p className="eyebrow">Round {(result.round ?? 0) + 1}</p>
        <h2>{headline}</h2>

        <div className="result-meter" aria-hidden="true">
          <span style={{ width: `${Math.max(2, accuracy)}%` }} />
        </div>
        <div className="result-meter-labels">
          <span>Accuracy</span>
          <span>{accuracy}%</span>
        </div>

        <div className="result-stats">
          <div>
            <span className="big">{Math.round(result.distanceKm).toLocaleString()} km</span>
            <span>away</span>
          </div>
          <div>
            <span className="big">+{result.score.toLocaleString()}</span>
            <span>points</span>
          </div>
        </div>

        <p className="result-location">
          <MapPinIcon size={14} />
          {result.trueLocation.label}
        </p>

        {result.aiHelpUsed && (
          <p className="penalty-line">
            <SparklesIcon size={12} />
            AI help used · −{result.penaltyPct}% (−{result.penalty.toLocaleString()} pts)
          </p>
        )}
        <p className="result-source">{result.attribution}</p>
        <button className="primary" onClick={onNext}>
          {result.done ? 'See summary' : 'Next round'}
          <ArrowRightIcon size={16} />
        </button>
      </div>
    </div>
  );
}
