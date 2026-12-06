import React from 'react';
import { createRoot } from 'react-dom/client';
import App from './App.jsx';
import { error as logError, info } from './logger.js';
import './styles.css';

info('app', 'frontend booted', {
  userAgent: navigator.userAgent,
  language: navigator.language,
});

window.addEventListener('error', (event) => {
  logError('window', event.message, {
    source: event.filename,
    line: event.lineno,
    column: event.colno,
  });
});

window.addEventListener('unhandledrejection', (event) => {
  logError('promise', String(event.reason?.message || event.reason), event.reason);
});

createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>,
);
