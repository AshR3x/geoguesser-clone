// Fire-and-forget browser logging. Entries are forwarded to the API, which
// appends them to the same daily .txt log as the server (prefixed [web:*]).
function serialize(data) {
  if (data === undefined) return undefined;
  if (data instanceof Error) return { name: data.name, message: data.message, stack: data.stack };
  try {
    JSON.stringify(data);
    return data;
  } catch {
    return String(data);
  }
}

function send(entry) {
  try {
    fetch('/api/log', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(entry),
      keepalive: true,
    }).catch(() => {});
  } catch {
    // never let logging break the app
  }
}

export function log(level, scope, message, data) {
  const payload = { level, scope, message: String(message ?? ''), data: serialize(data) };
  const consoleFn = level === 'error' ? console.error : level === 'warn' ? console.warn : console.debug;
  consoleFn(`[${scope}] ${payload.message}`, data ?? '');
  send(payload);
}

export const debug = (scope, message, data) => log('debug', scope, message, data);
export const info = (scope, message, data) => log('info', scope, message, data);
export const warn = (scope, message, data) => log('warn', scope, message, data);
export const error = (scope, message, data) => log('error', scope, message, data);
