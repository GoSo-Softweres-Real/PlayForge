'use strict';

/**
 * End-to-end online battle test.
 * Boots a real PlayForge server, connects two Socket.IO clients and plays
 * every online game through its full lifecycle (rooms, ready, moves, results,
 * rematch, chat, forfeits and quick match).
 *
 * Run: node tests/integration.test.js
 */

const path = require('path');
const os = require('os');
const fs = require('fs');
const { io } = require('socket.io-client');
const { startServer } = require('../server/index.js');

let failures = 0;

function ok(condition, message) {
  if (condition) {
    console.log('ok  -', message);
  } else {
    failures += 1;
    console.error('FAIL:', message);
  }
}

async function jfetch(base, p, opts = {}) {
  const res = await fetch(base + p, {
    method: opts.method || 'GET',
    headers: {
      ...(opts.body ? { 'Content-Type': 'application/json' } : {}),
      ...(opts.token ? { Authorization: 'Bearer ' + opts.token } : {})
    },
    body: opts.body ? JSON.stringify(opts.body) : undefined
  });
  const text = await res.text();
  let data = null;
  try {
    data = text ? JSON.parse(text) : null;
  } catch {
    data = text;
  }
  return { status: res.status, data };
}

function connect(base, token) {
  return new Promise((resolve, reject) => {
    const socket = io(base, {
      auth: { token },
      transports: ['websocket'],
      reconnection: false,
      timeout: 6000
    });
    const timer = setTimeout(() => {
      socket.disconnect();
      reject(new Error('Socket connection timed out.'));
    }, 8000);
    socket.once('ready', () => {
      clearTimeout(timer);
      resolve(socket);
    });
    socket.once('connect_error', (err) => {
      clearTimeout(timer);
      reject(err);
    });
  });
}

function tracker(socket) {
  const events = [
    'room:update',
    'room:closed',
    'room:chat',
    'game:start',
    'game:update',
    'game:event',
    'game:over',
    'game:error',
    'match:found',
    'invite:received',
    'friend:challenge',
    'presence:snapshot'
  ];
  const log = [];
  const waiting = new Set();
  for (const name of events) {
    socket.on(name, (payload) => {
      log.push({ name, payload, used: false });
      for (const check of [...waiting]) check();
    });
  }
  return {
    socket,
    log,
    waitFor(name, predicate = () => true, timeout = 20000) {
      return new Promise((resolve, reject) => {
        let timer = null;
        const cleanup = () => {
          if (timer) clearTimeout(timer);
          waiting.delete(check);
        };
        const check = () => {
          const found = log.find((entry) => !entry.used && entry.name === name && predicate(entry.payload));
          if (!found) return;
          found.used = true;
          cleanup();
          resolve(found.payload);
        };
        timer = setTimeout(() => {
          cleanup();
          reject(new Error('Timed out waiting for ' + name));
        }, timeout);
        waiting.add(check);
        check();
      });
    }
  };
}

function call(socket, event, payload = {}, timeout = 8000) {
  return new Promise((resolve, reject) => {
    let settled = false;
    const timer = setTimeout(() => {
      if (settled) return;
      settled = true;
      reject(new Error('No acknowledgement for ' + event));
    }, timeout);
    socket.emit(event, payload, (response) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      if (!response) return reject(new Error(event + ' returned no response'));
      if (!response.ok) return reject(new Error(event + ': ' + (response.error || 'failed')));
      resolve(response);
    });
  });
}

function boardCount(state) {
  return (state.board || []).filter((value) => value !== -1).length;
}

