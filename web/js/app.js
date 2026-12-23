import { api } from './api.js';
import {
  state,
  bus,
  setUser,
  loadCoreData,
  connectRealtime,
  disconnectRealtime,
  refreshFriends,
  refreshDaily
} from './state.js';
import { startRouter, navigate, currentRoute } from './router.js';
import { icon, avatarHtml, esc } from './util.js';
import { toast, showModal } from './ui.js';
import {
  toggleSound,
  openSearch,
  openNotifications,
  openProfileQr,
  openScanner,
  openServerQr,
  claimDaily,
  showUnlockedAchievements,
  connectServerPrompt,
  signOut
} from './actions.js';
import { renderHome } from './views/home.js';
import { renderGames } from './views/games.js';
import { renderGameDetail } from './views/game-detail.js';
import { renderSolo } from './views/solo.js';
import { renderRoom } from './views/room.js';
import { renderFriends } from './views/friends.js';
import { renderLeaderboard } from './views/leaderboard.js';
import { renderProfile } from './views/profile.js';
import { renderAchievements } from './views/achievements.js';
import { renderSettings } from './views/settings.js';
import { renderShop } from './views/shop.js';
import { renderInbox } from './views/inbox.js';
import { renderAdmin } from './views/admin.js';
import { renderTournaments } from './views/tournaments.js';
import { renderClubs } from './views/clubs.js';
import { renderReplay } from './views/replay.js';
import { renderWallet } from './views/wallet.js';
import { renderStudio } from './views/studio.js';
import { renderCalls } from './views/calls.js';
import { renderPlus } from './views/plus.js';
import { renderMarket } from './views/market.js';
import { renderBank } from './views/bank.js';
import { renderAuth } from './views/auth.js';
import { sound } from './sound.js';

const NAV = [
  { id: 'home', label: 'Home', href: '/', icon: 'home' },
  { id: 'games', label: 'Games', href: '/games', icon: 'gamepad' },
  { id: 'friends', label: 'Friends', href: '/friends', icon: 'users', badge: 'requests' },
  { id: 'leaderboard', label: 'Leaderboard', href: '/leaderboard', icon: 'trophy' },
  { id: 'achievements', label: 'Achievements', href: '/achievements', icon: 'star' },
  { id: 'tournaments', label: 'Tournaments', href: '/tournaments', icon: 'trophy' },
  { id: 'clubs', label: 'Clubs', href: '/clubs', icon: 'users' },
  { id: 'calls', label: 'Calls', href: '/calls', icon: 'users' },
  { id: 'wallet', label: 'Wallet', href: '/wallet', icon: 'card' },
  { id: 'bank', label: 'Bank', href: '/bank', icon: 'card' },
  { id: 'profile', label: 'Profile', href: '/me', icon: 'user' },
  { id: 'settings', label: 'Settings', href: '/settings', icon: 'settings' }
];

const TABS = [
  { id: 'home', label: 'Home', href: '/', icon: 'home' },
  { id: 'games', label: 'Games', href: '/games', icon: 'gamepad' },
  { id: 'friends', label: 'Friends', href: '/friends', icon: 'users', badge: 'requests' },
  { id: 'leaderboard', label: 'Ranks', href: '/leaderboard', icon: 'trophy' },
  { id: 'profile', label: 'You', href: '/me', icon: 'user' }
];

let cleanupRoute = null;
let booted = false;

/* ---------------- shell ---------------- */
function renderNavLinks() {
  const nav = document.getElementById('nav');
  if (!nav) return;
  nav.innerHTML = `
    ${NAV.slice(0, 3)
      .map((n) => navLink(n))
      .join('')}
    <div class="nav-group-label">Progress</div>
    ${NAV.slice(3)
      .map((n) => navLink(n))
      .join('')}
  `;
  bindNav(nav);
}

function navLink(item) {
  return `<a class="nav-link" href="#${item.href}" data-nav-id="${item.id}">
    ${icon(item.icon, 20)}
    <span class="nav-label">${esc(item.label)}</span>
    ${item.badge ? `<span class="nav-badge" data-badge="${item.badge}"></span>` : ''}
  </a>`;
}

