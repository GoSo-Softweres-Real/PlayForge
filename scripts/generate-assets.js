'use strict';

/**
 * Generates the PlayForge visual assets:
 *  - SVG game thumbnails (web/assets/thumbs)
 *  - App icon SVG + PNGs + ICO (web/assets/icons, build/)
 * Run:  node scripts/generate-assets.js
 */

const fs = require('fs');
const path = require('path');
const { pathToFileURL } = require('url');
const sharp = require('sharp');

const ROOT = path.join(__dirname, '..');
const THUMB_DIR = path.join(ROOT, 'web', 'assets', 'thumbs');
const ICON_DIR = path.join(ROOT, 'web', 'assets', 'icons');
const BUILD_DIR = path.join(ROOT, 'build');

const ACCENT_FALLBACK = '#8b5cf6';
const ACCENT2_FALLBACK = '#22d3ee';

function ensure(dir) {
  fs.mkdirSync(dir, { recursive: true });
}

function escXml(value) {
  return String(value == null ? '' : value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function colour(value, fallback) {
  return /^#[0-9a-f]{3,8}$/i.test(String(value || '')) ? value : fallback;
}

/* ------------------------------------------------------------------ */
/* Game thumbnails                                                     */
/* ------------------------------------------------------------------ */
function thumbSvg(game) {
  const a = colour(game.accent, ACCENT_FALLBACK);
  const b = colour(game.accent2, ACCENT2_FALLBACK);
  const name = escXml((game.name || 'PlayForge').toUpperCase());
  const tagline = escXml(game.tagline || '');
  const emoji = escXml(game.emoji || '🎮');
  const category = escXml((game.category || 'Arcade').toUpperCase());
  return `<svg xmlns="http://www.w3.org/2000/svg" width="800" height="450" viewBox="0 0 800 450" role="img" aria-label="${escXml(game.name)}">
  <defs>
    <linearGradient id="bg" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0" stop-color="${b}" stop-opacity="0.55"/>
      <stop offset="0.45" stop-color="#11142a"/>
      <stop offset="1" stop-color="#070812"/>
    </linearGradient>
    <linearGradient id="accent" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0" stop-color="${a}"/>
      <stop offset="1" stop-color="${b}"/>
    </linearGradient>
    <radialGradient id="glow" cx="0.5" cy="0.5" r="0.5">
      <stop offset="0" stop-color="${a}" stop-opacity="0.65"/>
      <stop offset="1" stop-color="${a}" stop-opacity="0"/>
    </radialGradient>
    <pattern id="grid" width="40" height="40" patternUnits="userSpaceOnUse">
      <path d="M40 0H0V40" fill="none" stroke="#ffffff" stroke-opacity="0.06" stroke-width="1"/>
    </pattern>
    <filter id="soft" x="-40%" y="-40%" width="180%" height="180%">
      <feGaussianBlur stdDeviation="18"/>
    </filter>
  </defs>
  <rect width="800" height="450" fill="url(#bg)"/>
  <rect width="800" height="450" fill="url(#grid)"/>
  <circle cx="612" cy="180" r="210" fill="url(#glow)"/>
  <circle cx="612" cy="180" r="150" fill="none" stroke="${a}" stroke-opacity="0.35" stroke-width="2"/>
  <circle cx="612" cy="180" r="196" fill="none" stroke="${b}" stroke-opacity="0.18" stroke-width="2" stroke-dasharray="8 12"/>
  <circle cx="612" cy="180" r="86" fill="${a}" fill-opacity="0.18" filter="url(#soft)"/>
  <text x="612" y="242" text-anchor="middle" font-size="168" font-family="'Segoe UI Emoji','Apple Color Emoji','Noto Color Emoji',sans-serif">${emoji}</text>
  <rect x="40" y="40" width="${Math.max(120, category.length * 12 + 34)}" height="34" rx="17" fill="#080a17" fill-opacity="0.55" stroke="${a}" stroke-opacity="0.5"/>
  <text x="57" y="62" font-family="'Segoe UI',Arial,sans-serif" font-size="13" font-weight="700" letter-spacing="2" fill="${a}">${category}</text>
  <text x="42" y="352" font-family="'Segoe UI',Arial,sans-serif" font-size="15" font-weight="700" letter-spacing="4" fill="#ffffff" fill-opacity="0.45">PLAYFORGE</text>
  <text x="42" y="392" font-family="'Segoe UI',Arial,sans-serif" font-size="34" font-weight="800" fill="#f4f6ff">${name}</text>
  <text x="42" y="420" font-family="'Segoe UI',Arial,sans-serif" font-size="16" fill="#ffffff" fill-opacity="0.6">${tagline}</text>
  <rect x="0" y="446" width="800" height="4" fill="url(#accent)"/>
</svg>`;
}

/* ------------------------------------------------------------------ */
/* App icon                                                            */
/* ------------------------------------------------------------------ */
function iconSvg(size = 1024, maskable = false) {
  const pad = maskable ? 110 : 0;
  const scale = maskable ? 0.82 : 1;
  const offset = (size - size * scale) / 2;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 ${size} ${size}">
  <defs>
    <linearGradient id="bg" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0" stop-color="#171a33"/>
      <stop offset="0.55" stop-color="#0c0e1d"/>
      <stop offset="1" stop-color="#05060d"/>
    </linearGradient>
    <linearGradient id="bolt" x1="0.1" y1="0" x2="0.9" y2="1">
      <stop offset="0" stop-color="#67e8f9"/>
      <stop offset="0.45" stop-color="#8b5cf6"/>
      <stop offset="1" stop-color="#f472b6"/>
    </linearGradient>
    <radialGradient id="halo" cx="0.5" cy="0.5" r="0.5">
      <stop offset="0" stop-color="#8b5cf6" stop-opacity="0.55"/>
      <stop offset="1" stop-color="#8b5cf6" stop-opacity="0"/>
    </radialGradient>
    <linearGradient id="ring" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0" stop-color="#22d3ee"/>
      <stop offset="1" stop-color="#f472b6"/>
    </linearGradient>
    <filter id="glow" x="-50%" y="-50%" width="200%" height="200%">
      <feGaussianBlur stdDeviation="${size * 0.03}" result="b"/>
      <feMerge><feMergeNode in="b"/><feMergeNode in="SourceGraphic"/></feMerge>
    </filter>
  </defs>
  <rect width="${size}" height="${size}" rx="${size * 0.22}" fill="url(#bg)"/>
  <g transform="translate(${offset + pad * 0} ${offset}) scale(${scale})">
    <circle cx="${size / 2}" cy="${size / 2}" r="${size * 0.36}" fill="url(#halo)"/>
    <circle cx="${size / 2}" cy="${size / 2}" r="${size * 0.355}" fill="none" stroke="url(#ring)" stroke-opacity="0.55" stroke-width="${size * 0.012}"/>
    <circle cx="${size / 2}" cy="${size / 2}" r="${size * 0.30}" fill="none" stroke="#ffffff" stroke-opacity="0.08" stroke-width="${size * 0.006}" stroke-dasharray="${size * 0.02} ${size * 0.028}"/>
    <path d="M${size * 0.565} ${size * 0.185} L${size * 0.335} ${size * 0.555} H${size * 0.475} L${size * 0.435} ${size * 0.83} L${size * 0.69} ${size * 0.43} H${size * 0.545} Z"
      fill="url(#bolt)" stroke="#ffffff" stroke-opacity="0.55" stroke-width="${size * 0.012}" stroke-linejoin="round" filter="url(#glow)"/>
    <circle cx="${size * 0.735}" cy="${size * 0.285}" r="${size * 0.022}" fill="#22d3ee"/>
    <circle cx="${size * 0.275}" cy="${size * 0.72}" r="${size * 0.016}" fill="#f472b6"/>
    <circle cx="${size * 0.27}" cy="${size * 0.30}" r="${size * 0.011}" fill="#ffffff" fill-opacity="0.7"/>
  </g>
</svg>`;
}

/* ------------------------------------------------------------------ */
/* ICO writer (PNG-compressed entries, Vista+)                         */
/* ------------------------------------------------------------------ */
function buildIco(images) {
  // images: [{ size, png: Buffer }]
  const count = images.length;
  const header = Buffer.alloc(6);
  header.writeUInt16LE(0, 0);
  header.writeUInt16LE(1, 2);
  header.writeUInt16LE(count, 4);

  const entries = Buffer.alloc(count * 16);
  let offset = 6 + count * 16;
  images.forEach((img, i) => {
    const base = i * 16;
    entries.writeUInt8(img.size >= 256 ? 0 : img.size, base + 0);
    entries.writeUInt8(img.size >= 256 ? 0 : img.size, base + 1);
    entries.writeUInt8(0, base + 2);
    entries.writeUInt8(0, base + 3);
    entries.writeUInt16LE(1, base + 4);
    entries.writeUInt16LE(32, base + 6);
    entries.writeUInt32LE(img.png.length, base + 8);
    entries.writeUInt32LE(offset, base + 12);
    offset += img.png.length;
  });

  return Buffer.concat([header, entries, ...images.map((i) => i.png)]);
}

/* ------------------------------------------------------------------ */
/* Main                                                                */
/* ------------------------------------------------------------------ */
async function main() {
  ensure(THUMB_DIR);
  ensure(ICON_DIR);
  ensure(BUILD_DIR);

  const dataUrl = pathToFileURL(path.join(ROOT, 'web', 'js', 'data.js')).href;
  const { GAMES } = await import(dataUrl);

  // Thumbnails
  for (const game of GAMES) {
    fs.writeFileSync(path.join(THUMB_DIR, game.id + '.svg'), thumbSvg(game), 'utf8');
  }
  console.log('[assets] thumbnails:', GAMES.map((g) => g.id).join(', '));

  // Icon sources
  const icon = iconSvg(1024, false);
  const maskable = iconSvg(1024, true);
  fs.writeFileSync(path.join(ICON_DIR, 'icon.svg'), icon, 'utf8');
  fs.writeFileSync(path.join(ICON_DIR, 'favicon.svg'), icon, 'utf8');

  const png = (svg, size) => sharp(Buffer.from(svg)).resize(size, size, { fit: 'cover' }).png({ compressionLevel: 9 }).toBuffer();

  const sizes = {
    512: await png(icon, 512),
    384: await png(icon, 384),
    256: await png(icon, 256),
    192: await png(icon, 192),
    180: await png(icon, 180),
    128: await png(icon, 128),
    64: await png(icon, 64),
    48: await png(icon, 48),
    32: await png(icon, 32),
    16: await png(icon, 16)
  };

  fs.writeFileSync(path.join(ICON_DIR, 'icon-512.png'), sizes[512]);
  fs.writeFileSync(path.join(ICON_DIR, 'icon-384.png'), sizes[384]);
  fs.writeFileSync(path.join(ICON_DIR, 'icon-192.png'), sizes[192]);
  fs.writeFileSync(path.join(ICON_DIR, 'apple-touch-icon.png'), sizes[180]);
  fs.writeFileSync(path.join(ICON_DIR, 'favicon-32.png'), sizes[32]);
  fs.writeFileSync(path.join(ICON_DIR, 'icon-maskable-512.png'), await png(maskable, 512));

  // Build resources for Electron / Windows
  fs.writeFileSync(path.join(BUILD_DIR, 'icon.png'), sizes[512]);
  fs.writeFileSync(
    path.join(BUILD_DIR, 'icon.ico'),
    buildIco([
      { size: 256, png: sizes[256] },
      { size: 128, png: sizes[128] },
      { size: 64, png: sizes[64] },
      { size: 48, png: sizes[48] },
      { size: 32, png: sizes[32] },
      { size: 16, png: sizes[16] }
    ])
  );
  fs.writeFileSync(
    path.join(ICON_DIR, 'favicon.ico'),
    buildIco([
      { size: 48, png: sizes[48] },
      { size: 32, png: sizes[32] },
      { size: 16, png: sizes[16] }
    ])
  );

  console.log('[assets] icons written to web/assets/icons and build/');
  console.log('[assets] done');
}

main().catch((err) => {
  console.error('[assets] failed:', err);
  process.exit(1);
});
