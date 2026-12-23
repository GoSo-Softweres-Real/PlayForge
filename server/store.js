'use strict';

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const githubBridge = require('./github-bridge');

const GAME_IDS = ['ttt', 'c4', 'pong', 'reaction', 'rps', 'memory', 'snake', 'g2048', 'trivia'];

const RANKS = [
  { name: 'Bronze', min: 0, color: '#cd7f32', icon: '🥉' },
  { name: 'Silver', min: 5, color: '#c0c7d5', icon: '🥈' },
  { name: 'Gold', min: 15, color: '#f5c542', icon: '🥇' },
  { name: 'Platinum', min: 30, color: '#4de2ff', icon: '💠' },
  { name: 'Diamond', min: 60, color: '#8b7bff', icon: '💎' },
  { name: 'Forge Master', min: 100, color: '#ff5ea8', icon: '🔥' }
];

const ACHIEVEMENTS = [
  { id: 'first_win', name: 'First Blood', desc: 'Win your first battle.', icon: '??', coins: 50, xp: 30 },
  { id: 'wins_5', name: 'Warming Up', desc: 'Win 5 battles.', icon: '??', coins: 100, xp: 60 },
  { id: 'wins_25', name: 'Arena Regular', desc: 'Win 25 battles.', icon: '??', coins: 250, xp: 150 },
  { id: 'wins_100', name: 'Forge Legend', desc: 'Win 100 battles.', icon: '??', coins: 1000, xp: 500 },
  { id: 'play_10', name: 'Arcade Explorer', desc: 'Play 10 matches.', icon: '??', coins: 80, xp: 40 },
  { id: 'play_all', name: 'Full Forge', desc: 'Play every game at least once.', icon: '??', coins: 300, xp: 200 },
  { id: 'friend_1', name: 'Squad Up', desc: 'Add your first friend.', icon: '??', coins: 50, xp: 25 },
  { id: 'friends_5', name: 'Party Starter', desc: 'Have 5 friends.', icon: '??', coins: 150, xp: 80 },
  { id: 'level_5', name: 'Rising Star', desc: 'Reach level 5.', icon: '?', coins: 150, xp: 0 },
  { id: 'level_10', name: 'Neon Veteran', desc: 'Reach level 10.', icon: '??', coins: 400, xp: 0 },
  { id: 'snake_500', name: 'Serpent Sensei', desc: 'Score 500+ in Neon Snake.', icon: '??', coins: 120, xp: 60 },
  { id: 'g2048_2048', name: 'Power of Two', desc: 'Build a 2048 tile in 2048 Rush.', icon: '??', coins: 200, xp: 100 },
  { id: 'trivia_perfect', name: 'Brainiac', desc: 'Get a perfect Trivia Rush.', icon: '??', coins: 150, xp: 80 },
  { id: 'memory_fast', name: 'Memory Master', desc: 'Clear Memory Match in under 45s.', icon: '??', coins: 120, xp: 60 },
  { id: 'reaction_250', name: 'Lightning Reflex', desc: 'React in under 250ms.', icon: '?', coins: 150, xp: 80 },
  { id: 'daily_7', name: 'Daily Grind', desc: 'Claim a 7 day login streak.', icon: '??', coins: 300, xp: 150 }
];

const CARD_ITEMS = [
  { id:'card_starter', name:'Starter Forge Card', rarity:'common', priceCoins:50, pricePoints:0, perk:'+5% daily coin bonus vibe', art:'??' },
  { id:'card_blaze', name:'Blaze Card', rarity:'rare', priceCoins:150, pricePoints:100, perk:'Flame profile style', art:'??' },
  { id:'card_ice', name:'Frost Card', rarity:'rare', priceCoins:150, pricePoints:100, perk:'Ice profile style', art:'??' },
  { id:'card_pixel', name:'Pixel Champ Card', rarity:'epic', priceCoins:300, pricePoints:220, perk:'Retro flex', art:'??' },
  { id:'card_legend', name:'Forge Legend Card', rarity:'legendary', priceCoins:600, pricePoints:500, perk:'Ultimate bragging rights', art:'??' }
];


const PLUS_PLANS = [
  { id:'plus_monthly', name:'PlayForge Plus Monthly', priceCoins:500, pricePoints:350, durationDays:30, perks:['PlayForge Calls HD rooms', 'Plus badge', 'Extra daily reward', 'Priority support vibe'] },
  { id:'plus_yearly', name:'PlayForge Plus Yearly', priceCoins:4500, pricePoints:3200, durationDays:365, perks:['Everything in Monthly', '2 months free value', 'Limited Plus profile style', 'Early access label'] }
];
const SHOP_ITEMS = [
  { id: 'avatar_robot', type: 'avatar', name: 'Robo', value: '??', price: 120 },
  { id: 'avatar_alien', type: 'avatar', name: 'Alien', value: '??', price: 120 },
  { id: 'avatar_ninja', type: 'avatar', name: 'Ninja', value: '??', price: 180 },
  { id: 'avatar_dragon', type: 'avatar', name: 'Dragon', value: '??', price: 220 },
  { id: 'avatar_crown', type: 'avatar', name: 'Crown', value: '??', price: 300 },
  { id: 'frame_neon', type: 'frame', name: 'Neon Frame', value: 'neon', price: 150 },
  { id: 'frame_gold', type: 'frame', name: 'Gold Frame', value: 'gold', price: 250 },
  { id: 'title_arcade', type: 'title', name: 'Arcade Ace', value: 'Arcade Ace', price: 100 },
  { id: 'title_grinder', type: 'title', name: 'Coin Grinder', value: 'Coin Grinder', price: 180 },
  { id: 'title_legend', type: 'title', name: 'Lobby Legend', value: 'Lobby Legend', price: 350 },
  { id: 'color_lime', type: 'color', name: 'Lime Glow', value: '#a3e635', price: 80 },
  { id: 'color_ice', type: 'color', name: 'Ice Glow', value: '#67e8f9', price: 80 }
];

const DEFAULT_STATS = () => ({ total: { wins: 0, losses: 0, draws: 0, matches: 0 }, games: {} });
const MAX_MATCHES = 4000;

function uid(prefix) {
  return prefix + crypto.randomBytes(9).toString('base64url');
}

function hashToken(token) {
  return crypto.createHash('sha256').update(token).digest('hex');
}

function todayKey(d = new Date()) {
  return d.toISOString().slice(0, 10);
}

function yesterdayKey() {
  const d = new Date(Date.now() - 86400000);
  return d.toISOString().slice(0, 10);
}

function levelFromXp(xp) {
  let level = 1;
  let need = 120;
  let remaining = Math.max(0, Number(xp) || 0);
  while (remaining >= need && level < 999) {
    remaining -= need;
    level += 1;
    need = Math.round(need * 1.16);
  }
  return { level, into: remaining, need };
}

function rankFromWins(wins) {
  let rank = RANKS[0];
  for (const r of RANKS) if (wins >= r.min) rank = r;
  return rank;
}

function emptyGameStats() {
  return { plays: 0, wins: 0, losses: 0, draws: 0, best: 0, lastPlayed: 0 };
}

function normaliseUsername(name) {
  return String(name || '').trim();
}

function publicUser(user, opts = {}) {
  if (!user) return null;
  const lvl = levelFromXp(user.xp);
  const wins = user.stats?.total?.wins || 0;
  return {
    id: user.id,
    username: user.username,
    avatar: user.avatar || '🦊',
    color: user.color || '#8b5cf6',
    bio: user.bio || '',
    title: user.title || '',
    xp: user.xp || 0,
    level: lvl.level,
    levelInto: lvl.into,
    levelNeed: lvl.need,
    rank: rankFromWins(wins),
    stats: user.stats || DEFAULT_STATS(),
    achievements: Object.keys(user.achievements || {}),
    createdAt: user.createdAt,
    lastSeen: user.lastSeen || 0,
    online: !!opts.online,
    ...(opts.self ? { email: user.email, coins: user.coins || 0 } : {})
  };
}

