import { api } from './api.js';
import { showModal, toast, notifyError } from './ui.js';
import { icon, esc, copyText } from './util.js';

export function qrSvg(text, options = {}) {
  const size = options.size || 240;
  const margin = options.margin == null ? 4 : options.margin;
  const dark = options.dark || '#080a17';
  const light = options.light || '#ffffff';
  const level = options.level || 'M';
  if (typeof window.qrcode !== 'function') {
    return `<div class="qr-missing">QR engine unavailable</div>`;
  }
  const qr = window.qrcode(0, level);
  qr.addData(String(text || 'PlayForge'));
  qr.make();
  const count = qr.getModuleCount();
  const total = count + margin * 2;
  let path = '';
  for (let row = 0; row < count; row++) {
    for (let col = 0; col < count; col++) {
      if (qr.isDark(row, col)) path += `M${col + margin} ${row + margin}h1v1h-1z`;
    }
  }
  return `<svg class="qr-svg" xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 ${total} ${total}" shape-rendering="crispEdges" role="img" aria-label="QR code"><rect width="${total}" height="${total}" fill="${light}"/><path d="${path}" fill="${dark}"/></svg>`;
}

export function roomLink(code) {
  const base = api.base || (location.protocol.startsWith('http') ? location.origin : '');
  return base ? `${base}/#/room/${code}` : `#/room/${code}`;
}

export function userLink(username) {
  const base = api.base || (location.protocol.startsWith('http') ? location.origin : '');
  return base ? `${base}/#/u/${encodeURIComponent(username)}` : `#/u/${encodeURIComponent(username)}`;
}

