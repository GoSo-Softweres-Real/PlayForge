import { api } from './api.js';
import { ACHIEVEMENTS, GAMES } from './data.js';

export const state = {
  mode: 'online',
  user: null,
  meta: null,
  config: null,
  friends: [],
  incoming: [],
  outgoing: [],
  presence: new Set(),
  daily: null,
  socket: null,
  connected: false,
  room: null,
  gameStart: null,
  gameState: null,
  lastResult: null,
  invites: [],
  queue: null,
  serverLabel: '',
  booted: false
};

const handlers = new Map();

export const bus = {
  on(event, fn) {
    if (!handlers.has(event)) handlers.set(event, new Set());
    handlers.get(event).add(fn);
    return () => handlers.get(event)?.delete(fn);
  },
  emit(event, payload) {
    const set = handlers.get(event);
    if (!set) return;
    for (const fn of [...set]) {
      try {
        fn(payload);
      } catch (err) {
        console.error('[bus] handler failed for', event, err);
      }
    }
  }
};

export function setUser(user) {
  state.user = user;
}

export function mergeUser(patch) {
  if (!state.user || !patch) return;
  Object.assign(state.user, patch);
}

export function presenceAdd(id) {
  state.presence.add(id);
}

export function presenceRemove(id) {
  state.presence.delete(id);
}

export function isOnline(id) {
  return state.presence.has(id);
}

export function friendById(id) {
  return state.friends.find((f) => f.id === id) || null;
}

export function gameById(id) {
  return GAMES.find((g) => g.id === id) || null;
}

export async function loadCoreData() {
  const [friendsRes, dailyRes] = await Promise.allSettled([api.friends(), api.dailyStatus()]);
  if (friendsRes.status === 'fulfilled') {
    state.friends = friendsRes.value.friends || [];
    state.incoming = friendsRes.value.incoming || [];
    state.outgoing = friendsRes.value.outgoing || [];
    state.presence = new Set(state.friends.filter((f) => f.online).map((f) => f.id));
  }
  if (dailyRes.status === 'fulfilled') state.daily = dailyRes.value;
  bus.emit('friends:updated');
  bus.emit('daily:updated');
}

export async function refreshFriends() {
  if (state.mode !== 'online') return;
  try {
    const data = await api.friends();
    state.friends = data.friends || [];
    state.incoming = data.incoming || [];
    state.outgoing = data.outgoing || [];
    for (const f of state.friends) {
      if (f.online) state.presence.add(f.id);
      else state.presence.delete(f.id);
    }
    bus.emit('friends:updated');
  } catch (err) {
    console.warn('[friends] refresh failed', err.message);
  }
}

export async function refreshDaily() {
  try {
    state.daily = await api.dailyStatus();
    bus.emit('daily:updated');
  } catch {}
}

export async function refreshUser() {
  try {
    const data = await api.me();
    setUser(data.user);
    bus.emit('user:updated');
    return data.user;
  } catch (err) {
    if (err.status === 401) {
      api.clearToken();
      state.user = null;
      bus.emit('auth:expired');
    }
    throw err;
  }
}