class Store {
  constructor(dir, options = {}) {
    this.dir = dir;
    this.file = path.join(dir, 'db.json');
    this.sqliteFile = path.join(dir, 'playforge.sqlite');
    this.driver = options.driver || process.env.PLAYFORGE_DB || 'json';
    this.db = null;
    this.data = null;
    this.saveTimer = null;
    this.closed = false;
    this.load();
  }

  static defaults() {
    return {
      version: 2,
      createdAt: Date.now(),
      users: {},
      sessions: {},
      requests: [],
      matches: [],
      daily: {},
      giftCodes: {},
      pushSubscriptions: [],
      messages: [],
      reports: []
    };
  }

  load() {
    try {
      fs.mkdirSync(this.dir, { recursive: true });
      if (this.driver === 'sqlite') {
        const { DatabaseSync } = require('node:sqlite');
        this.db = new DatabaseSync(this.sqliteFile);
        this.db.exec('CREATE TABLE IF NOT EXISTS kv (key TEXT PRIMARY KEY, value TEXT NOT NULL)');
        const row = this.db.prepare('SELECT value FROM kv WHERE key = ?').get('db');
        if (row && row.value) {
          this.data = Object.assign(Store.defaults(), JSON.parse(row.value));
        } else if (fs.existsSync(this.file)) {
          this.data = Object.assign(Store.defaults(), JSON.parse(fs.readFileSync(this.file, 'utf8')));
          this.saveSync();
        } else {
          this.data = Store.defaults();
          this.saveSync();
        }
      } else if (fs.existsSync(this.file)) {
        const parsed = JSON.parse(fs.readFileSync(this.file, 'utf8'));
        this.data = Object.assign(Store.defaults(), parsed);
        if (!this.data.users) this.data.users = {};
        if (!this.data.sessions) this.data.sessions = {};
        if (!Array.isArray(this.data.requests)) this.data.requests = [];
        if (!Array.isArray(this.data.matches)) this.data.matches = [];
        if (!this.data.daily) this.data.daily = {};
        for (const user of Object.values(this.data.users)) this.migrateUser(user);
      } else {
        this.data = Store.defaults();
        this.saveSync();
      }
    } catch (err) {
      console.error('[store] failed to load, starting fresh:', err.message);
      this.data = Store.defaults();
    }
  }

  migrateUser(user) {
    user.stats = user.stats && typeof user.stats === 'object' ? user.stats : DEFAULT_STATS();
    if (!user.stats.total) user.stats.total = { wins: 0, losses: 0, draws: 0, matches: 0 };
    if (!user.stats.games) user.stats.games = {};
    if (!Array.isArray(user.friends)) user.friends = [];
    if (!user.achievements) user.achievements = {};
    if (!user.daily) user.daily = { date: '', streak: 0 };
    if (typeof user.xp !== 'number') user.xp = 0;
    if (typeof user.coins !== 'number') user.coins = 100;
    if (!user.avatar) user.avatar = '🦊';
    if (!user.color) user.color = '#8b5cf6';
  }

  saveSync() {
    if (!this.data) return;
    try {
      fs.mkdirSync(this.dir, { recursive: true });
      if (this.driver === 'sqlite' && this.db) {
        this.db.prepare('INSERT INTO kv(key,value) VALUES(?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value').run('db', JSON.stringify(this.data));
        return;
      }
      const tmp = this.file + '.tmp';
      fs.writeFileSync(tmp, JSON.stringify(this.data, null, 2));
      try {
        fs.renameSync(tmp, this.file);
      } catch {
        try { fs.rmSync(this.file, { force: true }); } catch {}
        fs.renameSync(tmp, this.file);
      }
    } catch (err) {
      console.error('[store] save failed:', err.message);
    }
  }

  save() {
    if (this.closed) return;
    if (this.saveTimer) return;
    this.saveTimer = setTimeout(() => {
      this.saveTimer = null;
      this.saveSync();
    }, 180);
    if (this.saveTimer.unref) this.saveTimer.unref();
  }

  flush() {
    if (this.saveTimer) {
      clearTimeout(this.saveTimer);
      this.saveTimer = null;
    }
    this.saveSync();
  }

  close() {
    this.flush();
    this.closed = true;
  }

  // ---------- users ----------
  getUser(id) {
    return this.data.users[id] || null;
  }

  getUserByUsername(username) {
    const needle = normaliseUsername(username).toLowerCase();
    return Object.values(this.data.users).find((u) => u.username.toLowerCase() === needle) || null;
  }

  getUserByEmail(email) {
    const needle = String(email || '').trim().toLowerCase();
    return Object.values(this.data.users).find((u) => (u.email || '').toLowerCase() === needle) || null;
  }

  getUserByLogin(login) {
    return this.getUserByUsername(login) || this.getUserByEmail(login);
  }

  createUser({ username, email, passwordHash, salt, avatar, color }) {
    const user = {
      id: uid('u_'),
      username,
      usernameLower: username.toLowerCase(),
      email,
      emailLower: email.toLowerCase(),
      passHash: passwordHash,
      salt,
      avatar: avatar || '??',
      color: color || '#8b5cf6',
      bio: '',
      title: '',
      xp: 0,
      coins: 100,
      forgePoints: 0,
      cards: [],
      walletTx: [],
      rating: 1000,
      friends: [],
      blocks: [],
      ownedCosmetics: [],
      equipped: { frame: 'default', title: '' },
      createdAt: Date.now(),
      lastSeen: Date.now(),
      friends: [],
      stats: DEFAULT_STATS(),
      achievements: {},
      daily: { date: '', streak: 0 }
    };
    this.data.users[user.id] = user;
    this.save();
    return user;
  }

  touchUser(userId) {
    const user = this.getUser(userId);
    if (user) {
      user.lastSeen = Date.now();
      this.save();
    }
    return user;
  }

  updateUser(userId, patch) {
    const user = this.getUser(userId);
    if (!user) return null;
    Object.assign(user, patch);
    this.save();
    return user;
  }

  searchUsers(query, excludeId, limit = 12) {
    const q = String(query || '').trim().toLowerCase();
    if (q.length < 2) return [];
    return Object.values(this.data.users)
      .filter((u) => u.id !== excludeId && u.username.toLowerCase().includes(q))
      .sort((a, b) => {
        const aStarts = a.username.toLowerCase().startsWith(q) ? 0 : 1;
        const bStarts = b.username.toLowerCase().startsWith(q) ? 0 : 1;
        return aStarts - bStarts || (b.xp || 0) - (a.xp || 0);
      })
      .slice(0, limit);
  }

  ensureGiftCodes() {
    this.data.giftCodes = this.data.giftCodes || {};
    const defaults = [
      { code:'D0DD1-E3ILX-11DDP-33XXC', coins:500, points:250, label:'PlayForge Gift Code', maxRedemptions:1000 },
      { code:'G1FT9-PF7X2-AR4D1-K8M3Q', coins:500, points:250, label:'PlayForge Gift Code', maxRedemptions:1000 },
      { code:'PLAYFORGE-DAD-2026', coins:500, points:250, label:'PlayForge Gift Code', maxRedemptions:1000 }
    ];
    for (const d of defaults) {
      if (!this.data.giftCodes[d.code]) {
        this.data.giftCodes[d.code] = { code:d.code, coins:d.coins, points:d.points, label:d.label, maxRedemptions:d.maxRedemptions, redeemedBy:[], createdAt:Date.now() };
      }
    }
  }

  getGiftCode(code) {
    this.ensureGiftCodes();
    const key = String(code||'').trim().toUpperCase();
    return this.data.giftCodes[key] || null;
  }

