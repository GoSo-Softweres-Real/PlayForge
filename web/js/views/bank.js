import { api } from '../api.js';
import { setUser } from '../state.js';
import { icon, esc, fmt } from '../util.js';
import { toast, notifyError, setButtonLoading } from '../ui.js';

export async function renderBank(root) {
  root.innerHTML = `<div class="page-head"><div><h1 class="page-title">${icon('bank',22)} PlayForge Bank</h1><p class="page-sub">A GoSo Softweres bank for PlayForge — deposit, withdraw, transfer and manage your bank PIN.</p></div><div class="row" style="gap:8px;flex-wrap:wrap"><a class="btn subtle" href="#/wallet">${icon('card',16)} Wallet</a><a class="btn ghost" href="#/market">${icon('card',16)} Market</a></div></div><div class="card"><div class="loading-state"><span class="spinner"></span><span>Loading PlayForge Bank...</span></div></div>`;
  try {
    const params = new URLSearchParams((location.hash.split('?')[1] || '') + '&' + (location.search.replace(/^\?/, '') || ''));
    const gosoPay = params.get('gosoPay');
    const sessionId = params.get('session_id');
    if (gosoPay === 'success' && sessionId) {
      try {
        const confirmed = await api.confirmGoSoPay(sessionId);
        if (confirmed?.ok) {
          if (confirmed.user) setUser(confirmed.user);
          toast({ type: 'success', title: 'GoSo Pay complete', message: confirmed.alreadyFulfilled ? 'This payment was already added.' : `Added ${fmt(confirmed.fulfillment?.coins || 0)} Forge Coins to your ${confirmed.fulfillment?.target || 'bank'}.`, icon: 'check' });
          history.replaceState(null, '', location.pathname + location.search + '#/bank');
        }
      } catch (e) { notifyError(e); }
    } else if (gosoPay === 'cancel') {
      toast({ type: 'info', title: 'GoSo Pay canceled', message: 'No money was charged.', icon: 'warn' });
      history.replaceState(null, '', location.pathname + location.search + '#/bank');
    }

    const [data, payCfg] = await Promise.all([api.bank(), api.paymentsConfig().catch(() => ({ stripeEnabled: false, packs: [], brand: 'GoSo Pay' }))]);
    const b = data.bank || { balance: 0, transactions: [] };
    const tx = b.transactions || [];
    root.innerHTML = `
      <div class="page-head">
        <div>
          <h1 class="page-title">${icon('bank',22)} PlayForge Bank</h1>
          <p class="page-sub">GoSo Softweres banking for PlayForge. Coins move between your wallet and bank.</p>
        </div>
        <div class="row" style="gap:8px;flex-wrap:wrap">
          <a class="btn subtle" href="#/wallet">${icon('card',16)} Wallet</a>
          <a class="btn ghost" href="#/market">${icon('card',16)} Market</a>
        </div>
      </div>
      <div class="card" style="border:1px solid #22c55e55;margin-bottom:14px">
        <div class="section-head"><h2>${icon('bank',16)} Your account</h2><span class="badge green">Active</span></div>
        <div class="row" style="gap:12px;margin-top:12px;flex-wrap:wrap">
          <div class="card" style="padding:12px 16px"><div class="muted small">Bank Balance</div><strong style="font-size:22px">${icon('coin',16)} ${fmt(b.balance||0)}</strong></div>
          <div class="card" style="padding:12px 16px"><div class="muted small">Wallet Coins</div><strong>${icon('coin',16)} ${fmt(data.coins||0)}</strong></div>
          <div class="card" style="padding:12px 16px"><div class="muted small">Forge Points</div><strong>${icon('star',16)} ${fmt(data.forgePoints||0)}</strong></div>
          <div class="card" style="padding:12px 16px"><div class="muted small">Linked USB Cards</div><strong>${(data.walletCards||[]).length} / 10</strong></div>
        </div>
      </div>
      <div class="grid" style="display:grid;grid-template-columns:repeat(auto-fit,minmax(280px,1fr));gap:14px">
        <div class="card" style="border:1px solid #22c55e55">
          <div class="section-head"><h2>${icon('card',16)} Add real money (GoSo Pay)</h2><span class="badge green">Real money</span></div>
          <p class="muted small" style="margin-top:6px">Buy Forge Coins with GoSo Pay and deposit them directly into your PlayForge Bank.</p>
          <div class="row" style="gap:8px;margin-top:12px;flex-wrap:wrap;align-items:end">
            <label style="display:grid;gap:6px"><span class="muted small">Pack</span>
              <select id="bank-goso-pack" class="input" style="min-width:220px">
                ${(payCfg.packs || []).map(p => `<option value="${esc(p.id)}" data-coins="${esc(String(p.coins))}" data-cents="${esc(String(p.amountCents))}">${esc(p.label)} — $${(Number(p.amountCents||0)/100).toFixed(2)}</option>`).join('') || '<option value="">No packs configured</option>'}
              </select>
            </label>
            <button class="btn primary" id="bank-goso-pay-btn">${icon('card',16)} Pay with GoSo Pay</button>
          </div>
          <div class="muted small" style="margin-top:8px">${payCfg.stripeEnabled ? 'Secure checkout powered by GoSo Pay. Coins are added to your bank after payment is confirmed.' : 'GoSo Pay is not configured on this server yet (set STRIPE_SECRET_KEY).'}</div>
        </div>
        <div class="card">
          <div class="section-head"><h2>${icon('plus',16)} Deposit / Withdraw</h2></div>
          <p class="muted small" style="margin-top:6px">Deposit Forge Coins into your bank, or withdraw them back to your wallet.</p>
          <div class="row" style="gap:8px;margin-top:12px;flex-wrap:wrap">
            <input id="bank-amount" class="input" type="number" min="1" max="100000" placeholder="Amount" style="max-width:160px" />
            <button class="btn primary" id="bank-deposit">Deposit</button>
            <button class="btn subtle" id="bank-withdraw">Withdraw</button>
          </div>
        </div>
        <div class="card">
          <div class="section-head"><h2>${icon('send',16)} Transfer</h2></div>
          <p class="muted small" style="margin-top:6px">Send bank balance to another PlayForge user by username or email.</p>
          <div class="row" style="gap:8px;margin-top:12px;flex-wrap:wrap">
            <input id="bank-to" class="input" placeholder="Username or email" style="max-width:220px" />
            <input id="bank-transfer-amount" class="input" type="number" min="1" max="100000" placeholder="Amount" style="max-width:130px" />
            <button class="btn primary" id="bank-transfer">Send</button>
          </div>
        </div>
        <div class="card">
          <div class="section-head"><h2>${icon('shield',16)} Bank PIN</h2></div>
          <p class="muted small" style="margin-top:6px">Set a numeric PIN for your bank account (up to 6 digits).</p>
          <div class="row" style="gap:8px;margin-top:12px;flex-wrap:wrap">
            <input id="bank-pin" class="input" type="password" inputmode="numeric" maxlength="6" placeholder="PIN" style="max-width:140px" value="${esc(b.pin||'')}" />
            <button class="btn subtle" id="bank-save-pin">Save PIN</button>
          </div>
        </div>
      </div>
      <div class="card" style="margin-top:14px">
        <div class="section-head"><h2>Bank activity</h2></div>
        <div style="display:grid;gap:8px;margin-top:10px">
          ${tx.length ? tx.map(t => `<div class="row" style="justify-content:space-between;gap:10px;padding:10px;border:1px solid var(--line);border-radius:12px"><div><strong>${esc(t.type)}</strong>${t.to?` <span class="muted small">to ${esc(t.to)}</span>`:''}${t.from?` <span class="muted small">from ${esc(t.from)}</span>`:''}<div class="muted small">${new Date(t.at).toLocaleString()}</div></div><span class="badge ${t.type==='deposit'||t.type==='transfer-in'?'green':'warm'}">${t.type==='deposit'||t.type==='transfer-in'?'+':'-'}${fmt(t.amount)}</span></div>`).join('') : '<p class="muted small">No bank activity yet.</p>'}
        </div>
      </div>`;

    const refresh = () => renderBank(root);
    const withBtn = (id, fn) => root.querySelector(id)?.addEventListener('click', async (e) => {
      const btn = e.currentTarget;
      setButtonLoading(btn, true);
      try { await fn(); } catch (err) { notifyError(err); }
      finally { setButtonLoading(btn, false); }
    });

    withBtn('#bank-goso-pay-btn', async () => {
      const pack = root.querySelector('#bank-goso-pack');
      const opt = pack?.selectedOptions?.[0];
      const coins = Number(opt?.dataset?.coins || 0);
      const amountCents = Number(opt?.dataset?.cents || 0);
      if (!coins || !amountCents) throw new Error('Select a GoSo Pay pack.');
      const r = await api.createGoSoPayCheckout({ target: 'bank', coins, amountCents });
      if (r?.url) { window.location.href = r.url; return; }
      throw new Error('GoSo Pay checkout URL missing.');
    });

    withBtn('#bank-deposit', async () => {
      const v = Number(root.querySelector('#bank-amount').value);
      const r = await api.bankDeposit(v);
      if (r.user) setUser(r.user);
      toast({ type:'success', message:`Deposited ${fmt(v)} Forge Coins.` });
      refresh();
    });
    withBtn('#bank-withdraw', async () => {
      const v = Number(root.querySelector('#bank-amount').value);
      const r = await api.bankWithdraw(v);
      if (r.user) setUser(r.user);
      toast({ type:'success', message:`Withdrew ${fmt(v)} Forge Coins.` });
      refresh();
    });
    withBtn('#bank-transfer', async () => {
      const toLogin = root.querySelector('#bank-to').value.trim();
      const v = Number(root.querySelector('#bank-transfer-amount').value);
      await api.bankTransfer(toLogin, v);
      toast({ type:'success', message:`Transferred ${fmt(v)} to ${toLogin}.` });
      refresh();
    });
    withBtn('#bank-save-pin', async () => {
      const pin = root.querySelector('#bank-pin').value;
      await api.bankSetPin(pin);
      toast({ type:'success', message:'Bank PIN saved.' });
      refresh();
    });
  } catch (err) {
    root.innerHTML = `<div class="card"><p class="muted">Could not load PlayForge Bank.</p><p class="muted small">${esc(err.message||'')}</p></div>`;
  }
}
