'use strict';

const { publicUser } = require('./store');
const ttt = require('./games/ttt');
const c4 = require('./games/c4');
const pong = require('./games/pong');
const reaction = require('./games/reaction');
const rps = require('./games/rps');

const CONTROLLERS = { ttt, c4, pong, reaction, rps };
const ONLINE_GAMES = Object.keys(CONTROLLERS);
const CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

function makeCode() {
  let code = '';
  for (let i = 0; i < 6; i++) code += CODE_ALPHABET[Math.floor(Math.random() * CODE_ALPHABET.length)];
  return code;
}

function createRealtime({ io, store }) {
  const online = new Map(); // userId -> Set<socketId>
  const rooms = new Map(); // code -> room
  const userRoom = new Map(); // userId -> code
  const queues = new Map(); // gameId -> [{userId, at}]
  const queueByUser = new Map(); // userId -> gameId
  const socketWindows = new Map(); // socketId -> {chat:[], invites:[]}

  function isOnline(userId) {
    return !!(online.get(userId) && online.get(userId).size);
  }

  function setOnline(userId, socketId, add) {
    let set = online.get(userId);
    if (!set) {
      set = new Set();
      online.set(userId, set);
    }
    if (add) set.add(socketId);
    else set.delete(socketId);
    if (!set.size) online.delete(userId);
  }

  function onlineCount() {
    return online.size;
  }

  function notifyUser(userId, event, payload) {
    if (!userId) return;
    io.to('user:' + userId).emit(event, payload);
  }

  function friendPresence(userId, onlineState) {
    const user = store.getUser(userId);
    if (!user) return;
    for (const friendId of user.friends) {
      if (isOnline(friendId)) notifyUser(friendId, 'presence:update', { userId, online: onlineState });
    }
  }

  function playerView(player) {
    const user = store.getUser(player.userId);
    if (!user) {
      return {
        id: player.userId,
        username: player.username || 'Player',
        avatar: player.avatar || '👾',
        color: player.color || '#8b5cf6',
        level: 1,
        rank: { name: 'Bronze', color: '#cd7f32', icon: '🥉' },
        online: false,
        ready: !!player.ready,
        connected: player.connected !== false,
        isHost: false
      };
    }
    const pub = publicUser(user, { online: isOnline(user.id) });
    return {
      id: pub.id,
      username: pub.username,
      avatar: pub.avatar,
      color: pub.color,
      level: pub.level,
      rank: pub.rank,
      xp: pub.xp,
      online: isOnline(user.id),
      ready: !!player.ready,
      connected: player.connected !== false,
      isHost: false
    };
  }

  function roomPayload(room, index) {
    return {
      code: room.code,
      gameId: room.gameId,
      status: room.status,
      hostId: room.hostId,
      you: index,
      round: room.round,
      series: [...room.series],
      rematchVotes: [...room.rematchVotes],
      createdAt: room.createdAt,
      players: room.players.map((p) => {
        const view = playerView(p);
        view.isHost = p.userId === room.hostId;
        return view;
      })
    };
  }

  function updateRoom(room) {
    room.players.forEach((p, i) => {
      notifyUser(p.userId, 'room:update', roomPayload(room, i));
    });
  }

  function sendGameState(room) {
    if (!room.controller || !room.state) return;
    room.players.forEach((p, i) => {
      notifyUser(p.userId, 'game:update', {
        code: room.code,
        gameId: room.gameId,
        state: room.controller.publicState(room.state, i)
      });
    });
  }

  function sendGameEvent(room, event) {
    room.players.forEach((p) => {
      notifyUser(p.userId, 'game:event', { code: room.code, gameId: room.gameId, event });
    });
  }

  function deleteRoom(room, reason, notifyRemaining = true) {
    if (!rooms.has(room.code)) return;
    rooms.delete(room.code);
    for (const p of room.players) {
      if (userRoom.get(p.userId) === room.code) userRoom.delete(p.userId);
      if (room.disconnectTimers?.[p.userId]) {
        clearTimeout(room.disconnectTimers[p.userId]);
        delete room.disconnectTimers[p.userId];
      }
    }
    if (notifyRemaining && reason) {
      for (const p of room.players) notifyUser(p.userId, 'room:closed', { code: room.code, reason });
    }
  }

  function makeRoom(gameId, users, options = {}) {
    let code = makeCode();
    while (rooms.has(code)) code = makeCode();
    const room = {
      code,
      gameId,
      hostId: users[0].id,
      players: users.map((u) => ({
        userId: u.id,
        username: u.username,
        avatar: u.avatar,
        color: u.color,
        ready: !!options.autoStart,
        connected: true
      })),
      status: 'waiting',
      controller: null,
      state: null,
      round: 1,
      series: [0, 0],
      rematchVotes: [],
      createdAt: Date.now(),
      updatedAt: Date.now(),
      lastTick: 0,
      tickAcc: 0,
      disconnectTimers: {}
    };
    rooms.set(code, room);
    for (const u of users) {
      userRoom.set(u.id, code);
      removeFromQueue(u.id);
    }
    return room;
  }

  function startRound(room) {
    const controller = CONTROLLERS[room.gameId];
    if (!controller) return;
    room.controller = controller;
    room.state = controller.create(room.players);
    room.status = 'playing';
    room.rematchVotes = [];
    room.disconnectTimers = {};
    room.lastTick = Date.now();
    room.tickAcc = 0;
    room.updatedAt = Date.now();
    room.players.forEach((p, i) => {
      notifyUser(p.userId, 'game:start', {
        code: room.code,
        gameId: room.gameId,
        you: i,
        round: room.round,
        series: [...room.series],
        players: roomPayload(room, i).players
      });
    });
    sendGameState(room);
    updateRoom(room);
  }

  function onlineRewards(outcome) {
    if (outcome === 'win') return { xp: 40, coins: 20, points: 15 };
    if (outcome === 'draw') return { xp: 20, coins: 10, points: 8 };
    return { xp: 15, coins: 5, points: 4 };
  }

  function finishRoom(room, over) {
    if (room.status !== 'playing' || !room.players.length) return;
    room.status = 'over';
    room.updatedAt = Date.now();
    const winnerIndex = over.draw ? null : over.winnerIndex;
    const winnerId = winnerIndex != null ? room.players[winnerIndex]?.userId || null : null;
    if (winnerIndex != null && room.series[winnerIndex] != null) room.series[winnerIndex] += 1;

    const matchId = 'm_' + Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
    const results = [];

    room.players.forEach((p, i) => {
      const user = store.getUser(p.userId);
      if (!user) return;
      const outcome = over.draw ? 'draw' : i === winnerIndex ? 'win' : 'loss';
      const score = Array.isArray(over.scores) ? Number(over.scores[i]) || 0 : 0;
      store.recordResult(p.userId, room.gameId, outcome, score);
      const base = onlineRewards(outcome);
      const reward = store.award(p.userId, base.xp, base.coins, base.points || 0);
      const achievements = store.checkAchievements(p.userId, {
        achievement: room.gameId === 'reaction' && over.lastTime && over.lastTime < 250 ? 'reaction_250' : undefined
      });
      if (achievements.length) {
        notifyUser(p.userId, 'achievement:unlocked', { achievements });
      }
      const fresh = publicUser(store.getUser(p.userId), { online: isOnline(p.userId), self: true });
      const payload = {
        code: room.code,
        gameId: room.gameId,
        you: i,
        winnerIndex,
        winnerId,
        draw: !!over.draw,
        forfeit: !!over.forfeit,
        scores: over.scores || [],
        series: [...room.series],
        round: room.round,
        players: roomPayload(room, i).players,
        reward,
        user: fresh,
        achievements
      };
      notifyUser(p.userId, 'game:over', payload);
      results.push({ userId: p.userId, outcome, score });
    });

    // Ranked ELO (1v1 online games)
    let elo = null;
    if (room.players.length === 2) {
      const [p0, p1] = room.players;
      if (over.draw) elo = store.applyElo(p0.userId, p1.userId, true);
      else if (winnerIndex === 0) elo = store.applyElo(p0.userId, p1.userId, false);
      else if (winnerIndex === 1) elo = store.applyElo(p1.userId, p0.userId, false);
    }

    store.addMatch({
      id: matchId,
      gameId: room.gameId,
      mode: 'online',
      players: room.players.map((p) => p.userId),
      winnerId,
      draw: !!over.draw,
      scores: over.scores || [],
      series: [...room.series],
      round: room.round,
      forfeit: !!over.forfeit,
      endedAt: Date.now(),
      elo
    });

    room.rematchVotes = [];
    updateRoom(room);
  }

  function removePlayer(room, userId) {
    const index = room.players.findIndex((p) => p.userId === userId);
    if (index === -1) return;
    room.players.splice(index, 1);
    if (userRoom.get(userId) === room.code) userRoom.delete(userId);
    if (room.disconnectTimers?.[userId]) {
      clearTimeout(room.disconnectTimers[userId]);
      delete room.disconnectTimers[userId];
    }
    if (!room.players.length) {
      deleteRoom(room, null, false);
      return;
    }
    if (room.status !== 'waiting') {
      deleteRoom(room, 'The other player left the arena.', true);
      return;
    }
    if (!room.players.some((p) => p.userId === room.hostId)) {
      room.hostId = room.players[0].userId;
    }
    for (const p of room.players) p.ready = false;
    room.updatedAt = Date.now();
    updateRoom(room);
  }

  function leaveRoom(userId, options = {}) {
    const code = userRoom.get(userId);
    if (!code) return { ok: true };
    const room = rooms.get(code);
    if (!room) {
      userRoom.delete(userId);
      return { ok: true };
    }
    const index = room.players.findIndex((p) => p.userId === userId);
    if (index === -1) {
      userRoom.delete(userId);
      return { ok: true };
    }
    if (room.status === 'playing' && options.forfeit !== false) {
      const opponent = 1 - index;
      if (room.players[opponent]) {
        const scores = [0, 0];
        if (room.state?.scores) scores.splice(0, 2, ...room.state.scores);
        finishRoom(room, { draw: false, winnerIndex: opponent, scores, forfeit: true });
      }
    }
    removePlayer(room, userId);
    return { ok: true };
  }

  function roomByUser(userId) {
    const code = userRoom.get(userId);
    return code ? rooms.get(code) || null : null;
  }

  function playerIndex(room, userId) {
    return room.players.findIndex((p) => p.userId === userId);
  }

  // ---------- matchmaking ----------
  function removeFromQueue(userId) {
    const gameId = queueByUser.get(userId);
    if (!gameId) return;
    queueByUser.delete(userId);
    const q = queues.get(gameId);
    if (q) {
      const idx = q.findIndex((e) => e.userId === userId);
      if (idx >= 0) q.splice(idx, 1);
    }
  }

  function tryMatch(gameId) {
    const q = queues.get(gameId) || [];
    while (q.length >= 2) {
      const first = q.shift();
      if (!first || !store.getUser(first.userId) || !isOnline(first.userId)) continue;
      let secondIdx = q.findIndex((e) => e.userId !== first.userId && isOnline(e.userId));
      if (secondIdx === -1) {
        q.unshift(first);
        break;
      }
      const second = q.splice(secondIdx, 1)[0];
      queueByUser.delete(first.userId);
      queueByUser.delete(second.userId);
      const u1 = store.getUser(first.userId);
      const u2 = store.getUser(second.userId);
      if (!u1 || !u2) continue;
      const room = makeRoom(gameId, [u1, u2], { autoStart: true });
      for (const p of room.players) {
        notifyUser(p.userId, 'match:found', { code: room.code, gameId, players: roomPayload(room, playerIndex(room, p.userId)).players });
      }
      startRound(room);
    }
    queues.set(gameId, q);
  }

  // ---------- socket wiring ----------
  function needUser(socket, ack) {
    if (!socket.data.userId) {
      const error = 'Sign in to play online.';
      if (typeof ack === 'function') ack({ ok: false, error });
      else socket.emit('app:error', { message: error });
      return null;
    }
    return store.getUser(socket.data.userId);
  }

  function reply(ack, payload) {
    if (typeof ack === 'function') ack(payload);
  }

  function socketRate(socket, bucket, max, windowMs) {
    const key = socket.id;
    let entry = socketWindows.get(key);
    if (!entry) {
      entry = { chat: [], invites: [] };
      socketWindows.set(key, entry);
    }
    const now = Date.now();
    const list = entry[bucket] || (entry[bucket] = []);
    while (list.length && now - list[0] > windowMs) list.shift();
    if (list.length >= max) return false;
    list.push(now);
    return true;
  }

  io.on('connection', (socket) => {
    const token = socket.handshake.auth?.token || socket.handshake.query?.token;
    const user = store.getSessionUser(token);
    socket.data.userId = user ? user.id : null;

    if (user) {
      socket.join('user:' + user.id);
      setOnline(user.id, socket.id, true);
      store.touchUser(user.id);
      const friends = store.getFriends(user.id);
      socket.emit('presence:snapshot', {
        online: friends.filter((f) => isOnline(f.id)).map((f) => f.id),
        self: user.id
      });
      friendPresence(user.id, true);

      const code = userRoom.get(user.id);
      const room = code ? rooms.get(code) : null;
      if (room) {
        const player = room.players.find((p) => p.userId === user.id);
        if (player) {
          player.connected = true;
          if (room.disconnectTimers[user.id]) {
            clearTimeout(room.disconnectTimers[user.id]);
            delete room.disconnectTimers[user.id];
          }
          socket.emit('room:rejoin', { code: room.code, gameId: room.gameId, status: room.status });
          updateRoom(room);
          if (room.status === 'playing') sendGameState(room);
        } else {
          userRoom.delete(user.id);
        }
      }
      socket.emit('ready', { userId: user.id });
    } else {
      socket.emit('auth:error', { message: 'Session expired. Sign in again.' });
    }

    socket.on('room:create', (payload = {}, ack) => {
      const me = needUser(socket, ack);
      if (!me) return;
      const gameId = String(payload.gameId || '');
      if (!ONLINE_GAMES.includes(gameId)) return reply(ack, { ok: false, error: 'That game has no online mode.' });
      const existing = roomByUser(me.id);
      if (existing) {
        if (existing.status === 'playing') return reply(ack, { ok: false, error: 'Finish your current battle first.' });
        leaveRoom(me.id, { forfeit: false });
      }
      removeFromQueue(me.id);
      const room = makeRoom(gameId, [me]);
      updateRoom(room);
      reply(ack, { ok: true, code: room.code });
    });

    socket.on('room:join', (payload = {}, ack) => {
      const me = needUser(socket, ack);
      if (!me) return;
      const code = String(payload.code || '').trim().toUpperCase();
      if (!/^[A-Z2-9]{4,8}$/.test(code)) return reply(ack, { ok: false, error: 'Enter a valid room code.' });
      const room = rooms.get(code);
      if (!room) return reply(ack, { ok: false, error: 'Room not found. Check the code.' });
      if (room.players.length >= 2) {
        if (room.players.some((p) => p.userId === me.id)) {
          reply(ack, { ok: true, code: room.code });
          updateRoom(room);
          return;
        }
        return reply(ack, { ok: false, error: 'That room is already full.' });
      }
      if (room.status !== 'waiting') return reply(ack, { ok: false, error: 'That battle has already started.' });
      if (roomByUser(me.id)) return reply(ack, { ok: false, error: 'Leave your current room first.' });
      room.players.push({
        userId: me.id,
        username: me.username,
        avatar: me.avatar,
        color: me.color,
        ready: false,
        connected: true
      });
      userRoom.set(me.id, room.code);
      removeFromQueue(me.id);
      room.updatedAt = Date.now();
      updateRoom(room);
      reply(ack, { ok: true, code: room.code });
      notifyUser(room.hostId, 'room:guest-joined', { code: room.code, user: publicUser(me) });
    });

    socket.on('room:leave', (payload, ack) => {
      const me = needUser(socket, ack);
      if (!me) return;
      leaveRoom(me.id, { forfeit: true });
      reply(ack, { ok: true });
    });

    socket.on('room:ready', (payload = {}, ack) => {
      const me = needUser(socket, ack);
      if (!me) return;
      const room = roomByUser(me.id);
      if (!room) return reply(ack, { ok: false, error: 'You are not in a room.' });
      if (room.status !== 'waiting') return reply(ack, { ok: false, error: 'The battle already started.' });
      const index = playerIndex(room, me.id);
      if (index === -1) return reply(ack, { ok: false, error: 'You are not in this room.' });
      room.players[index].ready = !!payload.ready;
      room.updatedAt = Date.now();
      if (room.players.length === 2 && room.players.every((p) => p.ready && p.connected !== false)) {
        startRound(room);
        reply(ack, { ok: true, started: true });
      } else {
        updateRoom(room);
        reply(ack, { ok: true, started: false });
      }
    });

    socket.on('game:action', (payload = {}, ack) => {
      const me = needUser(socket, ack);
      if (!me) return;
      const room = roomByUser(me.id);
      if (!room || room.status !== 'playing' || !room.controller) {
        return reply(ack, { ok: false, error: 'No active battle.' });
      }
      const index = playerIndex(room, me.id);
      const result = room.controller.action(room.state, index, payload.action || payload);
      if (!result.ok) {
        reply(ack, { ok: false, error: result.error });
        socket.emit('game:error', { message: result.error });
        return;
      }
      reply(ack, { ok: true });
      if (room.state.over && !result.over && room.controller.publicState(room.state, 0).over) {
        // safety: some controllers mark state over without returning payload
        const st = room.controller.publicState(room.state, 0);
        result.over = {
          draw: !!st.draw,
          winnerIndex: st.winner,
          scores: st.scores || [0, 0]
        };
      }
      if (result.events) for (const ev of result.events) sendGameEvent(room, ev);
      sendGameState(room);
      if (result.over) finishRoom(room, result.over);
    });

    socket.on('room:rematch', (payload, ack) => {
      const me = needUser(socket, ack);
      if (!me) return;
      const room = roomByUser(me.id);
      if (!room) return reply(ack, { ok: false, error: 'Room closed.' });
      if (room.status !== 'over') return reply(ack, { ok: false, error: 'The battle is still running.' });
      if (!room.rematchVotes.includes(me.id)) room.rematchVotes.push(me.id);
      if (room.rematchVotes.length >= 2 && room.players.length === 2) {
        room.round += 1;
        startRound(room);
        reply(ack, { ok: true, started: true });
      } else {
        updateRoom(room);
        reply(ack, { ok: true, started: false });
      }
    });

    socket.on('room:chat', (payload = {}, ack) => {
      const me = needUser(socket, ack);
      if (!me) return;
      const room = roomByUser(me.id);
      if (!room) return reply(ack, { ok: false, error: 'You are not in a room.' });
      if (!socketRate(socket, 'chat', 10, 10000)) return reply(ack, { ok: false, error: 'Slow down a moment.' });
      const text = String(payload.text || '')
        .replace(/[\u0000-\u001f\u007f]/g, '')
        .trim()
        .slice(0, 120);
      if (!text) return reply(ack, { ok: false, error: 'Message is empty.' });
      room.players.forEach((p) => {
        notifyUser(p.userId, 'room:chat', {
          code: room.code,
          text,
          at: Date.now(),
          from: { id: me.id, username: me.username, avatar: me.avatar, color: me.color }
        });
      });
      reply(ack, { ok: true });
    });

    socket.on('room:invite', (payload = {}, ack) => {
      const me = needUser(socket, ack);
      if (!me) return;
      const friendId = String(payload.friendId || '');
      if (!store.areFriends(me.id, friendId)) return reply(ack, { ok: false, error: 'You can only invite friends.' });
      let room = roomByUser(me.id);
      if (!room) {
        const gameId = String(payload.gameId || '');
        if (!ONLINE_GAMES.includes(gameId)) return reply(ack, { ok: false, error: 'Choose an online game first.' });
        room = makeRoom(gameId, [me]);
        updateRoom(room);
      }
      if (room.status === 'playing') return reply(ack, { ok: false, error: 'That battle is already underway.' });
      notifyUser(friendId, 'invite:received', {
        code: room.code,
        gameId: room.gameId,
        from: publicUser(me),
        at: Date.now()
      });
      reply(ack, { ok: true, code: room.code, online: isOnline(friendId) });
    });

    socket.on('friend:challenge', (payload = {}, ack) => {
      const me = needUser(socket, ack);
      if (!me) return;
      const friendId = String(payload.friendId || '');
      const gameId = String(payload.gameId || '');
      if (!store.areFriends(me.id, friendId)) return reply(ack, { ok: false, error: 'Add them as a friend first.' });
      if (!ONLINE_GAMES.includes(gameId)) return reply(ack, { ok: false, error: 'That game has no battle mode.' });
      let room = roomByUser(me.id);
      if (room && room.status === 'playing') return reply(ack, { ok: false, error: 'Finish your current battle first.' });
      if (room) leaveRoom(me.id, { forfeit: false });
      room = makeRoom(gameId, [me]);
      updateRoom(room);
      notifyUser(friendId, 'invite:received', {
        code: room.code,
        gameId: room.gameId,
        from: publicUser(me),
        at: Date.now()
      });
      reply(ack, { ok: true, code: room.code, online: isOnline(friendId) });
    });

    socket.on('queue:join', (payload = {}, ack) => {
      const me = needUser(socket, ack);
      if (!me) return;
      const gameId = String(payload.gameId || '');
      if (!ONLINE_GAMES.includes(gameId)) return reply(ack, { ok: false, error: 'Pick an online game.' });
      const room = roomByUser(me.id);
      if (room && room.status === 'playing') return reply(ack, { ok: false, error: 'Finish your current battle first.' });
      if (room) leaveRoom(me.id, { forfeit: false });
      removeFromQueue(me.id);
      let q = queues.get(gameId);
      if (!q) {
        q = [];
        queues.set(gameId, q);
      }
      q.push({ userId: me.id, at: Date.now() });
      queueByUser.set(me.id, gameId);
      reply(ack, { ok: true, position: q.length, gameId });
      socket.emit('queue:update', { gameId, position: q.length });
      tryMatch(gameId);
    });

    socket.on('queue:leave', (payload, ack) => {
      const me = needUser(socket, ack);
      if (!me) return;
      removeFromQueue(me.id);
      reply(ack, { ok: true });
    });

    socket.on('room:state:request', (payload, ack) => {
      const me = needUser(socket, ack);
      if (!me) return;
      const room = roomByUser(me.id);
      if (!room) return reply(ack, { ok: false, error: 'No room.' });
      updateRoom(room);
      if (room.status === 'playing') sendGameState(room);
      reply(ack, { ok: true, status: room.status });
    });

    // PlayForge Calls (simple WebRTC signaling)
    socket.on('call:join', async (payload = {}, ack) => {
      const me = needUser(socket, ack);
      if (!me) return;
      const code = String(payload.code || '').trim().toUpperCase().slice(0, 12) || ('PF' + Math.random().toString(36).slice(2,8).toUpperCase());
      const roomName = 'call:' + code;
      socket.join(roomName);
      socket.data.callCode = code;
      let peers = 0;
      try { const ids = await io.in(roomName).allSockets(); peers = Math.max(0, ids.size - 1); } catch {}
      socket.to(roomName).emit('call:peer-joined', { code, user: publicUser(me) });
      reply(ack, { ok: true, code, peers });
    });
    socket.on('call:signal', (payload = {}, ack) => {
      const me = needUser(socket, ack);
      if (!me) return;
      const code = String(payload.code || socket.data.callCode || '').trim().toUpperCase();
      if (!code) return reply(ack, { ok:false, error:'No call code.' });
      socket.to('call:' + code).emit('call:signal', { code, from: me.id, fromName: me.username, type: payload.type, data: payload.data });
      reply(ack, { ok: true });
    });
    socket.on('call:leave', (payload = {}, ack) => {
      const me = needUser(socket, ack);
      if (!me) return;
      const code = String(payload.code || socket.data.callCode || '').trim().toUpperCase();
      if (code) {
        socket.leave('call:' + code);
        socket.to('call:' + code).emit('call:peer-left', { code, userId: me.id });
        if (socket.data.callCode === code) socket.data.callCode = null;
      }
      reply(ack, { ok: true });
    });

    socket.on('disconnect', () => {
      const userId = socket.data.userId;
      const callCode = socket.data.callCode;
      if (callCode) {
        try { socket.to('call:' + callCode).emit('call:peer-left', { code: callCode, userId }); } catch {}
      }
      socketWindows.delete(socket.id);
      if (!userId) return;
      setOnline(userId, socket.id, false);
      if (online.has(userId)) return; // other tabs still connected
      store.touchUser(userId);
      friendPresence(userId, false);

      const room = roomByUser(userId);
      if (!room) return;
      const player = room.players.find((p) => p.userId === userId);
      if (!player) return;
      player.connected = false;
      room.updatedAt = Date.now();
      updateRoom(room);
      if (room.status === 'playing') {
        room.disconnectTimers = room.disconnectTimers || {};
        if (room.disconnectTimers[userId]) clearTimeout(room.disconnectTimers[userId]);
        room.disconnectTimers[userId] = setTimeout(() => {
          if (isOnline(userId)) return;
          const current = rooms.get(room.code);
          if (!current || current.status !== 'playing') return;
          const idx = playerIndex(current, userId);
          if (idx === -1) return;
          const opp = 1 - idx;
          if (!current.players[opp]) return;
          finishRoom(current, { draw: false, winnerIndex: opp, scores: current.state?.scores || [0, 0], forfeit: true });
          removePlayer(current, userId);
          notifyUser(current.players?.[0]?.userId, 'toast', {
            message: 'Opponent disconnected — win by forfeit!',
            type: 'success'
          });
        }, 12000);
      } else if (room.status === 'waiting') {
        room.disconnectTimers = room.disconnectTimers || {};
        if (room.disconnectTimers[userId]) clearTimeout(room.disconnectTimers[userId]);
        room.disconnectTimers[userId] = setTimeout(() => {
          if (isOnline(userId)) return;
          const current = rooms.get(room.code);
          if (!current || current.status !== 'waiting') return;
          removePlayer(current, userId);
        }, 90000);
      }
    });
  });

  const loop = setInterval(() => {
    const now = Date.now();
    for (const room of rooms.values()) {
      if (room.status !== 'playing' || !room.controller || !room.state) continue;
      const controller = room.controller;
      if (!controller.tick) continue;
      const interval = controller.tickInterval || 100;
      const elapsed = now - room.lastTick;
      if (elapsed < interval) continue;
      const dt = Math.min(0.15, elapsed / 1000);
      room.lastTick = now;
      let result;
      try {
        result = controller.tick(room.state, dt);
      } catch (err) {
        console.error('[realtime] tick error in room', room.code, err);
        continue;
      }
      if (!result) continue;
      if (result.events) for (const ev of result.events) sendGameEvent(room, ev);
      if (result.changed || controller.id === 'pong') sendGameState(room);
      if (result.over) finishRoom(room, result.over);
    }
  }, 33);

  const janitor = setInterval(() => {
    const now = Date.now();
    for (const [gameId, q] of queues) {
      const active = q.filter((entry) => now - entry.at < 75000 && isOnline(entry.userId));
      for (const entry of q) {
        if (!active.includes(entry)) {
          if (queueByUser.get(entry.userId) === gameId) queueByUser.delete(entry.userId);
          notifyUser(entry.userId, 'queue:timeout', { gameId });
        }
      }
      queues.set(gameId, active);
    }
    for (const room of [...rooms.values()]) {
      const connected = room.players.filter((p) => isOnline(p.userId));
      if (room.status === 'waiting' && connected.length === 0 && now - room.updatedAt > 120000) {
        deleteRoom(room, null, false);
      }
      if (room.status === 'over' && now - room.updatedAt > 1800000) {
        deleteRoom(room, null, false);
      }
    }
  }, 30000);

  return {
    isOnline,
    onlineCount,
    notifyUser,
    roomCount: () => rooms.size,
    shutdown() {
      clearInterval(loop);
      clearInterval(janitor);
      for (const room of rooms.values()) {
        for (const timer of Object.values(room.disconnectTimers || {})) clearTimeout(timer);
      }
    }
  };
}

module.exports = { createRealtime, ONLINE_GAMES };