  redeemGiftCode(userId, code) {
    const user = this.getUser(userId);
    if (!user) return { ok:false, error:'User not found.' };
    const key = String(code||'').trim().toUpperCase();
    const gc = this.getGiftCode(key);
    if (!gc) return { ok:false, error:'Invalid gift code.' };
    gc.redeemedBy = gc.redeemedBy || [];
    if (gc.redeemedBy.includes(userId)) return { ok:false, error:'You already redeemed this code.' };
    if (gc.maxRedemptions && gc.redeemedBy.length >= gc.maxRedemptions) return { ok:false, error:'This code has reached its limit.' };
    gc.redeemedBy.push(userId);
    user.coins = (user.coins || 0) + (gc.coins || 0);
    user.forgePoints = (user.forgePoints || 0) + (gc.points || 0);
    this.addWalletTx(user,'earn',gc.coins||0,'coins',`Redeemed gift code: ${gc.code}`);
    if (gc.points) this.addWalletTx(user,'earn',gc.points,'points',`Redeemed gift code: ${gc.code}`);
    this.save();
    return { ok:true, code:gc.code, coinsAwarded:gc.coins||0, pointsAwarded:gc.points||0, coins:user.coins, forgePoints:user.forgePoints, label:gc.label||'Gift Code' };
  }

  // ---------- sessions ----------
  createSession(userId, days = 30, meta = {}) {
    const token = crypto.randomBytes(32).toString('base64url');
    const key = hashToken(token);
    this.data.sessions[key] = {
      userId,
      createdAt: Date.now(),
      lastSeen: Date.now(),
      expiresAt: Date.now() + days * 86400000,
      deviceName: String(meta.deviceName || 'Unknown device').slice(0, 80),
      platform: String(meta.platform || '').slice(0, 40),
      userAgent: String(meta.userAgent || '').slice(0, 180),
      ip: String(meta.ip || '').slice(0, 80)
    };
    // prune expired sessions while we're here
    const now = Date.now();
    for (const [k, s2] of Object.entries(this.data.sessions)) {
      if (!s2 || s2.expiresAt < now) delete this.data.sessions[k];
    }
    this.save();
    return token;
  }

  getSessionUser(token) {
    if (!token) return null;
    const key = hashToken(String(token));
    const session = this.data.sessions[key];
    if (!session) return null;
    if (session.expiresAt < Date.now()) {
      delete this.data.sessions[key];
      this.save();
      return null;
    }
    session.lastSeen = Date.now();
    return this.getUser(session.userId);
  }

  revokeSession(token) {
    if (!token) return;
    delete this.data.sessions[hashToken(String(token))];
    this.save();
  }

  revokeAllSessions(userId) {
    for (const [k, sess] of Object.entries(this.data.sessions)) {
      if (sess.userId === userId) delete this.data.sessions[k];
    }
    this.save();
  }

  listSessions(userId, currentToken) {
    const currentKey = currentToken ? hashToken(String(currentToken)) : '';
    return Object.entries(this.data.sessions || {})
      .filter(([, sess]) => sess && sess.userId === userId)
      .map(([key, sess]) => ({
        id: key.slice(0, 16),
        key,
        current: key === currentKey,
        deviceName: sess.deviceName || 'Unknown device',
        platform: sess.platform || '',
        createdAt: sess.createdAt || 0,
        lastSeen: sess.lastSeen || sess.createdAt || 0,
        expiresAt: sess.expiresAt || 0
      }))
      .sort((a,b)=>Number(b.current)-Number(a.current)||(b.lastSeen-a.lastSeen));
  }

  revokeSessionByKey(userId, keyOrId, currentToken) {
    const currentKey = currentToken ? hashToken(String(currentToken)) : '';
    for (const [k, sess] of Object.entries(this.data.sessions || {})) {
      if (sess.userId !== userId) continue;
      if (k === keyOrId || k.slice(0,16) === keyOrId) {
        if (k === currentKey) return { ok:false, error:'Use log out for this device.' };
        delete this.data.sessions[k];
        this.save();
        return { ok:true };
      }
    }
    return { ok:false, error:'Session not found.' };
  }

  revokeOtherSessions(userId, currentToken) {
    const currentKey = currentToken ? hashToken(String(currentToken)) : '';
    let count = 0;
    for (const [k, sess] of Object.entries(this.data.sessions || {})) {
      if (sess.userId === userId && k !== currentKey) { delete this.data.sessions[k]; count++; }
    }
    this.save();
    return { ok:true, count };
  }

  // ---------- friends ----------
  areFriends(a, b) {
    const ua = this.getUser(a);
    return !!(ua && ua.friends.includes(b));
  }

  getFriends(userId) {
    const user = this.getUser(userId);
    if (!user) return [];
    return user.friends.map((id) => this.getUser(id)).filter(Boolean);
  }

  pendingRequestBetween(a, b) {
    return this.data.requests.find(
      (r) => (r.from === a && r.to === b) || (r.from === b && r.to === a)
    );
  }

  sendFriendRequest(fromId, toId) {
    if (fromId === toId) return { ok: false, error: 'You cannot add yourself.' };
    const from = this.getUser(fromId);
    const to = this.getUser(toId);
    if (!from || !to) return { ok: false, error: 'Player not found.' };
    if (this.areFriends(fromId, toId)) return { ok: false, error: 'You are already friends.' };
    const existing = this.pendingRequestBetween(fromId, toId);
    if (existing) {
      if (existing.from === fromId) return { ok: false, error: 'Request already sent.' };
      return { ok: false, error: 'This player already sent you a request — check your requests.' };
    }
    const request = { id: uid('r_'), from: fromId, to: toId, createdAt: Date.now() };
    this.data.requests.push(request);
    this.save();
    return { ok: true, request };
  }

  respondFriendRequest(requestId, userId, accept) {
    const idx = this.data.requests.findIndex((r) => r.id === requestId && r.to === userId);
    if (idx === -1) return { ok: false, error: 'Request not found.' };
    const request = this.data.requests[idx];
    this.data.requests.splice(idx, 1);
    if (accept) {
      const a = this.getUser(request.from);
      const b = this.getUser(request.to);
      if (!a || !b) return { ok: false, error: 'Player no longer exists.' };
      if (!a.friends.includes(b.id)) a.friends.push(b.id);
      if (!b.friends.includes(a.id)) b.friends.push(a.id);
      this.save();
      return { ok: true, accepted: true, friend: publicUser(b) };
    }
    this.save();
    return { ok: true, accepted: false };
  }

  removeFriend(userId, otherId) {
    const a = this.getUser(userId);
    const b = this.getUser(otherId);
    if (!a || !b) return { ok: false, error: 'Player not found.' };
    a.friends = a.friends.filter((id) => id !== otherId);
    b.friends = b.friends.filter((id) => id !== userId);
    this.data.requests = this.data.requests.filter(
      (r) => !((r.from === userId && r.to === otherId) || (r.from === otherId && r.to === userId))
    );
    this.save();
    return { ok: true };
  }

  incomingRequests(userId) {
    return this.data.requests
      .filter((r) => r.to === userId)
      .sort((a, b) => b.createdAt - a.createdAt)
      .map((r) => {
        const from = this.getUser(r.from);
        return from ? { id: r.id, createdAt: r.createdAt, user: publicUser(from) } : null;
      })
      .filter(Boolean);
  }

  outgoingRequests(userId) {
    return this.data.requests
      .filter((r) => r.from === userId)
      .map((r) => {
        const to = this.getUser(r.to);
        return to ? { id: r.id, createdAt: r.createdAt, user: publicUser(to) } : null;
      })
      .filter(Boolean);
  }

