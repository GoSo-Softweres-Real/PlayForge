import { api } from '../api.js';
import { state, setUser } from '../state.js';
import { icon, esc, fmt, timeAgo } from '../util.js';
import { toast, notifyError, setButtonLoading, showModal } from '../ui.js';
import { cardPayload, cardLink, openQrModal } from '../qr.js';

function openCardQr(card) {
  const ownerId = state.user?.id || 'local';
  const payload = cardPayload(card.id, ownerId);
  const link = cardLink(card.id, ownerId);
  openQrModal({
    title: 'PlayForge Card QR',
    subtitle: (card.name || 'Card') + ' — scan with PlayForge scanner',
    link: payload,
    code: card.name,
    hint: 'This QR contains the PlayForge card payload. Scanning in PlayForge opens the card in Wallet.'
  });
}

function printCard(card) {
  const owner = state.user?.username || 'Player';
  const ownerId = state.user?.id || 'local';
  const payload = cardPayload(card.id, ownerId);
  const w = window.open('', '_blank', 'width=720,height=900');
  if (!w) { toast({ type:'error', message:'Popup blocked. Allow popups to print.' }); return; }
  const html = `<!doctype html><html><head><meta charset="utf-8"><title>PlayForge Card</title>
  <style>
    body{font-family:Arial,sans-serif;background:#0b1020;color:#eef2ff;padding:24px}
    .card{max-width:420px;margin:0 auto;background:linear-gradient(180deg,#1a1440,#0f172a);border:2px solid #7c5cff;border-radius:24px;padding:24px;box-shadow:0 20px 60px rgba(0,0,0,.4)}
    .art{font-size:64px;text-align:center}.name{font-size:28px;font-weight:800;text-align:center;margin:10px 0}.meta{text-align:center;color:#cbd5ff}
    .perk{text-align:center;margin:12px 0;color:#dbe4ff}.qr{display:flex;justify-content:center;margin:18px 0}.owner{text-align:center;color:#9fb0e8;font-size:14px}
    .brand{text-align:center;font-weight:800;letter-spacing:2px;color:#a78bfa;margin-bottom:10px}
    @media print{body{background:white;color:#111}.card{box-shadow:none}}
  </style></head><body>
  <div class="card">
    <div class="brand">PLAYFORGE WALLET CARD</div>
    <div class="art">${esc(card.art || '🃏')}</div>
    <div class="name">${esc(card.name)}</div>
    <div class="meta">${esc(card.rarity || 'card')} • ${esc(owner)}</div>
    <div class="perk">${esc(card.perk || '')}</div>
    <div class="qr"><div id="qrcode"></div></div>
    <div class="owner">Scan with PlayForge to open this card</div>
  </div>
  <script>window.__PAYLOAD=${JSON.stringify(payload)};</script>
  <script src="${location.origin}/vendor/qrcode.js"></script>
  <script>
    try { new QRCode(document.getElementById('qrcode'), { text: window.__PAYLOAD, width: 180, height: 180, margin: 1 }); } catch(e) { document.getElementById('qrcode').textContent = window.__PAYLOAD; }
    setTimeout(()=>window.print(), 500);
  </script></body></html>`;
  w.document.open(); w.document.write(html); w.document.close();
}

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
          <p class="page-sub">Earn Forge Coins and Forge Points by playing, then collect PlayForge Cards. Cards can be printed with a QR code that scans in PlayForge.</p>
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
            ${cards.length ? cards.map((c) => `<div class="row" style="gap:10px;padding:10px;border:1px solid var(--line);border-radius:12px">
              <div style="font-size:24px">${esc(c.art || '🃏')}</div>
              <div class="grow"><strong>${esc(c.name)}</strong><div class="muted small">${esc(c.rarity)} • ${esc(timeAgo(c.obtainedAt))}</div></div>
              <button class="btn subtle tiny" data-card-qr="${esc(c.id)}">QR</button>
              <button class="btn ghost tiny" data-card-print="${esc(c.id)}">Print</button>
            </div>`).join('') : '<p class="muted small">No cards yet. Buy your first PlayForge Card.</p>'}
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

    root.querySelectorAll('[data-card-qr]').forEach((btn) => btn.addEventListener('click', () => {
      const card = cards.find((c) => c.id === btn.dataset.cardQr);
      if (card) openCardQr(card);
    }));
    root.querySelectorAll('[data-card-print]').forEach((btn) => btn.addEventListener('click', () => {
      const card = cards.find((c) => c.id === btn.dataset.cardPrint);
      if (card) printCard(card);
    }));
  } catch (err) {
    root.innerHTML = `<div class="empty-state" style="margin-top:8vh"><div class="empty-icon">💳</div><h3>Wallet unavailable</h3><p>${esc(err.message || 'Could not load wallet.')}</p></div>`;
  }
  return null;
}
