import { api } from '../api.js';
import { state, bus, isOnline, refreshFriends, allAchievementDefs } from '../state.js';
import { GAMES, GAME_MAP, ONLINE_GAMES } from '../data.js';
import { navigate } from '../router.js';
import { icon, esc, avatarHtml, fmt, fmtScore, timeAgo, levelFromXp, rankBadge, pick } from '../util.js';
import { quickMatch, claimDaily, challengeFriend, openRoomQr, openAddFriend } from '../actions.js';
import { sound } from '../sound.js';

export async function renderHome(root) {
  const user = state.user;
  if (!user) return null;
  const level = user.level || levelFromXp(user.xp || 0).level;
  const into = user.levelInto ?? levelFromXp(user.xp || 0).into;
  const need = user.levelNeed ?? levelFromXp(user.xp || 0).need;
  const wins = user.stats?.total?.wins || 0;
  const matches = user.stats?.total?.matches || 0;
  const friendsOnline = (state.friends || []).filter((f) => isOnline(f.id)).length;
  const featured = GAME_MAP[state.mode === 'online' ? pick(ONLINE_GAMES) : 'snake'];
  const daily = state.daily;
  const pct = Math.round((into / Math.max(1, need)) * 100);

  const continueGame = pick(GAMES);
  const recentDefs = allAchievementDefs();
  const unlockedCount = user.achievements?.length || 0;

  root.innerHTML = `
    <div class="hero fade-in">
      <section class="hero-copy">
        <div class="hero-kicker"><span class="dot"></span> ${state.mode === 'online' ? 'Live arena · ' + (state.connected ? 'connected' : 'connecting…') : 'Offline arcade'}</div>
        <h1>Welcome back,<br /><span class="grad">${esc(user.username)}</span></h1>
        <p class="hero-lead">
          ${matches === 0
            ? 'You are one game away from your first badge. Pick a game, warm up, then challenge a rival.'
            : `You have ${fmt(matches)} matches under your belt and ${fmt(wins)} wins. Keep the streak alive.`}
        </p>
        <div class="hero-actions">
          ${state.mode === 'online'
            ? `<button class="btn primary" data-quick>${icon('bolt', 17)} Quick battle</button>
               <a class="btn subtle" href="#/games">${icon('gamepad', 17)} Browse games</a>`
            : `<a class="btn primary" href="#/play/${continueGame.id}/solo">${icon('play', 17)} Play ${esc(continueGame.name)}</a>
               <a class="btn subtle" href="#/games">${icon('grid', 17)} All games</a>`}
          ${state.mode === 'online' ? `<button class="btn ghost" data-add-friend>${icon('plus', 17)} Add friend</button>` : ''}
        </div>
        <div class="hero-stats">
          <div class="hero-stat"><strong>Lv ${level}</strong><small>Level</small></div>
          <div class="hero-stat"><strong>${fmt(wins)}</strong><small>Wins</small></div>
          <div class="hero-stat"><strong>${fmt(matches)}</strong><small>Matches</small></div>
          <div class="hero-stat"><strong>${state.mode === 'online' ? friendsOnline : '—'}</strong><small>Friends online</small></div>
        </div>
        <div class="xp-wrap" style="margin-top:22px">
          <div class="xp-label"><span>${fmt(into)} / ${fmt(need)} XP to Lv ${level + 1}</span><span>${pct}%</span></div>
          <div class="progress"><span style="width:${pct}%"></span></div>
        </div>
      </section>

      <section class="hero-art">
        <div class="hero-art-media">
          <img src="${featured.thumb}" alt="${esc(featured.name)}" />
          <span class="badge cyan hero-art-tag live">${state.mode === 'online' ? 'LIVE' : 'SOLO'}</span>
        </div>
        <div class="hero-art-body">
          <div class="iconbox" style="background:${featured.accent}22;border-color:${featured.accent}55">${featured.emoji}</div>
          <div class="grow">
            <h3>${esc(featured.name)}</h3>
            <p>${esc(featured.tagline)}</p>
          </div>
        </div>
        <button class="hero-play" data-featured="${featured.id}" aria-label="Play ${esc(featured.name)}">${icon('play', 24)}</button>
      </section>
    </div>

    <div class="daily-card" style="margin-top:16px">
      <div class="iconbox" style="background:rgba(251,191,36,.16);border-color:rgba(251,191,36,.3)">🎁</div>
      <div class="grow">
        <strong>${daily?.available ? 'Your daily reward is ready' : 'Daily reward claimed'}</strong>
        <p>${daily?.available ? 'Claim XP and coins, then keep your streak alive.' : `Streak: ${daily?.streak || 0} day${daily?.streak === 1 ? '' : 's'}. Come back tomorrow for more.`}</p>
      </div>
      ${daily?.available
        ? `<button class="btn warm" data-daily>${icon('coin', 16)} Claim</button>`
        : `<span class="badge subtle">${icon('check', 13)} Done today</span>`}
    </div>

    <section class="section">
      <div class="section-head">
        <h2>Jump back in</h2>
        <a class="linklike" href="#/games">See all ${GAMES.length} games →</a>
      </div>
      <div class="game-grid">
        ${GAMES.slice(0, 8).map((g) => gameCard(g)).join('')}
      </div>
    </section>

    <div class="section" style="display:grid;grid-template-columns:minmax(0,1.3fr) minmax(0,0.9fr);gap:16px" data-home-lower>
      <section class="card">
        <div class="panel-head">
          <h3>Recent matches</h3>
          <button class="linklike" data-profile>Your history →</button>
        </div>
        <div class="match-history" data-matches><div class="loading-state"><span class="spinner"></span><span>Loading matches…</span></div></div>
      </section>

      <section class="card">
        <div class="panel-head">
          <h3>${state.mode === 'online' ? 'Friends online' : 'Your progress'}</h3>
          <button class="linklike" data-friends>${state.mode === 'online' ? 'All friends →' : 'Achievements →'}</button>
        </div>
        ${
          state.mode === 'online'
            ? `<div class="friend-list" data-friends-list></div>`
            : `<div class="row" style="gap:14px;margin-bottom:14px">
                 <div class="iconbox">🏆</div>
                 <div class="grow"><strong>${unlockedCount} / ${recentDefs.length} achievements</strong><div class="muted small">Keep playing to unlock more rewards.</div></div>
               </div>
               <div class="progress warm"><span style="width:${Math.round((unlockedCount / Math.max(1, recentDefs.length)) * 100)}%"></span></div>`
        }
      </section>
    </div>
  `;

  root.querySelectorAll('[data-play]').forEach((btn) => {
    btn.addEventListener('click', () => {
      sound.play('click');
      navigate('/play/' + btn.dataset.play);
    });
  });

  const featuredBtn = root.querySelector('[data-featured]');
  if (featuredBtn) featuredBtn.addEventListener('click', () => {
    sound.play('click');
    navigate('/play/' + featuredBtn.dataset.featured);
  });

  root.querySelector('[data-quick]')?.addEventListener('click', () => quickMatch(pick(ONLINE_GAMES)));
  root.querySelector('[data-add-friend]')?.addEventListener('click', openAddFriend);
  root.querySelector('[data-daily]')?.addEventListener('click', claimDaily);
  root.querySelector('[data-profile]')?.addEventListener('click', () => navigate('/me'));
  root.querySelector('[data-friends]')?.addEventListener('click', () => navigate(state.mode === 'online' ? '/friends' : '/achievements'));

  if (state.mode === 'online') {
    renderFriendsMini(root);
  }

  loadMatches(root);

  const unsub = bus.on('friends:updated', () => {
    if (state.mode === 'online') renderFriendsMini(root);
  });
  return () => unsub();
}

