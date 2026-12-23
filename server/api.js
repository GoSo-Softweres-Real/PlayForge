'use strict';

const express = require('express');
const crypto = require('crypto');
const {
  ACHIEVEMENTS,
  RANKS,
  GAME_IDS,
  publicUser,
  levelFromXp,
  uid,
  hashToken,
  SHOP_ITEMS,
  CARD_ITEMS
} = require('./store');
const {
  hashPassword,
  makeSalt,
  verifyPassword,
  validateUsername,
  validateEmail,
  validatePassword,
  bearerFrom,
  RateLimiter,
  clientIp,
  sanitiseText
} = require('./auth');
const { ONLINE_GAMES } = require('./realtime');

const AVATARS = ['🦊', '🐉', '🤖', '👾', '🐸', '🐼', '🦁', '🐺', '🦄', '🐙', '🐵', '🦖', '😎', '🎃', '👑', '⚡'];
const COLORS = ['#8b5cf6', '#22d3ee', '#f472b6', '#f59e0b', '#34d399', '#60a5fa', '#fb7185', '#a3e635'];
const SOLO_GAMES = ['pong', 'ttt', 'c4', 'reaction', 'rps', 'memory', 'snake', 'g2048', 'trivia'];
const SCORE_CAPS = { snake: 20000, g2048: 2000000, memory: 100000, trivia: 10, ttt: 1, c4: 1, reaction: 1 };

function clampText(value, max) {
  return String(value || '').replace(/[\u0000-\u001f\u007f]/g, '').trim().slice(0, max);
}

