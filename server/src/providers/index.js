import { panoramax } from './panoramax.js';
import { mapillary } from './mapillary.js';

export const providers = [panoramax, mapillary].filter((p) => p.enabled());

export function describeProviders() {
  return providers.map((p) => p.name).join(', ');
}
