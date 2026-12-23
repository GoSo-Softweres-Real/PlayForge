import { ACHIEVEMENTS, ACHIEVEMENT_MAP, AVATARS, COLORS, GAMES } from './data.js';
import { levelFromXp, rankFromWins, pick } from './util.js';

const TOKEN_KEY = 'pf_token';
const SERVER_KEY = 'pf_server';
const LOCAL_PROFILE_KEY = 'pf_local_profile';

export class ApiError extends Error {
  constructor(message, status = 0, code = '') {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
  }
}

function normalizeServer(url) {
  let value = String(url || '').trim();
  if (!value) return '';
  if (!/^https?:\/\//i.test(value)) value = 'http://' + value;
  value = value.replace(/\/+$/, '');
  if (value.endsWith('/index.html')) value = value.slice(0, -11);
  return value;
}

function detectBase() {
  try {
    const params = new URLSearchParams(location.search);
    const override = params.get('server');
    if (override) localStorage.setItem(SERVER_KEY, normalizeServer(override));
  } catch {}
  const saved = normalizeServer(localStorage.getItem(SERVER_KEY) || '');
  if (saved) return saved;
  if (location.protocol === 'http:' || location.protocol === 'https:') {
    const host = location.hostname;
    if (host && !/appassets\.androidplatform\.net$/i.test(host) && !/github\.io$/i.test(host)) return location.origin;
  }
  // Default auto-connect server for local use only (avoid mixed-content on HTTPS pages).
  const isLocal = /^(localhost|127\.0\.0\.1|0\.0\.0\.0)$/i.test(location.hostname || '');
  if (isLocal || location.protocol === 'http:') return normalizeServer(window.PLAYFORGE_DEFAULT_SERVER || 'http://playforge.local:3000');
  return normalizeServer(window.PLAYFORGE_DEFAULT_SERVER || '');
}

function dateKey(d = new Date()) {
  return d.toISOString().slice(0, 10);
}

function emptyStats() {
  return { total: { wins: 0, losses: 0, draws: 0, matches: 0 }, games: {} };
}

function emptyGameStats() {
  return { plays: 0, wins: 0, losses: 0, draws: 0, best: 0, lastPlayed: 0 };
}

class LocalProfile {
  constructor() {
    this.load();
  }

  load() {
    try {
      const raw = localStorage.getItem(LOCAL_PROFILE_KEY);
      this.data = raw ? JSON.parse(raw) : null;
    } catch {
      this.data = null;
    }
    if (this.data) {
      this.data.stats = this.data.stats || emptyStats();
      this.data.stats.total = this.data.stats.total || { wins: 0, losses: 0, draws: 0, matches: 0 };
      this.data.stats.games = this.data.stats.games || {};
      this.data.achievements = this.data.achievements || {};
      this.data.daily = this.data.daily || { date: '', streak: 0 };
      this.data.matches = this.data.matches || [];
    }
  }

  save() {
    if (this.data) localStorage.setItem(LOCAL_PROFILE_KEY, JSON.stringify(this.data));
  }

  exists() {
    return !!this.data;
  }

  create(username) {
    const name = String(username || '').trim().slice(0, 20) || 'Arcade Hero';
    this.data = {
      id: 'local_' + Math.random().toString(36).slice(2, 9),
      username: name,
      email: '',
      avatar: pick(AVATARS),
      color: pick(COLORS),
      bio: 'Playing offline. Connect a server to challenge the world.',
      title: 'Offline Rookie',
      xp: 0,
      coins: 100,
      createdAt: Date.now(),
      lastSeen: Date.now(),
      friends: [],
      stats: emptyStats(),
      achievements: {},
      daily: { date: '', streak: 0 },
      matches: [],
      offline: true
    };
    this.save();
    return this.data;
  }

  publicSelf() {
    if (!this.data) return null;
    const lvl = levelFromXp(this.data.xp);
    return {
      ...this.data,
      level: lvl.level,
      levelInto: lvl.into,
      levelNeed: lvl.need,
      rank: rankFromWins(this.data.stats.total.wins),
      online: false,
      achievements: Object.keys(this.data.achievements || {})
    };
  }

  award(xp, coins) {
    const before = levelFromXp(this.data.xp).level;
    this.data.xp = Math.max(0, this.data.xp + xp);
    this.data.coins = Math.max(0, this.data.coins + coins);
    const after = levelFromXp(this.data.xp).level;
    this.save();
    return { xp, coins, levelBefore: before, levelAfter: after, levelUp: after > before };
  }

  checkAchievements(ctx = {}) {
    const p = this.data;
    const unlocked = [];
    const have = (id) => !!p.achievements[id];
    const give = (id) => {
      p.achievements[id] = Date.now();
      unlocked.push(ACHIEVEMENT_MAP[id]);
    };
    const total = p.stats.total;
    if (!have('first_win') && total.wins >= 1) give('first_win');
    if (!have('wins_5') && total.wins >= 5) give('wins_5');
    if (!have('wins_25') && total.wins >= 25) give('wins_25');
    if (!have('wins_100') && total.wins >= 100) give('wins_100');
    if (!have('play_10') && total.matches >= 10) give('play_10');
    if (!have('play_all') && GAMES.every((g) => (p.stats.games[g.id]?.plays || 0) > 0)) give('play_all');
    const lvl = levelFromXp(p.xp).level;
    if (!have('level_5') && lvl >= 5) give('level_5');
    if (!have('level_10') && lvl >= 10) give('level_10');
    if (!have('snake_500') && (p.stats.games.snake?.best || 0) >= 500) give('snake_500');
    if (!have('g2048_2048') && ((p.stats.games.g2048?.best || 0) >= 2048 || ctx.tile2048)) give('g2048_2048');
    if (!have('trivia_perfect') && (p.stats.games.trivia?.best || 0) >= 10) give('trivia_perfect');
    if (!have('memory_fast') && ctx.achievement === 'memory_fast') give('memory_fast');
    if (!have('reaction_250') && ctx.achievement === 'reaction_250') give('reaction_250');
    if (!have('daily_7') && (p.daily.streak || 0) >= 7) give('daily_7');
    if (unlocked.length) {
      let coins = 0;
      let xp = 0;
      for (const a of unlocked) {
        coins += a.coins || 0;
        xp += a.xp || 0;
      }
      this.award(xp, coins);
      this.save();
    }
    return unlocked.filter(Boolean);
  }

  record(gameId, outcome, score) {
    const p = this.data;
    p.stats.total.matches += 1;
    if (outcome === 'win') p.stats.total.wins += 1;
    else if (outcome === 'loss') p.stats.total.losses += 1;
    else if (outcome === 'draw') p.stats.total.draws += 1;
    const gs = p.stats.games[gameId] || emptyGameStats();
    gs.plays += 1;
    gs.lastPlayed = Date.now();
    if (outcome === 'win') gs.wins += 1;
    else if (outcome === 'loss') gs.losses += 1;
    else if (outcome === 'draw') gs.draws += 1;
    if (Number.isFinite(score) && score > (gs.best || 0)) gs.best = Math.floor(score);
    p.stats.games[gameId] = gs;
    p.lastSeen = Date.now();
    this.save();
    return gs;
  }
}

class Api {
  constructor() {
    this.base = detectBase();
    this.token = localStorage.getItem(TOKEN_KEY) || '';
    this.mode = this.base ? 'online' : 'offline';
    this.local = new LocalProfile();
    this.health = null;
  }

  setBase(url) {
    this.base = normalizeServer(url);
    if (this.base) localStorage.setItem(SERVER_KEY, this.base);
    else localStorage.removeItem(SERVER_KEY);
    return this.base;
  }

  setToken(token) {
    this.token = token || '';
    if (token) localStorage.setItem(TOKEN_KEY, token);
    else localStorage.removeItem(TOKEN_KEY);
  }

  clearToken() {
    this.setToken('');
  }

  goOffline() {
    this.mode = 'offline';
  }

  goOnline() {
    this.mode = 'online';
  }

  async request(path, options = {}) {
    if (!this.base) throw new ApiError('No server connected.', 0, 'offline');
    const method = options.method || 'GET';
    const headers = {};
    if (options.body !== undefined) headers['Content-Type'] = 'application/json';
    if (this.token) headers.Authorization = 'Bearer ' + this.token;
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), options.timeout || 15000);
    let response;
    try {
      response = await fetch(this.base + path, {
        method,
        headers,
        body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
        signal: controller.signal,
        cache: 'no-store'
      });
    } catch (err) {
      clearTimeout(timeout);
      throw new ApiError(
        err.name === 'AbortError' ? 'The server took too long to respond.' : 'Cannot reach the PlayForge server.',
        0,
        'network'
      );
    }
    clearTimeout(timeout);
    const text = await response.text();
    let data = {};
    if (text) {
      try {
        data = JSON.parse(text);
      } catch {
        data = { error: 'Unexpected server response.' };
      }
    }
    if (!response.ok) {
      if (response.status === 401) this.clearToken();
      throw new ApiError(data.error || 'Request failed (' + response.status + ').', response.status, 'http');
    }
    return data;
  }

  async checkHealth() {
    if (!this.base) return { ok: false, reason: 'offline' };
    try {
      const data = await this.request('/api/health', { timeout: 5000 });
      this.health = data;
      return { ok: true, data };
    } catch (err) {
      return { ok: false, reason: err.message, error: err };
    }
  }

  // ---------- online auth ----------
  async login(login, password) {
    const data = await this.request('/api/auth/login', { method: 'POST', body: { login, password } });
    this.setToken(data.token);
    this.mode = 'online';
    return data;
  }

  async register(payload) {
    const data = await this.request('/api/auth/register', { method: 'POST', body: payload });
    this.setToken(data.token);
    this.mode = 'online';
    return data;
  }

  // Switch to another account by username/email + password, keeping server connected.
  async switchAccount(login, password) {
    if (this.mode === 'offline' || !this.base) throw new ApiError('Connect to a server to switch accounts.');
    const data = await this.request('/api/auth/login', { method:'POST', body:{ login, password } });
    this.setToken(data.token);
    this.mode = 'online';
    return data;
  }

  async bank() { if (this.mode==='offline') { const d=this.local.data||{}; return { ok:true, bank:d.bank||{ balance:0, transactions:[] }, coins:d.coins||0, forgePoints:d.forgePoints||0, walletCards:d.walletCards||[] }; } return this.request('/api/bank'); }
  async bankDeposit(amount) { if (this.mode==='offline') { const d=this.local.data; d.bank=d.bank||{balance:0,transactions:[]}; const v=Math.max(0,Math.floor(Number(amount)||0)); d.bank.balance+=v; d.bank.transactions.unshift({type:'deposit',amount:v,at:Date.now()}); this.local.save(); return {ok:true,bank:d.bank}; } return this.request('/api/bank/deposit', { method:'POST', body:{ amount } }); }
  async bankWithdraw(amount) { if (this.mode==='offline') { const d=this.local.data; d.bank=d.bank||{balance:0,transactions:[]}; const v=Math.max(0,Math.floor(Number(amount)||0)); if((d.bank.balance||0)<v) throw new ApiError('Not enough bank balance.'); d.bank.balance-=v; d.bank.transactions.unshift({type:'withdraw',amount:v,at:Date.now()}); this.local.save(); return {ok:true,bank:d.bank}; } return this.request('/api/bank/withdraw', { method:'POST', body:{ amount } }); }
  async bankTransfer(toLogin, amount) { if (this.mode==='offline') throw new ApiError('Connect to a server to transfer.'); return this.request('/api/bank/transfer', { method:'POST', body:{ toLogin, amount } }); }
  async bankSetPin(pin) { if (this.mode==='offline') { const d=this.local.data; d.bank=d.bank||{balance:0,transactions:[]}; d.bank.pin=String(pin||'').replace(/\D/g,'').slice(0,6); this.local.save(); return {ok:true,bank:d.bank}; } return this.request('/api/bank/pin', { method:'POST', body:{ pin } }); }

  async me() {
    if (this.mode === 'offline') {
      if (!this.local.exists()) throw new ApiError('No offline profile yet.');
      return { user: this.local.publicSelf() };
    }
    return this.request('/api/auth/me');
  }

  async logout() {
    if (this.mode === 'online' && this.base && this.token) {
      try {
        await this.request('/api/auth/logout', { method: 'POST' });
      } catch {}
    }
    this.clearToken();
  }

  continueOffline(name) {
    if (!this.local.exists() || name) this.local.create(name || this.local.data?.username);
    this.mode = 'offline';
    return { user: this.local.publicSelf() };
  }

  localExists() {
    return this.local.exists();
  }

  localName() {
    return this.local.data?.username || '';
  }

  async updateProfile(patch) {
    if (this.mode === 'offline') {
      Object.assign(this.local.data, patch);
      this.local.save();
      return { user: this.local.publicSelf() };
    }
    return this.request('/api/me', { method: 'PATCH', body: patch });
  }

  // ---------- social ----------
  async friends() {
    if (this.mode === 'offline') return { friends: [], incoming: [], outgoing: [] };
    return this.request('/api/friends');
  }

  async searchUsers(q) {
    if (this.mode === 'offline') return { results: [] };
    return this.request('/api/users/search?q=' + encodeURIComponent(q));
  }

  async userProfile(username) {
    if (this.mode === 'offline') {
      if (username === this.local.data?.username) {
        return { user: this.local.publicSelf(), relationship: 'self', recent: [] };
      }
      throw new ApiError('Profiles need a server connection.');
    }
    return this.request('/api/users/' + encodeURIComponent(username));
  }

  async sendFriendRequest(username) {
    if (this.mode === 'offline') throw new ApiError('Connect to a PlayForge server to add friends.');
    return this.request('/api/friends/request', { method: 'POST', body: { username } });
  }

  async respondFriend(requestId, accept) {
    if (this.mode === 'offline') throw new ApiError('Connect to a server first.');
    return this.request('/api/friends/respond', { method: 'POST', body: { requestId, accept } });
  }

  async removeFriend(id) {
    if (this.mode === 'offline') throw new ApiError('Connect to a server first.');
    return this.request('/api/friends/' + encodeURIComponent(id), { method: 'DELETE' });
  }

  async matches(limit = 20) {
    if (this.mode === 'offline') return { matches: this.local.data?.matches || [] };
    return this.request('/api/matches/me?limit=' + limit);
  }

  // ---------- progression ----------
  async soloResult(gameId, outcome, score, meta = {}) {
    if (this.mode === 'offline') {
      const profile = this.local;
      if (!profile.exists()) throw new ApiError('No offline profile.');
      profile.record(gameId, outcome, score);
      const xp = outcome === 'win' ? 30 : outcome === 'draw' ? 15 : outcome === 'score' ? 16 : 8;
      const coins = outcome === 'win' ? 12 : outcome === 'draw' ? 6 : outcome === 'score' ? 8 : 3;
      const reward = profile.award(xp, coins);
      const ctx = {};
      if (gameId === 'memory' && Number(meta.time) > 0 && Number(meta.time) < 45) ctx.achievement = 'memory_fast';
      if (gameId === 'reaction' && Number(meta.reactionMs) > 0 && Number(meta.reactionMs) < 250) ctx.achievement = 'reaction_250';
      if (gameId === 'g2048' && Number(meta.tile) >= 2048) ctx.tile2048 = true;
      const achievements = profile.checkAchievements(ctx);
      const user = profile.publicSelf();
      return {
        user,
        reward,
        achievements,
        best: user.stats.games[gameId]?.best || 0
      };
    }
    return this.request('/api/solo/result', { method: 'POST', body: { gameId, outcome, score, meta } });
  }

  async leaderboard(gameId = 'xp', scope = 'global') {
    if (this.mode === 'offline') {
      const user = this.local.publicSelf();
      if (!user) return { rows: [], metric: gameId === 'xp' ? 'xp' : 'best' };
      const value = gameId === 'xp' ? user.xp : user.stats.games?.[gameId]?.best || 0;
      return {
        gameId,
        scope,
        metric: gameId === 'xp' ? 'xp' : 'best',
        rows: [{ position: 1, value, extra: null, user }]
      };
    }
    return this.request('/api/leaderboard?game=' + encodeURIComponent(gameId) + '&scope=' + scope);
  }

  async dailyStatus() {
    if (this.mode === 'offline') {
      const p = this.local.data;
      const today = dateKey();
      return {
        available: p.daily.date !== today,
        claimedToday: p.daily.date === today,
        streak: p.daily.streak || 0,
        lastClaimed: p.daily.date || null
      };
    }
    return this.request('/api/daily');
  }

  async claimDaily() {
    if (this.mode === 'offline') {
      const p = this.local.data;
      const today = dateKey();
      if (p.daily.date === today) throw new ApiError('Already claimed today.');
      const yesterday = dateKey(new Date(Date.now() - 86400000));
      p.daily.streak = p.daily.date === yesterday ? (p.daily.streak || 0) + 1 : 1;
      p.daily.date = today;
      const coins = 40 + Math.min(p.daily.streak, 7) * 10;
      const reward = this.local.award(20, coins);
      const achievements = this.local.checkAchievements();
      return {
        ok: true,
        coins,
        xp: 20,
        streak: p.daily.streak,
        reward,
        achievements,
        user: this.local.publicSelf()
      };
    }
    return this.request('/api/daily/claim', { method: 'POST' });
  }

  async achievements() {
    if (this.mode === 'offline') {
      const user = this.local.publicSelf();
      return {
        definitions: ACHIEVEMENTS.map((a) => ({
          ...a,
          unlocked: !!user.achievements.includes(a.id),
          unlockedAt: user.achievements.includes(a.id) ? 1 : null
        })),
        unlocked: user.achievements.length,
        total: ACHIEVEMENTS.length
      };
    }
    return this.request('/api/achievements');
  }

  async meta() {
    if (this.mode === 'offline') {
      return {
        achievements: ACHIEVEMENTS,
        avatars: AVATARS,
        colors: COLORS,
        onlineGames: GAMES.filter((g) => g.online).map((g) => g.id),
        soloGames: GAMES.filter((g) => g.solo).map((g) => g.id)
      };
    }
    return this.request('/api/meta');
  }

  async config() {
    if (this.mode === 'offline') {
      return {
        serverName: 'PlayForge Offline',
        version: '1.0.0',
        registrationOpen: false,
        avatars: AVATARS,
        colors: COLORS,
        onlineGames: [],
        soloGames: GAMES.filter((g) => g.solo).map((g) => g.id)
      };
    }
    return this.request('/api/config');
  }

  async changePassword(currentPassword, newPassword) {
    if (this.mode === 'offline') throw new ApiError('Password changes require a server account.');
    return this.request('/api/auth/password', { method: 'POST', body: { currentPassword, newPassword } });
  }

  async createRecoveryCode() {
    if (this.mode === 'offline') throw new ApiError('Recovery codes require a server account.');
    return this.request('/api/auth/recovery/create', { method: 'POST' });
  }

  async resetPassword(login, recoveryCode, newPassword) {
    if (this.mode === 'offline') throw new ApiError('Connect to a server to reset a password.');
    return this.request('/api/auth/recovery/reset', { method: 'POST', body: { login, recoveryCode, newPassword } });
  }

  async exportAccount() {
    if (this.mode === 'offline') {
      return { exportedAt: new Date().toISOString(), profile: this.local.publicSelf(), stats: this.local.data?.stats || {}, achievements: this.local.data?.achievements || {}, friends: [], matches: this.local.data?.matches || [] };
    }
    return this.request('/api/account/export');
  }

  _ensureLocalWalletCards() {
    const d = this.local.data || (this.local.data = this.local.default());
    if (!Array.isArray(d.walletCards)) {
      d.walletCards = [{
        id: 'local_card_1', name: d.username || 'Player', pin: '1234', password: 'playforge',
        activated: false, activatedAt: null, tracked: true,
        cardNumber: '5284 1900 ' + String(Math.floor(1000+Math.random()*9000)) + ' ' + String(Math.floor(1000+Math.random()*9000))
      }];
    }
    d.walletCards = d.walletCards.slice(0,10);
    d.activeCardId = d.activeCardId || d.walletCards[0]?.id || null;
    const active = d.walletCards.find(c=>c.id===d.activeCardId) || d.walletCards[0] || null;
    if (active) d.cardProfile = { name: active.name, pin: active.pin, password: active.password, activated: !!active.activated, activatedAt: active.activatedAt||null, cardNumber: active.cardNumber };
    this.local.save();
    return d.walletCards;
  }
  async wallet() {
    if (this.mode === 'offline') {
      this._ensureLocalWalletCards();
      const d = this.local.data || {};
      return { coins: d.coins||0, forgePoints: d.forgePoints||0, cards: d.cards||[], transactions: d.walletTx||[], catalog: [], cardProfile: d.cardProfile || { name:d.username||'Player' }, walletCards: d.walletCards||[], activeCardId: d.activeCardId||null, maxWalletCards: 10 };
    }
    return this.request('/api/wallet');
  }
  async buyCard(cardId, currency='coins') { if (this.mode==='offline') throw new ApiError('Wallet requires a server account.'); return this.request('/api/wallet/buy-card', { method:'POST', body:{ cardId, currency } }); }
  async redeemGiftCode(code) { if (this.mode==='offline') throw new ApiError('Sign in to a PlayForge server to redeem gift codes.'); return this.request('/api/wallet/redeem', { method:'POST', body:{ code } }); }
  async redeemQrPayload(payload) { if (this.mode==='offline') throw new ApiError('Sign in to a PlayForge server to scan rewards.'); return this.request('/api/wallet/redeem-qr', { method:'POST', body:{ payload } }); }
  async giftCode(code) { return this.request('/api/wallet/gift/' + encodeURIComponent(code)); }
  async topUpWallet(coins=0, points=0) {
    if (this.mode==='offline') {
      const d=this.local.data; d.coins=(d.coins||0)+Math.max(0,Math.floor(Number(coins)||0)); d.forgePoints=(d.forgePoints||0)+Math.max(0,Math.floor(Number(points)||0)); this.local.save();
      return { ok:true, coins:d.coins, forgePoints:d.forgePoints };
    }
    return this.request('/api/wallet/topup', { method:'POST', body:{ coins, points, note:'Wallet top up' } });
  }

  async paymentsConfig() {
    if (this.mode === 'offline') return { ok: false, stripeEnabled: false, brand: 'GoSo Pay', packs: [] };
    return this.request('/api/payments/config');
  }

  async createGoSoPayCheckout({ target = 'wallet', coins = 0, amountCents = 0 } = {}) {
    if (this.mode === 'offline') throw new ApiError('Connect to a PlayForge server to use GoSo Pay.');
    return this.request('/api/payments/create-checkout-session', { method: 'POST', body: { target, coins, amountCents } });
  }

  async confirmGoSoPay(sessionId) {
    if (this.mode === 'offline') throw new ApiError('Connect to a PlayForge server to confirm GoSo Pay.');
    return this.request('/api/payments/confirm', { method: 'POST', body: { sessionId } });
  }
  async setCardProfile(name, pin, password, cardId) {
    if (this.mode==='offline') {
      const cards=this._ensureLocalWalletCards(); const d=this.local.data;
      const card = cards.find(c=>c.id===cardId) || cards.find(c=>c.id===d.activeCardId) || cards[0];
      if(card){ card.name=String(name||card.name||'Player').slice(0,24); card.pin=String(pin??card.pin??'1234').replace(/\D/g,'').slice(0,6)||'1234'; card.password=String(password??card.password??'playforge').slice(0,32)||'playforge'; d.activeCardId=card.id; }
      this._ensureLocalWalletCards(); return { ok:true, cardProfile:d.cardProfile, walletCards:d.walletCards };
    }
    return this.request('/api/wallet/card-profile', { method:'POST', body:{ name, pin, password, cardId } });
  }
  async getCardTracking() { if (this.mode==='offline') { this._ensureLocalWalletCards(); return { ok:true, cards:this.local.data.walletCards||[], activeCardId:this.local.data.activeCardId||null }; } try { return await this.request('/api/wallet/tracking'); } catch (e) { const d=this.local.data||{}; return { ok:true, cards:d.walletCards||[], activeCardId:d.activeCardId||null }; } }
  async trackCardPing(payload={}) { if (this.mode==='offline') { this._ensureLocalWalletCards(); const d=this.local.data; const card=(d.walletCards||[]).find(c=>c.id===payload.cardId)|| (d.walletCards||[]).find(c=>c.id===d.activeCardId)||(d.walletCards||[])[0]; if(card){ card.lastLocation={lat:Number(payload.lat),lon:Number(payload.lon),accuracy:Number(payload.accuracy||0)||null,at:Date.now(),deviceName:String(payload.deviceName||'device')}; card.tracked=true; if(typeof payload.lost==='boolean') card.lost=payload.lost; this.local.save(); } return { ok:true, card, cards:d.walletCards||[] }; } return this.request('/api/wallet/tracking/ping', { method:'POST', body: payload }); }
  async setCardLost(cardId=null, lost=true) { if (this.mode==='offline') { this._ensureLocalWalletCards(); const d=this.local.data; const card=(d.walletCards||[]).find(c=>c.id===cardId)||(d.walletCards||[]).find(c=>c.id===d.activeCardId)||(d.walletCards||[])[0]; if(card){ card.lost=!!lost; card.lostAt=lost?Date.now():null; card.tracked=true; this.local.save(); } return { ok:true, card, cards:d.walletCards||[] }; } return this.request('/api/wallet/tracking/lost', { method:'POST', body:{ cardId, lost } }); }
  async reportCardIncident(payload={}) { if (this.mode==='offline') throw new ApiError('Sign in to a PlayForge server to report incidents.'); return this.request('/api/wallet/report-incident', { method:'POST', body: payload }); }
  async setCardStatus(cardId, status, note='') { if (this.mode==='offline') throw new ApiError('Sign in to a PlayForge server to update card status.'); return this.request('/api/wallet/card-status', { method:'POST', body:{ cardId, status, note } }); }
  async notifications() { if (this.mode==='offline') return { ok:true, notifications: [] }; return this.request('/api/notifications'); }
  async markNotificationRead(id) { if (this.mode==='offline') return { ok:true }; return this.request('/api/notifications/read', { method:'POST', body:{ id } }); }
  async usbCheckin(payload={}) { return this.request('/api/track/usb-checkin', { method:'POST', body: payload, auth:false }); }
  async activateWalletCard(cardId=null) {
    if (this.mode==='offline') {
      const cards=this._ensureLocalWalletCards(); const d=this.local.data;
      let card = cardId ? cards.find(c=>c.id===cardId) : null;
      if(!card){
        if(cards.length>=10) throw new ApiError('Max 10 credit cards reached.');
        card={ id:'local_card_'+Math.random().toString(36).slice(2,10), name:(d.username||'Player')+' '+(cards.length+1), pin:'1234', password:'playforge', activated:true, activatedAt:Date.now(), tracked:true, cardNumber:'5284 1900 '+String(Math.floor(1000+Math.random()*9000))+' '+String(Math.floor(1000+Math.random()*9000)) };
        cards.push(card);
      } else { card.activated=true; card.activatedAt=card.activatedAt||Date.now(); card.tracked=true; }
      d.activeCardId=card.id; this._ensureLocalWalletCards(); return { ok:true, cardProfile:d.cardProfile, walletCards:d.walletCards, activeCardId:d.activeCardId };
    }
    return this.request('/api/wallet/activate-card', { method:'POST', body:{ cardId } });
  }
  async plus() { if (this.mode==='offline') return { plus:{ active:false }, plans:[{ id:'plus_monthly', name:'PlayForge Plus Monthly', durationDays:30, priceCoins:500, pricePoints:350, perks:['Calls HD rooms','Plus badge','Extra daily reward'] },{ id:'plus_yearly', name:'PlayForge Plus Yearly', durationDays:365, priceCoins:4500, pricePoints:3200, perks:['Everything in Monthly','2 months free','Limited Plus style'] }], coins:this.local.data?.coins||0, forgePoints:this.local.data?.forgePoints||0, cardProfile:this.local.data?.cardProfile||null }; return this.request('/api/plus'); }
  async buyPlus(planId, currency='coins') { if (this.mode==='offline') { const d=this.local.data; const prices={ plus_monthly:{coins:500,points:350,days:30,name:'PlayForge Plus Monthly'}, plus_yearly:{coins:4500,points:3200,days:365,name:'PlayForge Plus Yearly'} }; const p=prices[planId]; if(!p) throw new ApiError('Plan not found.'); const key=currency==='points'?'forgePoints':'coins'; const price=currency==='points'?p.points:p.coins; if((d[key]||0)<price) throw new ApiError('Not enough balance.'); d[key]-=price; d.plus={active:true,name:p.name,expiresAt:Date.now()+p.days*86400000}; this.local.save(); return { ok:true, plus:d.plus }; } return this.request('/api/plus/buy', { method:'POST', body:{ planId, currency } }); }
  async sessions() { return this.request('/api/auth/sessions'); }
  async revokeSession(sessionId) { return this.request('/api/auth/sessions/revoke', { method:'POST', body:{ sessionId } }); }
  async revokeOtherSessions() { return this.request('/api/auth/sessions/revoke-others', { method:'POST', body:{} }); }
  async logoutAll() { return this.request('/api/auth/logout-all', { method:'POST', body:{} }); }
  async shop() { return this.mode === 'offline' ? { items: [], coins: this.local.data?.coins || 0, owned: [], equipped: {} } : this.request('/api/shop'); }
  async buyItem(itemId) { if (this.mode === 'offline') throw new ApiError('Shop requires a server account.'); return this.request('/api/shop/buy', { method:'POST', body:{ itemId } }); }
  async equipItem(itemId) { if (this.mode === 'offline') throw new ApiError('Cosmetics require a server account.'); return this.request('/api/shop/equip', { method:'POST', body:{ itemId } }); }
  async blocks() { return this.mode === 'offline' ? { blocks: [] } : this.request('/api/blocks'); }
  async blockUser(userId) { if (this.mode === 'offline') throw new ApiError('Connect to a server.'); return this.request('/api/blocks', { method:'POST', body:{ userId } }); }
  async unblockUser(userId) { if (this.mode === 'offline') throw new ApiError('Connect to a server.'); return this.request('/api/blocks/remove', { method:'POST', body:{ userId } }); }
  async reportUser(userId, reason) { if (this.mode === 'offline') throw new ApiError('Connect to a server.'); return this.request('/api/report', { method:'POST', body:{ userId, reason } }); }
  async messages() { return this.mode === 'offline' ? { messages: [] } : this.request('/api/messages'); }
  async sendMessage(to, text) { if (this.mode === 'offline') throw new ApiError('Messages require a server account.'); return this.request('/api/messages', { method:'POST', body:{ to, text } }); }
  async markRead(userId) { if (this.mode === 'offline') return { ok:true }; return this.request('/api/messages/read', { method:'POST', body:{ userId } }); }
  async recentOpponents() { return this.mode === 'offline' ? { opponents: [] } : this.request('/api/recent-opponents'); }
  async dailyChallenge() { return this.mode === 'offline' ? { date: new Date().toISOString().slice(0,10), gameId:'snake', target:300, description:'Score 300+ in Neon Snake', best: this.local.data?.stats?.games?.snake?.best||0, completed: (this.local.data?.stats?.games?.snake?.best||0)>=300, reward:{coins:40,xp:25} } : this.request('/api/challenge'); }

  async deleteAccount(password) {
    if (this.mode === 'offline') {
      this.local.clear();
      this.token = '';
      this.saveToken('');
      this.user = null;
      return { ok: true };
    }
    return this.request('/api/account', { method: 'DELETE', body: { password } });
  }
}

export const api = new Api();
