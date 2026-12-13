import { state, bus, socketRequest, socketSend, isOnline } from '../state.js';
import { GAME_MAP, EMOTES } from '../data.js';
import { navigate } from '../router.js';
import { icon, esc, avatarHtml, copyText } from '../util.js';
import { createGame } from '../games/index.js';
import { toast, confirmModal, notifyError } from '../ui.js';
import { openRoomQr, openFriendPicker, inviteFriendToRoom, sendEmote } from '../actions.js';
import { sound } from '../sound.js';

export async function renderRoom(root, route, codeParam) {
  if (state.mode !== 'online') {
    root.innerHTML = `<div class="empty-state" style="margin-top:10vh">
      <div class="empty-icon">??</div>
      <h3>Battles need a server</h3>
      <p>Connect to a PlayForge server to create or join online rooms.</p>
      <a class="btn primary" href="#/settings">Open settings</a>
      <a class="btn ghost" href="#/games">Back to the arcade</a>
    </div>`;
    return null;
  }

  let code = String(codeParam || '').trim().toUpperCase();

  /* ---------------- creating a room ---------------- */
  if (code === 'NEW' || !code) {
    const gameId = route?.query?.get('game') || route?.query?.get('g') || '';
    if (!GAME_MAP[gameId]?.online) {
      navigate('/games', { replace: true });
      return null;
    }
    root.innerHTML = `<div class="empty-state" style="margin-top:12vh">
      <div class="empty-icon">${GAME_MAP[gameId].emoji}</div>
      <h3>Forging your arena...</h3>
      <p>Setting up a private ${esc(GAME_MAP[gameId].name)} room.</p>
      <div class="loading-state"><span class="spinner"></span><span>One moment</span></div>
    </div>`;
    try {
      const res = await socketRequest('room:create', { gameId });
      navigate('/room/' + res.code, { replace: true });
    } catch (err) {
      root.innerHTML = `<div class="empty-state" style="margin-top:10vh">
        <div class="empty-icon">??</div>
        <h3>Could not join that room</h3>
        <p>${esc(err.message || 'Check the room code and try again.')}</p>
        <a class="btn primary" href="#/friends">Find a battle</a>
        <a class="btn ghost" href="#/games">Back to the arcade</a>
      </div>`;
      return null;
    }
  }

  /* ---------------- shell ---------------- */
  const initial = state.room && state.room.code === code ? state.room : null;
  const game = GAME_MAP[initial?.gameId] || GAME_MAP[route?.query?.get('game')] || null;
  const accent = game?.accent || '#8b5cf6';

  let room = initial;
  let instance = null;
  let instanceKey = '';
  let lastState = null;
  let overlayShown = false;
  let chatLines = [];
  let disposed = false;
  let knownStatus = initial?.status || 'waiting';
  const unsubs = [];

  root.innerHTML = `
    <div class="room-shell fade-in">
      <div class="room-main">
        <div class="room-head">
          <button class="btn ghost tiny" data-back>${icon('arrowLeft', 15)} Arcade</button>
          <span style="font-size:22px">${game ? game.emoji : '🎮'}</span>
          <div>
            <div style="font-weight:800;font-size:15px">${esc(game?.name || 'Battle room')}</div>
            <div class="muted small" data-room-status>Preparing arena…</div>
          </div>
          <span class="room-code" data-room-code>${esc(code)}</span>
          <button class="btn ghost tiny" data-copy-code title="Copy room code">${icon('copy', 14)} Code</button>
          <button class="btn cyan tiny" data-qr title="Show invite QR">${icon('qr', 14)} Invite QR</button>
          <button class="btn ghost tiny" data-leave style="margin-left:auto">${icon('logout', 14)} Leave</button>
        </div>

        <div class="players-bar" data-players></div>

        <div class="game-shell" data-shell style="--accent:${accent}" hidden>
          <div class="game-top">
            <div class="gt-title"><span style="font-size:18px">${game ? game.emoji : '🎮'}</span> ${esc(game?.name || 'Battle')}</div>
            <span class="badge subtle" data-round>Round 1</span>
            <div class="gt-score" data-scores></div>
          </div>
          <div class="game-stage" data-stage></div>
          <div class="game-foot">
            <button class="btn ghost tiny" data-leave2>${icon('logout', 14)} Forfeit &amp; leave</button>
          </div>
          <div data-overlay></div>
        </div>

        <div class="card lobby-card" data-lobby>
          <div class="lobby-icon">${game ? game.emoji : '🎮'}</div>
          <h2 data-lobby-title>Waiting for a challenger</h2>
          <p data-lobby-text>Share the room code or QR with a friend. The battle starts as soon as both players are ready.</p>
          <div class="row" style="gap:8px;align-items:center">
            <span class="room-code" data-lobby-code>${esc(code)}</span>
            <button class="btn ghost tiny" data-lobby-copy>${icon('copy', 14)} Copy</button>
          </div>
          <div class="lobby-actions">
            <button class="btn primary" data-ready>${icon('check', 16)} <span data-ready-label>I'm ready</span></button>
            <button class="btn cyan" data-invite-friend>${icon('users', 16)} Invite friend</button>
            <button class="btn subtle" data-lobby-qr>${icon('qr', 16)} Show QR</button>
          </div>
          <p class="muted small" data-lobby-hint>Tip: use Quick Match from the arcade to get paired automatically.</p>
        </div>
      </div>

      <aside class="room-side">
        <div class="card chat-card">
          <div class="chat-head">${icon('chat', 16)} Room chat <span class="badge subtle" style="margin-left:auto">live</span></div>
          <div class="chat-log" data-chat-log><p class="muted small" style="margin:auto;text-align:center">Say hi to your rival 👋</p></div>
          <div class="emote-bar">${EMOTES.map((e) => `<button class="emote-btn" data-emote="${esc(e)}" type="button" aria-label="Send ${esc(e)}">${e}</button>`).join('')}</div>
          <form class="chat-form" data-chat-form>
            <input class="input" name="text" maxlength="120" placeholder="Type a message…" autocomplete="off" />
            <button class="btn primary" type="submit" aria-label="Send">${icon('send', 16)}</button>
          </form>
        </div>
        <div class="card tight">
          <div class="stat-label" style="font-size:10.5px;letter-spacing:.1em;text-transform:uppercase;color:var(--muted-2)">Room tips</div>
          <p class="muted small" style="margin-top:8px">Both players ready → battle starts automatically. After a round, hit Rematch to run it back. Leaving mid-battle counts as a forfeit.</p>
          <button class="btn ghost tiny" data-scan style="margin-top:10px">${icon('scan', 14)} Scan an invite</button>
        </div>
      </aside>
    </div>
  `;

  const q = (sel) => root.querySelector(sel);
  const statusEl = q('[data-room-status]');
  const codeEl = q('[data-room-code]');
  const playersEl = q('[data-players]');
  const shell = q('[data-shell]');
  const stage = q('[data-stage]');
  const overlayEl = q('[data-overlay]');
  const lobby = q('[data-lobby]');
  const roundEl = q('[data-round]');
  const scoresEl = q('[data-scores]');
  const readyBtn = q('[data-ready]');
  const readyLabel = q('[data-ready-label]');
  const lobbyTitle = q('[data-lobby-title]');
  const lobbyText = q('[data-lobby-text]');
  const lobbyHint = q('[data-lobby-hint]');
  const lobbyCode = q('[data-lobby-code]');
  const chatLog = q('[data-chat-log]');
  const chatForm = q('[data-chat-form]');
  const chatInput = chatForm.querySelector('input');

  /* ---------------- helpers ---------------- */
  const myIndex = () => (room ? room.you : 0);
  const players = () => room?.players || [];
  const mePlayer = () => players()[myIndex()] || null;
  const rival = () => players()[1 - myIndex()] || null;

  function playerCard(p, index) {
    if (!p) {
      return `<div class="player-card" style="border-style:dashed;opacity:.7">
        <span class="avatar" style="--size:44px;background:rgba(255,255,255,.05)">⌛</span>
        <div class="grow"><div class="pname">Waiting for rival…</div><div class="pmeta">Invite a friend to join</div></div>
      </div>`;
    }
    const you = index === myIndex();
    return `<div class="player-card ${you ? 'you' : ''} ${p.ready ? 'ready' : ''}">
      ${avatarHtml(p, { size: 44, level: p.level })}
      <div class="grow" style="min-width:0">
        <div class="pname">${esc(p.username)} ${you ? '<span class="badge subtle">You</span>' : ''} ${p.isHost ? '<span class="badge warm">Host</span>' : ''}</div>
        <div class="pmeta">Lv ${esc(p.level ?? 1)} · ${esc(p.rank?.name || 'Bronze')} ${p.connected === false ? '· reconnecting…' : ''}</div>
      </div>
      <div style="text-align:right">
        <div>${p.ready ? '<span class="badge green">Ready</span>' : '<span class="badge subtle">Not ready</span>'}</div>
        <div class="status-line" style="justify-content:flex-end;margin-top:4px"><span class="presence-dot ${isOnline(p.id) ? 'online' : 'offline'}"></span>${isOnline(p.id) ? 'Online' : 'Away'}</div>
      </div>
    </div>`;
  }

  function renderPlayers() {
    const list = players();
    const a = list[myIndex()];
    const b = list[1 - myIndex()];
    // keep "you" on the left for a consistent read
    playersEl.innerHTML = `${playerCard(a, myIndex())}
      <div class="vs-badge">VS</div>
      ${playerCard(b, 1 - myIndex())}`;
  }

  function seriesText() {
    if (!room) return '';
    const mine = room.series?.[myIndex()] || 0;
    const theirs = room.series?.[1 - myIndex()] || 0;
    return `${mine} — ${theirs}`;
  }

  function renderHead() {
    if (!room) return;
    const status = room.status;
    knownStatus = status;
    statusEl.textContent =
      status === 'waiting'
        ? players().length < 2
          ? 'Waiting for a challenger'
          : 'Both in the arena — get ready'
        : status === 'playing'
        ? `Battle in progress · Round ${room.round}`
        : 'Battle finished';
    roundEl.textContent = 'Round ' + (room.round || 1);
    scoresEl.innerHTML = `<span class="badge subtle">Series ${esc(seriesText())}</span>`;
    codeEl.textContent = room.code;
    lobbyCode.textContent = room.code;

    const my = mePlayer();
    const ready = !!my?.ready;
    readyLabel.textContent = ready ? "I'm ready ✓" : "I'm ready";
    readyBtn.classList.toggle('primary', !ready);
    readyBtn.classList.toggle('ghost', ready);
    readyBtn.disabled = status !== 'waiting' || players().length < 2;
    lobbyTitle.textContent =
      status === 'waiting'
        ? players().length < 2
          ? 'Waiting for a challenger'
          : 'Ready up to begin'
        : status === 'playing'
        ? 'Battle in progress'
        : 'Battle finished';
    lobbyText.textContent =
      status === 'waiting'
        ? players().length < 2
          ? 'Share the room code or QR with a friend. The battle starts as soon as both players are ready.'
          : 'Both players are here. Hit ready and the arena fires up automatically.'
        : status === 'playing'
        ? 'The round is live on the board.'
        : 'Use rematch to run it back, or leave and find a new rival.';
    lobbyHint.textContent =
      players().length < 2
        ? 'Tip: use Quick Match from the arcade to get paired automatically.'
        : ready
        ? rival()?.ready
          ? 'Warming up the arena…'
          : 'Waiting for your rival to ready up.'
        : 'Tap “I’m ready” when you want to start.';
  }

  function syncView() {
    if (!room) return;
    renderPlayers();
    renderHead();
    const playing = room.status === 'playing';
    const over = room.status === 'over';
    if (playing) {
      lobby.hidden = true;
      shell.hidden = false;
      ensureGame();
    } else if (over) {
      // Keep the last game on screen if we have one, otherwise show the result shell.
      lobby.hidden = true;
      shell.hidden = false;
      if (!overlayShown) showOverlay(state.lastResult?.code === room.code ? state.lastResult : null);
    } else {
      shell.hidden = true;
      lobby.hidden = false;
    }
  }

  /* ---------------- game lifecycle ---------------- */
  function destroyGame() {
    if (instance) {
      try {
        instance.destroy();
      } catch (err) {
        console.warn('[room] game destroy failed', err);
      }
    }
    instance = null;
    instanceKey = '';
    lastState = null;
    overlayShown = false;
    overlayEl.innerHTML = '';
    shell.classList.remove('result');
  }

  function ensureGame(source) {
    if (!room || room.status !== 'playing') return;
    const key = `${room.code}:${room.round || 1}`;
    if (instance && instanceKey === key) return;
    destroyGame();
    instanceKey = key;

    const payload = {
      you: room.you || 0,
      players: room.players || [],
      round: room.round || 1
    };

    try {
      instance = createGame(room.gameId, {
        mount: stage,
        mode: 'online',
        you: payload.you,
        players: payload.players,
        send: (action) => {
          if (!socketSend('game:action', { action })) {
            toast({ type: 'error', message: 'Lost connection — reconnecting…', icon: 'wifiOff', timeout: 2200 });
          }
        },
        finish: () => {}
      });
    } catch (err) {
      console.error('[room] could not start game', room.gameId, err);
      stage.innerHTML = `<div class="empty-state" style="border:none;background:none">
        <div class="empty-icon">⚠️</div>
        <h3>Could not load this game</h3>
        <p>${esc(err.message || 'Something went wrong.')}</p>
        <button class="btn primary" data-leave3>Leave room</button>
      </div>`;
      stage.querySelector('[data-leave3]')?.addEventListener('click', leaveRoom);
    }
    if (lastState) {
      try {
        instance.handleState(lastState);
      } catch (err) {
        console.warn('[room] state replay failed', err);
      }
    }
    sound.play('notify');
  }

  function showOverlay(payload) {
    if (!room || overlayShown) return;
    overlayShown = true;
    const you = room.you || 0;
    const known = !!payload;
    const draw = payload ? !!payload.draw : false;
    const winnerIndex = payload ? payload.winnerIndex : null;
    const won = !draw && winnerIndex === you;
    const lost = !draw && winnerIndex != null && winnerIndex !== you;
    const forfeit = !!payload?.forfeit;
    const title = !known ? 'Battle finished' : draw ? 'Dead heat!' : won ? 'Victory!' : 'Defeat';
    const emoji = !known ? '🏁' : draw ? '🤝' : won ? '🏆' : '💀';
    const sub = !known
      ? 'This series is already complete. Vote rematch to start a fresh round.'
      : draw
      ? 'Nobody blinked. Run it back to settle it.'
      : won
      ? forfeit
        ? 'Your rival left the arena — win by forfeit.'
        : 'The arena is yours. Rematch and prove it again.'
      : forfeit
      ? 'You left the battle early. The forfeit is counted.'
      : 'Close one. Adjust your strategy and go again.';
    const reward = payload?.reward;

    overlayEl.innerHTML = `
      <div class="stage-overlay">
        <div class="overlay-card">
          <div class="overlay-emoji">${emoji}</div>
          <h2>${title}</h2>
          <p>${esc(sub)}</p>
          <div class="overlay-series"><span class="score-pill you">You ${room.series?.[you] || 0}</span><span class="vs-badge">SERIES</span><span class="score-pill them">Rival ${room.series?.[1 - you] || 0}</span></div>
          ${
            reward
              ? `<div class="overlay-rewards">
                  <span class="reward-chip xp">${icon('bolt', 14)} +${reward.xp ?? 0} XP</span>
                  <span class="reward-chip coin">${icon('coin', 14)} +${reward.coins ?? 0}</span>
                </div>`
              : ''
          }
          <div class="overlay-actions">
            <button class="btn primary" data-rematch>${icon('refresh', 16)} <span data-rematch-label>Rematch</span></button>
            <button class="btn subtle" data-overlay-qr>${icon('qr', 16)} Invite</button>
            <button class="btn ghost" data-overlay-leave>Leave</button>
          </div>
          <div class="overlay-series" data-rematch-note>${icon('clock', 14)} Waiting for rematch votes…</div>
        </div>
      </div>
    `;
    shell.classList.add('result');
    overlayEl.querySelector('[data-overlay-leave]').addEventListener('click', leaveRoom);
    overlayEl.querySelector('[data-overlay-qr]').addEventListener('click', () => openRoomQr(room, game?.name));
    overlayEl.querySelector('[data-rematch]').addEventListener('click', voteRematch);
    updateRematchUi();
    sound.play(draw ? 'draw' : won ? 'win' : 'lose');
  }

  function updateRematchUi() {
    if (!room) return;
    const btn = overlayEl.querySelector('[data-rematch]');
    const label = overlayEl.querySelector('[data-rematch-label]');
    const note = overlayEl.querySelector('[data-rematch-note]');
    if (!btn || !label) return;
    const mine = room.rematchVotes?.includes(state.user?.id);
    const rivalVoted = players()[1 - myIndex()] ? room.rematchVotes?.includes(players()[1 - myIndex()].id) : false;
    if (mine) {
      btn.disabled = true;
      label.textContent = 'Waiting for rival…';
      if (note) note.innerHTML = `${icon('clock', 14)} ${rivalVoted ? 'Starting…' : 'Rematch vote locked in — waiting for your rival.'}`;
    } else {
      btn.disabled = false;
      label.textContent = 'Rematch';
      if (note) note.innerHTML = `${icon('refresh', 14)} ${rivalVoted ? 'Rival wants a rematch!' : 'Both players must vote to run it back.'}`;
    }
  }

  async function voteRematch() {
    try {
      await socketRequest('room:rematch', {});
    } catch (err) {
      notifyError(err);
    }
  }

  /* ---------------- lobby actions ---------------- */
  async function toggleReady() {
    if (!room || room.status !== 'waiting') return;
    const my = mePlayer();
    try {
      await socketRequest('room:ready', { ready: !my?.ready });
      sound.play('click');
    } catch (err) {
      notifyError(err);
    }
  }

  function leaveRoom() {
    confirmModal({
      title: 'Leave the arena?',
      message: room?.status === 'playing' ? 'Leaving mid-battle counts as a forfeit. Your rival gets the win.' : 'You can rejoin later with the room code.',
      confirmLabel: 'Leave room',
      danger: true
    }).then(async (ok) => {
      if (!ok) return;
      try {
        await socketRequest('room:leave', {});
      } catch {}
      navigate('/games');
    });
  }

  async function copyCode() {
    const ok = await copyText(room?.code || code);
    toast(ok
      ? { type: 'success', message: 'Room code copied!', icon: 'check' }
      : { type: 'error', message: 'Could not copy the code.', icon: 'x' });
  }

  function showQr() {
    if (!room) return;
    openRoomQr(room, game?.name);
  }

  function inviteFriend() {
    if (!room) return;
    openFriendPicker({
      title: 'Invite a friend',
      subtitle: 'Pick a friend to invite into your arena.',
      onPick: (friend) => inviteFriendToRoom(friend)
    });
  }

  /* ---------------- chat ---------------- */
  function renderChat() {
    if (!chatLines.length) {
      chatLog.innerHTML = `<p class="muted small" style="margin:auto;text-align:center">Say hi to your rival 👋</p>`;
      return;
    }
    chatLog.innerHTML = chatLines
      .map((m) => {
        const self = m.from?.id === state.user?.id;
        return `<div class="chat-msg ${self ? 'self' : ''}">
          ${avatarHtml(m.from || { username: 'Player' }, { size: 26, ring: false })}
          <div class="bubble">
            <div class="who">${esc(self ? 'You' : m.from?.username || 'Player')}</div>
            ${esc(m.text)}
          </div>
        </div>`;
      })
      .join('');
    chatLog.scrollTop = chatLog.scrollHeight;
  }

  function pushChat(m) {
    if (!m) return;
    chatLines.push(m);
    if (chatLines.length > 80) chatLines = chatLines.slice(-80);
    renderChat();
    sound.play('message');
  }

  function sendChat(text) {
    const clean = String(text || '').trim().slice(0, 120);
    if (!clean) return;
    if (!socketSend('room:chat', { text: clean })) {
      toast({ type: 'error', message: 'Not connected — message not sent.', icon: 'wifiOff' });
      return;
    }
    chatInput.value = '';
  }

  /* ---------------- wiring ---------------- */
  q('[data-back]').addEventListener('click', () => navigate('/games'));
  q('[data-leave]').addEventListener('click', leaveRoom);
  q('[data-leave2]').addEventListener('click', leaveRoom);
  q('[data-copy-code]').addEventListener('click', copyCode);
  q('[data-lobby-copy]').addEventListener('click', copyCode);
  q('[data-qr]').addEventListener('click', showQr);
  q('[data-lobby-qr]').addEventListener('click', showQr);
  q('[data-invite-friend]').addEventListener('click', inviteFriend);
  q('[data-scan]').addEventListener('click', async () => {
    const { openScanner } = await import('../actions.js');
    openScanner();
  });
  readyBtn.addEventListener('click', toggleReady);
  chatForm.addEventListener('submit', (e) => {
    e.preventDefault();
    sendChat(chatInput.value);
  });
  q('.emote-bar').addEventListener('click', (e) => {
    const btn = e.target.closest('[data-emote]');
    if (!btn) return;
    sendEmote(btn.dataset.emote);
  });

  /* ---------------- realtime subscriptions ---------------- */
  unsubs.push(
    bus.on('room:update', (payload) => {
      if (disposed || !payload || payload.code !== code) return;
      room = payload;
      if (payload.status === 'waiting' || payload.status === 'over') {
        if (payload.status === 'waiting') destroyGame();
      }
      syncView();
      if (overlayShown) updateRematchUi();
    })
  );

  unsubs.push(
    bus.on('game:start', (payload) => {
      if (disposed || !payload || payload.code !== code) return;
      lastState = null;
      overlayEl.innerHTML = '';
      overlayShown = false;
      shell.classList.remove('result');
      if (room) {
        room.status = 'playing';
        room.round = payload.round || room.round;
        room.you = payload.you ?? room.you;
        room.players = payload.players || room.players;
      }
      lobby.hidden = true;
      shell.hidden = false;
      renderPlayers();
      renderHead();
      ensureGame(payload);
    })
  );

  unsubs.push(
    bus.on('game:update', (payload) => {
      if (disposed || !payload || payload.code !== code) return;
      lastState = payload.state;
      if (!instance) ensureGame(payload);
      try {
        instance?.handleState(payload.state);
      } catch (err) {
        console.warn('[room] handleState failed', err);
      }
    })
  );

  unsubs.push(
    bus.on('game:event', (payload) => {
      if (disposed || !payload || payload.code !== code) return;
      try {
        instance?.handleEvent(payload.event);
      } catch (err) {
        console.warn('[room] handleEvent failed', err);
      }
    })
  );

  unsubs.push(
    bus.on('game:over', (payload) => {
      if (disposed || !payload || payload.code !== code) return;
      if (room) {
        room.status = 'over';
        room.series = payload.series || room.series;
        room.players = payload.players || room.players;
        room.round = payload.round || room.round;
      }
      lobby.hidden = true;
      shell.hidden = false;
      renderPlayers();
      renderHead();
      overlayShown = false;
      showOverlay(payload);
    })
  );

  unsubs.push(
    bus.on('game:error', (payload) => {
      if (disposed || !payload) return;
      toast({ type: 'error', message: payload.message || 'That move was rejected.', icon: 'x', timeout: 2200 });
    })
  );

  unsubs.push(
    bus.on('room:chat', (payload) => {
      if (disposed || !payload || payload.code !== code) return;
      pushChat(payload);
    })
  );

  unsubs.push(
    bus.on('room:closed', (payload) => {
      if (disposed) return;
      destroyGame();
      toast({ type: 'info', title: 'Room closed', message: payload?.reason || 'The arena closed.', icon: 'x' });
      setTimeout(() => {
        if (!disposed && state.room?.code !== code) navigate('/games');
      }, 1800);
    })
  );

  unsubs.push(
    bus.on('room:rejoin', (payload) => {
      if (disposed || !payload || payload.code !== code) return;
      socketSend('room:state:request', {});
    })
  );

  unsubs.push(
    bus.on('connection', (payload) => {
      if (disposed || !payload?.connected) return;
      socketSend('room:state:request', {});
    })
  );

  /* ---------------- go ---------------- */
  renderPlayers();
  renderHead();
  renderChat();
  if (room) syncView();
  socketSend('room:state:request', {});

  return () => {
    disposed = true;
    for (const unsub of unsubs) {
      try {
        unsub();
      } catch {}
    }
    unsubs.length = 0;
    destroyGame();
    stage.innerHTML = '';
  };
}
