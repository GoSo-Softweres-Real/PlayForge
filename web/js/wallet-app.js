const SERVER_KEY = 'pf_server';
const TOKEN_KEY = 'pf_token';
const $ = (id) => document.getElementById(id);

function normalizeServer(url) {
  let value = String(url || '').trim();
  if (!value) return '';
  if (!/^https?:\/\//i.test(value)) value = 'https://' + value;
  return value.replace(/\/+$/, '').replace(/\/index\.html$/,'');
}
function getBase() {
  const saved = normalizeServer(localStorage.getItem(SERVER_KEY) || '');
  if (saved) return saved;
  if (location.protocol.startsWith('http') && !/appassets\.androidplatform\.net$/i.test(location.hostname)) return location.origin;
  return '';
}
let base = getBase();
let token = localStorage.getItem(TOKEN_KEY) || '';
let me = null;
let scanStream = null;
let scanTimer = null;

function setMsg(id, msg, ok=false) { const el=$(id); el.textContent=msg; el.style.color = ok ? '#86efac' : '#fca5a5'; }
function clearMsg(id){ const el=$(id); el.textContent=''; }
function esc(s){ return String(s??'').replace(/[&<>"']/g, c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c])); }

async function req(path, opts={}) {
  if (!base) throw new Error('Set a PlayForge server URL first.');
  const headers = { 'Content-Type':'application/json' };
  if (token) headers.Authorization = 'Bearer ' + token;
  const res = await fetch(base + path, { method: opts.method || 'GET', headers, body: opts.body ? JSON.stringify(opts.body) : undefined });
  const text = await res.text();
  let data = {};
  try { data = text ? JSON.parse(text) : {}; } catch { data = { error: text || 'Bad response' }; }
  if (!res.ok) throw new Error(data.error || ('Request failed ('+res.status+')'));
  return data;
}

function showApp(authed) {
  $('auth-card').classList.toggle('hidden', authed);
  $('app').classList.toggle('hidden', !authed);
  $('logout-btn').classList.toggle('hidden', !authed);
}

function renderQr(el, text) {
  el.innerHTML = '';
  if (typeof window.qrcode !== 'function') { el.textContent = text; return; }
  const qr = window.qrcode(0, 'M');
  qr.addData(String(text));
  qr.make();
  const count = qr.getModuleCount();
  const size = 180; const scale = Math.floor(size / (count+8)); const margin = 4;
  const total = (count + margin*2) * scale;
  const canvas = document.createElement('canvas');
  canvas.width = total; canvas.height = total;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle='#fff'; ctx.fillRect(0,0,total,total);
  ctx.fillStyle='#080a17';
  for (let r=0;r<count;r++) for (let c=0;c<count;c++) if (qr.isDark(r,c)) ctx.fillRect((c+margin)*scale,(r+margin)*scale,scale,scale);
  el.appendChild(canvas);
}

async function loadMe() {
  if (!token) { showApp(false); return; }
  try {
    const data = await req('/api/auth/me');
    me = data.user;
    showApp(true);
    $('wallet-user').textContent = me.username || 'Player';
    await loadWallet();
    await loadDevices();
    const walletPayload = `playforge:wallet:${me.id}:${me.username}`;
    $('wallet-card-text').textContent = walletPayload;
    renderQr($('wallet-qr'), walletPayload);
  } catch (err) {
    token = ''; localStorage.removeItem(TOKEN_KEY);
    showApp(false);
    setMsg('auth-msg', err.message);
  }
}

async function loadWallet() {
  const w = await req('/api/wallet');
  $('coins').textContent = w.coins || 0;
  $('points').textContent = w.forgePoints || 0;
  $('cards-count').textContent = (w.cards || []).length;
  if ($('card-name')) $('card-name').value = (w.cardProfile && w.cardProfile.name) || me?.username || 'NeonFox';
  const list = $('cards-list');
  const cards = w.cards || [];
  list.innerHTML = cards.length ? cards.map(c => `
    <div class="item row">
      <div style="font-size:28px">${esc(c.art||'🃏')}</div>
      <div class="grow"><strong>${esc(c.name)}</strong><div class="muted small">${esc(c.rarity||'card')} • ${esc(c.perk||'')}</div></div>
      <button class="ghost" data-card-qr="${esc(c.id)}">QR</button>
    </div>`).join('') : '<div class="muted small">No cards yet.</div>';
  list.querySelectorAll('[data-card-qr]').forEach(btn => btn.addEventListener('click', () => {
    const card = cards.find(x=>x.id===btn.dataset.cardQr);
    if (!card) return;
    const payload = `playforge:card:${card.id}:${me?.id||''}`;
    $('wallet-card-text').textContent = payload;
    renderQr($('wallet-qr'), payload);
    setMsg('redeem-msg','Showing card QR for ' + card.name, true);
  }));
}

async function loadDevices() {
  const box = $('devices');
  box.innerHTML = '<div class="muted small">Loading...</div>';
  try {
    const data = await req('/api/auth/sessions');
    const sessions = data.sessions || [];
    box.innerHTML = sessions.length ? sessions.map(s => `
      <div class="item row">
        <div class="grow">
          <strong>${esc(s.deviceName || 'Unknown device')} ${s.current ? '<span class="pill">This device</span>' : ''}</strong>
          <div class="muted small">${esc(s.platform||'Web')} • Last active ${new Date(s.lastSeen||s.createdAt).toLocaleString()}</div>
        </div>
        ${s.current ? '' : `<button class="danger" data-revoke="${esc(s.id)}">Sign out</button>`}
      </div>`).join('') : '<div class="muted small">No sessions found.</div>';
    box.querySelectorAll('[data-revoke]').forEach(btn => btn.addEventListener('click', async () => {
      try { await req('/api/auth/sessions/revoke', { method:'POST', body:{ sessionId: btn.dataset.revoke } }); await loadDevices(); }
      catch(err){ alert(err.message); }
    }));
  } catch (err) {
    box.innerHTML = `<div class="muted small">${esc(err.message)}</div>`;
  }
}

async function redeemCode(code) {
  clearMsg('redeem-msg');
  const data = await req('/api/wallet/redeem', { method:'POST', body:{ code } });
  setMsg('redeem-msg', `Redeemed! +${data.coinsAwarded} Forge Coins, +${data.pointsAwarded} Forge Points.`, true);
  await loadWallet();
}

function parsePayload(raw) {
  const text = String(raw||'').trim();
  const gift = text.match(/(?:playforge:)?gift[:/=]([A-Z0-9-]{8,40})/i) || text.match(/[?&](?:gift|code)=([A-Z0-9-]{8,40})/i);
  if (gift) return { type:'gift', code: gift[1].toUpperCase() };
  if (/^[A-Z0-9]{4,6}(?:-[A-Z0-9]{4,6}){2,6}$/i.test(text)) return { type:'gift', code:text.toUpperCase() };
  const card = text.match(/playforge:card:([A-Za-z0-9_-]+)/i);
  if (card) return { type:'card', cardId: card[1] };
  return { type:'unknown', raw:text };
}

async function handleScan(raw) {
  const p = parsePayload(raw);
  if (p.type === 'gift') {
    $('redeem-code').value = p.code;
    await redeemCode(p.code);
    closeScan();
    return;
  }
  if (p.type === 'card') {
    setMsg('scan-msg', 'Card QR detected: ' + p.cardId + '. (Card ownership is shown in your wallet.)', true);
    return;
  }
  setMsg('scan-msg', 'Scanned: ' + raw);
}

async function openScan() {
  $('scan-card').classList.remove('hidden');
  setMsg('scan-msg','Starting camera...');
  try {
    scanStream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal:'environment' } }, audio:false });
    const video = $('scan-video');
    video.srcObject = scanStream;
    await video.play();
    const canvas = document.createElement('canvas');
    const ctx = canvas.getContext('2d', { willReadFrequently:true });
    const tick = async () => {
      if (!scanStream) return;
      if (video.readyState >= 2 && video.videoWidth) {
        canvas.width = video.videoWidth; canvas.height = video.videoHeight;
        ctx.drawImage(video,0,0,canvas.width,canvas.height);
        if ('BarcodeDetector' in window) {
          try {
            const detector = new window.BarcodeDetector({ formats:['qr_code'] });
            const codes = await detector.detect(video);
            if (codes && codes[0]?.rawValue) { await handleScan(codes[0].rawValue); return; }
          } catch {}
        } else if (window.jsQR) {
          const img = ctx.getImageData(0,0,canvas.width,canvas.height);
          const code = window.jsQR(img.data, img.width, img.height);
          if (code?.data) { await handleScan(code.data); return; }
        }
      }
      scanTimer = setTimeout(tick, 250);
    };
    tick();
    setMsg('scan-msg','Scanning...');
  } catch (err) {
    setMsg('scan-msg','Camera unavailable. Paste the code manually.');
  }
}
function closeScan() {
  if (scanTimer) clearTimeout(scanTimer); scanTimer=null;
  if (scanStream) { scanStream.getTracks().forEach(t=>t.stop()); scanStream=null; }
  $('scan-video').srcObject = null;
  $('scan-card').classList.add('hidden');
}