  // ---------- progression ----------
  addWalletTx(user, type, amount, currency, note) {
    user.walletTx = user.walletTx || [];
    user.walletTx.unshift({ id: uid('tx_'), type, amount, currency, note, at: Date.now() });
    if (user.walletTx.length > 100) user.walletTx = user.walletTx.slice(0, 100);
  }

  award(userId, xp = 0, coins = 0, points = 0) {
    const user = this.getUser(userId);
    if (!user) return null;
    const before = levelFromXp(user.xp).level;
    user.xp = Math.max(0, (user.xp || 0) + Math.max(0, Math.round(xp)));
    user.coins = Math.max(0, (user.coins || 0) + Math.round(coins));
    const after = levelFromXp(user.xp).level;
    this.save();
    return { xp: Math.round(xp), coins: Math.round(coins), levelBefore: before, levelAfter: after, levelUp: after > before };
  }

  recordResult(userId, gameId, outcome, score = 0) {
    const user = this.getUser(userId);
    if (!user || !GAME_IDS.includes(gameId)) return null;
    const total = user.stats.total;
    total.matches += 1;
    if (outcome === 'win') total.wins += 1;
    else if (outcome === 'loss') total.losses += 1;
    else if (outcome === 'draw') total.draws += 1;
    const gs = user.stats.games[gameId] || emptyGameStats();
    gs.plays += 1;
    gs.lastPlayed = Date.now();
    if (outcome === 'win') gs.wins += 1;
    else if (outcome === 'loss') gs.losses += 1;
    else if (outcome === 'draw') gs.draws += 1;
    if (Number.isFinite(score) && score > (gs.best || 0)) gs.best = Math.floor(score);
    user.stats.games[gameId] = gs;
    user.lastSeen = Date.now();
    this.save();
    return gs;
  }

  addMatch(match) {
    this.data.matches.push(match);
    if (this.data.matches.length > MAX_MATCHES) {
      this.data.matches = this.data.matches.slice(-MAX_MATCHES);
    }
    this.save();
  }

  matchesFor(userId, limit = 20) {
    return this.data.matches
      .filter((m) => m.players && m.players.includes(userId))
      .slice(-limit)
      .reverse();
  }

  // Returns array of achievement definitions newly unlocked.
  checkAchievements(userId, ctx = {}) {
    const user = this.getUser(userId);
    if (!user) return [];
    const unlocked = [];
    const have = (id) => !!user.achievements[id];
    const win = (id) => {
      user.achievements[id] = Date.now();
      unlocked.push(ACHIEVEMENTS.find((a) => a.id === id));
    };
    const total = user.stats.total;
    if (!have('first_win') && total.wins >= 1) win('first_win');
    if (!have('wins_5') && total.wins >= 5) win('wins_5');
    if (!have('wins_25') && total.wins >= 25) win('wins_25');
    if (!have('wins_100') && total.wins >= 100) win('wins_100');
    if (!have('play_10') && total.matches >= 10) win('play_10');
    if (!have('play_all')) {
      const playedAll = GAME_IDS.every((id) => (user.stats.games[id]?.plays || 0) > 0);
      if (playedAll) win('play_all');
    }
    if (!have('friend_1') && user.friends.length >= 1) win('friend_1');
    if (!have('friends_5') && user.friends.length >= 5) win('friends_5');
    const level = levelFromXp(user.xp).level;
    if (!have('level_5') && level >= 5) win('level_5');
    if (!have('level_10') && level >= 10) win('level_10');
    if (!have('snake_500') && (user.stats.games.snake?.best || 0) >= 500) win('snake_500');
    if (!have('g2048_2048') && ((user.stats.games.g2048?.best || 0) >= 2048 || ctx.tile2048)) win('g2048_2048');
    if (!have('trivia_perfect') && (user.stats.games.trivia?.best || 0) >= 10) win('trivia_perfect');
    if (!have('memory_fast') && ctx.achievement === 'memory_fast') win('memory_fast');
    if (!have('reaction_250') && ctx.achievement === 'reaction_250') win('reaction_250');
    if (!have('daily_7') && (user.daily?.streak || 0) >= 7) win('daily_7');
    if (unlocked.length) {
      let coins = 0;
      let xp = 0;
      for (const a of unlocked) {
        coins += a.coins || 0;
        xp += a.xp || 0;
        user.achievements[a.id] = Date.now();
      }
      this.award(userId, xp, coins);
      this.save();
    }
    return unlocked;
  }

  claimDaily(userId) {
    const user = this.getUser(userId);
    if (!user) return { ok: false, error: 'Not found.' };
    const today = todayKey();
    if (user.daily.date === today) return { ok: false, error: 'Already claimed today.' };
    user.daily.streak = user.daily.date === yesterdayKey() ? (user.daily.streak || 0) + 1 : 1;
    user.daily.date = today;
    const coins = 40 + Math.min(user.daily.streak, 7) * 10;
    const xp = 20;
    const points = 10 + Math.min(user.daily.streak, 7) * 2;
    const reward = this.award(userId, xp, coins, points);
    const achievements = this.checkAchievements(userId);
    this.save();
    return { ok: true, coins, xp, streak: user.daily.streak, reward, achievements };
  }

  purchaseCosmetic(userId, itemId) {
    const user = this.getUser(userId);
    if (!user) return { ok: false, error: 'User not found.' };
    const item = SHOP_ITEMS.find((i) => i.id === itemId);
    if (!item) return { ok: false, error: 'Item not found.' };
    user.ownedCosmetics = user.ownedCosmetics || [];
    if (user.ownedCosmetics.includes(item.id)) return { ok: false, error: 'You already own this item.' };
    if ((user.coins || 0) < item.price) return { ok: false, error: 'Not enough coins.' };
    user.coins -= item.price;
    user.ownedCosmetics.push(item.id);
    this.save();
    return { ok: true, item, coins: user.coins };
  }

  equipCosmetic(userId, itemId) {
    const user = this.getUser(userId);
    if (!user) return { ok: false, error: 'User not found.' };
    const item = SHOP_ITEMS.find((i) => i.id === itemId);
    if (!item) return { ok: false, error: 'Item not found.' };
    if (!(user.ownedCosmetics || []).includes(item.id)) return { ok: false, error: 'Buy this item first.' };
    user.equipped = user.equipped || { frame: 'default', title: '' };
    if (item.type === 'avatar') user.avatar = item.value;
    if (item.type === 'color') user.color = item.value;
    if (item.type === 'frame') user.equipped.frame = item.value;
    if (item.type === 'title') { user.title = item.value; user.equipped.title = item.value; }
    this.save();
    return { ok: true, user };
  }

  blockUser(userId, targetId) {
    const user = this.getUser(userId);
    if (!user || !this.getUser(targetId)) return { ok: false, error: 'User not found.' };
    if (userId === targetId) return { ok: false, error: 'You cannot block yourself.' };
    user.blocks = user.blocks || [];
    if (!user.blocks.includes(targetId)) user.blocks.push(targetId);
    user.friends = (user.friends || []).filter((id) => id !== targetId);
    const target = this.getUser(targetId);
    if (target) target.friends = (target.friends || []).filter((id) => id !== userId);
    this.data.requests = (this.data.requests || []).filter((r) => !((r.from === userId && r.to === targetId) || (r.from === targetId && r.to === userId)));
    this.save();
    return { ok: true };
  }

  unblockUser(userId, targetId) {
    const user = this.getUser(userId);
    if (!user) return { ok: false, error: 'User not found.' };
    user.blocks = (user.blocks || []).filter((id) => id !== targetId);
    this.save();
    return { ok: true };
  }

  isBlocked(a, b) {
    const ua = this.getUser(a); const ub = this.getUser(b);
    return !!((ua?.blocks || []).includes(b) || (ub?.blocks || []).includes(a));
  }

