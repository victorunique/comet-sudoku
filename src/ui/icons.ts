import type { Difficulty } from '../domain/types.js';

export function svgComet(size = 44): string {
  return `<svg class="icon-comet" width="${size}" height="${Math.round(size * 0.72)}" viewBox="0 0 88 64" fill="none" aria-hidden="true">
    <path d="M6 34 C20 20 38 14 54 18 L40 36 Z" fill="#FF7C70" stroke="#202049" stroke-width="2.5" stroke-linejoin="round"/>
    <path d="M12 45 C26 32 42 26 56 28 L42 46 Z" fill="#FFCF54" stroke="#202049" stroke-width="2.5" stroke-linejoin="round"/>
    <path d="M22 54 C34 44 46 38 58 38 L48 52 Z" fill="#5FE3C0" stroke="#202049" stroke-width="2.5" stroke-linejoin="round"/>
    <circle cx="62" cy="28" r="18" fill="#FFCF54" stroke="#202049" stroke-width="3"/>
    <circle cx="57" cy="26" r="2.3" fill="#202049"/>
    <circle cx="68" cy="24" r="2.3" fill="#202049"/>
    <ellipse cx="53" cy="31" rx="3" ry="1.6" fill="#FF9A8B"/>
    <ellipse cx="71" cy="29" rx="3" ry="1.6" fill="#FF9A8B"/>
    <path d="M60 31 Q63.5 34.5 66.5 30" stroke="#202049" stroke-width="2.2" stroke-linecap="round" fill="none"/>
  </svg>`;
}

export function svgPlanet(difficulty: Difficulty, size = 36): string {
  if (difficulty === 'easy') {
    return `<svg width="${size}" height="${size}" viewBox="0 0 40 40" fill="none" aria-hidden="true">
      <ellipse cx="20" cy="21" rx="17" ry="6" transform="rotate(-18 20 21)" stroke="#202049" stroke-width="2.2" fill="#FFCF54"/>
      <circle cx="20" cy="20" r="10.5" fill="#7DE6D0" stroke="#202049" stroke-width="2.2"/>
      <path d="M6 26 Q20 29 34 15" stroke="#FFCF54" stroke-width="3" stroke-linecap="round" fill="none"/>
      <path d="M6 26 Q20 29 34 15" stroke="#202049" stroke-width="1.5" stroke-linecap="round" fill="none"/>
    </svg>`;
  }
  if (difficulty === 'medium') {
    return `<svg width="${size}" height="${size}" viewBox="0 0 40 40" fill="none" aria-hidden="true">
      <ellipse cx="20" cy="20" rx="18" ry="6.5" transform="rotate(-20 20 20)" stroke="#202049" stroke-width="2" fill="none"/>
      <ellipse cx="20" cy="20" rx="15" ry="4.5" transform="rotate(-20 20 20)" stroke="#FFCF54" stroke-width="2" fill="none"/>
      <circle cx="20" cy="20" r="10" fill="#B79BFF" stroke="#202049" stroke-width="2.2"/>
    </svg>`;
  }
  return `<svg width="${size}" height="${size}" viewBox="0 0 40 40" fill="none" aria-hidden="true">
    <circle cx="19" cy="21" r="10.5" fill="#FF8C82" stroke="#202049" stroke-width="2.2"/>
    <circle cx="32" cy="11" r="4" fill="#FFCF54" stroke="#202049" stroke-width="2"/>
  </svg>`;
}

export function svgStar(filled = true, size = 24): string {
  const fill = filled ? '#FFCF54' : 'none';
  return `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" aria-hidden="true">
    <path d="M12 2.5 L14.9 8.4 L21.4 9.3 L16.7 13.9 L17.8 20.4 L12 17.3 L6.2 20.4 L7.3 13.9 L2.6 9.3 L9.1 8.4 Z"
      fill="${fill}" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/>
  </svg>`;
}