function printWalletCard() {
  const payload = $('wallet-card-text').textContent || ((base||location.origin) + '/wallet.html');
  const name = ($('card-name')?.value || me?.username || 'NeonFox').trim() || 'NeonFox';
  const coins = $('coins').textContent || '0';
  const points = $('points').textContent || '0';
  const w = window.open('', '_blank', 'width=1100,height=800');
  if (!w) return alert('Popup blocked');
  w.document.write(`<!doctype html><html><head><meta charset="utf-8"><title>PlayForge Credit Wallet Card</title>
  <style>body{font-family:Arial,sans-serif;background:#0b1020;color:#eef2ff;padding:24px}.wrap{display:flex;gap:24px;flex-wrap:wrap;justify-content:center}.card{width:420px;height:265px;border-radius:22px;padding:22px;box-sizing:border-box;position:relative;overflow:hidden;box-shadow:0 20px 60px rgba(0,0,0,.45)}.front{background:linear-gradient(135deg,#3b1d7a,#141b3a 55%,#08131f);border:2px solid #8b5cf6}.back{background:linear-gradient(135deg,#10172a,#17122d 55%,#08111f);border:2px solid #475569}.brand{font-weight:900;letter-spacing:3px;color:#e9ddff;font-size:18px}.chip{width:64px;height:48px;border-radius:10px;background:#d4b45a;margin-top:28px}.num{margin-top:24px;font-family:ui-monospace,Consolas,monospace;font-size:24px;letter-spacing:3px}.label{font-size:10px;color:#b8c4df;letter-spacing:2px;margin-top:18px}.name{font-size:24px;font-weight:900;margin-top:4px}.row{display:flex;gap:24px}.mag{position:absolute;left:0;right:0;top:50px;height:58px;background:#090b14}.sig{margin-top:92px;background:#eef2ff;color:#334155;padding:14px;border-radius:8px;text-align:right;font-size:16px}.qr{position:absolute;right:22px;top:120px;background:#fff;padding:8px;border-radius:12px}.small{font-size:12px;color:#cbd5ff;margin-top:10px}</style></head>
  <body><div class="wrap">
    <div class="card front"><div class="brand">⚡ PLAYFORGE</div><div style="font-size:11px;color:#b8c4df;letter-spacing:2px;margin-top:4px">GOSO SOFTWERES WALLET</div><div class="chip"></div><div class="num">5284 1900 7742 2026</div><div class="row"><div><div class="label">CARDHOLDER</div><div class="name">${esc(name)}</div></div><div><div class="label">BALANCE</div><div class="name" style="font-size:16px;margin-top:8px">🪙 ${esc(coins)} • 💎 ${esc(points)}</div></div></div></div>
    <div class="card back"><div class="brand">⚡ PLAYFORGE WALLET</div><div class="mag"></div><div class="sig">CVV 729</div><div class="small">Authorized: ${esc(name)}</div><div class="small">Scan QR to open PlayForge Wallet (web/app/.exe).</div><div class="qr"><div id="qrcode"></div></div></div>
  </div><script src="${location.origin}/vendor/qrcode.js"></script><script>try{new QRCode(document.getElementById('qrcode'),{text:${JSON.stringify((base||location.origin) + '/wallet.html')},width:110,height:110,margin:1});}catch(e){document.getElementById('qrcode').textContent=${JSON.stringify((base||location.origin) + '/wallet.html')};} setTimeout(()=>window.print(),500);</script></body></html>`);
  w.document.close();
}