  addMessage(from, to, text) {
    if (this.isBlocked(from, to)) return { ok: false, error: 'Cannot message this user.' };
    if (!this.areFriends(from, to)) return { ok: false, error: 'You can only message friends.' };
    const msg = { id: uid('msg_'), from, to, text: String(text || '').slice(0, 500), at: Date.now(), read: false };
    this.data.messages = this.data.messages || [];
    this.data.messages.push(msg);
    if (this.data.messages.length > 5000) this.data.messages = this.data.messages.slice(-5000);
    this.save();
    return { ok: true, message: msg };
  }

  inboxFor(userId, limit = 100) {
    const msgs = (this.data.messages || []).filter((m) => m.from === userId || m.to === userId);
    msgs.sort((a,b) => b.at - a.at);
    return msgs.slice(0, limit).map((m) => ({
      ...m,
      fromUser: publicUser(this.getUser(m.from)),
      toUser: publicUser(this.getUser(m.to))
    }));
  }

  markRead(userId, otherId) {
    for (const m of (this.data.messages || [])) {
      if (m.to === userId && m.from === otherId) m.read = true;
    }
    this.save();
  }

  reportUser(from, targetId, reason) {
    if (!this.getUser(targetId)) return { ok: false, error: 'User not found.' };
    this.data.reports = this.data.reports || [];
    this.data.reports.push({ id: uid('rep_'), from, targetId, reason: String(reason || '').slice(0, 500), at: Date.now() });
    if (this.data.reports.length > 2000) this.data.reports = this.data.reports.slice(-2000);
    this.save();
    return { ok: true };
  }

  applyElo(winnerId, loserId, draw = false) {
    const w = this.getUser(winnerId); const l = this.getUser(loserId);
    if (!w || !l) return null;
    const rw = typeof w.rating === 'number' ? w.rating : 1000;
    const rl = typeof l.rating === 'number' ? l.rating : 1000;
    const ew = 1 / (1 + Math.pow(10, (rl - rw) / 400));
    const el = 1 - ew;
    const sw = draw ? 0.5 : 1;
    const sl = draw ? 0.5 : 0;
    const K = 24;
    w.rating = Math.round(rw + K * (sw - ew));
    l.rating = Math.round(rl + K * (sl - el));
    this.save();
    return { winnerRating: w.rating, loserRating: l.rating };
  }

  addPushSubscription(userId, subscription) {
    this.data.pushSubscriptions = this.data.pushSubscriptions || [];
    const endpoint = subscription?.endpoint;
    if (!endpoint) return { ok: false, error: 'Invalid subscription.' };
    this.data.pushSubscriptions = this.data.pushSubscriptions.filter((s) => s.endpoint !== endpoint);
    this.data.pushSubscriptions.push({ userId, subscription, createdAt: Date.now() });
    this.save();
    return { ok: true };
  }

  removePushSubscription(userId, endpoint) {
    this.data.pushSubscriptions = (this.data.pushSubscriptions || []).filter((s) => !(s.userId === userId && s.endpoint === endpoint));
    this.save();
    return { ok: true };
  }

  buyCard(userId, cardId, currency='coins') {
    const user = this.getUser(userId);
    if (!user) return { ok:false, error:'User not found.' };
    const card = CARD_ITEMS.find(c=>c.id===cardId);
    if (!card) return { ok:false, error:'Card not found.' };
    user.cards = user.cards || [];
    if (user.cards.find(c=>c.id===cardId)) return { ok:false, error:'You already own this card.' };
    if (currency === 'points') {
      if ((user.forgePoints||0) < (card.pricePoints||0) || !card.pricePoints) return { ok:false, error:'Not enough Forge Points.' };
      user.forgePoints -= card.pricePoints;
      this.addWalletTx(user,'spend',card.pricePoints,'points',`Bought card: ${card.name}`);
    } else {
      if ((user.coins||0) < card.priceCoins) return { ok:false, error:'Not enough Forge Coins.' };
      user.coins -= card.priceCoins;
      this.addWalletTx(user,'spend',card.priceCoins,'coins',`Bought card: ${card.name}`);
    }
    user.cards.push({ id: card.id, name: card.name, rarity: card.rarity, art: card.art, perk: card.perk, obtainedAt: Date.now() });
    this.save();
    return { ok:true, card, coins:user.coins, forgePoints:user.forgePoints, cards:user.cards };
  }

  walletFor(userId) {
    const user = this.getUser(userId);
    if (!user) return null;
    this._ensureWalletCards(user);
    return { coins: user.coins||0, forgePoints: user.forgePoints||0, cards: user.cards||[], transactions: (user.walletTx||[]).slice(0,30), catalog: CARD_ITEMS, cardProfile: user.cardProfile || { name: user.username || 'Player' }, walletCards: user.walletCards||[], activeCardId: user.activeCardId||null, maxWalletCards: 10 };
  }

  topUpWallet(userId, coins=0, points=0, note='Wallet top up') {
    const user = this.getUser(userId);
    if (!user) return { ok:false, error:'User not found.' };
    coins = Math.max(0, Math.min(100000, Math.floor(Number(coins)||0)));
    points = Math.max(0, Math.min(100000, Math.floor(Number(points)||0)));
    if (!coins && !points) return { ok:false, error:'Enter coins or points to add.' };
    if (coins) { user.coins = (user.coins||0) + coins; this.addWalletTx(user,'earn',coins,'coins',note); }
    if (points) { user.forgePoints = (user.forgePoints||0) + points; this.addWalletTx(user,'earn',points,'points',note); }
    this.save();
    return { ok:true, coins:user.coins||0, forgePoints:user.forgePoints||0 };
  }

  _ensureWalletCards(user){
    if (!Array.isArray(user.walletCards)) {
      const base = user.cardProfile || { name:user.username||'Player', pin:'1234', password:'playforge', activated:false, activatedAt:null, cardNumber:null };
      user.walletCards = [{
        id: 'card_' + Math.random().toString(36).slice(2,10),
        walletId: 'PFW-' + Math.random().toString(36).toUpperCase().slice(2,6) + '-' + String(Math.floor(1000+Math.random()*9000)),
        name: String(base.name || user.username || 'Player').slice(0,24),
        pin: String(base.pin || '1234').slice(0,6),
        password: String(base.password || 'playforge').slice(0,32),
        activated: !!base.activated,
        activatedAt: base.activatedAt || null,
        cardNumber: base.cardNumber || ('5284 1900 ' + String(Math.floor(1000+Math.random()*9000)) + ' ' + String(Math.floor(1000+Math.random()*9000))),
        tracked: true,
        status: base.activated ? 'ACTIVE' : 'TEMPORARILY LOCKED',
        statusHistory: [{ status: base.activated ? 'ACTIVE' : 'TEMPORARILY LOCKED', at: Date.now(), note: 'Card created' }],
        incidents: [],
        locationEvents: []
      }];
    }
    user.walletCards = user.walletCards.slice(0,10).map(c => {
      c.walletId = c.walletId || ('PFW-' + Math.random().toString(36).toUpperCase().slice(2,6) + '-' + String(Math.floor(1000+Math.random()*9000)));
      c.status = c.status || (c.stolen ? 'STOLEN' : c.lost ? 'LOST' : (c.activated ? 'ACTIVE' : 'TEMPORARILY LOCKED'));
      c.statusHistory = Array.isArray(c.statusHistory) ? c.statusHistory : [{ status:c.status, at:Date.now(), note:'Status initialized' }];
      c.incidents = Array.isArray(c.incidents) ? c.incidents : [];
      c.locationEvents = Array.isArray(c.locationEvents) ? c.locationEvents : [];
      c.usbTrackerId = c.usbTrackerId || ('USB-' + Math.random().toString(36).toUpperCase().slice(2,8));
      c.usbSecret = c.usbSecret || Math.random().toString(36).slice(2,10);
      c.tracked = c.tracked !== false;
      return c;
    });
    user.activeCardId = user.activeCardId || (user.walletCards[0] && user.walletCards[0].id) || null;
    const active = user.walletCards.find(c=>c.id===user.activeCardId) || user.walletCards[0] || null;
    if (active) { user.activeCardId = active.id; user.cardProfile = { name:active.name, pin:active.pin, password:active.password, activated:!!active.activated, activatedAt:active.activatedAt||null, cardNumber:active.cardNumber, walletId:active.walletId, status:active.status }; }
    return user.walletCards;
  }

