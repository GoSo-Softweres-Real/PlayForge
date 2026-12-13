import { state } from '../state.js';
import { GAMES, CATEGORIES } from '../data.js';
import { navigate } from '../router.js';
import { icon, esc, fmtScore } from '../util.js';
import { joinRoomPrompt, openScanner } from '../actions.js';
import { sound } from '../sound.js';

export function renderGames(root) {
  let category = 'All';
  let mode = 'all';
  let query = '';

  root.innerHTML = `
    <div class="page-head">
      <div>
        <h1 class="page-title">The arcade</h1>
        <p class="page-sub">Nine hand-built mini games. Play solo for a high score or jump into a live battle with a friend or a stranger.</p>
      </div>
      <div class="page-head-actions">
        <button class="btn subtle" data-scan>${icon('scan', 16)} Scan invite</button>
        <button class="btn primary" data-join>${icon('link', 16)} Join with code</button>
      </div>
    </div>

    <div class="card tight" style="margin-bottom:18px">
      <div class="row wrap" style="gap:12px">
        <div class="filter-row" data-categories>
          ${CATEGORIES.map((c) => `<button class="chip ${c === category ? 'active' : ''}" data-cat="${c}">${c}</button>`).join('')}
        </div>
        <div class="spacer"></div>
        <div class="tabs" data-mode>
          <button class="tab active" data-mode-val="all">All</button>
          <button class="tab" data-mode-val="battle">Battle</button>
          <button class="tab" data-mode-val="solo">Solo</button>
        </div>
        <label class="input-wrap" style="width:min(260px,100%)">
          ${icon('search', 17)}
          <input class="input" data-search placeholder="Search the arcade" />
        </label>
      </div>
    </div>

    <div class="game-grid" data-grid></div>
    <div data-empty></div>
  `;

  const grid = root.querySelector('[data-grid]');
  const empty = root.querySelector('[data-empty]');

  const draw = () => {
    const q = query.trim().toLowerCase();
    const list = GAMES.filter((g) => {
      if (mode === 'battle' && !g.online) return false;
      if (mode === 'solo' && !g.solo) return false;
      if (category !== 'All') {
        if (category === 'Battle' && !g.online) return false;
        else if (category !== 'Battle' && g.category !== category) return false;
      }
      if (q && !(g.name + ' ' + g.tags.join(' ') + ' ' + g.desc + ' ' + g.category).toLowerCase().includes(q)) return false;
      return true;
    });
    empty.innerHTML = '';
    if (!list.length) {
      grid.innerHTML = '';
      empty.innerHTML = `<div class="empty-state">
        <div class="empty-icon">${icon('search', 28)}</div>
        <h3>No games match that</h3>
        <p>Try a different search or clear the filters.</p>
        <button class="btn subtle" data-reset>Clear filters</button>
      </div>`;
      empty.querySelector('[data-reset]')?.addEventListener('click', () => {
        category = 'All';
        mode = 'all';
        query = '';
        root.querySelector('[data-search]').value = '';
        root.querySelectorAll('[data-cat]').forEach((b) => b.classList.toggle('active', b.dataset.cat === 'All'));
        root.querySelectorAll('[data-mode-val]').forEach((b) => b.classList.toggle('active', b.dataset.modeVal === 'all'));
        draw();
      });
      return;
    }
    grid.innerHTML = list.map(card).join('');
    grid.querySelectorAll('[data-play]').forEach((btn) => {
      btn.addEventListener('click', () => {
        sound.play('click');
        navigate('/play/' + btn.dataset.play);
      });
    });
  };

  const card = (g) => {
    const best = state.user?.stats?.games?.[g.id]?.best || 0;
    const plays = state.user?.stats?.games?.[g.id]?.plays || 0;
    return `<button class="game-card" data-play="${g.id}" style="--accent:${g.accent}">
      <div class="game-art">
        <img src="${g.thumb}" alt="${esc(g.name)}" loading="lazy" />
        <div class="game-art-tags">
          <span class="badge ${g.online ? 'cyan' : 'subtle'}">${g.online ? 'Battle' : 'Solo'}</span>
          ${g.online ? `<span class="badge green live">Online</span>` : ''}
        </div>
        <span class="game-art-play">${icon('play', 15)}</span>
      </div>
      <div class="game-body">
        <h3>${esc(g.name)}</h3>
        <p>${esc(g.desc)}</p>
        <div class="game-meta">
          <span class="tag">${esc(g.category)}</span>
          ${best > 0 ? `<span class="game-best">★ ${fmtScore(best)}</span>` : plays > 0 ? `<span class="game-best">${plays} plays</span>` : `<span class="game-best" style="color:var(--muted-2)">New</span>`}
        </div>
      </div>
    </button>`;
  };

  root.querySelectorAll('[data-cat]').forEach((btn) =>
    btn.addEventListener('click', () => {
      category = btn.dataset.cat;
      root.querySelectorAll('[data-cat]').forEach((b) => b.classList.toggle('active', b === btn));
      sound.play('tick');
      draw();
    })
  );

  root.querySelectorAll('[data-mode-val]').forEach((btn) =>
    btn.addEventListener('click', () => {
      mode = btn.dataset.modeVal;
      root.querySelectorAll('[data-mode-val]').forEach((b) => b.classList.toggle('active', b === btn));
      sound.play('tick');
      draw();
    })
  );

  root.querySelector('[data-search]').addEventListener('input', (e) => {
    query = e.target.value;
    draw();
  });

  root.querySelector('[data-join]').addEventListener('click', joinRoomPrompt);
  root.querySelector('[data-scan]').addEventListener('click', openScanner);

  draw();
  return null;
}
