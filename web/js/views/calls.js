import { state, bus } from '../state.js';
import { icon, esc } from '../util.js';
import { toast } from '../ui.js';

let pc = null;
let localStream = null;
let currentCode = '';
let joined = false;

function setStatus(root, msg) { const el = root.querySelector('#call-status'); if (el) el.textContent = msg; }

async function ensureMedia(root) {
  if (localStream) return localStream;
  localStream = await navigator.mediaDevices.getUserMedia({ video: true, audio: true });
  const v = root.querySelector('#call-local');
  if (v) { v.srcObject = localStream; await v.play().catch(()=>{}); }
  return localStream;
}

function makePc(root, code) {
  if (pc) { try { pc.close(); } catch {} }
  pc = new RTCPeerConnection({ iceServers: [{ urls: 'stun:stun.l.google.com:19302' }] });
  pc.onicecandidate = (e) => { if (e.candidate && state.socket) state.socket.emit('call:signal', { code, type:'ice', data: e.candidate }); };
  pc.ontrack = (e) => {
    const v = root.querySelector('#call-remote');
    if (v) { v.srcObject = e.streams[0]; v.play().catch(()=>{}); }
    setStatus(root, 'Connected.');
  };
  pc.onconnectionstatechange = () => {
    if (!root.isConnected) return;
    if (pc.connectionState === 'disconnected' || pc.connectionState === 'failed' || pc.connectionState === 'closed') setStatus(root, 'Call disconnected.');
  };
  if (localStream) for (const track of localStream.getTracks()) pc.addTrack(track, localStream);
  return pc;
}

async function startCall(root, create=false) {
  if (!state.socket || !state.connected) return toast({ type:'warn', message:'Connect to a PlayForge server first.' });
  const input = root.querySelector('#call-code');
  let code = (input?.value || '').trim().toUpperCase();
  if (create && !code) code = 'PF' + Math.random().toString(36).slice(2,8).toUpperCase();
  if (!code) return toast({ type:'warn', message:'Enter a call code or create one.' });
  try {
    await ensureMedia(root);
  } catch (e) {
    return toast({ type:'error', message:'Camera/mic permission needed for calls.' });
  }
  currentCode = code;
  if (input) input.value = code;
  state.socket.emit('call:join', { code }, async (res) => {
    if (!res?.ok) return toast({ type:'error', message: res?.error || 'Could not join call.' });
    joined = true;
    setStatus(root, `Joined call ${code}. Waiting for someone to join...`);
    toast({ type:'success', message:`Call room ready: ${code}` });
  });
}

async function leaveCall(root) {
  if (state.socket && currentCode) state.socket.emit('call:leave', { code: currentCode });
  joined = false;
  if (pc) { try { pc.close(); } catch {} pc = null; }
  const rv = root.querySelector('#call-remote'); if (rv) rv.srcObject = null;
  setStatus(root, 'Left call.');
}

