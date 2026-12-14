import { api } from './api.js';
import { state, bus, setUser, refreshFriends, isOnline, allAchievementDefs } from './state.js';
import { ACHIEVEMENT_MAP, GAME_MAP, GAMES, ONLINE_GAMES, EMOTES } from './data.js';
import { navigate } from './router.js';
import { toast, showModal, confirmModal, promptModal, emptyState, notifyError } from './ui.js';
import { icon, esc, avatarHtml, copyText, pick, levelFromXp, rankBadge, timeAgo } from './util.js';
import { openQrModal, openScannerModal, parseQrPayload, roomLink, userLink } from './qr.js';
import { sound } from './sound.js';



export async function messageFriend(friend) {
  if (!friend?.id) return;
  const text = await promptModal({ title: 'Message @' + (friend.username || 'friend'), label: 'Message', placeholder: 'Say hi...', submitLabel: 'Send', maxlength: 500 });
  if (!text) return;
  try {
    await api.sendMessage(friend.id, text);
    toast({ type: 'success', message: 'Message sent.', icon: 'chat' });
  } catch (err) { notifyError(err); }
}
export function waitForSocket(timeout = 6000) {
  return new Promise((resolve, reject) => {
    if (state.socket?.connected) return resolve();
    if (state.mode !== 'online') return reject(new Error('Online features need a server connection.'));
    const timer = setTimeout(() => {
      unsub();
      reject(new Error('Could not reach the battle server. Check your connection.'));
    }, timeout);
    const unsub = bus.on('connection', (payload) => {
      if (payload.connected) {
        clearTimeout(timer);
        unsub();
        resolve();
      }
    });
  });
}

export function requireOnline(action = 'That feature') {
  if (state.mode !== 'online') {
    toast({
      type: 'info',
      title: 'Offline mode',
      message: action + ' needs a PlayForge server. Connect one in Settings.',
      icon: 'wifiOff'
    });
    return false;
  }
  return true;
}

export async function quickMatch(gameId) {
  if (!requireOnline('Online matchmaking')) return;
  const game = GAME_MAP[gameId] || GAME_MAP[pick(ONLINE_GAMES)];
  if (!game?.online) {
    toast({ type: 'error', message: 'That game has no online battles yet.', icon: 'x' });
    return;
  }
  let found = false;
  let closed = false;
  let queued = false;
  let timer = null;
  const subs = [];
  const cleanup = () => {
    for (const unsub of subs) {
      try {
        unsub();
      } catch {}
    }
    subs.length = 0;
    if (timer) clearTimeout(timer);
    timer = null;
  };

  const modal = showModal({
    title: 'Finding a battle',
    subtitle: game.name + ' • Quick match',
    size: 'sm',
    content: `
      <div class="queue-card">
        <div class="queue-art" style="--accent:${game.accent}">
          <img src="${game.thumb}" alt="" />
          <span class="queue-scan"></span>
        </div>
        <div class="queue-status" data-queue-status>
          <span class="spinner"></span>
          <span>Searching the arena…</span>
        </div>
        <p class="muted" data-queue-hint>Pairing you with a player near your skill. This usually takes a few seconds.</p>
        <div class="queue-actions">
          <button class="btn ghost" data-cancel>Cancel</button>
          <a class="btn subtle" href="#/play/${game.id}">Private room</a>
        </div>
      </div>
    `,
    onClose: () => {
      closed = true;
      cleanup();
      if (!found && queued) {
        try {
          state.socket?.emit('queue:leave', {});
        } catch {}
      }
    },
    onMount: ({ body }) => {
      body.querySelector('[data-cancel]').addEventListener('click', () => modal.close('cancel'));
    }
  });

  const setStatus = (html, hint) => {
    if (closed) return;
    const target = modal?.overlay.querySelector('[data-queue-status]');
    if (target) target.innerHTML = html;
    if (hint !== undefined) {
      const hintEl = modal?.overlay.querySelector('[data-queue-hint]');
      if (hintEl) hintEl.textContent = hint;
    }
  };

  subs.push(
    bus.on('queue:updated', (payload) => {
      if (payload.gameId !== game.id || closed) return;
      setStatus(`<span class="spinner"></span><span>In queue — position ${payload.position}</span>`, 'Waiting for a rival to join. Invite a friend for a guaranteed match.');
    })
  );
  subs.push(
    bus.on('match:found', (payload) => {
      if (payload.code == null) return;
      found = true;
      cleanup();
      sound.play('notify');
      modal?.close('matched');
      toast({ type: 'success', title: 'Battle found!', message: 'Loading the arena…', icon: 'sword' });
      navigate('/room/' + payload.code);
    })
  );
  subs.push(
    bus.on('queue:timeout', (payload) => {
      if (payload.gameId !== game.id) return;
      cleanup();
      modal?.close('timeout');
      toast({
        type: 'info',
        title: 'No match found',
        message: 'Nobody was queued for ' + game.name + '. Try a private room or invite a friend.',
        icon: 'clock'
      });
    })
  );

  try {
    await waitForSocket();
    const res = await socketRequestSafe('queue:join', { gameId: game.id });
    queued = true;
    if (res.position) setStatus(`<span class="spinner"></span><span>In queue — position ${res.position}</span>`);
  } catch (err) {
    cleanup();
    modal?.close('error');
    notifyError(err);
    return;
  }

  timer = setTimeout(() => {
    if (found || closed) return;
    cleanup();
    try {
      state.socket?.emit('queue:leave', {});
    } catch {}
    modal?.close('timeout');
    toast({
      type: 'info',
      title: 'Still searching?',
      message: 'We stopped the search. Create a private room and share the QR code for a guaranteed battle.',
      icon: 'clock'
    });
  }, 45000);
}