  setCardProfile(userId, profile={}) {
    const user = this.getUser(userId);
    if (!user) return { ok:false, error:'User not found.' };
    const cards = this._ensureWalletCards(user);
    const card = cards.find(c=>c.id === profile.cardId) || cards.find(c=>c.id===user.activeCardId) || cards[0];
    if (!card) return { ok:false, error:'No card found.' };
    card.name = String(profile.name || card.name || user.username || 'Player').slice(0,24);
    card.pin = String(profile.pin ?? card.pin ?? '1234').replace(/\D/g,'').slice(0,6) || '1234';
    card.password = String(profile.password ?? card.password ?? 'playforge').slice(0,32) || 'playforge';
    user.activeCardId = card.id;
    this._ensureWalletCards(user);
    this.save();
    return { ok:true, cardProfile: user.cardProfile, walletCards: user.walletCards, activeCardId: user.activeCardId };
  }

  activateCard(userId, cardId=null) {
    const user = this.getUser(userId);
    if (!user) return { ok:false, error:'User not found.' };
    const cards = this._ensureWalletCards(user);
    let card = cardId ? cards.find(c=>c.id===cardId) : null;
    if (!card) {
      if (cards.length >= 10) return { ok:false, error:'Max 10 credit cards reached.' };
      const n = cards.length + 1;
      card = {
        id: 'card_' + Math.random().toString(36).slice(2,10),
        name: String((user.cardProfile && user.cardProfile.name) || user.username || 'Player').slice(0,24) + (n>1 ? ' ' + n : ''),
        pin: '1234',
        password: 'playforge',
        activated: true,
        activatedAt: Date.now(),
        cardNumber: ('5284 1900 ' + String(Math.floor(1000+Math.random()*9000)) + ' ' + String(Math.floor(1000+Math.random()*9000))),
        tracked: true
      };
      cards.push(card);
    } else {
      card.activated = true;
      card.activatedAt = card.activatedAt || Date.now();
      card.tracked = true;
    }
    user.activeCardId = card.id;
    this._ensureWalletCards(user);
    this.save();
    return { ok:true, cardProfile: user.cardProfile, walletCards: user.walletCards, activeCardId: user.activeCardId };
  }


  _pushCardHistory(card, status, note, meta={}) {
    card.statusHistory = Array.isArray(card.statusHistory) ? card.statusHistory : [];
    card.statusHistory.unshift({ status, at: Date.now(), note: String(note||'').slice(0,200), ...meta });
    card.statusHistory = card.statusHistory.slice(0,100);
  }

  _pushSecurityEvent(user, event) {
    user.securityEvents = Array.isArray(user.securityEvents) ? user.securityEvents : [];
    user.securityEvents.unshift({ id:'sec_' + Math.random().toString(36).slice(2,10), at: Date.now(), ...event });
    user.securityEvents = user.securityEvents.slice(0,200);
    this.data.securityEvents = Array.isArray(this.data.securityEvents) ? this.data.securityEvents : [];
    this.data.securityEvents.unshift({ userId:user.id, username:user.username, ...user.securityEvents[0] });
    this.data.securityEvents = this.data.securityEvents.slice(0,500);
  }

  _pushNotification(user, n) {
    user.notifications = Array.isArray(user.notifications) ? user.notifications : [];
    const item = { id:'ntf_' + Math.random().toString(36).slice(2,10), at:Date.now(), read:false, ...n };
    user.notifications.unshift(item);
    user.notifications = user.notifications.slice(0,200);
    return item;
  }

  setCardStatus(userId, cardId, status, note='', meta={}) {
    const user = this.getUser(userId);
    if (!user) return { ok:false, error:'User not found.' };
    const cards = this._ensureWalletCards(user);
    const card = cards.find(c=>c.id===cardId) || cards.find(c=>c.id===user.activeCardId) || cards[0];
    if (!card) return { ok:false, error:'No card found.' };
    const allowed = ['ACTIVE','TEMPORARILY LOCKED','LOST','STOLEN','RECOVERED','DEACTIVATED','REPLACED'];
    if (!allowed.includes(status)) return { ok:false, error:'Invalid status.' };
    card.status = status;
    card.activated = status === 'ACTIVE' || status === 'RECOVERED';
    card.lost = status === 'LOST';
    card.stolen = status === 'STOLEN';
    card.tracked = true;
    if (status === 'LOST' || status === 'STOLEN') { card.blockedFromSimulatedTransactions = true; card.incidentAt = Date.now(); }
    if (status === 'ACTIVE' || status === 'RECOVERED') { card.blockedFromSimulatedTransactions = false; }
    if (status === 'DEACTIVATED' || status === 'REPLACED') { card.blockedFromSimulatedTransactions = true; }
    this._pushCardHistory(card, status, note, meta);
    const priority = status === 'STOLEN' ? 'critical' : (status === 'LOST' ? 'high' : 'normal');
    this._pushSecurityEvent(user, { type:'card_status', priority, cardId:card.id, walletId:card.walletId, status, note:String(note||'').slice(0,200) });
    this._pushNotification(user, { type:'security', priority, title:'PlayForge Wallet Security Alert', message: (card.walletId||'Card') + ' status: ' + status + (note?(' — '+String(note).slice(0,120)):'') , cardId:card.id, status });
    this.save();
    return { ok:true, card, cards:user.walletCards, activeCardId:user.activeCardId, cardProfile:user.cardProfile };
  }

  reportCardIncident(userId, payload={}) {
    const user = this.getUser(userId);
    if (!user) return { ok:false, error:'User not found.' };
    const cards = this._ensureWalletCards(user);
    const card = cards.find(c=>c.id===payload.cardId) || cards.find(c=>c.id===user.activeCardId) || cards[0];
    if (!card) return { ok:false, error:'No card found.' };
    const kind = String(payload.kind||'').toUpperCase();
    const status = kind === 'STOLEN' ? 'STOLEN' : kind === 'LOST' ? 'LOST' : kind === 'RECOVERED' ? 'RECOVERED' : null;
    if (!status) return { ok:false, error:'Invalid incident type.' };
    const where = String(payload.where||'').slice(0,160);
    const source = payload.source === 'device' ? 'USER_AUTHORISED_DEVICE_LOCATION' : (payload.source === 'simulated' ? 'SIMULATED_TRANSACTION_LOCATION' : 'USER_SUBMITTED_REPORT');
    const loc = (payload.lat!=null && payload.lon!=null) ? { lat:Number(payload.lat), lon:Number(payload.lon), accuracy: payload.accuracy!=null?Number(payload.accuracy):null } : null;
    const incident = { id:'inc_' + Math.random().toString(36).slice(2,10), kind:status, at:Date.now(), where, source, location:loc, note:String(payload.note||'').slice(0,200) };
    card.incidents = Array.isArray(card.incidents)?card.incidents:[];
    card.incidents.unshift(incident);
    card.incidents = card.incidents.slice(0,100);
    if (loc) {
      card.locationEvents = Array.isArray(card.locationEvents)?card.locationEvents:[];
      card.locationEvents.unshift({ id:'loc_' + Math.random().toString(36).slice(2,10), type:status, at:incident.at, source, lat:loc.lat, lon:loc.lon, accuracy:loc.accuracy, label:where||status });
      card.locationEvents = card.locationEvents.slice(0,200);
      card.lastLocation = { ...loc, at: incident.at, deviceName: source };
    }
    const r = this.setCardStatus(userId, card.id, status, where || status, { incidentId: incident.id, source });
    if (!r.ok) return r;
    // attach incident to latest history
    return { ok:true, incident, card:r.card, cards:r.cards, notification:r.card && (user.notifications||[])[0] || null };
  }