function renderTabbar() {
  const bar = document.getElementById('tabbar');
  if (!bar) return;
  bar.innerHTML = TABS.map(
    (item) => `<a class="tab-link" href="#${item.href}" data-nav-id="${item.id}">
      ${icon(item.icon, 21)}
      <span>${esc(item.label)}</span>
      ${item.badge ? `<span class="nav-badge" data-badge="${item.badge}"></span>` : ''}
    </a>`
  ).join('');
  bindNav(bar);
}

function bindNav(root) {
  root.querySelectorAll('a[data-nav-id]').forEach((link) => {
    link.addEventListener('click', () => {
      sound.play('click');
      closeMenu();
    });
  });
}

function updateActiveNav(name) {
  let id = name;
  if (name === 'u' || name === 'me') id = 'profile';
  if (name === 'play') id = 'games';
  if (name === 'room') id = 'home';
  document.querySelectorAll('[data-nav-id]').forEach((el) => {
    el.classList.toggle('active', el.dataset.navId === id);
  });
}

function updateBadges() {
  const count = (state.incoming?.length || 0) + (state.invites?.length || 0);
  document.querySelectorAll('[data-badge="requests"]').forEach((el) => {
    el.textContent = count ? String(count) : '';
  });
  const dot = document.getElementById('notify-dot');
  if (dot) dot.hidden = count === 0;
}

function renderUserChip() {
  const chip = document.getElementById('user-chip');
  if (!chip) return;
  const user = state.user;
  if (!user) {
    chip.innerHTML = `<span class="avatar" style="--size:32px;background:rgba(255,255,255,.08)">👤</span>`;
    return;
  }
  chip.innerHTML = `${avatarHtml(user, { size: 34 })}
    <span class="user-chip-copy">
      <strong>${esc(user.username)}</strong>
      <small>Lv ${user.level || 1} · ${esc(user.rank?.name || 'Bronze')}</small>
    </span>
    ${icon('chevronDown', 15)}`;
  chip.onclick = () => navigate('/me');
}

function renderDailyMini() {
  const btn = document.getElementById('daily-mini');
  if (!btn) return;
  const daily = state.daily;
  const ready = !!(daily && daily.available);
  btn.classList.toggle('ready', ready);
  const text = btn.querySelector('[data-daily-text]');
  if (text) {
    if (state.mode === 'offline') text.textContent = ready ? 'Tap to claim' : 'Claimed today';
    else if (ready) text.textContent = 'Tap to claim';
    else text.textContent = `Streak ${daily?.streak || 0} · tomorrow`;
  }
}

function renderShell() {
  renderNavLinks();
  renderTabbar();
  renderUserChip();
  renderDailyMini();
  updateBadges();

  const menu = document.getElementById('menu-btn');
  if (menu) menu.onclick = () => {
    document.getElementById('sidebar')?.classList.toggle('open');
  };

  const search = document.getElementById('search-trigger');
  if (search) search.onclick = openSearch;

  const notify = document.getElementById('notify-btn');
  if (notify) notify.onclick = openNotifications;

  document.querySelectorAll('[data-open-scanner]').forEach((el) => (el.onclick = openScanner));
  document.querySelectorAll('[data-open-settings]').forEach((el) => (el.onclick = () => navigate('/settings')));
  document.querySelectorAll('[data-open-qr]').forEach((el) => (el.onclick = () => openProfileQr()));

  document.querySelectorAll('[data-sound-toggle]').forEach((btn) => {
    btn.innerHTML = icon(sound.isEnabled() ? 'volume' : 'volumeOff', 20);
    btn.title = sound.isEnabled() ? 'Mute sound' : 'Unmute sound';
    btn.classList.toggle('muted', !sound.isEnabled());
    btn.onclick = toggleSound;
  });

  const daily = document.getElementById('daily-mini');
  if (daily) {
    daily.onclick = async () => {
      if (state.daily && !state.daily.available) {
        toast({ type: 'info', message: 'Daily reward already claimed. Come back tomorrow!', icon: 'calendar' });
        return;
      }
      if (!state.user) return;
      await claimDaily();
      renderDailyMini();
    };
  }

  document.addEventListener('click', (e) => {
    const sidebar = document.getElementById('sidebar');
    if (!sidebar?.classList.contains('open')) return;
    if (sidebar.contains(e.target) || e.target.closest('#menu-btn')) return;
    sidebar.classList.remove('open');
  });

  document.addEventListener('keydown', (e) => {
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
      e.preventDefault();
      openSearch();
    }
  });

  window.addEventListener('resize', () => {
    if (window.innerWidth > 760) document.getElementById('sidebar')?.classList.remove('open');
  });
}

