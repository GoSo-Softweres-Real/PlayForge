import { api } from '../api.js';
import { state } from '../state.js';
import { navigate } from '../router.js';
import { GAMES, GAME_MAP } from '../data.js';
import { icon, esc, avatarHtml, fmt, fmtScore, rankBadge } from '../util.js';
import { emptyState, loadingState } from '../ui.js';
import { requireOnline } from '../actions.js';

const METRIC_LABEL = { xp: 'XP', wins: 'Wins', best: 'Best score' };

export async function renderLeaderboard(root) {
  let gameId = 'xp';
  let scope = 'global';
  let rows = [];
  let metric = 'xp';
  let loading = true;
  let error = '';
  let disposed = false;
  let reqId = 0;

  root.innerHTML = `
    <div class="page-head">
      <div>
        <h1 class="page-title">Leaderboard</h1>
        <p class="page-sub">The sharpest hands and biggest brains in the forge. Climb the board, then defend your spot.</p>
      </div>
      <div class="page-head-actions">
        <div class="tabs" data-scope>
          <button class="tab active" data-scope-btn="global">${icon('trophy', 15)} Global</button>
          <button class="tab" data-scope-btn="friends">${icon('users', 15)} Friends</button>
        </div>
      </div>
    </div>

    <div class="card tight" style="margin-bottom:16px;overflow-x:auto">
      <div class="row wrap" style="gap:7px;flex-wrap:nowrap;min-width:min-content" data-games></div>
    </div>

    <div class="card flush" data-board>
      <div style="padding:18px">${loadingState('Loading the standings…')}</div>
    </div>

    <p class="muted small" style="margin-top:12px;text-align:center">Boards update live as matches finish. Scores are server-verified.</p>
  `;

  const gamesEl = root.querySelector('[data-games]');
  const board = root.querySelector('[data-board]');
  const scopeEl = root.querySelector('[data-scope]');

  function renderGameChips() {
    const items = [{ id: 'xp', name: 'Overall XP', emoji: '⭐' }, ...GAMES];
    gamesEl.innerHTML = items
      .map(
        (g) => `<button class="chip ${g.id === gameId ? 'active' : ''}" data-game="${esc(g.id)}" style="white-space:nowrap">
          <span>${g.emoji || '🎮'}</span> ${esc(g.name)}
        </button>`
      )
      .join('');
    gamesEl.querySelectorAll('[data-game]').forEach((btn) => {
      btn.addEventListener('click', () => {
        if (gameId === btn.dataset.game) return;
        gameId = btn.dataset.game;
        renderGameChips();
        load();
      });
    });
  }

  function renderScope() {
    scopeEl.querySelectorAll('[data-scope-btn]').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.scopeBtn === scope);
    });
  }

  scopeEl.querySelectorAll('[data-scope-btn]').forEach((btn) => {
    btn.addEventListener('click', () => {
      if (scope === btn.dataset.scopeBtn) return;
      scope = btn.dataset.scopeBtn;
      if (scope === 'friends' && !requireOnline('Friends leaderboard')) {
        scope = 'global';
        return;
      }
      renderScope();
      load();
    });
  });

  function valueLabel(value) {
    if (metric === 'xp') return `${fmt(value)} <small style="font-size:11px;color:var(--muted)">XP</small>`;
    if (metric === 'wins') return `${fmtScore(value)} <small style="font-size:11px;color:var(--muted)">wins</small>`;
    return `${fmtScore(value)} <small style="font-size:11px;color:var(--muted)">pts</small>`;
  }

  function renderBoard() {
    if (loading) {
      board.innerHTML = `<div style="padding:22px">${loadingState('Loading the standings…')}</div>`;
      return;
    }
    if (error) {
      board.innerHTML = `<div style="padding:22px">
        ${emptyState({
          iconName: 'wifiOff',
          title: 'Could not load the board',
          text: error,
          action: `<button class="btn primary" data-retry>${icon('refresh', 15)} Try again</button>`
        })}
      </div>`;
      board.querySelector('[data-retry]')?.addEventListener('click', load);
      return;
    }
    if (!rows.length) {
      const isFriends = scope === 'friends';
      board.innerHTML = `<div style="padding:22px">
        ${emptyState({
          iconName: isFriends ? 'users' : 'trophy',
          title: isFriends ? 'No friend scores yet' : 'The board is empty',
          text: isFriends
            ? 'Add friends and play a match together to see them ranked here.'
            : 'Be the first to put a score on the board. Pick a game and play a round.',
          action: `<a class="btn primary" href="#/games">${icon('play', 15)} Play a game</a>`
        })}
      </div>`;
      return;
    }

    const gameName = gameId === 'xp' ? 'Overall XP' : GAME_MAP[gameId]?.name || gameId;
    board.innerHTML = `
      <div class="section-head" style="padding:16px 18px;margin:0;border-bottom:1px solid var(--line)">
        <h2 style="font-size:16px">${esc(gameName)} · ${esc(METRIC_LABEL[metric] || 'Score')}</h2>
        <span class="badge subtle">${scope === 'friends' ? 'Friends' : 'Global'} · top ${rows.length}</span>
      </div>
      <div class="lb-list" style="padding:12px">
        ${rows
          .map((row) => {
            const u = row.user || {};
            const mine = u.id === state.user?.id;
            const pos = row.position;
            const medal = pos === 1 ? '🥇' : pos === 2 ? '🥈' : pos === 3 ? '🥉' : pos;
            return `<div class="lb-row ${mine ? 'me' : ''}" data-user="${esc(u.username || '')}" role="button" tabindex="0">
              <div class="lb-pos">${medal}</div>
              ${avatarHtml(u, { size: 38, level: u.level })}
              <div class="lb-user grow" style="min-width:0">
                <strong>${esc(u.username || 'Player')} ${mine ? '<span class="badge cyan">You</span>' : ''}</strong>
                <small>${rankBadge(u.rank)} <span style="margin-left:4px">Lv ${esc(u.level ?? 1)}</span></small>
              </div>
              <div class="lb-value">${valueLabel(row.value)}</div>
            </div>`;
          })
          .join('')}
      </div>
    `;

    board.querySelectorAll('[data-user]').forEach((row) => {
      const go = () => {
        if (!row.dataset.user) return;
        navigate('/u/' + encodeURIComponent(row.dataset.user));
      };
      row.addEventListener('click', go);
      row.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          go();
        }
      });
    });
  }

  async function load() {
    const my = ++reqId;
    loading = true;
    error = '';
    renderBoard();
    try {
      if (state.mode === 'offline' && scope === 'friends') scope = 'global';
      const data = await api.leaderboard(gameId, scope);
      if (disposed || my !== reqId) return;
      rows = data.rows || [];
      metric = data.metric || (gameId === 'xp' ? 'xp' : 'best');
    } catch (err) {
      if (disposed || my !== reqId) return;
      rows = [];
      error = err.message || 'Something went wrong.';
    } finally {
      if (!disposed && my === reqId) {
        loading = false;
        renderBoard();
      }
    }
  }

  renderGameChips();
  renderScope();
  load();

  return () => {
    disposed = true;
  };
}