export function svgBack(): string {
  return `<svg width="22" height="22" viewBox="0 0 24 24" fill="none" aria-hidden="true">
    <path d="M19 12H5M11 6l-6 6 6 6" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/>
  </svg>`;
}

export function svgSettings(): string {
  return `<svg width="22" height="22" viewBox="0 0 24 24" fill="none" aria-hidden="true">
    <path d="M4 7h16M4 12h16M4 17h16" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>
    <circle cx="9" cy="7" r="2.3" fill="var(--tool-bg)" stroke="currentColor" stroke-width="2"/>
    <circle cx="15" cy="12" r="2.3" fill="var(--tool-bg)" stroke="currentColor" stroke-width="2"/>
    <circle cx="10" cy="17" r="2.3" fill="var(--tool-bg)" stroke="currentColor" stroke-width="2"/>
  </svg>`;
}

export function svgMap(): string {
  return `<svg width="22" height="22" viewBox="0 0 24 24" fill="none" aria-hidden="true">
    <path d="M3 6l6-2 6 2 6-2v14l-6 2-6-2-6 2V6zM9 4v14M15 6v14" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/>
  </svg>`;
}

export function svgUndo(): string {
  return `<svg width="22" height="22" viewBox="0 0 24 24" fill="none" aria-hidden="true">
    <path d="M9 14L4 9l5-5" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/>
    <path d="M4 9h10.5a5.5 5.5 0 0 1 0 11H11" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/>
  </svg>`;
}

export function svgErase(): string {
  return `<svg width="22" height="22" viewBox="0 0 24 24" fill="none" aria-hidden="true">
    <path d="M7 20h12M4.5 14.5l8-8a2.1 2.1 0 0 1 3 0l4 4a2.1 2.1 0 0 1 0 3l-5.5 5.5H8.5l-4-4.5z" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>
  </svg>`;
}

export function svgPencil(): string {
  return `<svg width="22" height="22" viewBox="0 0 24 24" fill="none" aria-hidden="true">
    <path d="M4 20h4l11-11-4-4L4 16v4zM13 7l4 4" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>
  </svg>`;
}

export function svgBulb(): string {
  return `<svg width="22" height="22" viewBox="0 0 24 24" fill="none" aria-hidden="true">
    <path d="M9 18h6M10 21h4M12 3a6 6 0 0 0-3.5 10.9c.7.5 1 1.2 1 2.1h5c0-.9.3-1.6 1-2.1A6 6 0 0 0 12 3z" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>
  </svg>`;
}

export function svgLock(): string {
  return `<svg width="13" height="13" viewBox="0 0 24 24" fill="none" aria-hidden="true">
    <rect x="5" y="11" width="14" height="10" rx="2" stroke="currentColor" stroke-width="2.2" fill="var(--tool-bg)"/>
    <path d="M8 11V7a4 4 0 0 1 8 0v4" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/>
  </svg>`;
}

export function svgSun(): string {
  return `<svg width="24" height="24" viewBox="0 0 24 24" fill="none" aria-hidden="true">
    <circle cx="12" cy="12" r="4.5" stroke="currentColor" stroke-width="2"/>
    <path d="M12 2v2.5M12 19.5V22M4.9 4.9l1.8 1.8M17.3 17.3l1.8 1.8M2 12h2.5M19.5 12H22M4.9 19.1l1.8-1.8M17.3 6.7l1.8-1.8" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>
  </svg>`;
}

export function svgMoon(): string {
  return `<svg width="24" height="24" viewBox="0 0 24 24" fill="none" aria-hidden="true">
    <path d="M20 14.5A8 8 0 0 1 9.5 4a7 7 0 1 0 10.5 10.5z" fill="currentColor"/>
  </svg>`;
}

export function svgArrowRight(): string {
  return `<svg width="20" height="20" viewBox="0 0 24 24" fill="none" aria-hidden="true">
    <path d="M5 12h14M13 6l6 6-6 6" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/>
  </svg>`;
}
