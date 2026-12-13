import { api } from '../api.js';
import { state, setUser } from '../state.js';
import { icon, esc, fmt, timeAgo } from '../util.js';
import { toast, notifyError, setButtonLoading } from '../ui.js';

export async function renderWallet(root) {
  root.innerHTML = `<div class="page-head"><div><h1 class="page-title">PlayForge Wallet</h1><p class="page-sub">Forge Coins, Forge Points, and your PlayForge Cards.</p></div></div><div class="card"><div class="loading-state"><span class="spinner"></span><span>Loading wallet...</span></div></div>`;
  try {
    const w = await api.wallet();
    const cards = w.cards || [];
    const catalog = w.catalog || [];
    root.innerHTML = `
      <div class="page-head">
        <div>
          <h1 class="page-title">PlayForge Wallet</h1>
          <p class="page-sub">Earn Forge Coins and Forge Points by playing, then collect PlayForge Cards.</p>
        </div>
      </div>

      <div class="grid" style="display:grid;grid-template-columns:repeat(auto-fit,minmax(220px,1fr));gap:14px;margin-bottom:14px">
        <div class="card"><div class="muted small">Forge Coins</div><div style="font-size:34px;font-weight:800;margin-top:6px">🪙 ${fmt(w.coins || 0)}</div><p class="muted small" style="margin-top:8px">Used for shop items and cards.</p></div>
        <div class="card"><div class="muted small">Forge Points</div><div style="font-size:34px;font-weight:800;margin-top:6px">💠 ${fmt(w.forgePoints || 0)}</div><p class="muted small" style="margin-top:8px">Earned from battles and daily rewards.</p></div>
        <div class="card"><div class="muted small">PlayForge Cards</div><div style="font-size:34px;font-weight:800;margin-top:6px">🃏 ${fmt(cards.length)}</div><p class="muted small" style="margin-top:8px">Collect cards to flex in your profile.</p></div>
      </div>

      <div class="card" style="margin-bottom:14px">
        <div class="section-head"><h2>${icon('star',16)} Card shop</h2></div>
        <div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(220px,1fr));gap:12px;margin-top:12px">
          ${catalog.map((c) => {
            const owned = cards.some(x => x.id === c.id);
            return `<div class="card" style="padding:14px;border:1px solid var(--line)">
              <div style="font-size:34px">${esc(c.art || '🃏')}</div>
              <strong style="display:block;margin-top:8px">${esc(c.name)}</strong>
              <div class="muted small">${esc(c.rarity)} • ${esc(c.perk || '')}</div>
              <div class="muted small" style="margin:8px 0">🪙 ${c.priceCoins} ${c.pricePoints ? `or 💠 ${c.pricePoints}` : ''}</div>
              ${owned ? `<span class="badge green">Owned</span>` : `<div class="row" style="gap:8px;flex-wrap:wrap">
                <button class="btn primary tiny" data-buy-card="${esc(c.id)}" data-currency="coins">Buy (Coins)</button>
                ${c.pricePoints ? `<button class="btn subtle tiny" data-buy-card="${esc(c.id)}" data-currency="points">Buy (Points)</button>` : ''}
              </div>`}
            </div>`;
          }).join('') || '<p class="muted small">Connect to a server to see card catalog.</p>'}
        </div>
      </div>

      <div class="grid" style="display:grid;grid-template-columns:repeat(auto-fit,minmax(280px,1fr));gap:14px">
        <div class="card">
          <div class="section-head"><h2>Your cards</h2></div>
          <div style="display:grid;gap:8px;margin-top:10px">
            ${cards.length ? cards.map((c) => `<div class="row" style="gap:10px;padding:10px;border:1px solid var(--line);border-radius:12px"><div style="font-size:24px">${esc(c.art || '🃏')}</div><div><strong>${esc(c.name)}</strong><div class="muted small">${esc(c.rarity)} • ${esc(timeAgo(c.obtainedAt))}</div></div></div>`).join('') : '<p class="muted small">No cards yet. Buy your first PlayForge Card.</p>'}
          </div>
        </div>
        <div class="card">
          <div class="section-head"><h2>Recent wallet activity</h2></div>
          <div style="display:grid;gap:8px;margin-top:10px">
            ${(w.transactions||[]).length ? (w.transactions||[]).map((t) => `<div class="row" style="justify-content:space-between;gap:10px;padding:10px;border:1px solid var(--line);border-radius:12px"><div><strong>${esc(t.note || t.type)}</strong><div class="muted small">${esc(timeAgo(t.at))}</div></div><span class="badge ${t.type==='spend'?'warm':'green'}">${t.type==='spend'?'-':'+'}${fmt(t.amount)} ${esc(t.currency)}</span></div>`).join('') : '<p class="muted small">No wallet activity yet.</p>'}
          </div>
        </div>
      </div>`;

    root.querySelectorAll('[data-buy-card]').forEach((btn) => btn.addEventListener('click', async () => {
      setButtonLoading(btn, true, 'Buying...');
      try {
        const res = await api.buyCard(btn.dataset.buyCard, btn.dataset.currency);
        if (res.user) setUser(res.user);
        toast({ type:'success', message:'Card added to your wallet!', icon:'check' });
        renderWallet(root);
      } catch (err) { notifyError(err); setButtonLoading(btn,false); }
    }));
  } catch (err) {
    root.innerHTML = `<div class="empty-state" style="margin-top:8vh"><div class="empty-icon">💳</div><h3>Wallet unavailable</h3><p>${esc(err.message || 'Could not load wallet.')}</p></div>`;
  }
  return null;
}