function closeMenu() {
  document.getElementById('sidebar')?.classList.remove('open');
  if (window.innerWidth <= 760) document.getElementById('sidebar')?.classList.remove('open');
}

/* ---------------- route rendering ---------------- */
const PUBLIC_ROUTES = new Set(['auth']);

async function renderRoute(route) {
  const view = document.getElementById('view');
  if (!view) return;
  if (cleanupRoute) {
    try { cleanupRoute(); } catch (err) { console.warn(err); }
    cleanupRoute = null;
  }

  if (!state.user && !PUBLIC_ROUTES.has(route.name)) {
    navigate('/auth', { replace: true });
    return;
  }
  if (state.user && route.name === 'auth') {
    navigate('/', { replace: true });
    return;
  }

  updateActiveNav(route.name);
  closeMenu();
  view.innerHTML = '';

  let result = null;
  try {
    switch (route.name) {
      case 'auth':
        result = await renderAuth(view, route);
        break;
      case 'games':
        result = await renderGames(view, route);
        break;
      case 'play':
        if (route.segments[2] === 'solo') result = await renderSolo(view, route, route.segments[1]);
        else result = await renderGameDetail(view, route, route.segments[1]);
        break;
      case 'room':
        result = await renderRoom(view, route, route.segments[1]);
        break;
      case 'friends':
        result = await renderFriends(view, route);
        break;
      case 'leaderboard':
        result = await renderLeaderboard(view, route);
        break;
      case 'shop':
        result = await renderShop(view, route);
        break;
      case 'inbox':
        result = await renderInbox(view, route);
        break;
      case 'admin':
        result = await renderAdmin(view, route);
        break;
      case 'tournaments':
        result = await renderTournaments(view, route);
        break;
      case 'clubs':
        result = await renderClubs(view, route);
        break;
      case 'replay':
        result = await renderReplay(view, route);
        break;
      case 'calls':
        result = await renderCalls(view, route);
        break;
      case 'plus':
        result = await renderPlus(view, route);
        break;
      case 'wallet':
        result = await renderWallet(view, route);
        break;
      case 'bank':
        result = await renderBank(view, route);
        break;
      case 'market':
        result = await renderMarket(view, route);
        break;
      case 'studio':
        result = await renderStudio(view, route);
        break;
      case 'achievements':
        result = await renderAchievements(view, route);
        break;
      case 'settings':
        result = await renderSettings(view, route);
        break;
      case 'u':
        result = await renderProfile(view, route, route.segments.slice(1).join('/'));
        break;
      case 'me':
        result = await renderProfile(view, route, null);
        break;
      case 'home':
      default:
        result = await renderHome(view, route);
        break;
    }
  } catch (err) {
    console.error('[route]', route.name, err);
    view.innerHTML = `<div class="card center" style="max-width:520px;margin:8vh auto">
        <div class="empty-state" style="border:none;background:none">
          <div class="empty-icon">⚠️</div>
          <h3>This page hit a snag</h3>
          <p>${esc(err.message || 'Something went wrong while loading.')}</p>
          <button class="btn primary" onclick="location.hash='/'">Back to the arcade</button>
        </div>
      </div>`;
  }
  if (typeof result === 'function') cleanupRoute = result;
  window.scrollTo({ top: 0, behavior: 'instant' in window ? 'instant' : 'auto' });
}

