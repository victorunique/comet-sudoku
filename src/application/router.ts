import type { Route } from './types.js';

const PLAY_RE = /^#\/play\/([a-zA-Z0-9_-]+)$/;

export function parseHash(hash: string): Route {
  const clean = hash.trim();
  if (clean === '#/levels') return { view: 'levels' };
  const match = PLAY_RE.exec(clean);
  if (match && match[1]) {
    return { view: 'play', levelId: match[1] };
  }
  return { view: 'home' };
}

export function toHash(route: Route): string {
  if (route.view === 'levels') return '#/levels';
  if (route.view === 'play') return `#/play/${route.levelId}`;
  return '#/';
}
