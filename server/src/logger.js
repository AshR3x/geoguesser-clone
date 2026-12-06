import fs from 'node:fs';
import path from 'node:path';
import { config } from './config.js';

const LEVELS = { debug: 10, info: 20, warn: 30, error: 40 };
const threshold = LEVELS[config.logLevel] ?? LEVELS.debug;

const fmt = (value) => {
  if (value instanceof Error) return value.stack || value.message;
  if (typeof value === 'string') return value;
  try {
    return JSON.stringify(value);
  } catch {
    return String(value);
  }
};

const fileForToday = () =>
  path.join(config.logDir, `server-${new Date().toISOString().slice(0, 10)}.log.txt`);

let ensuredDir = false;
let fileWarningShown = false;

function writeToFile(line) {
  if (!config.logToFile) return;
  try {
    if (!ensuredDir) {
      fs.mkdirSync(config.logDir, { recursive: true });
      ensuredDir = true;
    }
    fs.appendFileSync(fileForToday(), line);
  } catch (err) {
    if (!fileWarningShown) {
      fileWarningShown = true;
      process.stderr.write(`[logger] cannot write log file (${err.message}) - console only\n`);
    }
  }
}

function write(level, scope, args) {
  if (LEVELS[level] < threshold) return;
  const line = `${new Date().toISOString()} ${level.toUpperCase().padEnd(5)} [${scope}] ${args.map(fmt).join(' ')}\n`;
  (level === 'error' ? process.stderr : process.stdout).write(line);
  writeToFile(line);
}

export function logger(scope) {
  return {
    debug: (...args) => write('debug', scope, args),
    info: (...args) => write('info', scope, args),
    warn: (...args) => write('warn', scope, args),
    error: (...args) => write('error', scope, args),
  };
}

export function initLogging() {
  logger('logger').info(
    `logging to ${config.logToFile ? config.logDir : 'console only'} level=${config.logLevel}`,
  );
}
