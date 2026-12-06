async function request(path, options) {
  const res = await fetch(path, {
    headers: { 'Content-Type': 'application/json' },
    ...options,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || `Request failed (${res.status})`);
  return data;
}

export const startGame = (rounds) =>
  request('/api/game', { method: 'POST', body: JSON.stringify({ rounds }) });

export const submitGuess = (gameId, lat, lng) =>
  request(`/api/game/${gameId}/guess`, {
    method: 'POST',
    body: JSON.stringify({ lat, lng }),
  });

export const requestHint = (gameId) =>
  request(`/api/game/${gameId}/hint`, { method: 'POST' });