function gameCard(g) {
  return `<button class="game-card" data-play="${g.id}" style="--accent:${g.accent}">
    <div class="game-art">
      <img src="${g.thumb}" alt="${esc(g.name)}" loading="lazy" />
      <div class="game-art-tags">
        <span class="badge ${g.online ? 'cyan' : 'subtle'}">${g.online ? 'Battle' : 'Solo'}</span>
        ${g.featured ? '<span class="badge warm">Hot</span>' : ''}
      </div>
      <span class="game-art-play">${icon('play', 15)}</span>
    </div>
    <div class="game-body">
      <h3>${esc(g.name)}</h3>
      <p>${esc(g.desc)}</p>
      <div class="game-meta">
        <span class="tag">${esc(g.category)}</span>
        <span>${g.tags[0]}</span>
      </div>
    </div>
  </button>`;
}

function renderFriendsMini(root) {
  const host = root.querySelector('[data-friends-list]');
  if (!host) return;
  const online = (state.friends || []).filter((f) => isOnline(f.id));
  const list = (online.length ? online : state.friends || []).slice(0, 4);
  if (!list.length) {
    host.innerHTML = `<div class="empty-state" style="padding:22px;border:none;background:none">
        <div class="empty-icon" style="width:46px;height:46px;font-size:18px">${icon('users', 22)}</div>
        <h3 style="font-size:14px">No friends yet</h3>
        <p class="small">Add a player by username or scan their QR card.</p>
        <button class="btn tiny primary" data-quick-add>Add friend</button>
      </div>`;
    host.querySelector('[data-quick-add]')?.addEventListener('click', openAddFriend);
    return;
  }
  host.innerHTML = list
    .map(
      (f) => `<div class="friend-row">
        ${avatarHtml(f, { size: 38, level: f.level })}
        <div class="grow">
          <div class="name">${esc(f.username)} ${isOnline(f.id) ? '<span class="presence-dot online"></span>' : ''}</div>
          <div class="sub">${isOnline(f.id) ? 'Online now' : 'Last seen ' + timeAgo(f.lastSeen)}</div>
        </div>
        <div class="actions">
          ${isOnline(f.id) ? `<button class="btn tiny" data-challenge="${esc(f.id)}">${icon('sword', 13)} Battle</button>` : `<button class="btn tiny subtle" data-profile-link="${esc(f.username)}">Profile</button>`}
        </div>
      </div>`
    )
    .join('');
  host.querySelectorAll('[data-challenge]').forEach((btn) =>
    btn.addEventListener('click', () => {
      const friend = state.friends.find((f) => f.id === btn.dataset.challenge);
      if (friend) challengeFriend(friend);
    })
  );
  host.querySelectorAll('[data-profile-link]').forEach((btn) =>
    btn.addEventListener('click', () => navigate('/u/' + encodeURIComponent(btn.dataset.profileLink)))
  );
}

