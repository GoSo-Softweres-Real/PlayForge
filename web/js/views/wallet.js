import { api } from '../api.js';
import { state, setUser } from '../state.js';
import { icon, esc, fmt, timeAgo } from '../util.js';
import { toast, notifyError, setButtonLoading, showModal } from '../ui.js';
import { cardPayload, cardLink, giftPayload, giftLink, openQrModal, openScannerModal, parseQrPayload, qrSvg } from '../qr.js';

const CARD_SW_KEY='pf_card_sw_v1';
function loadCardSw(){ try { return JSON.parse(localStorage.getItem(CARD_SW_KEY)||'null') || {version:'1.1.0', lastUpdate:null, qr:'https://goso-softweres-real.github.io/PlayForge/wallet.html'}; } catch { return {version:'1.1.0', lastUpdate:null, qr:'https://goso-softweres-real.github.io/PlayForge/wallet.html'}; } }
function saveCardSw(v){ localStorage.setItem(CARD_SW_KEY, JSON.stringify(v)); }
function nextVersion(v){ const m=String(v||'1.0.0').match(/(\d+)\.(\d+)\.(\d+)/); if(!m) return '1.1.1'; return m[1]+'.'+m[2]+'.'+(Number(m[3])+1); }
function makeCardQr(name){ return 'https://goso-softweres-real.github.io/PlayForge/wallet.html?card='+encodeURIComponent(name||'NeonFox')+'&v='+Date.now(); }
function showUpdateScreen(name, onDone){
  let secs=45; let timer=null;
  const modal = showModal({
    title:'New PlayForge USB Card Software Update',
    subtitle:'Scanning card (front/back) and updating software...',
    content:'<div style="display:grid;gap:12px"><div class="card" style="padding:14px"><strong id="upd-status">Preparing update...</strong><div class="muted small" id="upd-sub" style="margin-top:6px">Do not close. Updating card QR and software.</div></div><div style="height:14px;background:#1a2035;border-radius:999px;overflow:hidden;border:1px solid var(--line)"><div id="upd-bar" style="height:100%;width:0%;background:linear-gradient(90deg,#8b5cf6,#22d3ee)"></div></div><div class="row" style="justify-content:space-between"><span class="muted small">Time left</span><strong id="upd-time">45s</strong></div><div class="muted small">Updates: QR code, card profile, wallet sync, security check.</div></div>',
    onClose: ()=>{ if(timer) clearInterval(timer); }
  });
  const q = (id)=> (modal.el && modal.el.querySelector('#'+id)) || document.getElementById(id);
  const bar=q('upd-bar'), time=q('upd-time'), status=q('upd-status'), sub=q('upd-sub');
  const steps=[[0,'Preparing update...','Checking USB card software'],[10,'Downloading update...','Updating QR code data'],[20,'Installing...','Applying card security update'],[35,'Finalizing...','Syncing card with server'],[44,'Complete!','Card updated successfully']];
  timer=setInterval(()=>{
    secs--; const pct=Math.min(100, Math.round(((45-secs)/45)*100));
    if(bar) bar.style.width=pct+'%'; if(time) time.textContent=secs+'s';
    for(const [at,msg,s2] of steps){ if((45-secs)>=at){ if(status) status.textContent=msg; if(sub) sub.textContent=s2; } }
    if(secs<=0){ clearInterval(timer); timer=null; if(status) status.textContent='Update complete!'; if(time) time.textContent='0s'; if(bar) bar.style.width='100%';
      const sw=loadCardSw(); sw.version=nextVersion(sw.version); sw.lastUpdate=Date.now(); sw.qr=makeCardQr(name); sw.name=name||'NeonFox'; saveCardSw(sw);
      setTimeout(()=>{ try{ modal.close('done'); }catch{} onDone && onDone(sw); }, 800);
    }
  },1000);
}


function printQr(payload, size = 160) {
  try { return qrSvg(payload, { size, margin: 2 }); }
  catch (e) { return '<div style="font-size:11px;word-break:break-all;padding:8px">' + esc(payload) + '</div>'; }
}

function openCardQr(card) {
  const ownerId = state.user?.id || 'local';
  const payload = cardPayload(card.id, ownerId);
  openQrModal({
    title: 'PlayForge Card QR',
    subtitle: (card.name || 'Card') + ' — scan with PlayForge scanner',
    link: payload,
    code: card.name,
    hint: 'This QR contains the PlayForge card payload. Scanning in PlayForge opens the card in Wallet.'
  });
}

function openGiftQr(code) {
  const payload = giftPayload(code);
  const link = giftLink(code);
  openQrModal({
    title: 'Gift Code QR',
    subtitle: 'Scan to redeem this PlayForge gift code',
    link: link,
    code: code,
    hint: 'Scanning this QR opens the redeem page. Signed-in players can redeem it for Forge Coins and Forge Points.'
  });
}

function printCard(card) {
  const owner = state.user?.username || 'Player';
  const ownerId = state.user?.id || 'local';
  const payload = cardPayload(card.id, ownerId);
  const w = window.open('', '_blank', 'width=900,height=700');
  if (!w) { toast({ type:'error', message:'Popup blocked. Allow popups to print.' }); return; }
  const html = `<!doctype html><html><head><meta charset="utf-8"><title>PlayForge Card</title>
  <style>
    html,body{margin:0;padding:0;font-family:Arial,sans-serif;background:#fff;color:#111;-webkit-print-color-adjust:exact;print-color-adjust:exact}
    .sheet{display:flex;flex-wrap:wrap;gap:20px;justify-content:center;padding:20px}
    .card{width:340px;min-height:520px;border-radius:24px;padding:24px;box-sizing:border-box;box-shadow:0 10px 30px rgba(0,0,0,.2);overflow:hidden}
    .front{background:linear-gradient(180deg,#2a1b5e 0%,#121a33 100%);border:2px solid #8b5cf6;color:#eef2ff}
    .back{background:linear-gradient(180deg,#0f172a 0%,#111827 100%);border:2px solid #334155;color:#eef2ff}
    .brand{font-weight:900;letter-spacing:2px;color:#c4b5fd;font-size:13px;margin-bottom:12px}
    .art{font-size:64px;text-align:center;margin:24px 0 12px}
    .name{font-size:28px;font-weight:900;text-align:center;margin:10px 0;line-height:1.2;word-break:break-word}
    .meta,.perk,.small{color:#cbd5ff;text-align:center;line-height:1.5}
    .perk{margin:14px 0;font-size:14px}
    .qr{display:flex;justify-content:center;align-items:center;margin:18px auto;background:#fff;padding:10px;border-radius:16px;width:180px;height:180px}
    .label{font-size:11px;letter-spacing:1.6px;text-transform:uppercase;color:#94a3b8;text-align:center;margin:8px 0}
    .footer{margin-top:18px;text-align:center;color:#94a3b8;font-size:12px}
    @media print{body{background:#fff}.sheet{padding:0}.card{box-shadow:none;break-inside:avoid;page-break-inside:avoid}}
  </style></head><body>
  <div class="sheet">
    <div class="card front">
      <div class="brand">⚡ PLAYFORGE</div>
      <div class="art">${esc(card.art || '🃏')}</div>
      <div class="name">${esc(card.name)}</div>
      <div class="meta">${esc(card.rarity || 'card')} • ${esc(owner)}</div>
      <div class="perk">${esc(card.perk || 'A PlayForge collectible card.')}</div>
      <div class="footer">PlayForge Wallet Card • Front</div>
    </div>
    <div class="card back">
      <div class="brand">⚡ PLAYFORGE</div>
      <div style="text-align:center;font-size:22px;font-weight:800;margin:20px 0 6px">Scan to open card</div>
      <div class="small">Owner: ${esc(owner)}</div>
      <div class="qr">${printQr(payload, 150)}</div>
      <div class="label">Card QR</div>
      <div class="small" style="word-break:break-all;font-size:11px;padding:0 4px">${esc(payload)}</div>
      <div class="footer">PlayForge Wallet Card • Back</div>
    </div>
  </div>
  <script>window.addEventListener("load",function(){setTimeout(function(){window.print();},450);});</script></body></html>`;
  w.document.open(); w.document.write(html); w.document.close();
}

