import { api } from '../api.js';
import { setUser } from '../state.js';
import { icon, esc, fmt } from '../util.js';
import { toast, notifyError, setButtonLoading } from '../ui.js';

export async function renderPlus(root) {
  root.innerHTML = `<div class="page-head"><div><h1 class="page-title">PlayForge Plus</h1><p class="page-sub">A GoSo Softweres platform upgrade for PlayForge.</p></div></div><div class="card"><div class="loading-state"><span class="spinner"></span><span>Loading Plus...</span></div></div>`;
  try {
    const data = await api.plus();
    const plus = data.plus || {};
    const plans = data.plans || [];
    const active = !!plus.active && (!plus.expiresAt || plus.expiresAt > Date.now());
    root.innerHTML = `
      <div class="page-head">
        <div>
          <h1 class="page-title">⚡ PlayForge Plus</h1>
          <p class="page-sub">GoSo Softweres premium for PlayForge Calls, wallet perks, and more.</p>
        </div>
        <div class="row" style="gap:8px;flex-wrap:wrap">
          <a class="btn subtle" href="#/calls">${icon('users',16)} PlayForge Calls</a>
          <a class="btn ghost" href="#/wallet">${icon('card',16)} Wallet</a>
        </div>
      </div>
      <div class="card" style="margin-bottom:14px;border:1px solid ${active?'#22c55e55':'#8b5cf655'}">
        <div class="section-head"><h2>${icon('star',16)} Your Plus status</h2></div>
        <div style="margin-top:10px">
          ${active
            ? `<div class="badge green">Active</div><p style="margin-top:10px"><strong>${esc(plus.name||'PlayForge Plus')}</strong></p><p class="muted small">Expires: ${esc(new Date(plus.expiresAt).toLocaleString())}</p>`
            : `<div class="badge warm">Not active</div><p class="muted small" style="margin-top:10px">Buy PlayForge Plus with your PlayForge Wallet (Forge Coins or Forge Points / credit card balance).</p>`}
        </div>
        <div class="row" style="gap:12px;margin-top:14px;flex-wrap:wrap">
          <div class="card" style="padding:12px 16px"><div class="muted small">Wallet Coins</div><strong>🪙 ${fmt(data.coins||0)}</strong></div>
          <div class="card" style="padding:12px 16px"><div class="muted small">Forge Points</div><strong>💎 ${fmt(data.forgePoints||0)}</strong></div>
          <div class="card" style="padding:12px 16px"><div class="muted small">Credit Card</div><strong>${esc((data.cardProfile&&data.cardProfile.name)||'No card')}</strong> <span class="muted small">${data.cardProfile?.activated?'(activated)':'(not activated)'}</span></div>
        </div>
      </div>
      <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(260px,1fr));gap:14px">
        ${plans.map(plan => `
          <div class="card" style="border:1px solid #8b5cf655">
            <div class="badge purple">${plan.durationDays} days</div>
            <h2 style="margin:10px 0 6px">${esc(plan.name)}</h2>
            <p class="muted small">Pay with PlayForge Wallet credit card balance.</p>
            <div style="margin:12px 0;font-size:15px"><strong>🪙 ${fmt(plan.priceCoins)}</strong> <span class="muted">or</span> <strong>💎 ${fmt(plan.pricePoints)}</strong></div>
            <ul style="margin:0 0 14px 18px;color:#dbe4ff;line-height:1.8">${(plan.perks||[]).map(p=>`<li>${esc(p)}</li>`).join('')}</ul>
            <div class="row" style="gap:8px;flex-wrap:wrap">
              <button class="btn primary" data-buy-plus="${esc(plan.id)}" data-currency="coins">Buy with Coins</button>
              <button class="btn subtle" data-buy-plus="${esc(plan.id)}" data-currency="points">Buy with Points</button>
            </div>
          </div>`).join('') || '<div class="card muted">No plans available.</div>'}
      </div>`;
    root.querySelectorAll('[data-buy-plus]').forEach((btn) => btn.addEventListener('click', async () => {
      setButtonLoading(btn, true, 'Buying...');
      try {
        const res = await api.buyPlus(btn.dataset.buyPlus, btn.dataset.currency);
        if (res.user) setUser(res.user);
        toast({ type:'success', message:'PlayForge Plus activated!', icon:'check' });
        renderPlus(root);
      } catch (err) { notifyError(err); setButtonLoading(btn,false); }
    }));
  } catch (err) {
    root.innerHTML = `<div class="card"><p class="muted">Could not load PlayForge Plus.</p><p class="muted small">${esc(err.message||'')}</p></div>`;
  }
}