export function connectRealtime() {
  if (state.mode !== 'online' || !api.base || !api.token) return null;
  if (!window.io) {
    console.warn('[socket] socket.io client is missing');
    return null;
  }
  if (state.socket) {
    try {
      state.socket.removeAllListeners();
      state.socket.disconnect();
    } catch {}
    state.socket = null;
  }

  const socket = window.io(api.base, {
    auth: { token: api.token },
    transports: ['websocket', 'polling'],
    reconnection: true,
    reconnectionAttempts: 12,
    reconnectionDelay: 800,
    reconnectionDelayMax: 5000,
    timeout: 10000
  });
  state.socket = socket;

  socket.on('connect', () => {
    const wasDisconnected = state.socketId !== null && !state.connected;
    state.connected = true;
    state.socketId = socket.id;
    bus.emit('connection', { connected: true });
    if (wasDisconnected) {
      bus.emit('notify', { type: 'success', title: 'Reconnected', message: 'Back online. Syncing your arena…', icon: 'wifi' });
      socket.emit('room:state:request', {}, () => {});
    }
  });

  socket.on('disconnect', (reason) => {
    state.connected = false;
    bus.emit('connection', { connected: false, reason });
  });

  socket.on('connect_error', (err) => {
    state.connected = false;
    bus.emit('connection', { connected: false, error: err.message });
  });

  socket.on('auth:error', () => {
    bus.emit('auth:expired');
  });

  socket.on('ready', () => {
    bus.emit('realtime:ready');
  });

  socket.on('presence:snapshot', (payload) => {
    state.presence = new Set(payload.online || []);
    bus.emit('presence:updated');
    bus.emit('friends:updated', { presenceOnly: true });
  });

  socket.on('presence:update', (payload) => {
    if (payload.online) state.presence.add(payload.userId);
    else state.presence.delete(payload.userId);
    bus.emit('presence:updated', payload);
  });

  socket.on('friend:request', (payload) => {
    state.incoming.unshift(payload.request);
    bus.emit('friends:updated');
    bus.emit('notify', {
      type: 'social',
      title: 'New friend request',
      message: payload.request?.user?.username ? payload.request.user.username + ' wants to be friends.' : 'Someone wants to be friends.',
      icon: 'users',
      action: { label: 'View requests', href: '#/friends' }
    });
    refreshFriends();
  });

  socket.on('friend:accepted', (payload) => {
    bus.emit('notify', {
      type: 'success',
      title: 'Friend added',
      message: (payload.friend?.username || 'A player') + ' accepted your friend request.',
      icon: 'users'
    });
    refreshFriends();
  });

  socket.on('friends:changed', () => refreshFriends());

  socket.on('invite:received', (payload) => {
    state.invites.unshift(payload);
    const game = GAMES.find((g) => g.id === payload.gameId);
    bus.emit('invite:received', payload);
    bus.emit('notify', {
      type: 'battle',
      title: 'Battle invite!',
      message: (payload.from?.username || 'A friend') + ' invited you to ' + (game?.name || 'a battle') + '.',
      icon: 'sword',
      action: { label: 'Join room', href: '#/room/' + payload.code },
      timeout: 12000
    });
  });

  socket.on('match:found', (payload) => {
    state.queue = null;
    bus.emit('match:found', payload);
  });

  socket.on('queue:update', (payload) => {
    state.queue = payload;
    bus.emit('queue:updated', payload);
  });

  socket.on('queue:timeout', (payload) => {
    state.queue = null;
    bus.emit('queue:timeout', payload);
    bus.emit('notify', {
      type: 'info',
      title: 'No match found',
      message: 'Nobody jumped in yet. Invite a friend or try again in a moment.',
      icon: 'clock'
    });
  });

  socket.on('room:update', (payload) => {
    state.room = payload;
    bus.emit('room:update', payload);
  });

  socket.on('room:rejoin', (payload) => {
    bus.emit('room:rejoin', payload);
  });

  socket.on('game:start', (payload) => {
    state.gameStart = payload;
    state.gameState = null;
    bus.emit('game:start', payload);
  });

  socket.on('game:update', (payload) => {
    state.gameState = payload.state;
    bus.emit('game:update', payload);
  });

  socket.on('game:event', (payload) => {
    bus.emit('game:event', payload);
  });

  socket.on('game:over', (payload) => {
    state.lastResult = payload;
    if (payload.user) setUser(payload.user);
    bus.emit('game:over', payload);
    bus.emit('user:updated');
  });

  socket.on('game:error', (payload) => {
    bus.emit('game:error', payload);
  });

  socket.on('room:chat', (payload) => {
    bus.emit('room:chat', payload);
  });

  socket.on('room:closed', (payload) => {
    state.room = null;
    state.gameStart = null;
    state.gameState = null;
    bus.emit('room:closed', payload);
    bus.emit('notify', {
      type: 'info',
      title: 'Room closed',
      message: payload?.reason || 'The arena closed.',
      icon: 'x'
    });
  });

  socket.on('achievement:unlocked', (payload) => {
    bus.emit('achievement:unlocked', payload);
  });

  socket.on('message:new', (payload) => {
    bus.emit('message:new', payload);
    bus.emit('notify', { type: 'info', title: 'New message', message: (payload?.message?.fromUser?.username ? payload.message.fromUser.username + ': ' : '') + (payload?.message?.text || 'You have a new message.'), icon: 'chat' });
  });

  socket.on('toast', (payload) => {
    bus.emit('notify', { type: payload.type || 'info', title: 'PlayForge', message: payload.message, icon: 'sparkles' });
  });

  socket.on('app:error', (payload) => {
    bus.emit('notify', { type: 'error', title: 'Oops', message: payload.message || 'Something went wrong.', icon: 'x' });
  });

  return socket;
}

export function disconnectRealtime() {
  if (state.socket) {
    try {
      state.socket.removeAllListeners();
      state.socket.disconnect();
    } catch {}
  }
  state.socket = null;
  state.connected = false;
  state.presence = new Set();
  state.room = null;
  state.gameStart = null;
  state.gameState = null;
  state.queue = null;
}

export function socketRequest(event, payload, timeout = 8000) {
  return new Promise((resolve, reject) => {
    const socket = state.socket;
    if (!socket || !socket.connected) return reject(new Error('Not connected to the battle server.'));
    socket.timeout(timeout).emit(event, payload, (err, response) => {
      if (err) return reject(new Error('The server did not respond. Check your connection.'));
      if (!response) return reject(new Error('No response from the server.'));
      if (!response.ok) return reject(new Error(response.error || 'Action failed.'));
      resolve(response);
    });
  });
}

export function socketSend(event, payload) {
  const socket = state.socket;
  if (!socket || !socket.connected) return false;
  socket.emit(event, payload);
  return true;
}

export function allAchievementDefs() {
  return state.meta?.achievements?.length ? state.meta.achievements : ACHIEVEMENTS;
}