function printGiftCard(code, reward = { coins: 500, points: 250 }) {
  const payload = giftPayload(code);
  const link = giftLink(code);
  const w = window.open('', '_blank', 'width=980,height=900');
  if (!w) { toast({ type:'error', message:'Popup blocked. Allow popups to print.' }); return; }
  const html = `<!doctype html><html><head><meta charset="utf-8"><title>PlayForge Gift Card</title>
  <style>
    html,body{margin:0;padding:0;font-family:Arial,sans-serif;background:#fff;color:#111;-webkit-print-color-adjust:exact;print-color-adjust:exact}
    .sheet{display:flex;flex-wrap:wrap;gap:24px;justify-content:center;padding:24px;align-items:flex-start}
    .card{width:420px;min-height:320px;border-radius:28px;padding:28px;box-sizing:border-box;overflow:hidden;box-shadow:0 10px 30px rgba(0,0,0,.2);page-break-inside:avoid;break-inside:avoid}
    .front{background:linear-gradient(180deg,#4c1d95 0%,#1e1b4b 45%,#10172a 100%);border:2px solid #a78bfa;color:#eef2ff}
    .back{background:linear-gradient(180deg,#0f172a 0%,#121826 100%);border:2px solid #475569;color:#eef2ff}
    .brand{font-weight:900;letter-spacing:2px;color:#ddd6fe;font-size:13px;margin-bottom:10px}
    .title{font-size:42px;font-weight:900;margin:24px 0 12px;line-height:1.05}
    .sub{color:#dbe4ff;line-height:1.7;font-size:15px}
    .reward{margin-top:18px;color:#c4b5fd;font-weight:700;line-height:1.8}
    .code{margin-top:14px;padding:14px;border-radius:16px;background:rgba(0,0,0,.28);border:1px solid rgba(255,255,255,.14);font-family:ui-monospace,Consolas,monospace;font-size:18px;font-weight:800;letter-spacing:1px;text-align:center;word-break:break-word;line-height:1.5}
    .qrwrap{display:flex;justify-content:center;margin:14px 0}
    .qr{background:#fff;padding:10px;border-radius:16px;width:170px;height:170px;display:flex;align-items:center;justify-content:center}
    .small{font-size:12px;color:#b8c4df;word-break:break-word;line-height:1.6}
    .label{font-size:11px;letter-spacing:1.5px;text-transform:uppercase;color:#94a3b8;text-align:center;margin-bottom:6px}
    @media print{.sheet{padding:0}.card{box-shadow:none}}
  </style></head><body>
  <div class="sheet">
    <div class="card front">
      <div class="brand">⚡ PLAYFORGE GIFT CARD</div>
      <div class="title">Game<br>Gift Card</div>
      <div class="sub">Redeem for Forge Coins and Forge Points.<br>Works on GoSo Softweres PlayForge platforms.</div>
      <div class="reward">🪙 ${esc(String(reward.coins||0))} Forge Coins<br>💎 ${esc(String(reward.points||0))} Forge Points</div>
      <div style="margin-top:24px;color:#c4b5fd;font-weight:700">playforge</div>
    </div>
    <div class="card back">
      <div class="brand">REDEEM DETAILS</div>
      <div class="qrwrap"><div class="qr">${printQr(payload, 150)}</div></div>
      <div class="label">Scan QR to redeem</div>
      <div class="code">${esc(code)}</div>
      <div class="small" style="margin-top:12px;text-align:center">Redeem: ${esc(link)}</div>
      <div class="small" style="margin-top:8px;text-align:center">Sign in to PlayForge Wallet, scan QR, or enter the code.</div>
    </div>
  </div>
  <script>window.addEventListener("load",function(){setTimeout(function(){window.print();},450);});</script></body></html>`;
  w.document.open(); w.document.write(html); w.document.close();
}

function printWalletCreditCard(name, w={}, design='') {
  const link = (api.base || location.origin) + '/wallet.html';
  const base = new URL('./', location.href).href;
  const isRoz = /rozario\s*elijah/i.test(String(name||'')) || design === 'rozarioelijah';
  const key = isRoz ? 'rozarioelijah' : (['blue','red','green','black','pink','orange','cyan','silver','gold','diamond','founder','default'].includes(design) ? (design === 'default' ? '' : design) : '');
  const frontName = key ? `assets/playforge-wallet-card-${key}-front.svg` : 'assets/playforge-wallet-card-front.svg';
  const backName = key ? `assets/playforge-wallet-card-${key}-back.svg` : 'assets/playforge-wallet-card-back.svg';
  const frontImg = new URL(frontName, base).href;
  const backImg = new URL(backName, base).href;
  const win = window.open('', '_blank', 'width=1100,height=800');
  if (!win) { toast({ type:'error', message:'Popup blocked. Allow popups to print.' }); return; }
  const html = `<!doctype html><html><head><meta charset="utf-8"><title>PlayForge Credit Wallet Card</title>
  <base href="${base}">
  <style>
    html,body{margin:0;padding:0;background:#ffffff;color:#111827;font-family:Arial,sans-serif;-webkit-print-color-adjust:exact;print-color-adjust:exact}
    .tools{max-width:1040px;margin:0 auto 16px;display:flex;gap:10px;flex-wrap:wrap;align-items:center;padding:12px}
    button{padding:10px 14px;border-radius:10px;border:0;background:#8b5cf6;color:#fff;font-weight:700;cursor:pointer}
    .sheet{display:flex;flex-direction:column;align-items:center;gap:26px;padding:18px}
    .card{width:760px;height:479px;border-radius:24px;overflow:hidden;box-shadow:0 10px 30px rgba(0,0,0,.18);background:#1a1440}
    .card img{display:block;width:100%;height:100%;object-fit:contain}
    @media print{.tools{display:none}.sheet{padding:0;gap:0}.card{width:101.2mm;height:63.8mm;box-shadow:none;border-radius:0;margin:0;page-break-after:always}@page{size:A6 landscape;margin:0}}
  </style></head><body>
  <div class="tools">
    <strong>PlayForge Credit Wallet Card — Print Preview</strong><span style="color:#16a34a;font-weight:700;margin-left:8px">USB TRACKED</span>
    <button onclick="window.print()">Print (front + back)</button>
  </div>
  <div class="sheet">
    <div class="card"><img src="${frontImg}" alt="PlayForge USB Card Front"></div>
    <div class="card"><img src="${backImg}" alt="PlayForge USB Card Back"></div>
  </div>
  <script>window.addEventListener("load",function(){setTimeout(function(){window.print();},450);});</script></body></html>`;
  win.document.open(); win.document.write(html); win.document.close();
}