export function parseQrPayload(raw) {
  const text = String(raw || '').trim();
  if (!text) return null;
  const giftMatch = text.match(/(?:playforge:)?gift[:/=]([A-Z0-9-]{8,40})/i) || text.match(/#\/redeem-games\?code=([A-Z0-9-]{8,40})/i) || text.match(/[?&]gift=([A-Z0-9-]{8,40})/i);
  if (giftMatch) return { type: 'gift', code: giftMatch[1].toUpperCase(), raw: text };
  const cardMatch = text.match(/playforge:card:([A-Za-z0-9_-]+):([A-Za-z0-9_-]+)/i) || text.match(/[?&]card=([A-Za-z0-9_-]+)/i);
  if (cardMatch) return { type: 'card', cardId: cardMatch[1], ownerId: cardMatch[2] || '', raw: text };
  const roomMatch = text.match(/(?:playforge:\/\/)?(?:room|join)[/=:]([A-Za-z0-9]{4,8})/i) || text.match(/#\/room\/([A-Za-z0-9]{4,8})/i) || text.match(/[?&]code=([A-Za-z0-9]{4,8})/i);
  if (roomMatch) return { type: 'room', code: roomMatch[1].toUpperCase(), raw: text };
  const userMatch = text.match(/(?:playforge:\/\/)?(?:u|user|player)[/:]([A-Za-z0-9_]{3,20})/i) || text.match(/#\/u\/([A-Za-z0-9_]{3,20})/i);
  if (userMatch) return { type: 'user', username: userMatch[1], raw: text };
  if (/^https?:\/\/\S+$/i.test(text)) {
    try {
      const u = new URL(text);
      const gift = u.searchParams.get('gift') || u.searchParams.get('code');
      if ((u.hash || '').includes('redeem-games') && gift) return { type:'gift', code:String(gift).toUpperCase(), raw:text };
      return { type: 'server', url: u.origin, raw: text };
    } catch {}
  }
  if (/^[A-Z0-9]{4,6}(?:-[A-Z0-9]{4,6}){2,6}$/i.test(text)) return { type: 'gift', code: text.toUpperCase(), raw: text };
  if (/^[A-Z2-9]{5,6}$/i.test(text)) return { type: 'room', code: text.toUpperCase(), raw: text };
  if (/^[A-Za-z0-9_]{3,20}$/.test(text)) return { type: 'user', username: text, raw: text };
  return null;
}

export function openQrModal({ title = 'Invite via QR', subtitle = '', link, code, hint }) {
  const modal = showModal({
    title,
    subtitle,
    size: 'sm',
    content: `
      <div class="qr-wrap">
        <div class="qr-card">${qrSvg(link || code, { size: 232 })}</div>
        ${code ? `<div class="qr-code-label">Room code <strong>${esc(code)}</strong></div>` : ''}
        ${hint ? `<p class="qr-hint">${esc(hint)}</p>` : ''}
        <div class="qr-actions">
          <button class="btn primary" data-copy-link>${icon('link', 16)} Copy link</button>
          ${code ? `<button class="btn ghost" data-copy-code>${icon('copy', 16)} Copy code</button>` : ''}
          <button class="btn ghost" data-download>${icon('download', 16)} Save</button>
        </div>
        <p class="muted small">Scan with the PlayForge scanner or any phone camera.</p>
      </div>
    `,
    onMount: ({ body }) => {
      body.querySelector('[data-copy-link]').addEventListener('click', async () => {
        const ok = await copyText(link || code);
        toast(ok ? { type: 'success', message: 'Invite link copied!', icon: 'check' } : { type: 'error', message: 'Could not copy the link.', icon: 'x' });
      });
      body.querySelector('[data-copy-code]')?.addEventListener('click', async () => {
        const ok = await copyText(code);
        toast(ok ? { type: 'success', message: 'Room code copied!', icon: 'check' } : { type: 'error', message: 'Could not copy the code.', icon: 'x' });
      });
      body.querySelector('[data-download]').addEventListener('click', () => {
        downloadQr(link || code, 'playforge-invite.png');
      });
    }
  });
  return modal;
}

export function downloadQr(text, filename = 'playforge-qr.png') {
  const svg = qrSvg(text, { size: 640, margin: 4 });
  const blob = new Blob([svg], { type: 'image/svg+xml;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const img = new Image();
  img.onload = () => {
    const canvas = document.createElement('canvas');
    canvas.width = 640;
    canvas.height = 640;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, 640, 640);
    ctx.drawImage(img, 0, 0, 640, 640);
    URL.revokeObjectURL(url);
    canvas.toBlob((png) => {
      if (!png) return;
      const a = document.createElement('a');
      a.href = URL.createObjectURL(png);
      a.download = filename;
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 2000);
    }, 'image/png');
  };
  img.onerror = () => {
    URL.revokeObjectURL(url);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename.replace(/\.png$/, '.svg');
    a.click();
  };
  img.src = url;
}

export function openScannerModal({ title = 'Scan a QR code', onResult } = {}) {
  let stream = null;
  let stopped = false;
  let timer = null;
  let detector = null;
  let video = null;
  let canvas = null;
  let ctx2d = null;
  let modal = null;

  const content = `
    <div class="scanner">
      <div class="scanner-frame">
        <video class="scanner-video" playsinline muted></video>
        <div class="scanner-corners"><i></i><i></i><i></i><i></i></div>
      </div>
      <p class="scanner-status">Starting camera…</p>
      <form class="scanner-manual">
        <input class="input" name="code" placeholder="…or paste a room code / invite link" autocomplete="off" />
        <button class="btn primary" type="submit">${icon('arrowRight', 16)} Go</button>
      </form>
      <p class="muted small">Camera stays on your device. Nothing is uploaded.</p>
    </div>
  `;

  const finish = (value) => {
    if (stopped) return;
    stopped = true;
    stop();
    modal?.close('scanned');
    try {
      onResult?.(value);
    } catch (err) {
      notifyError(err);
    }
  };

  modal = showModal({
    title,
    size: 'md',
    content,
    onClose: () => stop(),
    onMount: ({ body }) => {
      video = body.querySelector('video');
      canvas = document.createElement('canvas');
      ctx2d = canvas.getContext('2d', { willReadFrequently: true });
      const status = body.querySelector('.scanner-status');
      const form = body.querySelector('.scanner-manual');
      const input = body.querySelector('input');
      form.addEventListener('submit', (e) => {
        e.preventDefault();
        const value = input.value.trim();
        if (value) finish(value);
      });
      const setStatus = (text, cls = '') => {
        status.textContent = text;
        status.className = 'scanner-status ' + cls;
      };

      async function start() {
        if (!navigator.mediaDevices?.getUserMedia) {
          setStatus('Camera not supported on this device. Enter a code below.', 'warn');
          return;
        }
        try {
          stream = await navigator.mediaDevices.getUserMedia({
            video: { facingMode: { ideal: 'environment' }, width: { ideal: 1280 }, height: { ideal: 720 } },
            audio: false
          });
          video.srcObject = stream;
          await video.play();
          setStatus('Scanning… point at a PlayForge QR code.');
          if ('BarcodeDetector' in window) {
            try {
              detector = new window.BarcodeDetector({ formats: ['qr_code'] });
            } catch {
              detector = null;
            }
          }
          scan();
        } catch (err) {
          setStatus('Camera unavailable or permission denied. Paste a code below.', 'warn');
        }
      }

      function scan() {
        if (stopped) return;
        if (video.readyState >= 2 && video.videoWidth) {
          if (detector) {
            detector
              .detect(video)
              .then((codes) => {
                if (codes && codes.length && codes[0].rawValue) finish(codes[0].rawValue);
              })
              .catch(() => {});
          } else if (window.jsQR) {
            canvas.width = video.videoWidth;
            canvas.height = video.videoHeight;
            ctx2d.drawImage(video, 0, 0, canvas.width, canvas.height);
            try {
              const image = ctx2d.getImageData(0, 0, canvas.width, canvas.height);
              const code = window.jsQR(image.data, image.width, image.height, { inversionAttempts: 'dontInvert' });
              if (code && code.data) finish(code.data);
            } catch {}
          }
        }
        timer = setTimeout(scan, 180);
      }

      start();
    }
  });

  function stop() {
    stopped = true;
    if (timer) clearTimeout(timer);
    timer = null;
    if (stream) {
      for (const track of stream.getTracks()) {
        try {
          track.stop();
        } catch {}
      }
      stream = null;
    }
    if (video) video.srcObject = null;
  }

  return { close: () => modal?.close('user') };
}


export function cardPayload(cardId, ownerId) {
  return `playforge:card:${cardId}:${ownerId}`;
}

export function cardLink(cardId, ownerId) {
  const base = api.base || (location.protocol.startsWith('http') ? location.origin : '');
  return base ? `${base}/#/wallet?card=${encodeURIComponent(cardId)}&owner=${encodeURIComponent(ownerId||'')}` : `#/wallet?card=${encodeURIComponent(cardId)}`;
}

export function giftPayload(code) {
  return `playforge:gift:${String(code||'').trim().toUpperCase()}`;
}

export function giftLink(code) {
  const base = api.base || (location.protocol.startsWith('http') ? location.origin : '');
  const c = encodeURIComponent(String(code||'').trim().toUpperCase());
  return base ? `${base}/#/redeem-games?code=${c}` : `#/redeem-games?code=${c}`;
}