async function makeRoom(a, b, gameId, prefix) {
  const created = await call(a.socket, 'room:create', { gameId });
  ok(!!created.code && created.code.length >= 4, prefix + ': room created with a code');
  await call(b.socket, 'room:join', { code: created.code });
  await Promise.all([
    a.waitFor('room:update', (p) => p.code === created.code && p.players.length === 2),
    b.waitFor('room:update', (p) => p.code === created.code && p.players.length === 2)
  ]);
  await call(a.socket, 'room:ready', { ready: true });
  await call(b.socket, 'room:ready', { ready: true });
  const [startA, startB] = await Promise.all([
    a.waitFor('game:start', (p) => p.code === created.code),
    b.waitFor('game:start', (p) => p.code === created.code)
  ]);
  ok(startA.you === 0 && startB.you === 1, prefix + ': both players get their seat index');
  const [stateA, stateB] = await Promise.all([
    a.waitFor('game:update', (p) => p.code === created.code),
    b.waitFor('game:update', (p) => p.code === created.code)
  ]);
  ok(!!stateA.state && !!stateB.state, prefix + ': initial game state is broadcast');
  return { code: created.code, startA, startB, stateA, stateB };
}

async function cleanupRoom(trackerA, trackerB, code) {
  try {
    await call(trackerA.socket, 'room:leave', {});
  } catch {}
  try {
    await call(trackerB.socket, 'room:leave', {});
  } catch {}
  await new Promise((resolve) => setTimeout(resolve, 150));
  void code;
}