async function loadMatches(root) {
  const host = root.querySelector('[data-matches]');
  if (!host) return;
  try {
    const { matches } = await api.matches(6);
    if (!matches || !matches.length) {
      host.innerHTML = `<div class="empty-state" style="padding:24px;border:none;background:none">
          <div class="empty-icon" style="width:46px;height:46px;font-size:18px">🎮</div>
          <h3 style="font-size:14px">No matches yet</h3>
          <p class="small">Your battles will show up here with results and rewards.</p>
        </div>`;
      return;
    }
    host.innerHTML = matches
      .slice(0, 6)
      .map((m) => {
        const game = GAME_MAP[m.gameId];
        return `<div class="match-row ${m.draw ? 'draw' : m.won ? 'win' : 'loss'}">
          <span class="match-result">${m.draw ? 'Draw' : m.won ? 'Win' : 'Loss'}</span>
          <span>${game?.emoji || '🎮'} ${esc(game?.name || m.gameId)}</span>
          <span class="muted small">${m.opponent ? 'vs ' + esc(m.opponent.username) : m.mode === 'solo' ? 'Solo run' : ''}</span>
          <span class="match-time">${timeAgo(m.endedAt)}</span>
        </div>`;
      })
      .join('');
  } catch {
    host.innerHTML = `<p class="muted small">Match history is unavailable right now.</p>`;
  }
}