let _trackerAudioCtx = null;
let _trackerAlarmTimer = null;
function playTrackerAlertSound(once=false) {
  try {
    const Ctx = window.AudioContext || window.webkitAudioContext;
    if (!Ctx) return;
    _trackerAudioCtx = _trackerAudioCtx || new Ctx();
    const ctx = _trackerAudioCtx;
    if (ctx.state === 'suspended') ctx.resume().catch(()=>{});
    const now = ctx.currentTime;
    const seq = [880, 660, 880, 660, 990];
    seq.forEach((freq, i) => {
      const o = ctx.createOscillator();
      const g = ctx.createGain();
      o.type = 'square';
      o.frequency.setValueAtTime(freq, now + i*0.18);
      g.gain.setValueAtTime(0.0001, now + i*0.18);
      g.gain.exponentialRampToValueAtTime(0.18, now + i*0.18 + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0001, now + i*0.18 + 0.14);
      o.connect(g); g.connect(ctx.destination);
      o.start(now + i*0.18); o.stop(now + i*0.18 + 0.16);
    });
  } catch {}
}
function startTrackerAlarm() {
  stopTrackerAlarm();
  playTrackerAlertSound();
  _trackerAlarmTimer = setInterval(() => playTrackerAlertSound(), 2200);
}
function stopTrackerAlarm() { if (_trackerAlarmTimer) { clearInterval(_trackerAlarmTimer); _trackerAlarmTimer = null; } }
async function notifyLostCard() {
  try {
    if (!('Notification' in window)) return;
    let perm = Notification.permission;
    if (perm === 'default') perm = await Notification.requestPermission();
    if (perm === 'granted') {
      new Notification('PlayForge Tracker Alert', { body: 'ur USB card is lost', icon: 'assets/icon-192.png', tag: 'playforge-card-lost' });
    }
  } catch {}
}
let _leafletMap=null,_leafletMarker=null,_leafletAccuracy=null,_watchId=null;
function ensureTrackerMap() {
  const el = document.getElementById('tracker-map');
  if (!el || !window.L) return null;
  if (!_leafletMap) {
    _leafletMap = L.map(el, { zoomControl: true }).setView([51.505, -0.12], 13);
    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 19, attribution: '&copy; OpenStreetMap' }).addTo(_leafletMap);
    setTimeout(()=>{ try{ _leafletMap.invalidateSize(); }catch{} }, 60);
  }
  return _leafletMap;
}
function setTrackerMap(lat, lon, accuracy) {
  const map = ensureTrackerMap();
  const coords = document.getElementById('tracker-coords');
  if (coords) coords.textContent = 'Last location: ' + Number(lat).toFixed(5) + ', ' + Number(lon).toFixed(5) + ' (updated ' + new Date().toLocaleTimeString() + ')';
  if (!map || !window.L) return;
  const pos = [Number(lat), Number(lon)];
  const icon = L.divIcon({ className:'', html:'<div style="transform:translate(-50%,-100%);font-size:28px;filter:drop-shadow(0 6px 10px rgba(0,0,0,.45))">💳</div><div style="width:14px;height:14px;background:#16a34a;border:3px solid #dcfce7;border-radius:50%;transform:translate(-50%,-8px);box-shadow:0 0 0 4px rgba(34,197,94,.18)"></div>', iconSize:[30,40], iconAnchor:[15,40] });
  if (!_leafletMarker) _leafletMarker = L.marker(pos, { icon }).addTo(map); else { _leafletMarker.setLatLng(pos); _leafletMarker.setIcon(icon); }
  if (accuracy) { const r = Math.max(20, Number(accuracy)||0); if(!_leafletAccuracy) _leafletAccuracy = L.circle(pos,{radius:r,color:'#22c55e',fillColor:'#22c55e',fillOpacity:0.12,weight:1}).addTo(map); else { _leafletAccuracy.setLatLng(pos); _leafletAccuracy.setRadius(r); } }
  map.setView(pos, Math.max(map.getZoom()||13, 15));
  setTimeout(()=>{ try{ map.invalidateSize(); }catch{} }, 80);
}
export async function renderWallet(root) {
  root.innerHTML = `<div class="page-head"><div><h1 class="page-title">PlayForge Wallet</h1><p class="page-sub">Forge Coins, Forge Points, gift codes, and cards.</p></div></div><div class="card"><div class="loading-state"><span class="spinner"></span><span>Loading wallet...</span></div></div>`;
  try {
    const params = new URLSearchParams((location.hash.split('?')[1] || '') + '&' + (location.search.replace(/^\?/, '') || ''));
    const gosoPay = params.get('gosoPay');
    const sessionId = params.get('session_id');
    if (gosoPay === 'success' && sessionId) {
      try {
        const confirmed = await api.confirmGoSoPay(sessionId);
        if (confirmed?.ok) {
          if (confirmed.user) setUser(confirmed.user);
          toast({ type: 'success', title: 'GoSo Pay complete', message: confirmed.alreadyFulfilled ? 'This payment was already added.' : `Added ${fmt(confirmed.fulfillment?.coins || 0)} Forge Coins to your ${confirmed.fulfillment?.target || 'wallet'}.`, icon: 'check' });
          history.replaceState(null, '', location.pathname + location.search + '#/wallet');
        }
      } catch (e) {
        notifyError(e);
      }
    } else if (gosoPay === 'cancel') {
      toast({ type: 'info', title: 'GoSo Pay canceled', message: 'No money was charged.', icon: 'warn' });
      history.replaceState(null, '', location.pathname + location.search + '#/wallet');
    }

    const [w, payCfg] = await Promise.all([api.wallet(), api.paymentsConfig().catch(() => ({ stripeEnabled: false, packs: [], brand: 'GoSo Pay' }))]);
    const cards = w.cards || [];
    const catalog = w.catalog || [];
    root.innerHTML = `
      <div class="page-head">
        <div>
          <h1 class="page-title">PlayForge Wallet</h1>
          <p class="page-sub">Earn Forge Coins and Forge Points, redeem gift codes, scan QR rewards, and collect PlayForge Cards.</p>
        </div>
        <div class="row" style="gap:8px;flex-wrap:wrap">
          <button class="btn primary" id="wallet-scan-qr">${icon('qr',16)} Scan QR</button>
          <button class="btn subtle" id="wallet-make-gift-card">${icon('gift',16)} Gift Card</button>
          <a class="btn ghost" href="#/calls">${icon('users',16)} Calls</a>
          <a class="btn ghost" href="#/plus">${icon('star',16)} Plus</a>
          <a class="btn ghost" href="#/market">${icon('card',16)} Market</a>
          <a class="btn ghost" href="#/bank">${icon('bank',16)} Bank</a>
        </div>
      </div>

      <div class="grid" style="display:grid;grid-template-columns:repeat(auto-fit,minmax(220px,1fr));gap:14px;margin-bottom:14px">
        <div class="card"><div class="muted small">Forge Coins</div><div style="font-size:34px;font-weight:800;margin-top:6px">🪙 ${fmt(w.coins || 0)}</div><p class="muted small" style="margin-top:8px">Used for shop items and cards.</p></div>
        <div class="card"><div class="muted small">Forge Points</div><div style="font-size:34px;font-weight:800;margin-top:6px">💎 ${fmt(w.forgePoints || 0)}</div><p class="muted small" style="margin-top:8px">Earned from battles and rewards.</p></div>
        <div class="card"><div class="muted small">PlayForge Cards</div><div style="font-size:34px;font-weight:800;margin-top:6px">🃏 ${fmt(cards.length)}</div><p class="muted small" style="margin-top:8px">Collect cards and scan/share them.</p></div>
      </div>

      <div class="card" style="margin-bottom:14px">
        <div class="section-head"><h2>${icon('gift',16)} Redeem gift code</h2></div>
        <p class="muted small" style="margin-top:6px">Enter a PlayForge gift code or scan a gift QR to get Forge Coins and Forge Points.</p>
        <div class="row" style="gap:10px;margin-top:12px;flex-wrap:wrap">
          <input id="gift-code-input" class="input" placeholder="D0DD1-E3ILX-11DDP-33XXC" style="flex:1;min-width:min(220px,100%)" />
          <button class="btn primary" id="redeem-gift-btn">Redeem</button>
          <button class="btn ghost" id="gift-qr-btn">Show QR</button>
        </div>
      </div>

      <div class="card" style="margin-bottom:14px">
        <div class="section-head"><h2>${icon('wallet',16)} PlayForge Credit Wallet Card</h2></div>
        <p class="muted small" style="margin-top:6px">Your credit-style PlayForge wallet card works across PlayForge .exe/web and PlayForge Wallet .apk/web.</p>
        <div class="grid" style="display:grid;grid-template-columns:repeat(auto-fit,minmax(280px,1fr));gap:16px;margin-top:14px;align-items:start">
          <div>
            <div style="aspect-ratio:1.586/1;max-width:460px;border-radius:22px;position:relative;overflow:hidden;box-shadow:0 20px 50px rgba(0,0,0,.35);border:1px solid #5b4b8a;background:#111">
              <img src="assets/playforge-wallet-card-front.svg" alt="PlayForge USB Card Front" style="width:100%;height:100%;object-fit:cover;display:block" />
            </div>
            <div style="margin-top:10px;max-width:460px;border-radius:22px;overflow:hidden;border:1px solid #334155;box-shadow:0 12px 30px rgba(0,0,0,.25)">
              <img src="assets/playforge-wallet-card-back.svg" alt="PlayForge USB Card Back" style="width:100%;display:block" />
            </div>
          </div>
          <div>
            <label class="muted small">USB card name</label>
            <div class="row" style="gap:10px;margin-top:8px;flex-wrap:wrap">
              <input id="card-name-input" class="input" value="${esc((w.cardProfile&&w.cardProfile.name)||state.user?.username||'NeonFox')}" style="flex:1;min-width:min(180px,100%)" />
              <button class="btn subtle" id="save-card-name">Save</button>
            </div>
            <div class="row" style="gap:10px;margin-top:12px;flex-wrap:wrap">
              <button class="btn ghost" id="print-wallet-credit-card">Print/Edit USB Card</button>
              <button class="btn ghost" id="show-wallet-card-qr">Wallet QR</button>
              <button class="btn primary" id="activate-wallet-card">Activate USB Card</button>
              <button class="btn subtle" id="add-wallet-card">Add New USB Card (${(w.walletCards||[]).length}/10)</button>
            </div>
            <div class="muted small" style="margin-top:8px">Status: ${w.cardProfile?.activated ? '<span style="color:#86efac">Active</span>' : '<span style="color:#fcd34d">Not activated</span>'} ${w.cardProfile?.cardNumber ? `• ${esc(w.cardProfile.cardNumber)}` : ''} • Cards: ${(w.walletCards||[]).length}/10</div>
            <div style="margin-top:12px;display:grid;gap:8px">
              <div class="muted small">Your USB Cards (${(w.walletCards||[]).length}/10) — USB TRACKED</div>
              ${(w.walletCards||[]).map(c => `<div class="row" style="gap:8px;padding:10px;border:1px solid var(--line);border-radius:10px;align-items:center;flex-wrap:wrap">
                <strong style="flex:1 1 120px">${esc(c.name||'Card')}</strong>
                <span class="muted small">${esc(c.walletId||c.cardNumber||'')}</span>
                <span class="badge ${(c.status==='LOST'||c.status==='STOLEN'||c.status==='DEACTIVATED')?'warm':'green'}">${esc(c.status || (c.activated?'ACTIVE':'LOCKED'))}</span>
                ${w.activeCardId===c.id?'<span class="badge purple">In use</span>':''}
                <button class="btn subtle tiny" data-switch-card-id="${esc(c.id)}">Switch USB Card</button>
                <button class="btn ghost tiny" data-activate-card-id="${esc(c.id)}">Activate</button>
              </div>`).join('') || '<div class="muted small">No USB cards yet.</div>'}
            </div>
            <div style="margin-top:16px">
              <div class="muted small" style="margin-bottom:8px">Add real money with GoSo Pay</div>
              <div class="row" style="gap:10px;flex-wrap:wrap;align-items:end">
                <label style="display:grid;gap:6px"><span class="muted small">Pack</span>
                  <select id="goso-pack" class="input" style="min-width:220px">
                    ${(payCfg.packs || []).map(p => `<option value="${esc(p.id)}" data-coins="${esc(String(p.coins))}" data-cents="${esc(String(p.amountCents))}">${esc(p.label)} — $${(Number(p.amountCents||0)/100).toFixed(2)}</option>`).join('') || '<option value="">No packs configured</option>'}
                  </select>
                </label>
                <label style="display:grid;gap:6px"><span class="muted small">Add to</span>
                  <select id="goso-target" class="input" style="min-width:140px">
                    <option value="wallet">Wallet</option>
                    <option value="bank">Bank</option>
                  </select>
                </label>
                <button class="btn primary" id="goso-pay-btn">${icon('card',16)} Pay with GoSo Pay</button>
              </div>
              <div class="muted small" style="margin-top:8px">${payCfg.stripeEnabled ? 'Secure checkout powered by GoSo Pay.' : 'GoSo Pay is not configured on this server yet (set STRIPE_SECRET_KEY).'}</div>
            </div>
            <div style="margin-top:16px">
              <div class="muted small" style="margin-bottom:8px">Add test/local credits (no real money)</div>
              <div class="row" style="gap:10px;flex-wrap:wrap">
                <input id="add-coins" class="input" type="number" min="0" placeholder="Coins" style="max-width:140px" />
                <input id="add-points" class="input" type="number" min="0" placeholder="Points" style="max-width:140px" />
                <button class="btn subtle" id="add-funds-btn">Add</button>
              </div>
            </div>
          </div>
        </div>
      </div>

      <div class="card" style="margin-bottom:14px">
        <div class="section-head"><h2>${icon('card',16)} Wallet USB Card Store</h2></div>
        <p class="muted small" style="margin-top:6px">Choose a color USB card or a limited edition card. Select it, then print/edit.</p>
        <h3 style="margin:14px 0 8px;font-size:15px">Color USB Cards</h3>
        <div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(180px,1fr));gap:12px">
          ${[
            {id:'default',name:'Neon Purple',color:'#7c3aed'},
            {id:'blue',name:'Ocean Blue',color:'#2563eb'},
            {id:'red',name:'Crimson Red',color:'#dc2626'},
            {id:'green',name:'Emerald Green',color:'#16a34a'},
            {id:'black',name:'Midnight Black',color:'#111827'}
          ].map(c=>`<div class="card" style="padding:12px;border:1px solid var(--line)">
            <div style="height:92px;border-radius:12px;background:linear-gradient(135deg,${c.color},#0b1220);border:1px solid rgba(255,255,255,.08);display:flex;align-items:end;padding:10px;font-weight:800;font-size:12px">PlayForge</div>
            <strong style="display:block;margin-top:10px">${esc(c.name)}</strong>
            <div class="muted small">Color USB card</div>
            <div class="small" style="margin-top:6px;color:#86efac;font-weight:700">USB TRACKED</div>
            <div class="row" style="gap:8px;margin-top:10px;flex-wrap:wrap">
              <button class="btn subtle tiny" data-card-design="${c.id}" data-card-name="NeonFox">Select & Print</button>
            </div>
          </div>`).join('')}
        </div>
        <h3 style="margin:18px 0 8px;font-size:15px">Limited Edition USB Cards</h3>
        <div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(220px,1fr));gap:12px">
          ${[
            {id:'rozarioelijah',name:'RozarioElijah Limited',holder:'RozarioElijah',color:'#f59e0b',tag:'LIMITED EDITION'},
            {id:'default',name:'NeonFox Limited',holder:'NeonFox',color:'#d97706',tag:'LIMITED EDITION'}
          ].map(c=>`<div class="card" style="padding:12px;border:1px solid #f59e0b55;box-shadow:0 0 0 1px rgba(245,158,11,.15)">
            <div style="height:92px;border-radius:12px;background:linear-gradient(135deg,${c.color},#3b0764 55%,#0b1220);border:1px solid rgba(245,158,11,.35);display:flex;flex-direction:column;justify-content:space-between;padding:10px">
              <span style="font-size:10px;letter-spacing:1px;color:#fde68a;font-weight:800">${c.tag}</span>
              <span style="font-weight:900;font-size:12px">PlayForge</span>
            </div>
            <strong style="display:block;margin-top:10px">${esc(c.name)}</strong>
            <div class="muted small">Holder: ${esc(c.holder)}</div>
            <div class="small" style="margin-top:6px;color:#86efac;font-weight:700">USB TRACKED</div>
            <div class="row" style="gap:8px;margin-top:10px;flex-wrap:wrap">
              <button class="btn primary tiny" data-card-design="${c.id}" data-card-name="${esc(c.holder)}">Select & Print</button>
            </div>
          </div>`).join('')}
        </div>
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
              <div class="muted small" style="margin:8px 0">🪙 ${c.priceCoins} ${c.pricePoints ? `or 💎 ${c.pricePoints}` : ''}</div>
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
            ${cards.length ? cards.map((c) => `<div style="display:flex;gap:10px;padding:12px;border:1px solid var(--line);border-radius:12px;align-items:flex-start;flex-wrap:wrap">
              <div style="font-size:24px;line-height:1;flex:0 0 auto">${esc(c.art || '🃏')}</div>
              <div style="flex:1 1 140px;min-width:0"><strong style="display:block;line-height:1.3;word-break:break-word">${esc(c.name)}</strong><div class="muted small" style="margin-top:4px;line-height:1.4">${esc(c.rarity)} • ${esc(timeAgo(c.obtainedAt))}</div></div>
              <div style="display:flex;gap:8px;flex:0 0 auto;flex-wrap:wrap;margin-left:auto">
                <button class="btn subtle tiny" data-card-qr="${esc(c.id)}">QR</button>
                <button class="btn ghost tiny" data-card-print="${esc(c.id)}">Print</button>
              </div>
            </div>`).join('') : '<p class="muted small">No USB cards yet. Buy your first PlayForge Card.</p>'}
          </div>
        </div>
        <div class="card">
          <div class="section-head"><h2>Recent wallet activity</h2></div>
          <div style="display:grid;gap:8px;margin-top:10px">
            ${(w.transactions||[]).length ? (w.transactions||[]).map((t) => `<div class="row" style="justify-content:space-between;gap:10px;padding:10px;border:1px solid var(--line);border-radius:12px"><div><strong>${esc(t.note || t.type)}</strong><div class="muted small">${esc(timeAgo(t.at))}</div></div><span class="badge ${t.type==='spend'?'warm':'green'}">${t.type==='spend'?'-':'+'}${fmt(t.amount)} ${esc(t.currency)}</span></div>`).join('') : '<p class="muted small">No wallet activity yet.</p>'}
          </div>
        </div>
      </div>

      <div class="card" style="margin-top:14px" id="card-tracker-section">
        <div class="section-head"><h2>${icon('location',16)} USB Card Tracker</h2></div>
        <p class="muted small" style="margin-top:6px">Auto-tracks your PlayForge USB card. If lost/stolen is detected, you get a system notification + alert sound.</p>
        <div id="tracker-alert" style="display:none;margin-top:12px;padding:14px;border-radius:14px;border:1px solid #ef4444;background:rgba(239,68,68,.12);color:#fecaca">
          <strong>⚠️ Tracker Alert: ur USB card is lost</strong>
          <div class="muted small" style="margin-top:6px;color:#fecaca">Auto-detected by PlayForge tracker.</div>
        </div>
        <div class="grid" style="display:grid;grid-template-columns:repeat(auto-fit,minmax(260px,1fr));gap:14px;margin-top:12px">
          <div>
            <div class="row" style="gap:8px;flex-wrap:wrap">
              <button class="btn primary" id="tracker-enable-alerts">Enable Alerts</button>
              <a class="btn subtle" href="https://octobox.io/?q=repo%3AGoSo-Softweres-Real%2FPlayForge+label%3Acard-tracker-alert" target="_blank" rel="noopener">Open Alerts in Octobox</a>
              <span class="muted small">Auto-tracking is on (system notification + sound). GitHub bridge is optional.</span>
            </div>
            <div id="tracker-status" class="muted small" style="margin-top:10px">Status: Safe • Auto-tracking active</div>
            <div id="tracker-coords" class="muted small" style="margin-top:6px">Last location: unknown</div>
            <div class="row" style="gap:8px;flex-wrap:wrap;margin-top:10px">
  <button class="btn danger tiny" id="report-lost-card">Report Lost</button>
  <button class="btn danger tiny" id="report-stolen-card">Report Stolen</button>
  <button class="btn subtle tiny" id="report-recovered-card">Mark Recovered</button>
</div>
<div class="muted small" style="margin-top:8px">Lost/stolen reports create a security event, block simulated card use, and save a map location event (user-reported/device-authorised). Paper cards do not broadcast GPS.</div>
<div class="row" style="gap:8px;flex-wrap:wrap;margin-top:10px">
  <button class="btn subtle tiny" id="usb-checkin-btn">USB Check-in (real location)</button>
  <span class="muted small" id="usb-tracker-id"></span>
</div>
<div class="muted small" style="margin-top:4px">USB tracker: when the USB/device checks in, PlayForge records the real device location at check-in time (not continuous GPS from paper).</div>
<div id="tracker-cards" style="display:grid;gap:8px;margin-top:10px"></div>
          </div>
          <div style="position:relative">
            <iframe id="tracker-map" title="USB Card Tracker Map" style="width:100%;min-height:260px;border:1px solid var(--line);border-radius:14px;background:#0b1020" loading="lazy" referrerpolicy="no-referrer-when-downgrade" src="https://www.openstreetmap.org/export/embed.html?bbox=-0.140%2C51.495%2C-0.10%2C51.515&layer=mapnik&marker=51.505%2C-0.12"></iframe>
            <div id="tracker-map-marker" style="position:absolute;left:50%;top:52%;transform:translate(-50%,-100%);display:flex;align-items:center;gap:8px;pointer-events:none;z-index:2">
              <div style="position:relative">
                <div style="width:46px;height:46px;border-radius:50%;background:#16a34a;border:3px solid #dcfce7;display:grid;place-items:center;font-size:22px;box-shadow:0 8px 20px rgba(0,0,0,.35)">💳</div>
                <div style="position:absolute;left:50%;top:42px;transform:translateX(-50%);width:0;height:0;border-left:8px solid transparent;border-right:8px solid transparent;border-top:12px solid #16a34a"></div>
              </div>
              <div style="background:rgba(11,16,32,.94);border:1px solid #334155;color:#e5e7eb;padding:8px 10px;border-radius:10px;min-width:190px;box-shadow:0 8px 20px rgba(0,0,0,.35)">
                <div style="font-weight:700;font-size:12px;display:flex;align-items:center;gap:6px"><span style="color:#22c55e">●</span>PlayForge Card Tracker</div>
                <div id="tracker-map-msg" style="font-size:11px;color:#cbd5e1;margin-top:2px">Tracking active</div>
                <div id="tracker-map-time" style="font-size:11px;color:#86efac;margin-top:2px">Time: --</div>
              </div>
            </div>
            <div class="muted small" style="margin-top:6px">Map shows last known/USB card location (OpenStreetMap). Green pin = USB USB card location.</div>
          </div>
        </div>
      </div>

      <div class="card" style="margin-top:14px" id="card-software-section">
        <div class="section-head"><h2>${icon('refresh',16)} USB Card Software Update</h2></div>
        <p class="muted small" style="margin-top:6px">Scan your USB card (front/back) or check for updates. Updates install in 45 seconds and refresh your card QR/software.</p>
        <div class="row" style="gap:10px;flex-wrap:wrap;margin-top:12px">
          <button class="btn primary" id="card-scan-update">${icon('qr',16)} Scan Card & Update</button>
          <button class="btn ghost" id="card-check-update">${icon('refresh',16)} New Software Update</button>
        </div>
        <div id="card-sw-status" class="muted small" style="margin-top:10px"></div>
      </div>

      <div class="card" style="margin-top:14px" id="receipt-section">
        <div class="section-head"><h2>${icon('receipt',16)} Purchase receipt</h2></div>
        <p class="muted small" style="margin-top:6px">Buy a card or scan a USB card to see what you bought and how much you spent. Print a receipt anytime.</p>
        <div id="receipt-box" style="margin-top:12px"><div class="muted small">No purchase yet.</div></div>
        <div class="row" style="gap:8px;margin-top:12px;flex-wrap:wrap">
          <button class="btn ghost" id="print-receipt">${icon('print',16)} Print receipt</button>
        </div>
      </div>`;

    let spentCoins = 0; let spentPoints = 0; let receiptItems = [];
    function renderReceipt(){
      const box = root.querySelector('#receipt-box');
      if(!box) return;
      if(!receiptItems.length){ box.innerHTML='<div class="muted small">No purchase yet.</div>'; return; }
      box.innerHTML = `<div style="border:1px dashed var(--line);border-radius:12px;padding:14px;background:#0b1020">
        <div style="font-weight:900;letter-spacing:2px;text-align:center">⚡ PLAYFORGE RECEIPT</div>
        <div class="muted small" style="text-align:center;margin-bottom:10px">GoSo Softweres • ${esc(new Date().toLocaleString())}</div>
        <div style="border-top:1px dashed var(--line);padding-top:8px">
          ${receiptItems.map(i=>`<div class="row" style="justify-content:space-between;gap:10px"><span>${esc(i.name)}</span><span>${i.amount} ${esc(i.currency)}</span></div>`).join('')}
        </div>
        <div style="border-top:1px dashed var(--line);margin-top:8px;padding-top:8px;font-weight:800">
          <div class="row" style="justify-content:space-between"><span>TOTAL SPENT</span><span>🪙 ${fmt(spentCoins)} • 💎 ${fmt(spentPoints)}</span></div>
        </div>
        <div class="muted small" style="text-align:center;margin-top:10px">Card: ${esc((w.cardProfile&&w.cardProfile.name)||state.user?.username||'NeonFox')}</div>
      </div>`;
    }
    renderReceipt();
    const cardName = () => (root.querySelector('#card-name-input')?.value?.trim() || (w.cardProfile&&w.cardProfile.name) || state.user?.username || 'NeonFox');
    const refreshSw = () => { const sw=loadCardSw(); const el=root.querySelector('#card-sw-status'); if(el) el.innerHTML = 'Version: <strong>'+esc(sw.version||'1.0.0')+'</strong> • Last update: '+(sw.lastUpdate?esc(new Date(sw.lastUpdate).toLocaleString()):'never')+' • QR: <span style="word-break:break-all">'+esc(sw.qr||'')+'</span>'; };
    refreshSw();
    root.querySelector('#card-check-update')?.addEventListener('click', ()=>{ showUpdateScreen(cardName(), ()=>{ refreshSw(); toast({type:'success',message:'USB card software updated!'}); renderWallet(root); }); });
    root.querySelector('#card-scan-update')?.addEventListener('click', ()=>{ openScannerModal({ title:'Scan USB Card (Front/Back)', onResult:(raw)=>{ const p=parseQrPayload(raw); toast({type:'info',message:'Card scanned. Starting update...'}); showUpdateScreen(cardName(), ()=>{ refreshSw(); toast({type:'success',message:'Card updated from scan (45s complete).'}); renderWallet(root); }); } }); });


    root.querySelector('#redeem-gift-btn').addEventListener('click', async (e) => {
      const code = root.querySelector('#gift-code-input').value.trim();
      if (!code) return toast({ type:'warn', message:'Enter a gift code first.' });
      setButtonLoading(e.currentTarget, true, 'Redeeming...');
      try {
        const res = await api.redeemGiftCode(code);
        if (res.user) setUser(res.user);
        toast({ type:'success', message:`Redeemed! +${res.coinsAwarded} coins, +${res.pointsAwarded} points.`, icon:'gift' });
        renderWallet(root);
      } catch (err) { notifyError(err); setButtonLoading(e.currentTarget,false); }
    });
    root.querySelector('#gift-qr-btn').addEventListener('click', () => {
      const code = root.querySelector('#gift-code-input').value.trim() || 'G1FT9-PF7X2-AR4D1-K8M3Q';
      openGiftQr(code);
    });
    root.querySelector('#wallet-make-gift-card').addEventListener('click', () => {
      const code = root.querySelector('#gift-code-input').value.trim() || 'G1FT9-PF7X2-AR4D1-K8M3Q';
      printGiftCard(code, { coins: 500, points: 250 });
    });

    root.querySelector('#save-card-name')?.addEventListener('click', async (e) => {
      const name = root.querySelector('#card-name-input').value.trim() || 'NeonFox';
      setButtonLoading(e.currentTarget, true, 'Saving...');
      try {
        await api.setCardProfile(name);
        toast({ type:'success', message:'USB card name saved.' });
        renderWallet(root);
      } catch (err) { notifyError(err); setButtonLoading(e.currentTarget,false); }
    });
    root.querySelector('#goso-pay-btn')?.addEventListener('click', async (e) => {
      const pack = root.querySelector('#goso-pack');
      const opt = pack?.selectedOptions?.[0];
      const coins = Number(opt?.dataset?.coins || 0);
      const amountCents = Number(opt?.dataset?.cents || 0);
      const target = root.querySelector('#goso-target')?.value || 'wallet';
      if (!coins || !amountCents) return toast({ type:'warn', message:'Select a GoSo Pay pack.' });
      setButtonLoading(e.currentTarget, true, 'Redirecting...');
      try {
        const r = await api.createGoSoPayCheckout({ target, coins, amountCents });
        if (r?.url) {
          window.location.href = r.url;
          return;
        }
        throw new Error('GoSo Pay checkout URL missing.');
      } catch (err) { notifyError(err); setButtonLoading(e.currentTarget,false); }
    });
    root.querySelector('#add-funds-btn')?.addEventListener('click', async (e) => {
      const coins = Number(root.querySelector('#add-coins').value || 0);
      const points = Number(root.querySelector('#add-points').value || 0);
      setButtonLoading(e.currentTarget, true, 'Adding...');
      try {
        await api.topUpWallet(coins, points);
        toast({ type:'success', message:'Wallet updated.' });
        renderWallet(root);
      } catch (err) { notifyError(err); setButtonLoading(e.currentTarget,false); }
    });
    root.querySelector('#print-wallet-credit-card')?.addEventListener('click', () => {
      const name = root.querySelector('#card-name-input').value.trim() || 'NeonFox';
      printWalletCreditCard(name, w);
    });
    root.querySelectorAll('[data-card-design]').forEach((btn) => btn.addEventListener('click', () => {
      const design = btn.dataset.cardDesign || 'default';
      const fixedHolder = btn.dataset.cardName || '';
      const input = root.querySelector('#card-name-input');
      const holder = (design === 'rozarioelijah') ? 'RozarioElijah' : ((input?.value || '').trim() || fixedHolder || 'NeonFox');
      if (input && design === 'rozarioelijah') input.value = 'RozarioElijah';
      printWalletCreditCard(holder, w, design);
    }));
    root.querySelector('#print-roz-card')?.addEventListener('click', () => {
      const input = root.querySelector('#card-name-input');
      if (input) input.value = 'RozarioElijah';
      printWalletCreditCard('RozarioElijah', w);
    });
    root.querySelector('#show-wallet-card-qr')?.addEventListener('click', () => {
      const name = root.querySelector('#card-name-input').value.trim() || 'NeonFox';
      const link = (api.base || location.origin) + '/wallet.html';
      openQrModal({ title:'PlayForge Wallet QR', subtitle:name + ' wallet card', link, code:name, hint:'Scan to open PlayForge Wallet (works on web/app).' });
    });
    root.querySelector('#activate-wallet-card')?.addEventListener('click', async (e) => {
      setButtonLoading(e.currentTarget, true, 'Activating...');
      try { await api.activateWalletCard(); toast({ type:'success', message:'PlayForge Wallet USB Card activated!' }); renderWallet(root); }
      catch (err) { notifyError(err); setButtonLoading(e.currentTarget,false); }
    });
    root.querySelector('#add-wallet-card')?.addEventListener('click', async (e) => {
      setButtonLoading(e.currentTarget, true, 'Adding...');
      try { await api.activateWalletCard(); toast({ type:'success', message:'New USB card added/activated.' }); renderWallet(root); }
      catch (err) { notifyError(err); setButtonLoading(e.currentTarget,false); }
    });
    root.querySelectorAll('[data-switch-card-id]').forEach((btn) => btn.addEventListener('click', async () => {
      setButtonLoading(btn, true, 'Switching...');
      try { await api.activateWalletCard(btn.dataset.switchCardId); toast({ type:'success', message:'Switched to this USB card.' }); renderWallet(root); }
      catch (err) { notifyError(err); setButtonLoading(btn,false); }
    }));
    root.querySelectorAll('[data-activate-card-id]').forEach((btn) => btn.addEventListener('click', async () => {
      setButtonLoading(btn, true, 'Activating...');
      try { await api.activateWalletCard(btn.dataset.activateCardId); toast({ type:'success', message:'USB card activated.' }); renderWallet(root); }
      catch (err) { notifyError(err); setButtonLoading(btn,false); }
    }));
    root.querySelector('#wallet-scan-card')?.addEventListener('click', () => {
      openScannerModal({ title:'Scan PlayForge USB Card', onResult:(raw)=>{
        const payload = parseQrPayload(raw);
        if(payload?.type==='gift'){ root.querySelector('#gift-code-input').value=payload.code; toast({type:'info',message:'Gift code scanned: '+payload.code}); return; }
        if(payload?.type==='card'){ receiptItems.push({ name:'Scanned card '+payload.cardId, amount:0, currency:'info' }); renderReceipt(); toast({type:'info',message:'Card scanned: '+payload.cardId}); return; }
        receiptItems.push({ name:'Scanned code', amount:0, currency:'info' }); renderReceipt();
        toast({type:'info',message:'Scanned: '+String(raw).slice(0,60)});
      }});
    });
    root.querySelector('#print-receipt')?.addEventListener('click', () => {
      const box = root.querySelector('#receipt-box');
      if(!box || !receiptItems.length) return toast({type:'warn',message:'Make a purchase first.'});
      const pw = window.open('','_blank','width=700,height=900');
      if(!pw) return toast({type:'error',message:'Popup blocked.'});
      pw.document.write('<!doctype html><html><head><meta charset="utf-8"><title>PlayForge Receipt</title><style>body{font-family:ui-monospace,Consolas,monospace;background:#fff;color:#111;padding:28px;max-width:420px;margin:0 auto}.muted{color:#555;font-size:12px;text-align:center}.row{display:flex;justify-content:space-between;margin:6px 0;font-size:14px}@media print{body{padding:0}}</style></head><body>'+box.innerHTML+'<script>window.print()</script></body></html>');
      pw.document.close();
    });
    root.querySelector('#wallet-scan-qr').addEventListener('click', () => {
      openScannerModal({
        title: 'Scan PlayForge QR',
        onResult: async (raw) => {
          const payload = parseQrPayload(raw);
          if (!payload) return toast({ type:'warn', message:'QR not recognized.' });
          if (payload.type === 'gift') {
            try {
              const res = await api.redeemGiftCode(payload.code);
              if (res.user) setUser(res.user);
              toast({ type:'success', message:`Gift redeemed! +${res.coinsAwarded} coins, +${res.pointsAwarded} points.` });
              renderWallet(root);
            } catch (err) { notifyError(err); }
            return;
          }
          if (payload.type === 'card') {
            toast({ type:'info', message:`Card QR scanned: ${payload.cardId}` });
            return;
          }
          if (payload.type === 'room') { location.hash = '#/room/' + payload.code; return; }
          if (payload.type === 'user') { location.hash = '#/u/' + encodeURIComponent(payload.username); return; }
          toast({ type:'info', message:'Scanned: ' + String(raw).slice(0, 80) });
        }
      });
    });

    root.querySelectorAll('[data-buy-card]').forEach((btn) => btn.addEventListener('click', async () => {
      setButtonLoading(btn, true, 'Buying...');
      try {
        const res = await api.buyCard(btn.dataset.buyCard, btn.dataset.currency);
        if (res.user) setUser(res.user);
        const item = (w.catalog||[]).find(x=>x.id===btn.dataset.buyCard) || { name: btn.dataset.buyCard };
        const amount = btn.dataset.currency==='points' ? (item.pricePoints||0) : (item.priceCoins||0);
        spentCoins += btn.dataset.currency==='coins' ? amount : 0;
        spentPoints += btn.dataset.currency==='points' ? amount : 0;
        receiptItems.push({ name:item.name||item.id, amount, currency: btn.dataset.currency==='points'?'Forge Points':'Forge Coins' });
        renderReceipt();
        toast({ type:'success', message:'Card added to your wallet!', icon:'check' });
        renderWallet(root);
        renderReceipt();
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

    // USB card tracker (automatic)
    const trackerStateKey = 'pf_card_tracker_v1';
    const loadTracker = () => { try { return JSON.parse(localStorage.getItem(trackerStateKey)||'null') || { lost:false, stolen:false, lat:null, lon:null, at:null, lastAlertAt:0 }; } catch { return { lost:false, stolen:false, lat:null, lon:null, at:null, lastAlertAt:0 }; } };
    const saveTracker = (t) => localStorage.setItem(trackerStateKey, JSON.stringify(t));
    const renderTrackedCards = (cards=[]) => {
      const box = root.querySelector('#tracker-cards');
      if(!box) return;
      const all = (cards && cards.length ? cards : (w.walletCards||[])).slice(0,10);
      const list = all.filter(c => c.lost || c.stolen);
      box.innerHTML = list.length ? list.map(c => `<div class="row" style="gap:8px;padding:8px 10px;border:1px solid var(--line);border-radius:10px;align-items:center">
        <span style="font-size:20px">💳</span>
        <div style="flex:1;min-width:0"><strong style="display:block">${esc(c.name||'Card')}</strong><div class="muted small">${esc(c.cardNumber||'')} ${c.lastLocation ? '• tracked' : '• no location yet'}</div></div>
        <span class="badge ${(c.stolen||c.lost)?'warm':'green'}">${c.stolen?'STOLEN':(c.lost?'LOST':'TRACKED')}</span>
      </div>`).join('') : '<div class="muted small">No lost or stolen USB cards. All USB cards safe.</div>';
    };
    const applyTrackerUi = (t) => {
      const alert = root.querySelector('#tracker-alert');
      const status = root.querySelector('#tracker-status');
      if (alert) {
        alert.style.display = (t.lost || t.stolen) ? 'block' : 'none';
        alert.innerHTML = '<strong>⚠️ Tracker Alert: ur USB card is ' + (t.stolen ? 'stolen' : 'lost') + '</strong><div class="muted small" style="margin-top:6px;color:#fecaca">Auto-detected by PlayForge tracker.</div>';
      }
      if (status) status.innerHTML = (t.lost || t.stolen) ? ('Status: <strong style="color:#f87171">' + (t.stolen?'STOLEN':'LOST') + '</strong> • Auto alert active') : 'Status: <strong style="color:#86efac">Safe</strong> • Auto-tracking active';
      if (t.lat != null && t.lon != null) setTrackerMap(t.lat, t.lon, t.accuracy);
      const msg = root.querySelector('#tracker-map-msg');
      const time = root.querySelector('#tracker-map-time');
      const when = t.at ? new Date(t.at).toLocaleString() : '--';
      if (msg) msg.textContent = t.stolen ? 'ALERT: Card marked stolen' : (t.lost ? 'ALERT: Card marked lost' : (t.lat!=null ? 'USB card located' : 'Waiting for location...'));
      if (time) time.textContent = 'Time: ' + when;
      if (t.at) { const c = root.querySelector('#tracker-coords'); if (c && t.lat!=null) c.textContent = 'Last location: ' + Number(t.lat).toFixed(5) + ', ' + Number(t.lon).toFixed(5) + ' • ' + when; }
      renderTrackedCards();
    };
    let tracker = loadTracker();
    applyTrackerUi(tracker);

    const triggerLostAlert = async (reason) => {
      const now = Date.now();
      if (now - (tracker.lastAlertAt||0) < 15000) return;
      tracker.lastAlertAt = now; saveTracker(tracker);
      setTimeout(async () => {
        startTrackerAlarm();
        await notifyLostCard(tracker.stolen ? 'stolen' : 'lost');
      }, 1000);
    };
    const clearAlert = () => { stopTrackerAlarm(); };

    const doLocate = async (silent=true) => {
      if (!navigator.geolocation) return;
      const onPos = async (pos) => {
        const prev = loadTracker();
        const next = { ...prev, lat: pos.coords.latitude, lon: pos.coords.longitude, accuracy: pos.coords.accuracy, at: Date.now() };
        // movement while lost can mark stolen (real device movement signal)
        if (prev.lat != null && prev.lon != null) {
          const dLat = Math.abs(next.lat - prev.lat);
          const dLon = Math.abs(next.lon - prev.lon);
          if ((dLat > 0.02 || dLon > 0.02) && prev.lost) next.stolen = true;
        }
        tracker = next; saveTracker(tracker); applyTrackerUi(tracker);
        setTrackerMap(tracker.lat, tracker.lon, tracker.accuracy);
        try {
          const r = await api.trackCardPing({ lat: tracker.lat, lon: tracker.lon, accuracy: tracker.accuracy, deviceName: navigator.userAgent.includes('Android') ? 'Android' : (navigator.userAgent.includes('Windows') ? 'Windows' : 'Web'), lost: tracker.lost, stolen: tracker.stolen });
          if (r && r.cards) renderTrackedCards(r.cards);
        } catch {}
      };
      navigator.geolocation.getCurrentPosition(onPos, () => {}, { enableHighAccuracy: true, timeout: 10000, maximumAge: 5000 });
      if (_watchId == null) {
        try { _watchId = navigator.geolocation.watchPosition(onPos, () => {}, { enableHighAccuracy: true, timeout: 15000, maximumAge: 5000 }); } catch {}
      }
    };

    const syncTracking = async () => {
      try {
        const r = await api.getCardTracking();
        const cards = r.cards || [];
        renderTrackedCards(cards);
        const active = cards.find(c=>c.id===r.activeCardId) || cards[0];
        if (active) {
          const wasLost = !!tracker.lost || !!tracker.stolen;
          tracker.lost = !!active.lost;
          tracker.stolen = !!active.stolen;
          if (active.lastLocation) { tracker.lat = active.lastLocation.lat; tracker.lon = active.lastLocation.lon; tracker.at = active.lastLocation.at; }
          saveTracker(tracker); applyTrackerUi(tracker);
          if ((tracker.lost || tracker.stolen) && !wasLost) await triggerLostAlert('server');
          if (!tracker.lost && !tracker.stolen && wasLost) clearAlert();
        }
      } catch {}
    };

    async function reportIncident(kind){
      try {
        const where = prompt('Where was the card last seen / incident location? (optional)') || '';
        let lat=null, lon=null, accuracy=null, source='report';
        if (navigator.geolocation) {
          try {
            const pos = await new Promise((resolve,reject)=>navigator.geolocation.getCurrentPosition(resolve,reject,{enableHighAccuracy:true,timeout:8000}));
            lat=pos.coords.latitude; lon=pos.coords.longitude; accuracy=pos.coords.accuracy; source='device';
          } catch {}
        }
        await api.reportCardIncident({ kind, where, lat, lon, accuracy, source });
        toast({ type:'success', message: 'Card reported ' + kind.toLowerCase() + '.' });
        startTrackerAlarm();
        await notifyLostCard(kind==='STOLEN'?'stolen':'lost');
        renderWallet(root);
      } catch (err) { notifyError(err); }
    }
    root.querySelector('#report-lost-card')?.addEventListener('click', ()=>reportIncident('LOST'));
    root.querySelector('#report-stolen-card')?.addEventListener('click', ()=>reportIncident('STOLEN'));
    root.querySelector('#report-recovered-card')?.addEventListener('click', async ()=>{ try { await api.reportCardIncident({ kind:'RECOVERED' }); toast({type:'success',message:'Card marked recovered.'}); stopTrackerAlarm(); renderWallet(root);} catch(err){ notifyError(err);} });
    const activeCard = (w.walletCards||[]).find(c=>c.id===w.activeCardId) || (w.walletCards||[])[0];
    const usbIdEl = root.querySelector('#usb-tracker-id');
    if (usbIdEl && activeCard) usbIdEl.textContent = 'USB Tracker ID: ' + (activeCard.usbTrackerId || 'n/a');
    root.querySelector('#usb-checkin-btn')?.addEventListener('click', async () => {
      try {
        if (!activeCard?.usbTrackerId) throw new Error('No USB tracker ID on this card.');
        let lat=null, lon=null, accuracy=null;
        if (navigator.geolocation) {
          const pos = await new Promise((resolve,reject)=>navigator.geolocation.getCurrentPosition(resolve,reject,{enableHighAccuracy:true,timeout:10000}));
          lat=pos.coords.latitude; lon=pos.coords.longitude; accuracy=pos.coords.accuracy;
        }
        await api.usbCheckin({ trackerId: activeCard.usbTrackerId, secret: activeCard.usbSecret, lat, lon, accuracy, label:'USB check-in', deviceName: navigator.userAgent.includes('Android')?'Android USB':'USB device' });
        toast({ type:'success', message:'USB check-in recorded with real location.' });
        if (lat!=null) setTrackerMap(lat,lon,accuracy);
        renderWallet(root);
      } catch (err) { notifyError(err); }
    });
    root.querySelector('#tracker-enable-alerts')?.addEventListener('click', async () => {
      try { if ('Notification' in window) await Notification.requestPermission(); } catch {}
      try { playTrackerAlertSound(); } catch {}
    });

    // auto start
    setTimeout(() => doLocate(true), 1000);
    syncTracking();
    const trackerAutoTimer = setInterval(() => { if (document.visibilityState !== 'hidden') { doLocate(true); syncTracking(); } }, 15000);
    window.addEventListener('beforeunload', () => { clearInterval(trackerAutoTimer); try{ if(_watchId!=null && navigator.geolocation) navigator.geolocation.clearWatch(_watchId);}catch{} }, { once:true });
    if (tracker.lost || tracker.stolen) triggerLostAlert('startup');

  } catch (err) {
    root.innerHTML = `<div class="empty-state" style="margin-top:8vh"><div class="empty-icon">💳</div><h3>Wallet unavailable</h3><p>${esc(err.message || 'Could not load wallet.')}</p></div>`;
  }
  return null;
}