function createApi({ store, realtime, config }) {
  const router = express.Router();
  const registerLimiter = new RateLimiter({ windowMs: 10 * 60 * 1000, max: 12 });
  const loginLimiter = new RateLimiter({ windowMs: 10 * 60 * 1000, max: 30 });
  const soloLimiter = new RateLimiter({ windowMs: 60 * 1000, max: 30 });
  const searchLimiter = new RateLimiter({ windowMs: 60 * 1000, max: 60 });
  const requestLimiter = new RateLimiter({ windowMs: 10 * 60 * 1000, max: 40 });

  function auth(required = true) {
    return (req, res, next) => {
      const token = bearerFrom(req);
      const user = store.getSessionUser(token);
      if (!user && required) return res.status(401).json({ error: 'Sign in to continue.' });
      req.user = user;
      req.token = token;
      next();
    };
  }

  function authUser(req, res, next) {
    return auth(true)(req, res, next);
  }

  function friendView(user, me) {
    const pub = publicUser(user, { online: realtime ? realtime.isOnline(user.id) : false });
    return pub;
  }

  function relationship(me, user) {
    if (!me || !user) return 'none';
    if (me.friends.includes(user.id)) return 'friends';
    const outgoing = store.data.requests.some((r) => r.from === me.id && r.to === user.id);
    const incoming = store.data.requests.some((r) => r.from === user.id && r.to === me.id);
    if (outgoing) return 'outgoing';
    if (incoming) return 'incoming';
    return 'none';
  }

  function notifyAchievements(userId, achievements) {
    if (!achievements || !achievements.length) return;
    if (realtime) realtime.notifyUser(userId, 'achievement:unlocked', { achievements });
  }

  // ---------- health / meta ----------
  router.get('/health', (req, res) => {
    res.json({
      ok: true,
      name: 'PlayForge',
      version: config.version,
      online: realtime ? realtime.onlineCount() : 0,
      players: Object.keys(store.data.users).length,
      matches: store.data.matches.length,
      features: { online: true, friends: true, qr: true }
    });
  });

  router.get('/meta', (req, res) => {
    res.json({
      achievements: ACHIEVEMENTS,
      ranks: RANKS,
      avatars: AVATARS,
      colors: COLORS,
      onlineGames: ONLINE_GAMES,
      soloGames: SOLO_GAMES,
      maxScore: SCORE_CAPS
    });
  });

  router.get('/stats', (req, res) => {
    const users = Object.values(store.data.users);
    res.json({
      players: users.length,
      online: realtime ? realtime.onlineCount() : 0,
      matches: store.data.matches.length,
      rooms: realtime ? realtime.roomCount() : 0
    });
  });

  // ---------- auth ----------
  router.post('/auth/register', (req, res) => {
    const ip = clientIp(req);
    if (!registerLimiter.check(ip)) return res.status(429).json({ error: 'Too many sign-up attempts. Try again later.' });
    const { username, email, password, avatar, color } = req.body || {};
    const vUser = validateUsername(username);
    if (!vUser.ok) return res.status(400).json({ error: vUser.error });
    const vEmail = validateEmail(email);
    if (!vEmail.ok) return res.status(400).json({ error: vEmail.error });
    const vPass = validatePassword(password);
    if (!vPass.ok) return res.status(400).json({ error: vPass.error });
    if (store.getUserByUsername(vUser.value)) return res.status(409).json({ error: 'That username is taken.' });
    if (store.getUserByEmail(vEmail.value)) return res.status(409).json({ error: 'That email is already registered.' });

    const salt = makeSalt();
    const passHash = hashPassword(password, salt);
    const safeAvatar = AVATARS.includes(avatar) ? avatar : AVATARS[Math.floor(Math.random() * AVATARS.length)];
    const safeColor = COLORS.includes(color) ? color : COLORS[Math.floor(Math.random() * COLORS.length)];
    const user = store.createUser({
      username: vUser.value,
      email: vEmail.value,
      passwordHash: passHash,
      salt,
      avatar: safeAvatar,
      color: safeColor
    });
    const token = store.createSession(user.id, 30, { deviceName: String(req.body?.deviceName || req.headers['x-device-name'] || 'Web Browser').slice(0,80), platform: String(req.body?.platform || req.headers['x-platform'] || '').slice(0,40), userAgent: req.headers['user-agent'] || '', ip: ip });
    registerLimiter.reset(ip);
    res.status(201).json({ token, user: publicUser(user, { self: true, online: true }) });
  });

  router.post('/auth/login', (req, res) => {
    const ip = clientIp(req);
    if (!loginLimiter.check(ip)) return res.status(429).json({ error: 'Too many attempts. Try again in a few minutes.' });
    const { login, password } = req.body || {};
    const user = store.getUserByLogin(String(login || '').trim());
    if (!user || !verifyPassword(String(password || ''), user.salt, user.passHash)) {
      return res.status(401).json({ error: 'Incorrect username or password.' });
    }
    store.touchUser(user.id);
    const token = store.createSession(user.id, 30, { deviceName: String(req.body?.deviceName || req.headers['x-device-name'] || 'Web Browser').slice(0,80), platform: String(req.body?.platform || req.headers['x-platform'] || '').slice(0,40), userAgent: req.headers['user-agent'] || '', ip: clientIp(req) });
    res.json({ token, user: publicUser(user, { self: true, online: true }) });
  });

  router.get('/auth/me', authUser, (req, res) => {
    const user = store.touchUser(req.user.id);
    res.json({ user: publicUser(user, { self: true, online: true }) });
  });

  router.post('/auth/logout', auth(true), (req, res) => {
    if (req.token) store.revokeSession(req.token);
    res.json({ ok: true });
  });

  router.post('/auth/logout-all', authUser, (req, res) => {
    store.revokeAllSessions(req.user.id);
    res.json({ ok: true });
  });

  router.get('/auth/sessions', authUser, (req, res) => {
    const sessions = store.listSessions(req.user.id, req.token).map(({key, ...s}) => s);
    res.json({ sessions });
  });

  router.post('/auth/sessions/revoke', authUser, (req, res) => {
    const id = String(req.body?.sessionId || req.body?.id || '');
    const result = store.revokeSessionByKey(req.user.id, id, req.token);
    if (!result.ok) return res.status(400).json({ error: result.error });
    res.json({ ok: true });
  });

  router.post('/auth/sessions/revoke-others', authUser, (req, res) => {
    const result = store.revokeOtherSessions(req.user.id, req.token);
    res.json(result);
  });

  // ---------- profile ----------
  router.patch('/me', authUser, (req, res) => {
    const body = req.body || {};
    const patch = {};
    if (body.avatar !== undefined) {
      if (!AVATARS.includes(body.avatar)) return res.status(400).json({ error: 'Choose an available avatar.' });
      patch.avatar = body.avatar;
    }
    if (body.color !== undefined) {
      if (!COLORS.includes(body.color)) return res.status(400).json({ error: 'Choose an available color.' });
      patch.color = body.color;
    }
    if (body.bio !== undefined) patch.bio = clampText(body.bio, 160);
    if (body.title !== undefined) patch.title = clampText(body.title, 30);
    if (body.username !== undefined && body.username !== req.user.username) {
      return res.status(400).json({ error: 'Usernames are permanent — pick wisely at sign-up.' });
    }
    store.updateUser(req.user.id, patch);
    const user = store.getUser(req.user.id);
    res.json({ user: publicUser(user, { self: true, online: true }) });
  });

  router.get('/users/search', authUser, (req, res) => {
    if (!searchLimiter.check(clientIp(req))) return res.status(429).json({ error: 'Slow down a little.' });
    const q = String(req.query.q || '');
    const results = store.searchUsers(q, req.user.id, 12).map((u) => ({
      ...publicUser(u, { online: realtime ? realtime.isOnline(u.id) : false }),
      relationship: relationship(req.user, u)
    }));
    res.json({ results });
  });

  router.get('/users/:username', auth(true), (req, res) => {
    const user = store.getUserByUsername(req.params.username);
    if (!user) return res.status(404).json({ error: 'Player not found.' });
    const me = req.user;
    const recent = store
      .matchesFor(user.id, 8)
      .map((m) => {
        const opponentId = (m.players || []).find((id) => id !== user.id);
        const opp = opponentId ? store.getUser(opponentId) : null;
        return {
          id: m.id,
          gameId: m.gameId,
          mode: m.mode,
          draw: !!m.draw,
          forfeit: !!m.forfeit,
          won: m.winnerId === user.id,
          endedAt: m.endedAt,
          opponent: opp ? publicUser(opp) : null
        };
      });
    res.json({
      user: publicUser(user, { online: realtime ? realtime.isOnline(user.id) : false }),
      relationship: relationship(me, user),
      recent
    });
  });

  router.get('/matches/me', authUser, (req, res) => {
    const limit = Math.min(50, Math.max(1, Number(req.query.limit) || 20));
    const matches = store.matchesFor(req.user.id, limit).map((m) => {
      const opponentId = (m.players || []).find((id) => id !== req.user.id);
      const opp = opponentId ? store.getUser(opponentId) : null;
      return {
        id: m.id,
        gameId: m.gameId,
        mode: m.mode,
        draw: !!m.draw,
        forfeit: !!m.forfeit,
        won: m.winnerId === req.user.id,
        scores: m.scores || [],
        series: m.series || [],
        endedAt: m.endedAt,
        opponent: opp ? publicUser(opp) : null
      };
    });
    res.json({ matches });
  });

  // ---------- friends ----------
  router.get('/friends', authUser, (req, res) => {
    const friends = store.getFriends(req.user.id).map((u) => ({
      ...publicUser(u, { online: realtime ? realtime.isOnline(u.id) : false }),
      relationship: 'friends'
    }));
    friends.sort((a, b) => Number(b.online) - Number(a.online) || (b.lastSeen || 0) - (a.lastSeen || 0));
    res.json({
      friends,
      incoming: store.incomingRequests(req.user.id),
      outgoing: store.outgoingRequests(req.user.id)
    });
  });

  router.post('/friends/request', authUser, (req, res) => {
    if (!requestLimiter.check(clientIp(req))) return res.status(429).json({ error: 'Too many requests. Take a breath.' });
    const username = String((req.body || {}).username || '').trim();
    let target = username ? store.getUserByUsername(username) : null;
    if (!target && (req.body || {}).userId) target = store.getUser(String(req.body.userId));
    if (!target) return res.status(404).json({ error: 'Player not found.' });
    const result = store.sendFriendRequest(req.user.id, target.id);
    if (!result.ok) return res.status(400).json({ error: result.error });
    if (realtime) {
      realtime.notifyUser(target.id, 'friend:request', {
        request: { id: result.request.id, createdAt: result.request.createdAt, user: publicUser(req.user, { online: true }) }
      });
    }
    res.status(201).json({ ok: true, request: result.request });
  });

  router.post('/friends/respond', authUser, (req, res) => {
    const { requestId, accept } = req.body || {};
    const result = store.respondFriendRequest(String(requestId || ''), req.user.id, !!accept);
    if (!result.ok) return res.status(400).json({ error: result.error });
    let achievementsMe = [];
    if (accept) {
      const friend = result.friend;
      achievementsMe = store.checkAchievements(req.user.id);
      const achievementsThem = store.checkAchievements(friend.id);
      notifyAchievements(req.user.id, achievementsMe);
      notifyAchievements(friend.id, achievementsThem);
      if (realtime) {
        realtime.notifyUser(friend.id, 'friend:accepted', { friend: publicUser(store.getUser(req.user.id), { online: realtime.isOnline(req.user.id) }) });
        realtime.notifyUser(friend.id, 'friends:changed', {});
        realtime.notifyUser(req.user.id, 'friends:changed', {});
      }
    }
    res.json({ ok: true, accepted: !!accept, achievements: achievementsMe });
  });

  router.delete('/friends/:id', authUser, (req, res) => {
    const result = store.removeFriend(req.user.id, String(req.params.id));
    if (!result.ok) return res.status(400).json({ error: result.error });
    if (realtime) {
      realtime.notifyUser(String(req.params.id), 'friends:changed', {});
      realtime.notifyUser(req.user.id, 'friends:changed', {});
    }
    res.json({ ok: true });
  });

  router.delete('/friends/requests/:id', authUser, (req, res) => {
    const idx = store.data.requests.findIndex((r) => r.id === req.params.id && (r.from === req.user.id || r.to === req.user.id));
    if (idx >= 0) {
      store.data.requests.splice(idx, 1);
      store.save();
    }
    res.json({ ok: true });
  });

  // ---------- leaderboards ----------
  router.get('/leaderboard', auth(true), (req, res) => {
    const gameId = String(req.query.game || 'xp');
    const scope = req.query.scope === 'friends' ? 'friends' : 'global';
    const metric = gameId === 'xp' ? 'xp' : ['ttt', 'c4', 'pong', 'reaction', 'rps'].includes(gameId) ? 'wins' : 'best';
    if (gameId !== 'xp' && !GAME_IDS.includes(gameId)) return res.status(400).json({ error: 'Unknown game.' });
    const rows = store.leaderboard(gameId, scope, req.user.id, 50).map((row) => ({
      ...row,
      user: {
        ...row.user,
        online: realtime ? realtime.isOnline(row.user.id) : false
      }
    }));
    res.json({ gameId, scope, metric, rows });
  });

  // ---------- solo results ----------
  router.post('/solo/result', authUser, (req, res) => {
    if (!soloLimiter.check(req.user.id)) return res.status(429).json({ error: 'Slow down a moment.' });
    const { gameId, outcome, score, meta } = req.body || {};
    if (!SOLO_GAMES.includes(gameId)) return res.status(400).json({ error: 'That game has no solo mode.' });
    const scoreGames = ['memory', 'snake', 'g2048', 'trivia'];
    if (!['win', 'loss', 'draw', 'score'].includes(outcome)) return res.status(400).json({ error: 'Invalid outcome.' });
    if (scoreGames.includes(gameId) && outcome !== 'score') return res.status(400).json({ error: 'Score games report a score.' });
    if (!scoreGames.includes(gameId) && outcome === 'score') return res.status(400).json({ error: 'That game needs a result.' });
    const cleanScore = Math.max(0, Math.floor(Number(score) || 0));
    const cap = SCORE_CAPS[gameId] ?? 100000;
    if (cleanScore > cap) return res.status(400).json({ error: 'Score failed validation.' });

    const userBefore = store.getUser(req.user.id);
    const previousLevel = levelFromXp(userBefore.xp).level;
    store.recordResult(req.user.id, gameId, outcome, cleanScore);
    const xp = outcome === 'win' ? 30 : outcome === 'draw' ? 15 : outcome === 'score' ? 16 : 8;
    const coins = outcome === 'win' ? 12 : outcome === 'draw' ? 6 : outcome === 'score' ? 8 : 3;
    const points = outcome === 'win' ? 10 : outcome === 'draw' ? 5 : outcome === 'score' ? 6 : 2;
    const reward = store.award(req.user.id, xp, coins, points);
    const ctx = {};
    if (meta && typeof meta === 'object') {
      if (gameId === 'memory' && Number(meta.time) > 0 && Number(meta.time) < 45) ctx.achievement = 'memory_fast';
      if (gameId === 'reaction' && Number(meta.reactionMs) > 0 && Number(meta.reactionMs) < 250) ctx.achievement = 'reaction_250';
      if (gameId === 'g2048' && Number(meta.tile) >= 2048) ctx.tile2048 = true;
      if (gameId === 'trivia' && cleanScore >= 10) ctx.perfect = true;
    }
    const achievements = store.checkAchievements(req.user.id, ctx);
    notifyAchievements(req.user.id, achievements);
    const user = store.getUser(req.user.id);
    res.json({
      user: publicUser(user, { self: true, online: true }),
      reward: { ...reward, levelUp: levelFromXp(user.xp).level > previousLevel, levelBefore: previousLevel, levelAfter: levelFromXp(user.xp).level },
      achievements,
      best: user.stats.games[gameId]?.best || 0
    });
  });

  // ---------- daily ----------
  router.get('/daily', authUser, (req, res) => {
    const user = store.getUser(req.user.id);
    const today = new Date().toISOString().slice(0, 10);
    res.json({
      available: user.daily.date !== today,
      claimedToday: user.daily.date === today,
      streak: user.daily.streak || 0,
      lastClaimed: user.daily.date || null
    });
  });

  router.post('/daily/claim', authUser, (req, res) => {
    const result = store.claimDaily(req.user.id);
    if (!result.ok) return res.status(400).json({ error: result.error });
    notifyAchievements(req.user.id, result.achievements);
    res.json({
      ...result,
      user: publicUser(store.getUser(req.user.id), { self: true, online: true })
    });
  });

  // ---------- achievements ----------
  router.get('/achievements', authUser, (req, res) => {
    const user = store.getUser(req.user.id);
    res.json({
      definitions: ACHIEVEMENTS.map((a) => ({ ...a, unlocked: !!user.achievements[a.id], unlockedAt: user.achievements[a.id] || null })),
      unlocked: Object.keys(user.achievements).length,
      total: ACHIEVEMENTS.length
    });
  });

  // ---------- account / recovery ----------
  router.post('/auth/password', authUser, (req, res) => {
    if (!authLimiter.check(clientIp(req) + ':pw:' + req.user.id)) return res.status(429).json({ error: 'Too many attempts. Try again later.' });
    const { currentPassword, newPassword } = req.body || {};
    const user = store.getUser(req.user.id);
    if (!user) return res.status(404).json({ error: 'Account not found.' });
    if (!verifyPassword(String(currentPassword || ''), user.salt, user.passHash)) {
      return res.status(400).json({ error: 'Current password is incorrect.' });
    }
    const passwordCheck = validatePassword(newPassword);
    if (!passwordCheck.ok) return res.status(400).json({ error: passwordCheck.error });
    user.salt = makeSalt();
    user.passHash = hashPassword(passwordCheck.value, user.salt);
    // Revoke other sessions but keep this one.
    for (const [hash, session] of Object.entries(store.data.sessions)) {
      if (session.userId === user.id && session.tokenHash !== hashToken(bearerFrom(req))) delete store.data.sessions[hash];
    }
    store.save();
    res.json({ ok: true });
  });

  router.post('/auth/recovery/create', authUser, (req, res) => {
    if (!authLimiter.check(clientIp(req) + ':recovery:' + req.user.id)) return res.status(429).json({ error: 'Too many attempts. Try again later.' });
    const user = store.getUser(req.user.id);
    if (!user) return res.status(404).json({ error: 'Account not found.' });
    const code = (crypto.randomBytes(5).toString('hex') + '-' + crypto.randomBytes(3).toString('hex')).toUpperCase();
    user.recovery = { hash: hashToken(code), createdAt: Date.now() };
    store.save();
    res.json({ ok: true, code, note: 'Save this recovery code somewhere safe. It can be used to reset your password if you get locked out.' });
  });

  router.post('/auth/recovery/reset', (req, res) => {
    if (!authLimiter.check(clientIp(req) + ':reset')) return res.status(429).json({ error: 'Too many attempts. Try again later.' });
    const { login, recoveryCode, newPassword } = req.body || {};
    const rawLogin = String(login || '').trim();
    const user = rawLogin.includes('@') ? store.findByEmail(rawLogin) : store.findByUsername(rawLogin);
    // Generic failure to avoid account probing.
    if (!user || !user.recovery || !user.recovery.hash) return res.status(400).json({ error: 'Recovery failed. Check your details.' });
    if (!recoveryCode || hashToken(String(recoveryCode).trim().toUpperCase()) !== user.recovery.hash) {
      return res.status(400).json({ error: 'Recovery failed. Check your details.' });
    }
    const passwordCheck = validatePassword(newPassword);
    if (!passwordCheck.ok) return res.status(400).json({ error: passwordCheck.error });
    user.salt = makeSalt();
    user.passHash = hashPassword(passwordCheck.value, user.salt);
    user.recovery = null;
    // Revoke all sessions after reset.
    for (const [hash, session] of Object.entries(store.data.sessions)) {
      if (session.userId === user.id) delete store.data.sessions[hash];
    }
    store.save();
    res.json({ ok: true });
  });

  router.get('/account/export', authUser, (req, res) => {
    const user = store.getUser(req.user.id);
    if (!user) return res.status(404).json({ error: 'Account not found.' });
    const matches = store.matchesFor(req.user.id, 200);
    res.json({
      exportedAt: new Date().toISOString(),
      profile: publicUser(user, { self: true, online: realtime?.isOnline(req.user.id) }),
      stats: user.stats,
      achievements: user.achievements,
      friends: (user.friends || []).map((id) => {
        const f = store.getUser(id);
        return f ? { id: f.id, username: f.username } : { id };
      }),
      matches
    });
  });

  router.delete('/account', authUser, (req, res) => {
    if (!authLimiter.check(clientIp(req) + ':delete:' + req.user.id)) return res.status(429).json({ error: 'Too many attempts. Try again later.' });
    const { password } = req.body || {};
    const user = store.getUser(req.user.id);
    if (!user) return res.status(404).json({ error: 'Account not found.' });
    if (!verifyPassword(String(password || ''), user.salt, user.passHash)) {
      return res.status(400).json({ error: 'Password is incorrect.' });
    }
    // Remove from friends/requests.
    for (const other of Object.values(store.data.users)) {
      other.friends = (other.friends || []).filter((id) => id !== user.id);
    }
    store.data.friendRequests = (store.data.friendRequests || []).filter((r) => r.from !== user.id && r.to !== user.id);
    for (const [hash, session] of Object.entries(store.data.sessions)) {
      if (session.userId === user.id) delete store.data.sessions[hash];
    }
    delete store.data.users[user.id];
    store.save();
    res.json({ ok: true });
  });

  // ---------- wallet / cards ----------
  router.get('/wallet', authUser, (req, res) => {
    const wallet = store.walletFor(req.user.id);
    if (!wallet) return res.status(404).json({ error: 'User not found.' });
    res.json(wallet);
  });

  router.get('/wallet/gift/:code', (req, res) => {
    const gc = store.getGiftCode(req.params.code);
    if (!gc) return res.status(404).json({ error: 'Gift code not found.' });
    res.json({ code: gc.code, label: gc.label, coins: gc.coins || 0, points: gc.points || 0, active: (gc.redeemedBy||[]).length < (gc.maxRedemptions||999999) });
  });

  router.post('/wallet/redeem', authUser, (req, res) => {
    const result = store.redeemGiftCode(req.user.id, String(req.body?.code || ''));
    if (!result.ok) return res.status(400).json({ error: result.error });
    res.json({ ...result, user: publicUser(store.getUser(req.user.id), { self: true, online: realtime?.isOnline(req.user.id) }) });
  });

  router.post('/wallet/redeem-qr', authUser, (req, res) => {
    const raw = String(req.body?.payload || req.body?.code || '').trim();
    const m = raw.match(/playforge:gift:([A-Z0-9-]+)/i) || raw.match(/^([A-Z0-9]{4,5}(?:-[A-Z0-9]{4,5}){2,5})$/i);
    const code = m ? m[1] : raw;
    const result = store.redeemGiftCode(req.user.id, code);
    if (!result.ok) return res.status(400).json({ error: result.error });
    res.json({ ...result, user: publicUser(store.getUser(req.user.id), { self: true, online: realtime?.isOnline(req.user.id) }) });
  });

  router.post('/wallet/topup', authUser, (req, res) => {
    const coins = Number(req.body?.coins || 0);
    const points = Number(req.body?.points || 0);
    const result = store.topUpWallet(req.user.id, coins, points, String(req.body?.note || 'Wallet top up'));
    if (!result.ok) return res.status(400).json({ error: result.error });
    res.json({ ...result, wallet: store.walletFor(req.user.id), user: publicUser(store.getUser(req.user.id), { self: true, online: realtime?.isOnline(req.user.id) }) });
  });

  router.post('/wallet/card-profile', authUser, (req, res) => {
    const result = store.setCardProfile(req.user.id, { name: req.body?.name });
    if (!result.ok) return res.status(400).json({ error: result.error });
    res.json({ ...result, wallet: store.walletFor(req.user.id) });
  });

  router.post('/wallet/card-status', authUser, (req, res) => {
    const result = store.setCardStatus(req.user.id, req.body?.cardId || null, String(req.body?.status||''), String(req.body?.note||''), {});
    if (!result.ok) return res.status(400).json({ error: result.error });
    res.json(result);
  });
  router.post('/wallet/report-incident', authUser, (req, res) => {
    const result = store.reportCardIncident(req.user.id, req.body || {});
    if (!result.ok) return res.status(400).json({ error: result.error });
    res.json(result);
  });
  router.get('/notifications', authUser, (req, res) => {
    const data = store.listNotifications(req.user.id);
    if (!data) return res.status(404).json({ error: 'User not found.' });
    res.json(data);
  });
  router.post('/notifications/read', authUser, (req, res) => {
    const result = store.markNotificationRead(req.user.id, String(req.body?.id||''));
    if (!result.ok) return res.status(400).json({ error: result.error });
    res.json(result);
  });
  router.post('/wallet/activate-card', authUser, (req, res) => {
    const result = store.activateCard(req.user.id);
    if (!result.ok) return res.status(400).json({ error: result.error });
    res.json({ ...result, wallet: store.walletFor(req.user.id) });
  });

  router.get('/card-tracker/events', authUser, (req, res) => {
    const result = cardTracker.events(req.user.id, String(req.query.cardId||''));
    if (!result.ok) return res.status(404).json({ error: result.error });
    res.json(result);
  });

  // ---------- USB card tracker check-in (real location when check-in happens) ----------
  router.post('/track/usb-checkin', (req, res) => {
    const result = store.recordUsbCheckin(req.body || {});
    if (!result.ok) return res.status(400).json({ error: result.error });
    res.json(result);
  });

  // ---------- Credit card tracking ----------
  router.get('/wallet/tracking', authUser, (req, res) => {
    const data = store.getCardTracking(req.user.id);
    if (!data) return res.status(404).json({ error: 'User not found.' });
    res.json(data);
  });
  router.post('/wallet/tracking/ping', authUser, (req, res) => {
    const result = store.trackCardPing(req.user.id, req.body || {});
    if (!result.ok) return res.status(400).json({ error: result.error });
    res.json(result);
  });
  router.post('/wallet/tracking/lost', authUser, (req, res) => {
    const result = store.setCardLost(req.user.id, req.body?.cardId || null, !!req.body?.lost);
    if (!result.ok) return res.status(400).json({ error: result.error });
    res.json(result);
  });

  // ---------- PlayForge Bank ----------
  router.get('/bank', authUser, (req, res) => {
    const data = store.bankFor(req.user.id);
    if (!data) return res.status(404).json({ error: 'User not found.' });
    res.json(data);
  });
  router.post('/bank/deposit', authUser, (req, res) => {
    const result = store.bankDeposit(req.user.id, req.body?.amount);
    if (!result.ok) return res.status(400).json({ error: result.error });
    res.json({ ...result, user: publicUser(store.getUser(req.user.id), { self:true, online: realtime?.isOnline(req.user.id) }) });
  });
  router.post('/bank/withdraw', authUser, (req, res) => {
    const result = store.bankWithdraw(req.user.id, req.body?.amount);
    if (!result.ok) return res.status(400).json({ error: result.error });
    res.json({ ...result, user: publicUser(store.getUser(req.user.id), { self:true, online: realtime?.isOnline(req.user.id) }) });
  });
  router.post('/bank/transfer', authUser, (req, res) => {
    const result = store.bankTransfer(req.user.id, req.body?.toLogin, req.body?.amount);
    if (!result.ok) return res.status(400).json({ error: result.error });
    res.json(result);
  });
  router.post('/bank/pin', authUser, (req, res) => {
    const result = store.bankSetPin(req.user.id, req.body?.pin);
    if (!result.ok) return res.status(400).json({ error: result.error });
    res.json(result);
  });

  // ---------- PlayForge Plus ----------
  router.get('/plus', authUser, (req, res) => {
    const data = store.plusFor(req.user.id);
    if (!data) return res.status(404).json({ error: 'User not found.' });
    res.json(data);
  });

  router.post('/plus/buy', authUser, (req, res) => {
    const result = store.buyPlus(req.user.id, String(req.body?.planId || ''), String(req.body?.currency || 'coins'));
    if (!result.ok) return res.status(400).json({ error: result.error });
    res.json({ ...result, user: publicUser(store.getUser(req.user.id), { self: true, online: realtime?.isOnline(req.user.id) }) });
  });

  router.post('/wallet/buy-card', authUser, (req, res) => {
    const result = store.buyCard(req.user.id, String(req.body?.cardId || ''), String(req.body?.currency || 'coins'));
    if (!result.ok) return res.status(400).json({ error: result.error });
    res.json({ ...result, user: publicUser(store.getUser(req.user.id), { self: true, online: realtime?.isOnline(req.user.id) }) });
  });

  // ---------- shop / cosmetics ----------
  router.get('/shop', authUser, (req, res) => {
    const user = store.getUser(req.user.id);
    res.json({ items: SHOP_ITEMS, coins: user?.coins || 0, owned: user?.ownedCosmetics || [], equipped: user?.equipped || {} });
  });

  router.post('/shop/buy', authUser, (req, res) => {
    const result = store.purchaseCosmetic(req.user.id, String(req.body?.itemId || ''));
    if (!result.ok) return res.status(400).json({ error: result.error });
    res.json({ ...result, user: publicUser(store.getUser(req.user.id), { self: true, online: realtime?.isOnline(req.user.id) }) });
  });

  router.post('/shop/equip', authUser, (req, res) => {
    const result = store.equipCosmetic(req.user.id, String(req.body?.itemId || ''));
    if (!result.ok) return res.status(400).json({ error: result.error });
    res.json({ ok: true, user: publicUser(store.getUser(req.user.id), { self: true, online: realtime?.isOnline(req.user.id) }) });
  });

  // ---------- blocks / reports / moderation ----------
  router.post('/blocks', authUser, (req, res) => {
    const result = store.blockUser(req.user.id, String(req.body?.userId || ''));
    if (!result.ok) return res.status(400).json({ error: result.error });
    if (realtime) realtime.notifyUser(req.user.id, 'friends:changed', {});
    res.json(result);
  });

  router.post('/blocks/remove', authUser, (req, res) => {
    const result = store.unblockUser(req.user.id, String(req.body?.userId || ''));
    if (!result.ok) return res.status(400).json({ error: result.error });
    res.json(result);
  });

  router.get('/blocks', authUser, (req, res) => {
    const user = store.getUser(req.user.id);
    const blocks = (user?.blocks || []).map((id) => publicUser(store.getUser(id))).filter(Boolean);
    res.json({ blocks });
  });

  router.post('/report', authUser, (req, res) => {
    const targetId = String(req.body?.userId || '');
    const reason = String(req.body?.reason || '').trim();
    if (!reason) return res.status(400).json({ error: 'Tell us what happened.' });
    const result = store.reportUser(req.user.id, targetId, reason);
    if (!result.ok) return res.status(400).json({ error: result.error });
    res.json({ ok: true });
  });

  // ---------- messages / inbox ----------
  router.get('/messages', authUser, (req, res) => {
    res.json({ messages: store.inboxFor(req.user.id, 100) });
  });

  router.post('/messages', authUser, (req, res) => {
    const to = String(req.body?.to || '');
    const text = sanitiseText(req.body?.text, 500);
    if (!text) return res.status(400).json({ error: 'Message cannot be empty.' });
    const result = store.addMessage(req.user.id, to, text);
    if (!result.ok) return res.status(400).json({ error: result.error });
    if (realtime) realtime.notifyUser(to, 'message:new', { message: { ...result.message, fromUser: publicUser(store.getUser(req.user.id)) } });
    res.json(result);
  });

  router.post('/messages/read', authUser, (req, res) => {
    store.markRead(req.user.id, String(req.body?.userId || ''));
    res.json({ ok: true });
  });

  // ---------- match history ----------
  router.get('/matches', authUser, (req, res) => {
    res.json({ matches: store.matchesFor(req.user.id, 50) });
  });

  // ---------- recent opponents / challenge feed ----------
  router.get('/recent-opponents', authUser, (req, res) => {
    res.json({ opponents: store.recentOpponents(req.user.id, 8) });
  });

  // ---------- daily challenge ----------
  router.get('/challenge', authUser, (req, res) => {
    const day = new Date().toISOString().slice(0, 10);
    const games = ['snake', 'g2048', 'trivia', 'memory', 'reaction'];
    const gameId = games[day.split('-').reduce((a, n) => a + Number(n), 0) % games.length];
    const targets = { snake: 300, g2048: 512, trivia: 7, memory: 60, reaction: 1 };
    const descriptions = {
      snake: 'Score 300+ in Neon Snake',
      g2048: 'Reach the 512 tile in 2048 Rush',
      trivia: 'Score 7+ in Trivia Blitz',
      memory: 'Finish Memory Matrix',
      reaction: 'Win a Reaction Duel round'
    };
    const best = store.getUser(req.user.id)?.stats?.games?.[gameId]?.best || 0;
    const completed = gameId === 'memory' || gameId === 'reaction' ? best > 0 : best >= targets[gameId];
    res.json({ date: day, gameId, target: targets[gameId], description: descriptions[gameId], best, completed, reward: { coins: 40, xp: 25 } });
  });

  // ---------- push notifications (plumbing) ----------
  router.get('/push/config', (req, res) => {
    res.json({ enabled: !!process.env.VAPID_PUBLIC_KEY, vapidPublicKey: process.env.VAPID_PUBLIC_KEY || null });
  });

  router.post('/push/subscribe', authUser, (req, res) => {
    const result = store.addPushSubscription(req.user.id, req.body?.subscription || req.body);
    if (!result.ok) return res.status(400).json({ error: result.error });
    res.json({ ok: true });
  });

  router.post('/push/unsubscribe', authUser, (req, res) => {
    store.removePushSubscription(req.user.id, String(req.body?.endpoint || ''));
    res.json({ ok: true });
  });

  // ---------- admin/health stats ----------
  router.get('/admin/stats', (req, res) => {
    const key = String(req.query.key || '');
    const expected = process.env.PLAYFORGE_ADMIN_KEY || '';
    if (!expected || key !== expected) return res.status(403).json({ error: 'Forbidden.' });
    const users = Object.values(store.data.users);
    res.json({
      users: users.length,
      matches: (store.data.matches || []).length,
      messages: (store.data.messages || []).length,
      reports: (store.data.reports || []).length,
      pushSubscriptions: (store.data.pushSubscriptions || []).length,
      online: realtime?.onlineCount?.() || 0
    });
  });

  router.get('/admin/reports', (req, res) => {
    const key = String(req.query.key || '');
    const expected = process.env.PLAYFORGE_ADMIN_KEY || '';
    if (!expected || key !== expected) return res.status(403).json({ error: 'Forbidden.' });
    const reports = [...(store.data.reports || [])].slice(-200).reverse().map((r) => ({
      ...r,
      fromUser: publicUser(store.getUser(r.from)),
      targetUser: publicUser(store.getUser(r.targetId))
    }));
    res.json({ reports });
  });

  // ---------- payments (GoSo Pay / Stripe) ----------
  router.get('/payments/config', (req, res) => {
    res.json({
      provider: 'goso-pay',
      brand: 'GoSo Pay',
      stripeEnabled: !!process.env.STRIPE_SECRET_KEY,
      publishableKey: process.env.STRIPE_PUBLISHABLE_KEY || null,
      currency: process.env.STRIPE_CURRENCY || 'usd',
      packs: [
        { id: 'coins_500', coins: 500, amountCents: 499, label: '500 Forge Coins' },
        { id: 'coins_1200', coins: 1200, amountCents: 999, label: '1,200 Forge Coins' },
        { id: 'coins_2500', coins: 2500, amountCents: 1999, label: '2,500 Forge Coins' },
        { id: 'coins_7000', coins: 7000, amountCents: 4999, label: '7,000 Forge Coins' }
      ]
    });
  });

  router.post('/payments/create-checkout-session', authUser, async (req, res) => {
    if (!process.env.STRIPE_SECRET_KEY) return res.status(400).json({ error: 'GoSo Pay is not configured. Set STRIPE_SECRET_KEY (and optional STRIPE_PUBLISHABLE_KEY/STRIPE_CURRENCY).' });
    try {
      const target = req.body?.target === 'bank' ? 'bank' : 'wallet';
      const coins = Math.max(100, Math.min(100000, Math.floor(Number(req.body?.coins) || 0)));
      const amountCents = Math.max(100, Math.min(50000, Math.floor(Number(req.body?.amountCents) || 0)));
      if (!coins || !amountCents) return res.status(400).json({ error: 'Choose a valid GoSo Pay pack.' });

      const origin = req.headers.origin || 'http://localhost:3000';
      const successBase = req.body?.successUrl || (origin + '/#/' + target + '?gosoPay=success');
      const cancelBase = req.body?.cancelUrl || (origin + '/#/' + target + '?gosoPay=cancel');
      const successUrl = successBase + (successBase.includes('?') ? '&' : '?') + 'session_id={CHECKOUT_SESSION_ID}&target=' + encodeURIComponent(target);
      const cancelUrl = cancelBase + (cancelBase.includes('?') ? '&' : '?') + 'target=' + encodeURIComponent(target);

      const params = new URLSearchParams();
      params.set('mode', 'payment');
      params.set('success_url', successUrl);
      params.set('cancel_url', cancelUrl);
      params.set('line_items[0][price_data][currency]', process.env.STRIPE_CURRENCY || 'usd');
      params.set('line_items[0][price_data][product_data][name]', `GoSo Pay - ${coins} Forge Coins (${target})`);
      params.set('line_items[0][price_data][unit_amount]', String(amountCents));
      params.set('line_items[0][quantity]', '1');
      params.set('metadata[userId]', req.user.id);
      params.set('metadata[target]', target);
      params.set('metadata[coins]', String(coins));
      params.set('metadata[amountCents]', String(amountCents));
      params.set('metadata[brand]', 'GoSo Pay');

      const stripeRes = await fetch('https://api.stripe.com/v1/checkout/sessions', {
        method: 'POST',
        headers: { Authorization: 'Bearer ' + process.env.STRIPE_SECRET_KEY, 'Content-Type': 'application/x-www-form-urlencoded' },
        body: params
      });
      const data = await stripeRes.json();
      if (!stripeRes.ok) return res.status(400).json({ error: data?.error?.message || 'GoSo Pay checkout failed.' });
      res.json({ ok: true, id: data.id, url: data.url, provider: 'goso-pay' });
    } catch (err) {
      res.status(500).json({ error: err.message || 'GoSo Pay request failed.' });
    }
  });

  router.post('/payments/confirm', authUser, async (req, res) => {
    if (!process.env.STRIPE_SECRET_KEY) return res.status(400).json({ error: 'GoSo Pay is not configured on this server.' });
    try {
      const sessionId = String(req.body?.sessionId || '').trim();
      if (!sessionId) return res.status(400).json({ error: 'Missing session_id.' });

      const stripeRes = await fetch('https://api.stripe.com/v1/checkout/sessions/' + encodeURIComponent(sessionId), {
        headers: { Authorization: 'Bearer ' + process.env.STRIPE_SECRET_KEY }
      });
      const session = await stripeRes.json();
      if (!stripeRes.ok) return res.status(400).json({ error: session?.error?.message || 'Could not verify GoSo Pay session.' });

      if (session.payment_status !== 'paid') {
        return res.status(400).json({ error: 'Payment not completed yet.', paymentStatus: session.payment_status || 'unknown' });
      }
      if (String(session.metadata?.userId || '') !== String(req.user.id)) {
        return res.status(403).json({ error: 'This payment session belongs to a different account.' });
      }

      const target = session.metadata?.target === 'bank' ? 'bank' : 'wallet';
      const coins = Math.max(0, Math.floor(Number(session.metadata?.coins) || 0));
      const amountCents = Math.max(0, Math.floor(Number(session.metadata?.amountCents || session.amount_total) || 0));
      const currency = String(session.currency || process.env.STRIPE_CURRENCY || 'usd');

      const result = store.fulfillGoSoPay(req.user.id, { sessionId, target, coins, amountCents, currency });
      if (!result.ok) return res.status(400).json({ error: result.error || 'Could not fulfill payment.' });

      res.json({
        ok: true,
        provider: 'goso-pay',
        ...result,
        wallet: store.walletFor(req.user.id),
        bank: store.bankFor(req.user.id),
        user: publicUser(store.getUser(req.user.id), { self: true, online: realtime?.isOnline(req.user.id) })
      });
    } catch (err) {
      res.status(500).json({ error: err.message || 'GoSo Pay confirmation failed.' });
    }
  });

  // ---------- config ----------
  router.get('/config', (req, res) => {
    res.json({
      serverName: config.serverName,
      version: config.version,
      registrationOpen: config.registrationOpen !== false,
      avatars: AVATARS,
      colors: COLORS,
      onlineGames: ONLINE_GAMES,
      soloGames: SOLO_GAMES
    });
  });

  return router;
}

module.exports = { createApi, AVATARS, COLORS, SOLO_GAMES, SCORE_CAPS };
