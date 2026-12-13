import { api } from '../api.js';
import { state } from '../state.js';
import { icon, esc, fmt } from '../util.js';
import { loadingState, emptyState } from '../ui.js';
import { progressBar } from '../ui.js';
import { sound } from '../sound.js';

export async function renderAchievements(root) {
  let definitions = [];
  let unlocked = 0;
  let total = 0;
  let loading = true;
  let error = '';
  let filter = 'all';
  let disposed = false;

  root.innerHTML = `
    <div class="page-head">
      <div>
        <h1 class="page-title">Achievements</h1>
        <p class="page-sub">Every badge you earn is proof you were here. Chase the tricky ones for extra coins and XP.</p>
      </div>
      <div class="page-head-actions">
        <div class="tabs" data-filter>
          <button class="tab active" data-filter-btn="all">All</button>
          <button class="tab" data-filter-btn="unlocked">${icon('check', 14)} Unlocked</button>
          <button class="tab" data-filter-btn="locked">${icon('lock', 14)} Locked</button>
        </div>
      </div>
    </div>

    <div class="card" data-summary style="margin-bottom:16px">
      ${loadingState('Counting your trophies…')}
    </div>

    <div data-grid></div>
  `;

  const summary = root.querySelector('[data-summary]');
  const grid = root.querySelector('[data-grid]');
  const filterEl = root.querySelector('[data-filter]');

  filterEl.querySelectorAll('[data-filter-btn]').forEach((btn) => {
    btn.addEventListener('click', () => {
      filter = btn.dataset.filterBtn;
      filterEl.querySelectorAll('[data-filter-btn]').forEach((b) => b.classList.toggle('active', b === btn));
      renderGrid();
    });
  });

  function renderSummary() {
    const pct = total ? Math.round((unlocked / total) * 100) : 0;
    const coins = definitions.filter((a) => a.unlocked).reduce((sum, a) => sum + (a.coins || 0), 0);
    const xp = definitions.filter((a) => a.unlocked).reduce((sum, a) => sum + (a.xp || 0), 0);
    summary.innerHTML = `
      <div class="row wrap" style="justify-content:space-between;gap:14px;margin-bottom:12px">
        <div>
          <div class="stat-label" style="font-size:10.5px;letter-spacing:.1em;text-transform:uppercase;color:var(--muted-2)">Collection progress</div>
          <div style="font-family:var(--mono);font-size:24px;margin-top:2px">${unlocked} <span class="muted" style="font-size:14px">/ ${total}</span></div>
        </div>
        <div class="row" style="gap:8px;flex-wrap:wrap">
          <span class="badge warm">${icon('coin', 12)} ${fmt(coins)} coins earned</span>
          <span class="badge cyan">${icon('bolt', 12)} ${fmt(xp)} XP earned</span>
          <span class="badge subtle">${pct}% complete</span>
        </div>
      </div>
      ${progressBar(pct)}
      <p class="muted small" style="margin-top:10px">${
        unlocked >= total
          ? 'Perfect collection. You have forged every badge in the game.'
          : unlocked === 0
          ? 'Play a match to start unlocking badges.'
          : 'Keep playing — some badges need a specific feat, not just time.'
      }</p>
    `;
  }

  function renderGrid() {
    if (loading) {
      grid.innerHTML = `<div class="card">${loadingState('Loading achievements…')}</div>`;
      return;
    }
    if (error) {
      grid.innerHTML = `<div class="card">${emptyState({
        iconName: 'wifiOff',
        title: 'Could not load achievements',
        text: error,
        action: `<button class="btn primary" data-retry>${icon('refresh', 15)} Try again</button>`
      })}</div>`;
      grid.querySelector('[data-retry]')?.addEventListener('click', load);
      return;
    }
    const list = definitions.filter((a) => (filter === 'all' ? true : filter === 'unlocked' ? a.unlocked : !a.unlocked));
    if (!list.length) {
      grid.innerHTML = emptyState({
        iconName: filter === 'unlocked' ? 'lock' : 'sparkles',
        title: filter === 'unlocked' ? 'No badges unlocked yet' : 'Nothing left to unlock',
        text: filter === 'unlocked' ? 'Win a match or hit a milestone to earn your first badge.' : 'You have unlocked every badge. Legendary.',
        action: filter === 'unlocked' ? '<a class="btn primary" href="#/games">Play a game</a>' : ''
      });
      return;
    }
    grid.innerHTML = `<div class="achievement-grid">${list
      .map(
        (a) => `<div class="achievement ${a.unlocked ? 'unlocked' : 'locked'}">
          <div class="ach-icon">${a.unlocked ? a.icon : icon('lock', 20)}</div>
          <div class="grow" style="min-width:0">
            <h4>${esc(a.name)} ${a.unlocked ? '<span class="badge green" style="font-size:9px">Unlocked</span>' : ''}</h4>
            <p>${esc(a.desc)}</p>
            <div class="ach-reward">${icon('coin', 11)} +${a.coins || 0} coins · ${icon('bolt', 11)} +${a.xp || 0} XP${a.unlocked && a.unlockedAt ? ` · ${new Date(a.unlockedAt).toLocaleDateString()}` : ''}</div>
          </div>
        </div>`
      )
      .join('')}</div>`;
  }

  async function load() {
    loading = true;
    error = '';
    renderGrid();
    try {
      const res = await api.achievements();
      if (disposed) return;
      definitions = res.definitions || [];
      unlocked = res.unlocked ?? definitions.filter((a) => a.unlocked).length;
      total = res.total ?? definitions.length;
    } catch (err) {
      if (disposed) return;
      error = err.message || 'Something went wrong.';
    } finally {
      if (disposed) return;
      loading = false;
      renderSummary();
      renderGrid();
    }
  }

  load();

  return () => {
    disposed = true;
  };
}
