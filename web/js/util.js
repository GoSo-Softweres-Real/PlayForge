const ICONS = {
  home: '<path d="M3 10.7 12 3l9 7.7"/><path d="M5.5 9.6V21h13V9.6"/><path d="M9.5 21v-6.5h5V21"/>',
  gamepad:
    '<path d="M6.5 7h11a4.5 4.5 0 0 1 4.4 5.4l-.8 4a3 3 0 0 1-5.1 1.6l-1.6-1.6H9.6L8 18a3 3 0 0 1-5.1-1.6l-.8-4A4.5 4.5 0 0 1 6.5 7Z"/><path d="M7 10.5v3M5.5 12h3"/><circle cx="16.6" cy="10.9" r=".8" fill="currentColor" stroke="none"/><circle cx="18.4" cy="13" r=".8" fill="currentColor" stroke="none"/>',
  users:
    '<circle cx="9" cy="8" r="3.4"/><path d="M2.8 20c.4-3.2 2.9-5.2 6.2-5.2s5.8 2 6.2 5.2"/><path d="M16 5.2a3.2 3.2 0 0 1 0 6.2"/><path d="M17.6 15.1c2.2.5 3.6 2.1 3.9 4.4"/>',
  trophy:
    '<path d="M8 4h8v4.5a4 4 0 0 1-8 0V4Z"/><path d="M8 6H4.5v1.5A3.5 3.5 0 0 0 8 11"/><path d="M16 6h3.5v1.5A3.5 3.5 0 0 1 16 11"/><path d="M12 12.5V17"/><path d="M8.5 21h7"/><path d="M9.5 17h5l.6 4H8.9l.6-4Z"/>',
  user: '<circle cx="12" cy="8" r="3.6"/><path d="M4.5 21c.5-4 3.5-6 7.5-6s7 2 7.5 6"/>',
  settings:
    '<circle cx="12" cy="12" r="3"/><path d="M12 2.5v2.2M12 19.3v2.2M21.5 12h-2.2M4.7 12H2.5M18.7 5.3l-1.6 1.6M6.9 17.1l-1.6 1.6M18.7 18.7l-1.6-1.6M6.9 6.9 5.3 5.3"/><circle cx="12" cy="12" r="8" opacity=".35"/>',
  search: '<circle cx="10.8" cy="10.8" r="6.3"/><path d="m15.5 15.5 4.7 4.7"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  x: '<path d="m6 6 12 12M18 6 6 18"/>',
  check: '<path d="m4.5 12.5 4.5 4.5L19.5 6.5"/>',
  chevronRight: '<path d="m9 5 7 7-7 7"/>',
  chevronDown: '<path d="m5 9 7 7 7-7"/>',
  arrowLeft: '<path d="M20 12H4M10 6l-6 6 6 6"/>',
  arrowRight: '<path d="M4 12h16M14 6l6 6-6 6"/>',
  play: '<path d="M8 5.2v13.6L19 12 8 5.2Z" fill="currentColor" stroke="none"/>',
  bolt: '<path d="M13.5 2 5 13.2h5.4L9.8 22l8.9-11.6h-5.6L13.5 2Z" fill="currentColor" stroke="none"/>',
  bank: '<rect x="3" y="5" width="18" height="14" rx="2"/><path d="M3 10h18"/><path d="M7 15h4"/><circle cx="17" cy="15" r="1.2" fill="currentColor" stroke="none"/>',
  coin: '<circle cx="12" cy="12" r="8.4"/><path d="M14.5 8.7c-.6-.7-1.5-1-2.6-1-1.7 0-2.8.9-2.8 2.2 0 1.5 1.3 1.9 3 2.3 1.7.4 2.8.9 2.8 2.4 0 1.4-1.2 2.3-3 2.3-1.2 0-2.2-.4-2.9-1.2"/><path d="M12 6v12"/>',
  star: '<path d="m12 3 2.7 5.6 6.1.9-4.4 4.3 1 6.1-5.4-2.9-5.4 2.9 1-6.1L3.2 9.5l6.1-.9L12 3Z"/>',
  qr: '<rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/><path d="M14 14h3v3h-3zM20 14v2M14 20h2M18 18h3v3h-3z"/>',
  scan: '<path d="M4 9V5a1 1 0 0 1 1-1h4M20 9V5a1 1 0 0 0-1-1h-4M4 15v4a1 1 0 0 0 1 1h4M20 15v4a1 1 0 0 1-1 1h-4"/><path d="M7.5 12h9"/>',
  camera: '<path d="M4 8.5h2.6L8 6.2h8l1.4 2.3H20a1.5 1.5 0 0 1 1.5 1.5v8A1.5 1.5 0 0 1 20 19.5H4A1.5 1.5 0 0 1 2.5 18v-8A1.5 1.5 0 0 1 4 8.5Z"/><circle cx="12" cy="13.8" r="3.2"/>',
  send: '<path d="m21 3-8.4 18-2.2-7.4L3 11.4 21 3Z"/><path d="M10.4 13.6 21 3"/>',
  copy: '<rect x="8" y="8" width="12" height="12" rx="2"/><path d="M16 8V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h2"/>',
  logout: '<path d="M14 4h4a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2h-4"/><path d="M10 8l-4 4 4 4M6 12h11"/>',
  wifi: '<path d="M3.5 9.2a13 13 0 0 1 17 0M6.7 12.7a8.4 8.4 0 0 1 10.6 0M9.9 16.1a3.8 3.8 0 0 1 4.2 0"/><circle cx="12" cy="19.4" r=".9" fill="currentColor" stroke="none"/>',
  wifiOff: '<path d="m3 3 18 18"/><path d="M8.6 8.6a13 13 0 0 1 11.9.6M6.7 12.7a8.4 8.4 0 0 1 4.3-1.5M9.9 16.1a3.8 3.8 0 0 1 4.2 0"/><circle cx="12" cy="19.4" r=".9" fill="currentColor" stroke="none"/>',
  sword: '<path d="m14.5 3 6.5 0 0 6.5-9.5 9.5-3.3-3.3L14.5 3Z"/><path d="m8.2 14.8-4.7 4.7M5 15l4 4M3 21l2-2"/>',
  chat: '<path d="M21 12a8.5 8.5 0 0 1-8.5 8.5c-1.5 0-3-.4-4.2-1.1L3 21l1.6-5.3A8.5 8.5 0 1 1 21 12Z"/><path d="M8 12h.01M12 12h.01M16 12h.01"/>',
  refresh: '<path d="M20 11a8 8 0 0 0-14.3-4.3L4 8.5"/><path d="M4 4v4.5h4.5"/><path d="M4 13a8 8 0 0 0 14.3 4.3L20 15.5"/><path d="M20 20v-4.5h-4.5"/>',
  volume: '<path d="M11 5 6.5 8.7H3v6.6h3.5L11 19V5Z"/><path d="M15 9a4 4 0 0 1 0 6M17.8 6.5a7.6 7.6 0 0 1 0 11"/>',
  volumeOff: '<path d="M11 5 6.5 8.7H3v6.6h3.5L11 19V5Z"/><path d="m15.5 9.5 4 4M19.5 9.5l-4 4"/>',
  crown: '<path d="m3 8 4.5 3L12 4l4.5 7L21 8l-1.6 10.5H4.6L3 8Z"/><path d="M4.6 18.5h14.8"/>',
  sparkles: '<path d="m12 3 1.5 4.5L18 9l-4.5 1.5L12 15l-1.5-4.5L6 9l4.5-1.5L12 3Z"/><path d="m19 14 .9 2.6 2.6.9-2.6.9L19 21l-.9-2.6-2.6-.9 2.6-.9L19 14Z"/><path d="m5 14 .7 2 2 .7-2 .7L5 19.5l-.7-2.1-2-.7 2-.7L5 14Z"/>',
  grid: '<rect x="3.5" y="3.5" width="7" height="7" rx="1.4"/><rect x="13.5" y="3.5" width="7" height="7" rx="1.4"/><rect x="3.5" y="13.5" width="7" height="7" rx="1.4"/><rect x="13.5" y="13.5" width="7" height="7" rx="1.4"/>',
  lock: '<rect x="4.5" y="10" width="15" height="10.5" rx="2"/><path d="M8 10V7.5a4 4 0 0 1 8 0V10"/>',
  external: '<path d="M14 4h6v6M20 4l-9 9"/><path d="M18 14v4a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4"/>',
  edit: '<path d="M4 20h4l11-11a2.8 2.8 0 0 0-4-4L4 16v4Z"/><path d="m13.5 6.5 4 4"/>',
  trash: '<path d="M4 7h16M9.5 7V4.5h5V7M7 7l1 14h8l1-14M10 11v6M14 11v6"/>',
  clock: '<circle cx="12" cy="12" r="8.5"/><path d="M12 7v5.5l3.5 2"/>',
  download: '<path d="M12 3v12M7.5 10.5 12 15l4.5-4.5"/><path d="M4 18.5V20a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-1.5"/>',
  link: '<path d="M10 13a5 5 0 0 0 7.2.3l2-2a5 5 0 0 0-7-7.1L11 5.4"/><path d="M14 11a5 5 0 0 0-7.2-.3l-2 2a5 5 0 0 0 7 7.1L13 18.6"/>',
  shield: '<path d="M12 3 20 6v6c0 4.5-3.2 7.8-8 9-4.8-1.2-8-4.5-8-9V6l8-3Z"/><path d="m8.5 12 2.5 2.5 4.5-5"/>',
  eye: '<path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12Z"/><circle cx="12" cy="12" r="3"/>',
  flame: '<path d="M12 22c4 0 7-2.8 7-6.7 0-3-1.8-5.2-4.2-7.6C13 5.8 12.6 3.5 12.6 2c-.2 3-2.5 4-3.9 6.5C7 11 5 12.3 5 15.3 5 19.2 8 22 12 22Z"/><path d="M9.5 18c0-2 1.4-3 2.5-4.5 1.1 1.5 2.5 2.5 2.5 4.5a2.5 2.5 0 0 1-5 0Z"/>'
};