  recordUsbCheckin(payload={}) {
    const trackerId = String(payload.trackerId||'').trim();
    const secret = String(payload.secret||'').trim();
    if(!trackerId) return { ok:false, error:'Missing trackerId.' };
    for(const user of Object.values(this.data.users||{})){
      this._ensureWalletCards(user);
      const card = (user.walletCards||[]).find(c=>c.usbTrackerId===trackerId);
      if(!card) continue;
      if(secret && card.usbSecret && secret !== card.usbSecret) return { ok:false, error:'Invalid tracker secret.' };
      const loc = (payload.lat!=null && payload.lon!=null) ? { lat:Number(payload.lat), lon:Number(payload.lon), accuracy: payload.accuracy!=null?Number(payload.accuracy):null } : null;
      const event = { id:'usb_' + Math.random().toString(36).slice(2,10), type:'USB_CHECKIN', at:Date.now(), source:'USB_DEVICE_CHECKIN', lat:loc?.lat, lon:loc?.lon, accuracy:loc?.accuracy, label:String(payload.label||'USB check-in').slice(0,120), deviceName:String(payload.deviceName||'USB device').slice(0,60) };
      card.locationEvents = Array.isArray(card.locationEvents)?card.locationEvents:[];
      card.locationEvents.unshift(event);
      card.locationEvents = card.locationEvents.slice(0,200);
      if(loc) card.lastLocation = { lat:loc.lat, lon:loc.lon, accuracy:loc.accuracy, at:event.at, deviceName:'USB device' };
      card.lastUsbCheckinAt = event.at;
      this._pushSecurityEvent(user, { type:'usb_checkin', priority:'normal', cardId:card.id, walletId:card.walletId, status:card.status, note:'USB check-in recorded' });
      this._pushNotification(user, { type:'tracking', priority:'normal', title:'PlayForge USB Tracker', message:(card.walletId||card.name)+' USB check-in recorded.', cardId:card.id });
      this.save();
      return { ok:true, cardId:card.id, walletId:card.walletId, status:card.status, event };
    }
    return { ok:false, error:'Tracker not found.' };
  }

  listNotifications(userId) {
    const user = this.getUser(userId); if (!user) return null;
    user.notifications = Array.isArray(user.notifications)?user.notifications:[];
    return { ok:true, notifications:user.notifications.slice(0,100) };
  }
  markNotificationRead(userId, id) {
    const user = this.getUser(userId); if (!user) return { ok:false, error:'User not found.' };
    const n = (user.notifications||[]).find(x=>x.id===id); if(!n) return { ok:false, error:'Not found.' };
    n.read = true; this.save(); return { ok:true };
  }

  _paymentsDb() {
    this.data.payments = this.data.payments || { fulfilled: {} };
    this.data.payments.fulfilled = this.data.payments.fulfilled || {};
    return this.data.payments;
  }

  isPaymentFulfilled(sessionId) {
    if (!sessionId) return false;
    const db = this._paymentsDb();
    return !!db.fulfilled[String(sessionId)];
  }

  fulfillGoSoPay(userId, { sessionId, target = 'wallet', coins = 0, amountCents = 0, currency = 'usd' } = {}) {
    const user = this.getUser(userId);
    if (!user) return { ok: false, error: 'User not found.' };
    sessionId = String(sessionId || '').trim();
    if (!sessionId) return { ok: false, error: 'Missing payment session.' };
    const db = this._paymentsDb();
    if (db.fulfilled[sessionId]) {
      return { ok: true, alreadyFulfilled: true, fulfillment: db.fulfilled[sessionId], coins: user.coins || 0, bank: user.bank || { balance: 0, transactions: [] } };
    }
    coins = Math.max(0, Math.min(100000, Math.floor(Number(coins) || 0)));
    amountCents = Math.max(0, Math.floor(Number(amountCents) || 0));
    const normalizedTarget = target === 'bank' ? 'bank' : 'wallet';
    if (!coins) return { ok: false, error: 'Invalid coin amount.' };

    if (normalizedTarget === 'bank') {
      user.bank = user.bank || { balance: 0, pin: '', transactions: [] };
      user.bank.transactions = user.bank.transactions || [];
      user.bank.balance = (user.bank.balance || 0) + coins;
      user.bank.transactions.unshift({ type: 'deposit', amount: coins, at: Date.now(), note: `GoSo Pay deposit (${currency.toUpperCase()} ${(amountCents / 100).toFixed(2)})`, source: 'goso-pay', sessionId });
      user.bank.transactions = user.bank.transactions.slice(0, 100);
      this.addWalletTx(user, 'earn', coins, 'coins', `GoSo Pay added to bank (${currency.toUpperCase()} ${(amountCents / 100).toFixed(2)})`);
    } else {
      user.coins = (user.coins || 0) + coins;
      this.addWalletTx(user, 'earn', coins, 'coins', `GoSo Pay purchase (${currency.toUpperCase()} ${(amountCents / 100).toFixed(2)})`);
    }

    const fulfillment = { sessionId, userId, target: normalizedTarget, coins, amountCents, currency, at: Date.now(), provider: 'stripe', brand: 'GoSo Pay' };
    db.fulfilled[sessionId] = fulfillment;
    this.save();
    return { ok: true, alreadyFulfilled: false, fulfillment, coins: user.coins || 0, bank: user.bank || { balance: 0, transactions: [] } };
  }

  bankFor(userId) {
    const user = this.getUser(userId);
    if (!user) return null;
    user.bank = user.bank || { balance:0, pin:'', transactions:[] };
    user.bank.transactions = user.bank.transactions || [];
    return { ok:true, bank:user.bank, coins:user.coins||0, forgePoints:user.forgePoints||0, walletCards:user.walletCards||[] };
  }

  bankDeposit(userId, amount) {
    const user = this.getUser(userId);
    if (!user) return { ok:false, error:'User not found.' };
    const v = Math.max(0, Math.floor(Number(amount)||0));
    if (!v || v > 100000) return { ok:false, error:'Amount must be between 1 and 100000.' };
    if ((user.coins||0) < v) return { ok:false, error:'Not enough Forge Coins.' };
    user.coins -= v;
    user.bank = user.bank || { balance:0, pin:'', transactions:[] };
    user.bank.balance = (user.bank.balance||0) + v;
    user.bank.transactions = user.bank.transactions || [];
    user.bank.transactions.unshift({ type:'deposit', amount:v, at:Date.now() });
    user.bank.transactions = user.bank.transactions.slice(0,100);
    this.save();
    return { ok:true, bank:user.bank, coins:user.coins };
  }

  bankWithdraw(userId, amount) {
    const user = this.getUser(userId);
    if (!user) return { ok:false, error:'User not found.' };
    const v = Math.max(0, Math.floor(Number(amount)||0));
    if (!v || v > 100000) return { ok:false, error:'Amount must be between 1 and 100000.' };
    user.bank = user.bank || { balance:0, pin:'', transactions:[] };
    if ((user.bank.balance||0) < v) return { ok:false, error:'Not enough bank balance.' };
    user.bank.balance -= v;
    user.coins = (user.coins||0) + v;
    user.bank.transactions = user.bank.transactions || [];
    user.bank.transactions.unshift({ type:'withdraw', amount:v, at:Date.now() });
    user.bank.transactions = user.bank.transactions.slice(0,100);
    this.save();
    return { ok:true, bank:user.bank, coins:user.coins };
  }

