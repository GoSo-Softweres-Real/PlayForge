import { icon, esc, fmt, timeAgo } from '../util.js';
import { toast, notifyError } from '../ui.js';
import { api } from '../api.js';

export async function renderAdmin(root) {
  const key = localStorage.getItem('pf_admin_key') || '';
  root.innerHTML = `
    <div class="page-head"><div><h1 class="page-title">Moderation Dashboard</h1><p class="page-sub">Basic admin stats and reports (requires PLAYFORGE_ADMIN_KEY).</p></div></div>
    <div class="card" style="max-width:900px">
      <div class="row" style="gap:8px;flex-wrap:wrap">
        <input class="input" data-admin-key placeholder="Admin key" value="${esc(key)}" style="max-width:320px" />
        <button class="btn primary" data-load>${icon('refresh', 15)} Load</button>
      </div>
      <div data-admin-out style="margin-top:14px" class="muted small">Enter the server admin key to load stats.</div>
    </div>`;

  async function load() {
    const k = root.querySelector('[data-admin-key]').value.trim();
    localStorage.setItem('pf_admin_key', k);
    const out = root.querySelector('[data-admin-out]');
    out.innerHTML = '<div class="loading-state"><span class="spinner"></span><span>Loading...</span></div>';
    try {
      const [statsRes, reportsRes] = await Promise.all([
        fetch(api.base + '/api/admin/stats?key=' + encodeURIComponent(k)).then(r => r.json().then(d => ({ ok:r.ok, d }))),
        fetch(api.base + '/api/admin/reports?key=' + encodeURIComponent(k)).then(r => r.json().then(d => ({ ok:r.ok, d })))
      ]);
      if (!statsRes.ok) throw new Error(statsRes.d.error || 'Failed to load stats');
      const s = statsRes.d;
      const reports = reportsRes.ok ? (reportsRes.d.reports || []) : [];
      out.innerHTML = `
        <div class="grid" style="display:grid;grid-template-columns:repeat(auto-fill,minmax(150px,1fr));gap:10px;margin-bottom:14px">
          ${[['Users',s.users],['Matches',s.matches],['Messages',s.messages],['Reports',s.reports],['Push subs',s.pushSubscriptions],['Online',s.online]].map(([l,v]) => `<div class="card" style="padding:14px"><div class="muted small">${esc(l)}</div><strong style="font-size:24px">${esc(v ?? 0)}</strong></div>`).join('')}
        </div>
        <div class="section-head"><h2>Recent reports</h2></div>
        <div style="display:grid;gap:8px;margin-top:10px">
          ${reports.length ? reports.map(r => `<div class="card" style="padding:12px"><strong>${esc(r.targetUser?.username || r.targetId)}</strong> <span class="muted small">reported by ${esc(r.fromUser?.username || r.from)}</span><div class="muted small" style="margin-top:4px">${esc(r.reason)}</div><div class="muted small">${esc(timeAgo(r.at))}</div></div>`).join('') : '<p class="muted small">No reports.</p>'}
        </div>`;
    } catch (err) { out.innerHTML = `<p class="muted small" style="color:var(--danger,#ff6b7a)">${esc(err.message)}</p>`; }
  }

  root.querySelector('[data-load]').addEventListener('click', load);
  if (key) load();
  return null;
}
