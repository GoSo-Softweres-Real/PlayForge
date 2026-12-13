import { api } from '../api.js';
import { state, setUser } from '../state.js';
import { icon, esc, avatarHtml } from '../util.js';
import { toast, notifyError, setButtonLoading } from '../ui.js';

export async function renderShop(root) {
  root.innerHTML = `<div class="page-head"><div><h1 class="page-title">Shop</h1><p class="page-sub">Spend coins on avatars, colors, frames and titles.</p></div><div class="page-head-actions"><span class="badge subtle" data-coin-balance>🪙 ${esc(state.user?.coins ?? 0)}</span></div></div><div class="card"><div class="loading-state"><span class="spinner"></span><span>Loading shop...</span></div></div>`;
  try {
    const data = await api.shop();
    const coins = data.coins ?? state.user?.coins ?? 0;
    const owned = new Set(data.owned || []);
    const equipped = data.equipped || {};
    const items = data.items || [];
    const groups = ['avatar','color','frame','title'];
    root.innerHTML = `
      <div class="page-head">
        <div>
          <h1 class="page-title">Cosmetics Shop</h1>
          <p class="page-sub">Earn coins from matches and daily rewards, then spend them here.</p>
        </div>
        <div class="page-head-actions"><span class="badge subtle" data-coin-balance>🪙 ${esc(coins)}</span></div>
      </div>
      ${groups.map((type) => {
        const list = items.filter((i) => i.type === type);
        if (!list.length) return '';
        return `<div class="card" style="margin-bottom:14px">
          <div class="section-head"><h2>${esc(type[0].toUpperCase()+type.slice(1))}s</h2></div>
          <div class="grid" style="display:grid;grid-template-columns:repeat(auto-fill,minmax(180px,1fr));gap:12px;margin-top:12px">
            ${list.map((item) => {
              const has = owned.has(item.id);
              const isEquipped = (type==='frame' && equipped.frame===item.value) || (type==='title' && (equipped.title===item.value || state.user?.title===item.value)) || (type==='avatar' && state.user?.avatar===item.value) || (type==='color' && state.user?.color===item.value);
              return `<div class="card" style="padding:14px;border:1px solid var(--line)">
                <div style="font-size:${type==='avatar'? '34px':'18px'};margin-bottom:8px">${type==='color' ? `<span style="display:inline-block;width:28px;height:28px;border-radius:999px;background:${esc(item.value)}"></span>` : esc(item.value || item.name)}</div>
                <strong style="display:block">${esc(item.name)}</strong>
                <div class="muted small" style="margin:4px 0 10px">${has ? (isEquipped ? 'Equipped' : 'Owned') : `🪙 ${item.price}`}</div>
                ${has
                  ? `<button class="btn ${isEquipped?'ghost':'subtle'} tiny" data-equip="${esc(item.id)}" ${isEquipped?'disabled':''}>${isEquipped?'Equipped':'Equip'}</button>`
                  : `<button class="btn primary tiny" data-buy="${esc(item.id)}">Buy</button>`}
              </div>`;
            }).join('')}
          </div>
        </div>`;
      }).join('')}
    `;

    root.querySelectorAll('[data-buy]').forEach((btn) => btn.addEventListener('click', async () => {
      setButtonLoading(btn, true, 'Buying...');
      try {
        const res = await api.buyItem(btn.dataset.buy);
        if (res.user) setUser(res.user);
        toast({ type:'success', message:'Item purchased!', icon:'check' });
        renderShop(root);
      } catch (err) { notifyError(err); setButtonLoading(btn,false); }
    }));
    root.querySelectorAll('[data-equip]').forEach((btn) => btn.addEventListener('click', async () => {
      setButtonLoading(btn, true, 'Equipping...');
      try {
        const res = await api.equipItem(btn.dataset.equip);
        if (res.user) setUser(res.user);
        toast({ type:'success', message:'Equipped.', icon:'check' });
        renderShop(root);
      } catch (err) { notifyError(err); setButtonLoading(btn,false); }
    }));
  } catch (err) {
    root.innerHTML = `<div class="empty-state" style="margin-top:8vh"><div class="empty-icon">🛒</div><h3>Shop unavailable</h3><p>${esc(err.message || 'Could not load the shop.')}</p></div>`;
  }
  return null;
}