(async () => {
  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'pf-int-'));
  const ctx = await startServer({ port: 0, host: '127.0.0.1', dataDir, quiet: true });
  const base = ctx.url;
  let socketA = null;
  let socketB = null;
  try {
    const regA = await jfetch(base, '/api/auth/register', {
      method: 'POST',
      body: { username: 'ArenaAce', email: 'ace@example.com', password: 'hunter2hunter2' }
    });
    const regB = await jfetch(base, '/api/auth/register', {
      method: 'POST',
      body: { username: 'RivalRook', email: 'rook@example.com', password: 'hunter2hunter2' }
    });
    ok(regA.data?.token && regB.data?.token, 'two test accounts register');

    const tokenA = regA.data.token;
    const tokenB = regB.data.token;
    const userA = regA.data.user;
    const userB = regB.data.user;

    // Friends so invites/challenges are allowed.
    const request = await jfetch(base, '/api/friends/request', {
      method: 'POST',
      token: tokenA,
      body: { username: userB.username }
    });
    ok(request.status === 201, 'friend request sent');
    const friends = await jfetch(base, '/api/friends', { token: tokenB });
    const incoming = friends.data.incoming || [];
    await jfetch(base, '/api/friends/respond', {
      method: 'POST',
      token: tokenB,
      body: { requestId: incoming[0]?.id, accept: true }
    });
    const profile = await jfetch(base, '/api/users/' + userA.username, { token: tokenB });
    ok(profile.data.relationship === 'friends', 'relationship reports friends');

    socketA = await connect(base, tokenA);
    socketB = await connect(base, tokenB);
    ok(socketA.connected && socketB.connected, 'both sockets connect and authenticate');

    /* ---------------- Tic-Tac-Toe: full game, chat, rematch ---------------- */
    {
      const a = tracker(socketA);
      const b = tracker(socketB);
      const room = await makeRoom(a, b, 'ttt', 'ttt');

      await call(a.socket, 'room:chat', { text: 'gg incoming' });
      const chat = await b.waitFor('room:chat', (p) => p.text === 'gg incoming');
      ok(chat.from?.username === userA.username, 'room chat is delivered with the sender');

      const moves = [
        [a, 0],
        [b, 3],
        [a, 1],
        [b, 4],
        [a, 2]
      ];
      for (let i = 0; i < moves.length; i++) {
        const [side, cell] = moves[i];
        await call(side.socket, 'game:action', { action: { type: 'move', cell } });
        await Promise.all([
          a.waitFor('game:update', (p) => boardCount(p.state) === i + 1),
          b.waitFor('game:update', (p) => boardCount(p.state) === i + 1)
        ]);
      }
      const [overA, overB] = await Promise.all([
        a.waitFor('game:over', (p) => p.code === room.code),
        b.waitFor('game:over', (p) => p.code === room.code)
      ]);
      ok(overA.winnerIndex === 0 && overB.winnerIndex === 0, 'tic-tac-toe declares the right winner');
      ok(overA.series?.[0] === 1 && overA.series?.[1] === 0, 'series score updates');
      ok(overA.reward?.xp > 0 && overA.reward?.coins > 0, 'winner receives a reward');
      ok(overB.user?.stats?.total?.matches >= 1, 'loser stats are recorded');

      await Promise.all([call(a.socket, 'room:rematch', {}), call(b.socket, 'room:rematch', {})]);
      const [rematchA, rematchB] = await Promise.all([
        a.waitFor('game:start', (p) => p.code === room.code && p.round === 2),
        b.waitFor('game:start', (p) => p.code === room.code && p.round === 2)
      ]);
      ok(rematchA.round === 2 && rematchB.round === 2, 'rematch starts round two');
      const [forfeitB] = await Promise.all([
        b.waitFor('game:over', (p) => p.code === room.code && p.forfeit === true),
        call(a.socket, 'room:leave', {})
      ]);
      ok(forfeitB.winnerIndex === 1, 'leaving mid-battle awards a forfeit win to the rival');
      await b.waitFor('room:closed', (p) => p.code === room.code);
      ok(true, 'room closes for the remaining player');
    }

    /* ---------------- Connect Four ---------------- */
    {
      const a = tracker(socketA);
      const b = tracker(socketB);
      const room = await makeRoom(a, b, 'c4', 'c4');
      const sequence = [
        [a, 0],
        [b, 1],
        [a, 0],
        [b, 1],
        [a, 0],
        [b, 1],
        [a, 0]
      ];
      for (let i = 0; i < sequence.length; i++) {
        const [side, col] = sequence[i];
        await call(side.socket, 'game:action', { action: { type: 'move', col } });
        await Promise.all([
          a.waitFor('game:update', (p) => boardCount(p.state) === i + 1),
          b.waitFor('game:update', (p) => boardCount(p.state) === i + 1)
        ]);
      }
      const over = await a.waitFor('game:over', (p) => p.code === room.code);
      ok(over.winnerIndex === 0, 'connect four detects a vertical four');
      ok(Array.isArray(over.scores) && over.scores[0] === 1, 'connect four reports results');
      await cleanupRoom(a, b, room.code);
    }

    /* ---------------- Rock Paper Scissors ---------------- */
    {
      const a = tracker(socketA);
      const b = tracker(socketB);
      const room = await makeRoom(a, b, 'rps', 'rps');
      ok(room.stateA.state.phase === 'choosing' && room.stateA.state.round === 1, 'rps starts in round one choosing');
      for (let round = 1; round <= 3; round++) {
        if (round > 1) {
          await Promise.all([
            a.waitFor('game:update', (p) => p.state.phase === 'choosing' && p.state.round === round, 8000),
            b.waitFor('game:update', (p) => p.state.phase === 'choosing' && p.state.round === round, 8000)
          ]);
        }
        await call(a.socket, 'game:action', { action: { type: 'choose', choice: 'rock' } });
        await call(b.socket, 'game:action', { action: { type: 'choose', choice: 'scissors' } });
        const reveal = await a.waitFor('game:update', (p) => p.state.phase === 'reveal' && p.state.round === round, 4000);
        ok(reveal.state.scores?.[0] === round, `rps round ${round} scores for the winner`);
      }
      const over = await a.waitFor('game:over', (p) => p.code === room.code, 8000);
      ok(over.winnerIndex === 0 && over.scores?.[0] === 3, 'rps finishes at three wins');
      await cleanupRoom(a, b, room.code);
    }

    /* ---------------- Reaction Duel ---------------- */
    {
      const a = tracker(socketA);
      const b = tracker(socketB);
      const room = await makeRoom(a, b, 'reaction', 'reaction');
      for (let point = 1; point <= 3; point++) {
        await a.waitFor('game:update', (p) => p.state.phase === 'go', 15000);
        await call(a.socket, 'game:action', { action: { type: 'react' } });
        await a.waitFor('game:update', (p) => p.state.phase === 'roundOver' && p.state.scores?.[0] === point, 4000);
      }
      const over = await a.waitFor('game:over', (p) => p.code === room.code, 12000);
      ok(over.winnerIndex === 0 && over.scores?.[0] === 3, 'reaction duel ends after three hits');
      ok(over.achievements !== undefined, 'reaction result includes achievement payload');
      await cleanupRoom(a, b, room.code);
    }

    /* ---------------- Pong: state + forfeit ---------------- */
    {
      const a = tracker(socketA);
      const b = tracker(socketB);
      const room = await makeRoom(a, b, 'pong', 'pong');
      const moving = await a.waitFor('game:update', (p) => p.state.status === 'playing' || p.state.status === 'countdown', 8000);
      ok(moving.state.ball && Array.isArray(moving.state.paddles), 'pong broadcasts ball and paddle state');
      const paddle = await call(a.socket, 'game:action', { action: { type: 'paddle', y: 0.2 } });
      ok(paddle.ok, 'pong accepts paddle input');
      const forfeit = b.waitFor('game:over', (p) => p.code === room.code && p.forfeit === true, 6000);
      const leave = call(a.socket, 'room:leave', {});
      const [result] = await Promise.all([forfeit, leave]);
      ok(result.winnerIndex === 1, 'pong forfeit goes to the remaining player');
    }

    /* ---------------- Quick match ---------------- */
    {
      const a = tracker(socketA);
      const b = tracker(socketB);
      await call(a.socket, 'queue:join', { gameId: 'ttt' });
      await call(b.socket, 'queue:join', { gameId: 'ttt' });
      const [matchA, matchB] = await Promise.all([
        a.waitFor('match:found', (p) => p.gameId === 'ttt', 8000),
        b.waitFor('match:found', (p) => p.gameId === 'ttt', 8000)
      ]);
      ok(matchA.code === matchB.code, 'quick match puts both players in the same room');
      await Promise.all([
        a.waitFor('game:start', (p) => p.code === matchA.code, 6000),
        b.waitFor('game:start', (p) => p.code === matchA.code, 6000)
      ]);
      ok(true, 'quick match auto-starts the battle');
      await cleanupRoom(a, b, matchA.code);
    }

    /* ---------------- Friend challenge / invite ---------------- */
    {
      const a = tracker(socketA);
      const b = tracker(socketB);
      const challenge = await call(a.socket, 'friend:challenge', { friendId: userB.id, gameId: 'c4' });
      const invite = await b.waitFor('invite:received', (p) => p.code === challenge.code, 6000);
      ok(invite.from?.username === userA.username, 'friend challenge delivers an invite');
      await call(b.socket, 'room:join', { code: challenge.code });
      await a.waitFor('room:update', (p) => p.code === challenge.code && p.players.length === 2);
      ok(true, 'invited friend can join the challenge room');
      await cleanupRoom(a, b, challenge.code);
    }

    /* ---------------- Solo endpoint coverage ---------------- */
    {
      for (const gameId of ['pong', 'rps', 'ttt', 'c4', 'reaction']) {
        const result = await jfetch(base, '/api/solo/result', {
          method: 'POST',
          token: tokenA,
          body: { gameId, outcome: 'win', score: 1 }
        });
        ok(result.status === 200, 'solo result accepted for ' + gameId);
      }
    }
  } finally {
    try { socketA?.disconnect(); } catch {}
    try { socketB?.disconnect(); } catch {}
    ctx.shutdown();
    await new Promise((resolve) => setTimeout(resolve, 120));
    try { fs.rmSync(dataDir, { recursive: true, force: true }); } catch {}
  }

  console.log(failures ? '\nINTEGRATION TEST FAILED (' + failures + ')' : '\nINTEGRATION TEST PASSED');
  process.exit(failures ? 1 : 0);
})().catch((err) => {
  console.error('Integration test crashed:', err);
  process.exit(1);
});
