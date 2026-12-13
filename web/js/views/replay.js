import { api } from '../api.js';
import { state } from '../state.js';
import { icon, esc, timeAgo } from '../util.js';
import { toast } from '../ui.js';

export async function renderReplay(root) {
  root.innerHTML = `<div class="page-head"><div><h1 class="page-title">Replays & Match History</h1><p class="page-sub">Review recent matches and share result cards. Live spectator mode: open an active room link and watch state updates (read-only support depends on room access).</p></div></div><div class="card"><div class="loading-state"><span class="spinner"></span><span>Loading matches...</span></div></div>`;
  try {
    const res = state.mode === 'online' ? await api.matches() : { matches: [] };
    const matches = res.matches || [];
    root.innerHTML = `
      <div class="page-head"><div><h1 class="page-title">Replays & Match History</h1><p class="page-sub">Recent match records. Copy a share card for any match.</p></div></div>
      <div class="card">
        ${matches.length ? `<div style="display:grid;gap:10px">${matches.map((m) => `
          <div class="card" style="padding:12px">
            <div class="row" style="gap:10px;align-items:flex-start">
              <div class="grow">
                <strong>${esc(m.gameId || 'game')}</strong> <span class="badge subtle">${esc(m.mode || 'online')}</span>
                <div class="muted small" style="margin-top:4px">${esc(new Date(m.endedAt || m.createdAt || Date.now()).toLocaleString())} • ${esc(timeAgo(m.endedAt || m.createdAt))}</div>
                <div class="muted small" style="margin-top:4px">Winner: ${esc(m.winnerId === state.user?.id ? 'You' : (m.winnerId || (m.draw ? 'Draw' : 'Unknown')))} ${m.forfeit ? '• forfeit' : ''}</div>
              </div>
              <button class="btn subtle tiny" data-share="${esc(m.id || '')}" data-text="${esc(`PlayForge result: ${m.gameId} (${m.mode}) - ${m.draw ? 'draw' : (m.winnerId === state.user?.id ? 'I won!' : 'match complete')}`)}">Share</button>
            </div>
          </div>`).join('')}</div>` : '<p class="muted">No match history yet. Play an online battle to create one.</p>'}
      </div>`;
    root.querySelectorAll('[data-share]').forEach((btn) => btn.addEventListener('click', async () => {
      const text = btn.dataset.text || 'PlayForge match';
      try { await navigator.clipboard.writeText(text); toast({ type:'success', message:'Result card copied.', icon:'check' }); }
      catch { toast({ type:'info', message:text, icon:'sparkles' }); }
    }));
  } catch (err) {
    root.innerHTML = `<div class="empty-state" style="margin-top:8vh"><div class="empty-icon">🎬</div><h3>Could not load matches</h3><p>${esc(err.message || 'Error')}</p></div>`;
  }
  return null;
}