function socketRequestSafe(event, payload) {
  // Imported lazily to avoid a hard dependency cycle at module init.
  return import('./state.js').then(({ socketRequest }) => socketRequest(event, payload));
}

export function createPrivateRoom(gameId) {
  if (!requireOnline('Private battles')) return;
  navigate('/room/new?game=' + encodeURIComponent(gameId));
}

export function joinRoomPrompt() {
  if (!requireOnline('Joining a room')) return;
  promptModal({
    title: 'Join a battle',
    subtitle: 'Enter the 6-character room code your friend shared.',
    label: 'Room code',
    placeholder: 'E.g. K7M2QX',
    submitLabel: 'Join room',
    maxlength: 8,
    required: true
  }).then((code) => {
    if (code) navigate('/room/' + code.toUpperCase());
  });
}

export function openRoomQr(room, gameName) {
  if (!room?.code) return;
  openQrModal({
    title: 'Invite to the arena',
    subtitle: gameName ? gameName + ' • Room ' + room.code : 'Room ' + room.code,
    link: roomLink(room.code),
    code: room.code,
    hint: 'Share this link or let a friend scan the code with the PlayForge scanner.'
  });
}

export function openProfileQr(user = state.user) {
  if (!user) return;
  const link = userLink(user.username);
  openQrModal({
    title: 'Your PlayForge card',
    subtitle: 'Let friends scan this to add you.',
    link,
    hint: user.username ? '@' + user.username + ' — scanning opens your profile.' : 'Scan to open this profile.'
  });
}

export function handleQrValue(raw) {
  const parsed = parseQrPayload(raw);
  if (!parsed) {
    toast({ type: 'error', title: 'Unrecognised code', message: 'That QR code is not a PlayForge invite.', icon: 'x' });
    return;
  }
  if (parsed.type === 'room') {
    navigate('/room/' + parsed.code);
    return;
  }
  if (parsed.type === 'user') {
    navigate('/u/' + encodeURIComponent(parsed.username));
    return;
  }
  if (parsed.type === 'card') {
    navigate('/wallet?card=' + encodeURIComponent(parsed.cardId) + '&owner=' + encodeURIComponent(parsed.ownerId));
    toast({ type:'success', title:'PlayForge Card scanned', message:'Card ' + parsed.cardId + ' found. Opening wallet.', icon:'check' });
    return;
  }
  if (parsed.type === 'server') {
    if (parsed.url === api.base) {
      toast({ type: 'info', message: 'You are already connected to that server.', icon: 'wifi' });
      return;
    }
    confirmModal({
      title: 'Connect to server?',
      message: 'Switch PlayForge to ' + parsed.url + '? You may need to sign in again.',
      confirmLabel: 'Connect',
      danger: false
    }).then((ok) => {
      if (!ok) return;
      api.setBase(parsed.url);
      toast({ type: 'success', message: 'Connecting… reloading PlayForge.', icon: 'wifi' });
      setTimeout(() => location.reload(), 600);
    });
  }
}