export async function renderCalls(root) {
  root.innerHTML = `
    <div class="page-head">
      <div>
        <h1 class="page-title">📞 PlayForge Calls</h1>
        <p class="page-sub">A GoSo Softweres platform from PlayForge. Video calls for friends and teams.</p>
      </div>
      <div class="row" style="gap:8px;flex-wrap:wrap">
        <a class="btn subtle" href="#/plus">${icon('star',16)} PlayForge Plus</a>
        <a class="btn ghost" href="#/wallet">${icon('card',16)} Wallet</a>
      </div>
    </div>

    <div class="grid" style="display:grid;grid-template-columns:repeat(auto-fit,minmax(280px,1fr));gap:14px">
      <div class="card">
        <div class="section-head"><h2>${icon('users',16)} Start or join a call</h2></div>
        <p class="muted small" style="margin-top:8px">Create a code, share it, and connect. Works with PlayForge accounts on the same PlayForge server.</p>
        <div class="row" style="gap:10px;margin-top:12px;flex-wrap:wrap">
          <input id="call-code" class="input" placeholder="Call code (e.g. PF1234)" style="flex:1;min-width:min(160px,100%)" />
          <button class="btn primary" id="call-create">Create Call</button>
          <button class="btn subtle" id="call-join">Join Call</button>
          <button class="btn ghost" id="call-leave">Leave</button>
        </div>
        <div id="call-status" class="muted small" style="margin-top:12px">Not in a call.</div>
        <div class="card" style="margin-top:14px;padding:12px;border:1px solid var(--line)">
          <strong>PlayForge Wallet / Plus</strong>
          <p class="muted small" style="margin-top:6px">Connect your PlayForge Wallet credit card and buy PlayForge Plus for premium call perks.</p>
          <div class="row" style="gap:8px;flex-wrap:wrap;margin-top:10px">
            <a class="btn subtle tiny" href="#/wallet">Open Wallet</a>
            <a class="btn primary tiny" href="#/plus">Get PlayForge Plus</a>
          </div>
        </div>
      </div>

      <div class="card">
        <div class="section-head"><h2>${icon('gamepad',16)} Video</h2></div>
        <div style="display:grid;grid-template-columns:1fr;gap:10px;margin-top:10px">
          <div>
            <div class="muted small" style="margin-bottom:6px">You</div>
            <video id="call-local" autoplay muted playsinline style="width:100%;aspect-ratio:16/9;background:#05070d;border-radius:14px;border:1px solid var(--line);object-fit:cover"></video>
          </div>
          <div>
            <div class="muted small" style="margin-bottom:6px">Remote</div>
            <video id="call-remote" autoplay playsinline style="width:100%;aspect-ratio:16/9;background:#05070d;border-radius:14px;border:1px solid var(--line);object-fit:cover"></video>
          </div>
        </div>
      </div>
    </div>
  `;

  const onPeerJoined = async ({ code }) => {
    if (!joined || code !== currentCode || !state.socket) return;
    try {
      await ensureMedia(root);
      const conn = makePc(root, code);
      const offer = await conn.createOffer();
      await conn.setLocalDescription(offer);
      state.socket.emit('call:signal', { code, type:'offer', data: offer });
      setStatus(root, `Peer joined ${code}. Connecting...`);
    } catch (e) { console.error(e); }
  };
  const onSignal = async ({ code, type, data }) => {
    if (!joined || code !== currentCode) return;
    try {
      if (type === 'offer') {
        await ensureMedia(root);
        const conn = makePc(root, code);
        await conn.setRemoteDescription(new RTCSessionDescription(data));
        const answer = await conn.createAnswer();
        await conn.setLocalDescription(answer);
        state.socket.emit('call:signal', { code, type:'answer', data: answer });
      } else if (type === 'answer') {
        if (pc) await pc.setRemoteDescription(new RTCSessionDescription(data));
      } else if (type === 'ice') {
        if (pc) try { await pc.addIceCandidate(new RTCIceCandidate(data)); } catch {}
      }
    } catch (e) { console.error('[call signal]', e); }
  };
  const onPeerLeft = ({ code }) => {
    if (code !== currentCode) return;
    const rv = root.querySelector('#call-remote'); if (rv) rv.srcObject = null;
    if (pc) { try { pc.close(); } catch {} pc = null; }
    setStatus(root, 'Peer left the call.');
  };

  state.socket?.on('call:peer-joined', onPeerJoined);
  state.socket?.on('call:signal', onSignal);
  state.socket?.on('call:peer-left', onPeerLeft);

  root.querySelector('#call-create').addEventListener('click', () => startCall(root, true));
  root.querySelector('#call-join').addEventListener('click', () => startCall(root, false));
  root.querySelector('#call-leave').addEventListener('click', () => leaveCall(root));

  return () => {
    state.socket?.off('call:peer-joined', onPeerJoined);
    state.socket?.off('call:signal', onSignal);
    state.socket?.off('call:peer-left', onPeerLeft);
    leaveCall(root);
    if (localStream) { for (const t of localStream.getTracks()) t.stop(); localStream = null; }
  };
}
