import { SongGenre, SongLanguage } from '../models/Song.js';

const GENRE_ACCENTS: Record<SongGenre, { primary: string; secondary: string; badge: string }> = {
  Romantic: { primary: '#7C3AED', secondary: '#A78BFA', badge: 'RM' },
  'Item / Party': { primary: '#6D28D9', secondary: '#F59E0B', badge: 'PT' },
  Action: { primary: '#5B21B6', secondary: '#EF4444', badge: 'AC' },
  Drama: { primary: '#4C1D95', secondary: '#A78BFA', badge: 'DR' },
  Other: { primary: '#7C3AED', secondary: '#22C55E', badge: 'OT' },
};

function escapeXml(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

/**
 * Produces a lightweight, crisp dark-themed SVG artwork data URI matching TuneTogether's palette.
 */
export function generateCoverDataUri(
  title: string,
  language: SongLanguage,
  genre: SongGenre,
  index = 1
): string {
  const palette = GENRE_ACCENTS[genre] || GENRE_ACCENTS.Other;
  const shortTitle = escapeXml(title.slice(0, 18));
  const safeLang = escapeXml(language.toUpperCase());
  const safeGenre = escapeXml(genre.toUpperCase());
  const circleX = 110 + ((index * 37) % 100);
  const circleY = 95 + ((index * 29) % 80);

  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="320" height="320" viewBox="0 0 320 320">
    <rect width="320" height="320" rx="24" fill="#1E1E1E"/>
    <circle cx="${circleX}" cy="${circleY}" r="96" fill="${palette.primary}" fill-opacity="0.28"/>
    <circle cx="230" cy="220" r="64" fill="${palette.secondary}" fill-opacity="0.18"/>
    <rect x="24" y="24" width="68" height="26" rx="13" fill="#252525"/>
    <text x="58" y="41" text-anchor="middle" font-family="Arial,sans-serif" font-size="11" font-weight="bold" fill="#A78BFA">${safeLang}</text>
    <path d="M196 108v74a22 22 0 1 1-14-20.5V130l-52 13v55a22 22 0 1 1-14-20.5V120c0-6 4-11.2 9.8-12.7l58-14.5c7.2-1.8 12.2 3.5 12.2 15.2z" fill="#FFFFFF" fill-opacity="0.92"/>
    <text x="24" y="268" font-family="Arial,sans-serif" font-size="17" font-weight="bold" fill="#FFFFFF">${shortTitle}</text>
    <text x="24" y="292" font-family="Arial,sans-serif" font-size="11" fill="#B3B3B3">${safeGenre}</text>
  </svg>`;

  return `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
}