export function openScanner() {
  openScannerModal({ onResult: handleQrValue });
}

export function openAddFriend() {
  if (!requireOnline('Adding friends')) return;
  promptModal({
    title: 'Add a friend',
    subtitle: 'Find a player by their exact username, or scan their QR card.',
    label: 'Username',
    placeholder: 'E.g. NeonFox',
    submitLabel: 'Send request',
    maxlength: 20,
    required: true
  }).then(async (username) => {
    if (!username) return;
    try {
      await api.sendFriendRequest(username);
      toast({ type: 'success', title: 'Request sent', message: 'Friend request sent to @' + username + '.', icon: 'send' });
      refreshFriends();
    } catch (err) {
      notifyError(err);
    }
  });
}

export async function claimDaily() {
  try {
    const result = await api.claimDaily();
    if (result.user) setUser(result.user);
    state.daily = {
      available: false,
      claimedToday: true,
      streak: result.streak,
      lastClaimed: new Date().toISOString().slice(0, 10)
    };
    bus.emit('daily:updated');
    bus.emit('user:updated');
    sound.play('coin');
    const modal = showModal({
      title: 'Daily reward claimed',
      subtitle: result.streak + ' day streak 🔥',
      size: 'sm',
      content: `
        <div class="reward-burst">
          <div class="reward-coin">${icon('coin', 44)}</div>
          <div class="reward-amount">+${result.coins} <span>coins</span></div>
          <div class="reward-xp">+${result.xp} XP</div>
          <div class="streak-row">
            ${Array.from({ length: 7 }, (_, i) => `<span class="streak-dot ${i < Math.min(result.streak, 7) ? 'on' : ''}">${i + 1}</span>`).join('')}
          </div>
          <p class="muted">Come back tomorrow to keep your streak alive.</p>
          <button class="btn primary wide" data-close>Nice!</button>
        </div>
      `,
      onMount: ({ body }) => {
        body.querySelector('[data-close]').addEventListener('click', () => modal.close());
      }
    });
    if (result.reward?.levelUp) setTimeout(() => showLevelUp(result.reward.levelAfter), 500);
    showUnlockedAchievements(result.achievements);
    return result;
  } catch (err) {
    notifyError(err);
  }
}

export function showUnlockedAchievements(list) {
  if (!list?.length) return;
  const defs = list.map((a) => (a && a.name ? a : ACHIEVEMENT_MAP[a?.id || a])).filter(Boolean);
  if (!defs.length) return;
  sound.play('levelup');
  defs.slice(0, 3).forEach((a, i) => {
    setTimeout(() => {
      toast({
        type: 'achievement',
        title: 'Achievement unlocked',
        message: a.icon + ' ' + a.name + ' — ' + a.desc + (a.coins ? ' (+' + a.coins + ' coins)' : ''),
        icon: 'trophy',
        timeout: 7000
      });
    }, i * 450);
  });
}

export function showLevelUp(level) {
  const modal = showModal({
    title: 'Level up!',
    size: 'sm',
    content: `
      <div class="levelup">
        <div class="levelup-burst">${icon('crown', 48)}</div>
        <div class="levelup-num">${esc(level)}</div>
        <p>You reached level <strong>${esc(level)}</strong>. New bragging rights unlocked.</p>
        <button class="btn primary wide" data-close>Keep playing</button>
      </div>
    `,
    onMount: ({ body }) => body.querySelector('[data-close]').addEventListener('click', () => modal.close())
  });
  sound.play('levelup');
}

export function toggleSound() {
  sound.setEnabled(!sound.isEnabled());
  document.querySelectorAll('[data-sound-toggle]').forEach((btn) => {
    btn.innerHTML = icon(sound.isEnabled() ? 'volume' : 'volumeOff', 20);
    btn.title = sound.isEnabled() ? 'Mute sound' : 'Unmute sound';
    btn.classList.toggle('muted', !sound.isEnabled());
  });
  toast({
    type: 'info',
    message: sound.isEnabled() ? 'Sound effects on' : 'Sound effects muted',
    icon: sound.isEnabled() ? 'volume' : 'volumeOff',
    timeout: 1800
  });
}