// wire up
$('server-input').value = base;
$('server-status').textContent = base ? ('Using server: ' + base) : 'Using same-origin / no server set';
$('save-server').onclick = () => { base = normalizeServer($('server-input').value); if (base) localStorage.setItem(SERVER_KEY, base); else localStorage.removeItem(SERVER_KEY); $('server-status').textContent = base ? ('Using server: ' + base) : 'Using same-origin / no server set'; setMsg('auth-msg','Server saved.',true); };
$('tab-signin').onclick = () => { $('signin-form').classList.remove('hidden'); $('signup-form').classList.add('hidden'); };
$('tab-signup').onclick = () => { $('signup-form').classList.remove('hidden'); $('signin-form').classList.add('hidden'); };
$('signin-btn').onclick = async () => { try { clearMsg('auth-msg'); const d = await req('/api/auth/login',{method:'POST',body:{login:$('login').value.trim(), password:$('login-password').value}}); token=d.token; localStorage.setItem(TOKEN_KEY,token); me=d.user; await loadMe(); } catch(e){ setMsg('auth-msg', e.message); } };
$('signup-btn').onclick = async () => { try { clearMsg('auth-msg'); const d = await req('/api/auth/register',{method:'POST',body:{username:$('su-username').value.trim(), email:$('su-email').value.trim(), password:$('su-password').value, deviceName:'PlayForge Wallet'}}); token=d.token; localStorage.setItem(TOKEN_KEY,token); me=d.user; await loadMe(); } catch(e){ setMsg('auth-msg', e.message); } };
$('logout-btn').onclick = async () => { try { await req('/api/auth/logout',{method:'POST',body:{}}); } catch {} token=''; localStorage.removeItem(TOKEN_KEY); me=null; showApp(false); };
$('redeem-btn').onclick = async () => { try { await redeemCode($('redeem-code').value.trim()); } catch(e){ setMsg('redeem-msg', e.message); } };
$('show-gift-qr').onclick = () => { const code = $('redeem-code').value.trim() || 'G1FT9-PF7X2-AR4D1-K8M3Q'; const link = (base||location.origin) + '/#/redeem-games?code=' + encodeURIComponent(code); $('wallet-card-text').textContent = link; renderQr($('wallet-qr'), link); setMsg('redeem-msg','Showing gift QR for ' + code, true); };
$('print-wallet-card').onclick = printWalletCard;
$('save-card-name').onclick = async () => { try { const name = ($('card-name').value||'NeonFox').trim() || 'NeonFox'; await req('/api/wallet/card-profile', { method:'POST', body:{ name } }); setMsg('redeem-msg','Card name saved.', true); $('wallet-user').textContent = name; await loadWallet(); } catch(e){ setMsg('redeem-msg', e.message); } };
$('add-funds').onclick = async () => { try { const coins = Number($('add-coins').value||0); const points = Number($('add-points').value||0); await req('/api/wallet/topup', { method:'POST', body:{ coins, points, note:'Wallet top up' } }); setMsg('redeem-msg','Wallet updated.', true); $('add-coins').value=''; $('add-points').value=''; await loadWallet(); } catch(e){ setMsg('redeem-msg', e.message); } };
$('refresh-devices').onclick = loadDevices;
$('signout-others').onclick = async () => { try { await req('/api/auth/sessions/revoke-others',{method:'POST',body:{}}); await loadDevices(); } catch(e){ alert(e.message); } };
$('open-scan').onclick = openScan;
$('scan-close').onclick = closeScan;
$('scan-apply').onclick = async () => { const v=$('scan-manual').value.trim(); if(v) try{ await handleScan(v);}catch(e){ setMsg('scan-msg', e.message); } };

loadMe();