/* ---------------- global events ---------------- */
function bindGlobalEvents() {
  bus.on('notify', (payload) => {
    if (!payload) return;
    toast({
      type: payload.type || 'info',
      title: payload.title,
      message: payload.message,
      icon: payload.icon,
      action: payload.action,
      timeout: payload.timeout
    });
  });

  bus.on('achievement:unlocked', ({ achievements }) => showUnlockedAchievements(achievements));

  bus.on('friends:updated', () => {
    updateBadges();
    renderDailyMini();
  });

  bus.on('invite:received', () => updateBadges());

  bus.on('daily:updated', () => renderDailyMini());

  bus.on('user:updated', () => {
    renderUserChip();
    renderDailyMini();
  });

  bus.on('auth:expired', () => {
    if (!state.user) return;
    state.user = null;
    disconnectRealtime();
    toast({ type: 'error', title: 'Signed out', message: 'Your session expired. Sign in again.', icon: 'lock' });
    navigate('/auth', { replace: true });
  });

  bus.on('connection', ({ connected }) => {
    const chip = document.getElementById('user-chip');
    if (chip) chip.classList.toggle('offline', !connected);
    if (connected && state.user) {
      refreshFriends();
      refreshDaily();
    }
  });

  bus.on('room:closed', () => {
    if (currentRoute().name === 'room') {
      setTimeout(() => {
        if (currentRoute().name === 'room') navigate('/games');
      }, 2600);
    }
  });

  bus.on('room:rejoin', (payload) => {
    if (!payload?.code) return;
    if (currentRoute().name !== 'room') {
      toast({
        type: 'info',
        title: 'Battle still active',
        message: `Room ${payload.code} is still going.`,
        icon: 'gamepad',
        timeout: 6000,
        action: { label: 'Rejoin', onClick: () => navigate('/room/' + payload.code) }
      });
    }
  });

  // first interaction unlocks audio
  const unlock = () => {
    sound.init();
    window.removeEventListener('pointerdown', unlock);
    window.removeEventListener('keydown', unlock);
  };
  window.addEventListener('pointerdown', unlock, { once: true });
  window.addEventListener('keydown', unlock, { once: true });
}

/* ---------------- PWA ---------------- */
let deferredInstallPrompt = null;

function registerServiceWorker() {
  if (!('serviceWorker' in navigator)) return;
  const isLocalhost = location.hostname === 'localhost' || location.hostname === '127.0.0.1';
  if (location.protocol !== 'https:' && !isLocalhost) return;
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('./sw.js').then((reg) => {
      if (reg.waiting) bus.emit('pwa:update', { registration: reg });
      reg.addEventListener('updatefound', () => {
        const worker = reg.installing;
        if (!worker) return;
        worker.addEventListener('statechange', () => {
          if (worker.state === 'installed' && navigator.serviceWorker.controller) {
            bus.emit('pwa:update', { registration: reg });
          }
        });
      });
    }).catch((err) => console.warn('[pwa] sw registration failed', err));
  });
}

function bindInstallPrompt() {
  window.addEventListener('beforeinstallprompt', (event) => {
    event.preventDefault();
    deferredInstallPrompt = event;
    window.__pfInstallPrompt = event;
    bus.emit('pwa:installable', { installable: true });
  });
  window.addEventListener('appinstalled', () => {
    deferredInstallPrompt = null;
    window.__pfInstallPrompt = null;
    bus.emit('pwa:installable', { installable: false });
    toast({ type: 'success', title: 'PlayForge installed', message: 'You can launch it from your home screen.', icon: 'check' });
  });
}

/* ---------------- boot ---------------- */
const PLAYFORGE_OUTAGE = { on: false, title: 'PlayForge is temporarily shut down', message: 'We are experiencing an outage. PlayForge services are currently unavailable. Please try again later.', since: '2026-12-19' };

async function boot() {
  const bootEl = document.getElementById('boot');
  const appEl = document.getElementById('app');
  bindInstallPrompt();
  registerServiceWorker();
  try {
    if (api.base) {
      const health = await api.checkHealth();
      if (health.ok) {
        api.goOnline();
      } else {
        api.goOffline();
      }
    } else {
      api.goOffline();
    }
    state.mode = api.mode;

    if (api.mode === 'online' && api.token) {
      try {
        const me = await api.me();
        setUser(me.user);
      } catch (err) {
        if (err.status !== 401) console.warn('[boot] session check failed', err.message);
        api.clearToken();
      }
    }
    if (!state.user && api.mode === 'offline' && api.localExists()) {
      try {
        const me = await api.me();
        setUser(me.user);
      } catch {}
    }

    if (state.user) {
      if (api.mode === 'online') {
        connectRealtime();
        loadCoreData();
      } else {
        state.friends = [];
        state.incoming = [];
        state.outgoing = [];
        refreshDaily();
      }
    }
  } catch (err) {
    console.error('[boot]', err);
  }

  renderShell();
  bindGlobalEvents();
  appEl.hidden = false;
  booted = true;
  startRouter(renderRoute);

  if (bootEl) {
    bootEl.classList.add('hide');
    setTimeout(() => bootEl.remove(), 600);
  }
}

boot();