export function icon(name, size = 20, cls = '') {
  const body = ICONS[name] || ICONS.sparkles;
  return `<svg class="ico ${cls}" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${body}</svg>`;
}

export function esc(value) {
  return String(value == null ? '' : value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function $(sel, root = document) {
  return root.querySelector(sel);
}

export function $$(sel, root = document) {
  return Array.from(root.querySelectorAll(sel));
}

export function h(html) {
  const tpl = document.createElement('template');
  tpl.innerHTML = html.trim();
  return tpl.content.firstElementChild;
}

export function fmt(n) {
  const num = Number(n) || 0;
  if (Math.abs(num) >= 1000000) return (num / 1000000).toFixed(num % 1000000 === 0 ? 0 : 1) + 'M';
  if (Math.abs(num) >= 10000) return (num / 1000).toFixed(num % 1000 === 0 ? 0 : 1) + 'k';
  return num.toLocaleString('en-US');
}

export function fmtScore(n) {
  return Number(n || 0).toLocaleString('en-US');
}

export function timeAgo(ts) {
  if (!ts) return 'offline';
  const delta = Math.max(0, Date.now() - ts);
  const mins = Math.floor(delta / 60000);
  if (mins < 1) return 'just now';
  if (mins < 60) return mins + 'm ago';
  const hours = Math.floor(mins / 60);
  if (hours < 24) return hours + 'h ago';
  const days = Math.floor(hours / 24);
  if (days < 7) return days + 'd ago';
  return new Date(ts).toLocaleDateString();
}

export function formatDuration(seconds) {
  const s = Math.max(0, Math.floor(seconds));
  const m = Math.floor(s / 60);
  return m + ':' + String(s % 60).padStart(2, '0');
}

export function levelFromXp(xp) {
  let level = 1;
  let need = 120;
  let remaining = Math.max(0, Number(xp) || 0);
  while (remaining >= need && level < 999) {
    remaining -= need;
    level += 1;
    need = Math.round(need * 1.16);
  }
  return { level, into: remaining, need };
}

export function rankFromWins(wins) {
  let rank = RANK_FALLBACK;
  for (const r of RANK_LIST) if ((wins || 0) >= r.min) rank = r;
  return rank;
}

const RANK_LIST = [
  { name: 'Bronze', min: 0, color: '#cd7f32', icon: '🥉' },
  { name: 'Silver', min: 5, color: '#c0c7d5', icon: '🥈' },
  { name: 'Gold', min: 15, color: '#f5c542', icon: '🥇' },
  { name: 'Platinum', min: 30, color: '#4de2ff', icon: '💠' },
  { name: 'Diamond', min: 60, color: '#8b7bff', icon: '💎' },
  { name: 'Forge Master', min: 100, color: '#ff5ea8', icon: '🔥' }
];
const RANK_FALLBACK = RANK_LIST[0];

export function avatarHtml(user, opts = {}) {
  const size = opts.size || 44;
  const color = /^#[0-9a-f]{3,8}$/i.test(user?.color || '') ? user.color : '#8b5cf6';
  const emoji = esc(user?.avatar || '👾');
  const ring = opts.ring === false ? '' : `box-shadow:0 0 0 2px ${color}, 0 0 18px ${color}55;`;
  return `<span class="avatar ${opts.class || ''}" style="--size:${size}px;${ring}background:linear-gradient(145deg, ${color}33, #ffffff08);" title="${esc(user?.username || '')}"><span class="avatar-emoji" style="font-size:${Math.round(size * 0.52)}px">${emoji}</span>${
    opts.level ? `<span class="avatar-level">${opts.level}</span>` : ''
  }</span>`;
}

export function initials(name) {
  return String(name || '?').slice(0, 2).toUpperCase();
}

export function debounce(fn, wait = 250) {
  let t;
  return (...args) => {
    clearTimeout(t);
    t = setTimeout(() => fn(...args), wait);
  };
}

export function throttle(fn, wait = 50) {
  let last = 0;
  let timer = null;
  let lastArgs = null;
  return (...args) => {
    lastArgs = args;
    const now = Date.now();
    const remaining = wait - (now - last);
    if (remaining <= 0) {
      last = now;
      fn(...lastArgs);
    } else if (!timer) {
      timer = setTimeout(() => {
        timer = null;
        last = Date.now();
        fn(...lastArgs);
      }, remaining);
    }
  };
}

export function clamp(value, min, max) {
  return Math.min(max, Math.max(min, value));
}

export function rand(min, max) {
  return min + Math.random() * (max - min);
}

export function randInt(min, max) {
  return Math.floor(rand(min, max + 1));
}

export function pick(list) {
  return list[Math.floor(Math.random() * list.length)];
}

export function shuffle(arr) {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

export async function copyText(text) {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    try {
      const ta = document.createElement('textarea');
      ta.value = text;
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.select();
      const ok = document.execCommand('copy');
      document.body.removeChild(ta);
      return ok;
    } catch {
      return false;
    }
  }
}

export function vibrate(pattern = 12) {
  try {
    let enabled = true;
    try {
      enabled = localStorage.getItem('pf_haptics') !== 'off';
    } catch {}
    if (enabled && navigator.vibrate) navigator.vibrate(pattern);
  } catch {}
}

export function escapeRegExp(s) {
  return String(s).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

export function rankBadge(rank) {
  if (!rank) return '';
  return `<span class="rank-badge" style="--rank:${rank.color}"><span>${rank.icon || '🏅'}</span>${esc(rank.name)}</span>`;
}

export function onlineDot(online) {
  return `<span class="presence-dot ${online ? 'online' : 'offline'}" title="${online ? 'Online' : 'Offline'}"></span>`;
}