export function openSearch() {
  let timer = null;
  const modal = showModal({
    title: 'Search PlayForge',
    size: 'md',
    content: `
      <div class="search-box">
        ${icon('search', 18)}
        <input class="search-input" placeholder="Search games or players…" autocomplete="off" />
        <kbd>esc</kbd>
      </div>
      <div class="search-results">
        <div class="search-section" data-games></div>
        <div class="search-section" data-users></div>
      </div>
    `,
    onMount: ({ body }) => {
      const input = body.querySelector('.search-input');
      const gamesEl = body.querySelector('[data-games]');
      const usersEl = body.querySelector('[data-users]');
      const renderGames = (q) => {
        const list = GAMES.filter((g) => !q || (g.name + ' ' + g.tags.join(' ') + ' ' + g.desc).toLowerCase().includes(q.toLowerCase())).slice(0, 8);
        gamesEl.innerHTML = `
          <h4>Games</h4>
          <div class="search-game-grid">
            ${list
              .map(
                (g) => `<button class="search-game" data-game="${g.id}" style="--accent:${g.accent}">
                  <img src="${g.thumb}" alt="" />
                  <span><strong>${esc(g.name)}</strong><small>${esc(g.category)}</small></span>
                  ${icon('play', 16)}
                </button>`
              )
              .join('') || '<p class="muted">No games match that.</p>'}
          </div>
        `;
        gamesEl.querySelectorAll('[data-game]').forEach((btn) => {
          btn.addEventListener('click', () => {
            modal.close('navigate');
            navigate('/play/' + btn.dataset.game);
          });
        });
      };
      const renderUsers = (q, results, stateText) => {
        usersEl.innerHTML = `
          <h4>Players ${state.mode === 'online' ? '' : '<span class="badge subtle">online only</span>'}</h4>
          ${
            stateText
              ? `<p class="muted small">${esc(stateText)}</p>`
              : results.length
              ? `<div class="search-users">${results
                  .map(
                    (u) => `<button class="search-user" data-user="${esc(u.username)}">
                      ${avatarHtml(u, { size: 38 })}
                      <span><strong>${esc(u.username)}</strong><small>Lv ${u.level} • ${esc(u.rank?.name || 'Bronze')}</small></span>
                      ${u.online ? '<span class="presence-dot online"></span>' : '<span class="presence-dot offline"></span>'}
                    </button>`
                  )
                  .join('')}</div>`
              : `<p class="muted small">Start typing a username to find players.</p>`
          }
        `;
        usersEl.querySelectorAll('[data-user]').forEach((btn) => {
          btn.addEventListener('click', () => {
            modal.close('navigate');
            navigate('/u/' + encodeURIComponent(btn.dataset.user));
          });
        });
      };

      const runUserSearch = async (q) => {
        if (state.mode !== 'online') {
          renderUsers(q, [], 'Connect to a PlayForge server to search players.');
          return;
        }
        if (q.length < 2) {
          renderUsers(q, [], 'Type at least 2 characters to search players.');
          return;
        }
        try {
          const res = await api.searchUsers(q);
          renderUsers(q, res.results || []);
        } catch (err) {
          renderUsers(q, [], err.message);
        }
      };

      renderGames('');
      renderUsers('', [], 'Type at least 2 characters to search players.');
      input.addEventListener('input', () => {
        const q = input.value.trim();
        renderGames(q);
        clearTimeout(timer);
        timer = setTimeout(() => runUserSearch(q), 260);
      });
      setTimeout(() => input.focus(), 80);
    },
    onClose: () => clearTimeout(timer)
  });
  return modal;
}