  bankTransfer(userId, toLogin, amount) {
    const user = this.getUser(userId);
    if (!user) return { ok:false, error:'User not found.' };
    const target = this.getUserByLogin(String(toLogin||'').trim());
    if (!target) return { ok:false, error:'Recipient not found.' };
    if (target.id === user.id) return { ok:false, error:'Cannot transfer to yourself.' };
    const v = Math.max(0, Math.floor(Number(amount)||0));
    if (!v || v > 100000) return { ok:false, error:'Amount must be between 1 and 100000.' };
    user.bank = user.bank || { balance:0, pin:'', transactions:[] };
    if ((user.bank.balance||0) < v) return { ok:false, error:'Not enough bank balance.' };
    target.bank = target.bank || { balance:0, pin:'', transactions:[] };
    user.bank.balance -= v;
    target.bank.balance = (target.bank.balance||0) + v;
    user.bank.transactions = user.bank.transactions || [];
    target.bank.transactions = target.bank.transactions || [];
    user.bank.transactions.unshift({ type:'transfer-out', amount:v, to:target.username, at:Date.now() });
    target.bank.transactions.unshift({ type:'transfer-in', amount:v, from:user.username, at:Date.now() });
    user.bank.transactions = user.bank.transactions.slice(0,100);
    target.bank.transactions = target.bank.transactions.slice(0,100);
    this.save();
    return { ok:true, bank:user.bank };
  }

  bankSetPin(userId, pin) {
    const user = this.getUser(userId);
    if (!user) return { ok:false, error:'User not found.' };
    user.bank = user.bank || { balance:0, pin:'', transactions:[] };
    user.bank.pin = String(pin||'').replace(/\D/g,'').slice(0,6);
    this.save();
    return { ok:true, bank:user.bank };
  }

  plusFor(userId) {
    const user = this.getUser(userId);
    if (!user) return null;
    return {
      plus: user.plus || { active:false },
      plans: PLUS_PLANS,
      coins: user.coins || 0,
      forgePoints: user.forgePoints || 0,
      cardProfile: user.cardProfile || null
    };
  }

  buyPlus(userId, planId, currency='coins') {
    const user = this.getUser(userId);
    if (!user) return { ok:false, error:'User not found.' };
    const plan = PLUS_PLANS.find(p=>p.id===planId);
    if (!plan) return { ok:false, error:'Plan not found.' };
    const price = currency==='points' ? plan.pricePoints : plan.priceCoins;
    const field = currency==='points' ? 'forgePoints' : 'coins';
    if ((user[field]||0) < price) return { ok:false, error:'Not enough balance.' };
    user[field] -= price;
    user.plus = { active:true, name:plan.name, planId:plan.id, expiresAt: Date.now() + plan.durationDays*86400000, activatedAt: Date.now() };
    this.save();
    return { ok:true, plus:user.plus, coins:user.coins, forgePoints:user.forgePoints };
  }

  trackCardPing(userId, payload={}) {
    const user = this.getUser(userId);
    if (!user) return { ok:false, error:'User not found.' };
    const cards = this._ensureWalletCards(user);
    const card = cards.find(c=>c.id===payload.cardId) || cards.find(c=>c.id===user.activeCardId) || cards[0];
    if (!card) return { ok:false, error:'No card found.' };
    card.lastLocation = { lat:Number(payload.lat), lon:Number(payload.lon), accuracy:Number(payload.accuracy||0)||null, at:Date.now(), deviceName:String(payload.deviceName||'device').slice(0,40) };
    card.trackingEvents = card.trackingEvents || [];
    card.trackingEvents.push({ ...card.lastLocation, type:'ping' });
    if (card.trackingEvents.length > 100) card.trackingEvents = card.trackingEvents.slice(-100);
    card.tracked = true;
    if (typeof payload.lost === 'boolean') card.lost = payload.lost;
    if (typeof payload.stolen === 'boolean') card.stolen = payload.stolen;
    this.save();
    if (card.stolen) this._maybeGithubCardAlert(user, card, 'stolen');
    else if (card.lost) this._maybeGithubCardAlert(user, card, 'lost');
    return { ok:true, card, cards: user.walletCards };
  }

  setCardLost(userId, cardId, lost=true) {
    const user = this.getUser(userId);
    if (!user) return { ok:false, error:'User not found.' };
    const cards = this._ensureWalletCards(user);
    const card = cards.find(c=>c.id===cardId) || cards.find(c=>c.id===user.activeCardId) || cards[0];
    if (!card) return { ok:false, error:'No card found.' };
    card.lost = !!lost;
    card.lostAt = lost ? Date.now() : null;
    card.tracked = true;
    this.save();
    return { ok:true, card, cards: user.walletCards };
  }

  _maybeGithubCardAlert(user, card, status) {
    try {
      const now = Date.now();
      const same = card.lastGithubAlertStatus === status;
      const recent = now - (card.lastGithubAlertAt || 0) < 15 * 60 * 1000;
      if (same && recent) return;
      card.lastGithubAlertStatus = status;
      card.lastGithubAlertAt = now;
      this.save();
      Promise.resolve(githubBridge.notifyCardAlert({ user, card, status, location: card.lastLocation || null })).catch(() => {});
    } catch {}
  }

  getCardTracking(userId) {
    const user = this.getUser(userId);
    if (!user) return null;
    this._ensureWalletCards(user);
    return { ok:true, cards: user.walletCards || [], activeCardId: user.activeCardId || null };
  }
  recentOpponents(userId, limit = 8) {
    const seen = new Set();
    const out = [];
    for (const m of [...(this.data.matches || [])].reverse()) {
      if (!m.players || !m.players.includes(userId)) continue;
      const otherId = m.players.find((p) => p !== userId);
      if (!otherId || seen.has(otherId)) continue;
      seen.add(otherId);
      const u = this.getUser(otherId);
      if (u) out.push({ user: publicUser(u), lastPlayedAt: m.endedAt || m.createdAt || null, gameId: m.gameId });
      if (out.length >= limit) break;
    }
    return out;
  }

  leaderboard(gameId, scope, userId, limit = 50) {
    let users = Object.values(this.data.users);
    if (scope === 'friends' && userId) {
      const me = this.getUser(userId);
      const ids = new Set([userId, ...(me?.friends || [])]);
      users = users.filter((u) => ids.has(u.id));
    }
    const metricUsers = users.map((u) => {
      if (gameId === 'xp') return { user: u, value: u.xp || 0, extra: null };
      if (gameId === 'rating') return { user: u, value: u.rating || 1000, extra: { rating: u.rating || 1000 } };
      const gs = u.stats?.games?.[gameId] || emptyGameStats();
      const metric = ['ttt', 'c4', 'pong', 'reaction', 'rps'].includes(gameId) ? gs.wins : gs.best;
      return { user: u, value: metric || 0, extra: { wins: gs.wins, best: gs.best, plays: gs.plays } };
    });
    metricUsers.sort((a, b) => b.value - a.value || (b.user.xp || 0) - (a.user.xp || 0));
    return metricUsers.slice(0, limit).map((row, i) => ({
      position: i + 1,
      value: row.value,
      extra: row.extra,
      user: publicUser(row.user)
    }));
  }

  statsSummary() {
    const users = Object.values(this.data.users);
    return {
      players: users.length,
      matches: this.data.matches.length,
      online: 0
    };
  }
}

module.exports = {
  Store,
  GAME_IDS,
  ACHIEVEMENTS,
  RANKS,
  SHOP_ITEMS,
  CARD_ITEMS,
  levelFromXp,
  rankFromWins,
  publicUser,
  emptyGameStats,
  uid,
  hashToken,
  todayKey
};
