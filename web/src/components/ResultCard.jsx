export default function ResultCard({ result, onNext }) {
  const headline =
    result.score >= 4500
      ? 'Spot on!'
      : result.score >= 2500
        ? 'Nice one!'
        : result.score >= 1000
          ? 'Not bad'
          : 'Way off';

  return (
    <div className="overlay">
      <div className="card result-card">
        <p className="eyebrow">Round {(result.round ?? 0) + 1}</p>
        <h2>{headline}</h2>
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
        <p className="muted">{result.trueLocation.label}</p>
        {result.aiHelpUsed && (
          <p className="penalty-line">
            AI help used · −{result.penaltyPct}% (−{result.penalty.toLocaleString()} pts)
          </p>
        )}
        <p className="muted small">{result.attribution}</p>
        <button className="primary" onClick={onNext}>
          {result.done ? 'See summary' : 'Next round'}
        </button>
      </div>
    </div>
  );
}