export function openNotifications() {
  const modal = showModal({
    title: 'Your arena',
    subtitle: 'Friend requests and battle invites.',
    size: 'md',
    content: '<div data-notifications></div>',
    onMount: ({ body }) => {
      const root = body.querySelector('[data-notifications]');
      const render = () => {
        const requests = state.incoming || [];
        const invites = state.invites || [];
        if (!requests.length && !invites.length) {
          root.innerHTML = emptyState({
            iconName: 'sparkles',
            title: 'All quiet in the arena',
            text: 'New friend requests and battle invites will appear here.',
            action: '<button class="btn subtle" data-add-friend>Find friends</button>'
          });
          root.querySelector('[data-add-friend]')?.addEventListener('click', () => {
            modal.close();
            navigate('/friends');
          });
          return;
        }
        root.innerHTML = `
          ${invites.length ? `<div class="notification-group"><h4>Battle invites</h4>${invites
            .slice(0, 6)
            .map((inv) => {
              const game = GAME_MAP[inv.gameId];
              return `<div class="notification-row">
                ${avatarHtml(inv.from, { size: 40 })}
                <div class="grow"><strong>${esc(inv.from?.username || 'A friend')}</strong><span>invited you to ${esc(game?.name || 'a battle')} • ${timeAgo(inv.at)}</span></div>
                <button class="btn tiny primary" data-invite="${esc(inv.code)}">Join</button>
              </div>`;
            })
            .join('')}</div>` : ''}
          ${requests.length ? `<div class="notification-group"><h4>Friend requests</h4>${requests
            .slice(0, 8)
            .map((r) => `<div class="notification-row">
              ${avatarHtml(r.user, { size: 40 })}
              <div class="grow"><strong>${esc(r.user?.username || 'Player')}</strong><span>wants to be friends • ${timeAgo(r.createdAt)}</span></div>
              <button class="btn tiny primary" data-accept="${esc(r.id)}">Accept</button>
              <button class="btn tiny ghost" data-decline="${esc(r.id)}">Decline</button>
            </div>`)
            .join('')}</div>` : ''}
        `;
        root.querySelectorAll('[data-invite]').forEach((btn) =>
          btn.addEventListener('click', () => {
            modal.close();
            navigate('/room/' + btn.dataset.invite);
          })
        );
        root.querySelectorAll('[data-accept]').forEach((btn) =>
          btn.addEventListener('click', async () => {
            try {
              await api.respondFriend(btn.dataset.accept, true);
              state.incoming = state.incoming.filter((r) => r.id !== btn.dataset.accept);
              toast({ type: 'success', message: 'Friend added!', icon: 'users' });
              refreshFriends();
              render();
            } catch (err) {
              notifyError(err);
            }
          })
        );
        root.querySelectorAll('[data-decline]').forEach((btn) =>
          btn.addEventListener('click', async () => {
            try {
              await api.respondFriend(btn.dataset.decline, false);
              state.incoming = state.incoming.filter((r) => r.id !== btn.dataset.decline);
              render();
            } catch (err) {
              notifyError(err);
            }
          })
        );
      };
      render();
    }
  });
  return modal;
}

export function openFriendPicker({ title = 'Challenge a friend', subtitle = 'Pick who you want to battle.', onPick }) {
  const modal = showModal({
    title,
    subtitle,
    size: 'sm',
    content: '<div data-picker></div>',
    onMount: ({ body }) => {
      const root = body.querySelector('[data-picker]');
      const friends = [...(state.friends || [])].sort((a, b) => Number(isOnline(b.id)) - Number(isOnline(a.id)));
      if (!friends.length) {
        root.innerHTML = emptyState({
          iconName: 'users',
          title: 'No friends yet',
          text: 'Add a friend first, then challenge them to any battle.',
          action: '<button class="btn primary" data-open-friends>Find friends</button>'
        });
        root.querySelector('[data-open-friends]').addEventListener('click', () => {
          modal.close();
          navigate('/friends');
        });
        return;
      }
      root.innerHTML = `<div class="friend-pick-list">${friends
        .map(
          (f) => `<button class="friend-pick" data-friend="${esc(f.id)}">
            ${avatarHtml(f, { size: 44, level: f.level })}
            <span class="grow"><strong>${esc(f.username)}</strong><small>${f.online ? 'Online now' : 'Last seen ' + timeAgo(f.lastSeen)}</small></span>
            <span class="presence-dot ${isOnline(f.id) ? 'online' : 'offline'}"></span>
            ${icon('sword', 18)}
          </button>`
        )
        .join('')}</div>`;
      root.querySelectorAll('[data-friend]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const friend = friends.find((f) => f.id === btn.dataset.friend);
          modal.close('picked');
          onPick?.(friend);
        });
      });
    }
  });
  return modal;
}

export function challengeFriend(friend) {
  if (!requireOnline('Challenges')) return;
  const games = GAMES.filter((g) => g.online);
  const modal = showModal({
    title: 'Challenge ' + (friend?.username || 'a friend'),
    subtitle: 'Pick a game. First to accept the invite jumps into the room.',
    size: 'md',
    content: `<div class="challenge-grid">${games
      .map(
        (g) => `<button class="challenge-game" data-game="${g.id}" style="--accent:${g.accent}">
          <img src="${g.thumb}" alt="" />
          <span><strong>${esc(g.name)}</strong><small>${esc(g.tagline)}</small></span>
          ${icon('play', 16)}
        </button>`
      )
      .join('')}</div>`,
    onMount: ({ body }) => {
      body.querySelectorAll('[data-game]').forEach((btn) => {
        btn.addEventListener('click', async () => {
          btn.disabled = true;
          try {
            await waitForSocket();
            const { socketRequest } = await import('./state.js');
            const res = await socketRequest('friend:challenge', { friendId: friend.id, gameId: btn.dataset.game });
            modal.close('challenge');
            sound.play('notify');
            toast({
              type: 'success',
              title: 'Challenge sent',
              message: friend.online
                ? 'Invite sent to @' + friend.username + '. Waiting in the room!'
                : '@' + friend.username + ' is offline right now. Share the room QR so they can join later.',
              icon: 'sword'
            });
            navigate('/room/' + res.code);
          } catch (err) {
            btn.disabled = false;
            notifyError(err);
          }
        });
      });
    }
  });
  return modal;
}

export async function inviteFriendToRoom(friend) {
  if (!state.room?.code) return;
  try {
    const { socketRequest } = await import('./state.js');
    const res = await socketRequest('room:invite', { friendId: friend.id, gameId: state.room.gameId });
    if (res.code && res.code !== state.room.code) {
      toast({ type: 'info', message: 'Your current room was replaced.', icon: 'refresh' });
    }
    if (res.online) {
      toast({ type: 'success', title: 'Invite sent', message: '@' + friend.username + ' can jump into your room.', icon: 'send' });
    } else {
      toast({ type: 'info', title: 'Friend is offline', message: 'They will not see it live. Share the room QR instead.', icon: 'qr' });
      if (state.room) openRoomQr(state.room, GAME_MAP[state.room.gameId]?.name);
    }
  } catch (err) {
    notifyError(err);
  }
}

export function openChallengeHub(friend) {
  openFriendPicker({
    title: 'Invite a friend',
    subtitle: 'Choose a friend to invite into your current room.',
    onPick: (picked) => inviteFriendToRoom(picked)
  });
}

export async function connectServerPrompt() {
  const url = await promptModal({
    title: 'Connect to a PlayForge server',
    subtitle: 'Enter the address shown on the device running PlayForge. On your local network it usually looks like http://192.168.1.20:3000',
    label: 'Server address',
    placeholder: 'http://192.168.1.20:3000',
    value: api.base || '',
    submitLabel: 'Connect',
    required: true
  });
  if (!url) return;
  api.setBase(url);
  toast({ type: 'info', message: 'Checking the server…', icon: 'wifi', timeout: 2000 });
  const health = await api.checkHealth();
  if (!health.ok) {
    toast({
      type: 'error',
      title: 'No response',
      message: health.reason || 'Could not reach that server. Check the address, Wi-Fi and firewall.',
      icon: 'wifiOff',
      timeout: 6500
    });
    return;
  }
  toast({ type: 'success', title: 'Connected!', message: 'Reloading PlayForge…', icon: 'wifi' });
  setTimeout(() => location.reload(), 700);
}

export function openServerQr() {
  if (!api.base) {
    toast({ type: 'info', message: 'No server connected yet.', icon: 'wifiOff' });
    return;
  }
  openQrModal({
    title: 'Server pairing',
    subtitle: 'Open this address on another device',
    link: api.base,
    hint: 'On Android, open the PlayForge app → Connect to server, then enter this address. Or scan from any camera to open the web version.'
  });
}

export async function signOut() {
  const ok = await confirmModal({
    title: 'Sign out?',
    message: state.mode === 'offline' ? 'You will return to the local profile picker. Your offline progress stays on this device.' : 'You can sign back in at any time. Your progress is saved on the server.',
    confirmLabel: 'Sign out',
    danger: true
  });
  if (!ok) return;
  const { disconnectRealtime } = await import('./state.js');
  disconnectRealtime();
  await api.logout();
  state.user = null;
  state.friends = [];
  state.incoming = [];
  state.outgoing = [];
  state.daily = null;
  state.room = null;
  bus.emit('signed:out');
  navigate('/auth');
}

export function sendEmote(emote) {
  if (!state.room?.code) return;
  import('./state.js').then(({ socketSend }) => {
    socketSend('room:chat', { text: emote });
  });
  sound.play('message');
}

export function formatRank(rank) {
  return rankBadge(rank);
}
