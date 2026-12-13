import { api } from '../api.js';
import { state, bus, setUser, allAchievementDefs, isOnline } from '../state.js';
import { navigate } from '../router.js';
import { GAMES, GAME_MAP, AVATARS, COLORS } from '../data.js';
import { icon, esc, avatarHtml, rankBadge, fmt, fmtScore, timeAgo, levelFromXp } from '../util.js';
import { toast, showModal, notifyError, confirmModal, emptyState, loadingState, setButtonLoading } from '../ui.js';
import { openProfileQr, challengeFriend, signOut, showUnlockedAchievements } from '../actions.js';
import { sound } from '../sound.js';

export async function renderProfile(root, route, usernameParam) {
  const targetName = usernameParam ? decodeURIComponent(String(usernameParam)) : null;
  const isSelf = !targetName || targetName === state.user?.username;
  let user = isSelf ? state.user : null;
  let relationship = isSelf ? 'self' : 'none';
  let recent = [];
  let loading = !isSelf;
  let error = '';
  let disposed = false;

  root.innerHTML = `<div class="card" style="margin-top:8vh;max-width:520px;margin-left:auto;margin-right:auto">${loadingState('Loading profile…')}</div>`;

  async function loadOther() {
    loading = true;
    error = '';
    if (state.mode === 'offline') {
      error = 'Profiles need a PlayForge server connection.';
      loading = false;
      render();
      return;
    }
    try {
      const data = await api.userProfile(targetName);
      if (disposed) return;
      user = data.user;
      relationship = data.relationship || 'none';
      recent = data.recent || [];
    } catch (err) {
      if (disposed) return;
      error = err.message || 'Could not load that profile.';
    } finally {
      if (!disposed) {
        loading = false;
        render();
      }
    }
  }

  async function loadSelf() {
    user = state.user;
    recent = [];
    if (state.mode === 'online') {
      try {
        const data = await api.matches(10);
        recent = (data.matches || []).map((m) => ({
          ...m,
          opponent: m.opponent
        }));
      } catch {}
    } else {
      recent = (api.local?.data?.matches || []).slice(-10).reverse();
    }
    if (!disposed) render();
  }

  function statBlock(label, value, sub) {
    return `<div class="stat-tile">
      <div class="stat-label">${esc(label)}</div>
      <div class="stat-value">${value}</div>
      ${sub ? `<div class="stat-sub">${sub}</div>` : ''}
    </div>`;
  }

  function recentRow(m) {
    const game = GAME_MAP[m.gameId];
    const won = m.won;
    const draw = m.draw;
    const cls = draw ? 'warm' : won ? 'green' : 'pink';
    const label = draw ? 'Draw' : won ? 'Win' : m.forfeit && !won ? 'Forfeit' : 'Loss';
    const score = Array.isArray(m.scores) && m.scores.length === 2 ? ` · ${fmtScore(m.scores[0])}–${fmtScore(m.scores[1])}` : '';
    return `<div class="friend-row" data-match-user="${esc(m.opponent?.username || '')}" role="button" tabindex="0">
      <div class="lobby-icon" style="width:42px;height:42px;font-size:20px;border-radius:12px">${game ? game.emoji : '🎮'}</div>
      <div class="grow" style="min-width:0">
        <div class="name">${esc(game?.name || m.gameId)} <span class="badge ${cls}">${label}</span></div>
        <div class="sub">${m.opponent ? 'vs ' + esc(m.opponent.username) : 'Solo practice'}${esc(score)} · ${esc(timeAgo(m.endedAt))}</div>
      </div>
      ${icon('chevronRight', 16)}
    </div>`;
  }

  function achievementTiles() {
    const defs = allAchievementDefs();
    const unlocked = new Set(Array.isArray(user.achievements) ? user.achievements : []);
    const sorted = [...defs].sort((a, b) => Number(unlocked.has(b.id)) - Number(unlocked.has(a.id)));
    return sorted
      .slice(0, 8)
      .map(
        (a) => `<div class="achievement ${unlocked.has(a.id) ? 'unlocked' : 'locked'}" title="${esc(a.desc)}">
          <div class="ach-icon">${a.icon}</div>
          <div class="grow" style="min-width:0">
            <h4>${esc(a.name)}</h4>
            <p>${esc(a.desc)}</p>
            <div class="ach-reward">${unlocked.has(a.id) ? 'Unlocked' : 'Locked'} · +${a.coins || 0} coins</div>
          </div>
        </div>`
      )
      .join('');
  }

  function gameStats() {
    const stats = user.stats || { games: {}, total: {} };
    const played = GAMES.filter((g) => (stats.games?.[g.id]?.plays || 0) > 0);
    const list = played.length ? played : GAMES.slice(0, 5);
    return `<div class="stat-grid">${list
      .map((g) => {
        const s = stats.games?.[g.id] || { plays: 0, wins: 0, losses: 0, draws: 0, best: 0 };
        const winRate = s.plays ? Math.round((s.wins / s.plays) * 100) : 0;
        return `<div class="card tight" style="display:flex;flex-direction:column;gap:4px">
          <div class="row" style="gap:8px"><span style="font-size:18px">${g.emoji}</span><strong style="font-size:13px">${esc(g.name)}</strong></div>
          <div class="muted small">${s.plays} played · ${winRate}% win rate</div>
          <div class="row" style="gap:8px;margin-top:4px;flex-wrap:wrap">
            <span class="badge subtle">${icon('trophy', 11)} ${fmtScore(s.wins)}W</span>
            <span class="badge subtle">${fmtScore(s.best)} best</span>
          </div>
        </div>`;
      })
      .join('')}</div>`;
  }

  function heroActions() {
    if (isSelf) {
      return `<div class="profile-actions">
        <button class="btn primary" data-edit>${icon('edit', 16)} Edit profile</button>
        <button class="btn subtle" data-qr>${icon('qr', 16)} My QR card</button>
        <button class="btn ghost" data-signout>${icon('logout', 16)} Sign out</button>
      </div>`;
    }
    if (relationship === 'friends') {
      return `<div class="profile-actions">
        <button class="btn primary" data-challenge>${icon('sword', 16)} Challenge</button>
        <button class="btn subtle" data-qr>${icon('qr', 16)} Friend card</button>
        <button class="btn ghost" data-remove>${icon('trash', 16)} Remove</button>
      </div>`;
    }
    if (relationship === 'incoming') {
      return `<div class="profile-actions">
        <button class="btn primary" data-accept>${icon('check', 16)} Accept request</button>
        <button class="btn ghost" data-decline>Decline</button>
      </div>`;
    }
    if (relationship === 'outgoing') {
      return `<div class="profile-actions"><span class="badge subtle">${icon('clock', 13)} Friend request sent</span></div>`;
    }
    return `<div class="profile-actions">
      <button class="btn primary" data-add>${icon('plus', 16)} Add friend</button>
      <button class="btn subtle" data-qr>${icon('qr', 16)} Friend card</button>
    </div>`;
  }

  function render() {
    if (disposed) return;
    if (loading) {
      root.innerHTML = `<div class="card" style="margin-top:8vh;max-width:520px;margin-left:auto;margin-right:auto">${loadingState('Loading profile…')}</div>`;
      return;
    }
    if (error || !user) {
      root.innerHTML = `<div class="empty-state" style="margin-top:10vh">
        <div class="empty-icon">👤</div>
        <h3>Profile unavailable</h3>
        <p>${esc(error || 'That player could not be found.')}</p>
        <a class="btn primary" href="#/friends">Back to friends</a>
        <a class="btn ghost" href="#/">Home</a>
      </div>`;
      return;
    }

    const lvl = user.level ? { level: user.level, into: user.levelInto ?? 0, need: user.levelNeed ?? 1 } : levelFromXp(user.xp || 0);
    const total = user.stats?.total || { wins: 0, losses: 0, draws: 0, matches: 0 };
    const winRate = total.matches ? Math.round((total.wins / total.matches) * 100) : 0;
    const pct = Math.round(((lvl.into || 0) / Math.max(1, lvl.need || 1)) * 100);
    const defs = allAchievementDefs();
    const unlockedCount = (user.achievements || []).length;
    const joined = user.createdAt ? new Date(user.createdAt).toLocaleDateString(undefined, { month: 'short', year: 'numeric' }) : '—';
    const online = isOnline(user.id) || user.online;

    root.innerHTML = `
      <div class="row wrap" style="gap:8px;margin-bottom:14px">
        <button class="btn ghost tiny" data-back>${icon('arrowLeft', 15)} Back</button>
        ${isSelf ? `<a class="btn ghost tiny" href="#/settings">${icon('settings', 15)} Settings</a>` : ''}
      </div>

      <div class="card profile-hero fade-in" style="--accent:${esc(user.color || '#8b5cf6')}">
        ${avatarHtml(user, { size: 96 })}
        <div class="grow" style="min-width:0">
          <div class="row wrap" style="gap:8px;align-items:center">
            <h1>${esc(user.username)}</h1>
            ${isSelf ? '<span class="badge cyan">You</span>' : ''}
            <span class="badge ${online ? 'green live' : 'subtle'}">${online ? 'Online' : 'Offline'}</span>
          </div>
          <div class="profile-meta">${esc(user.title || 'Arcade contender')} · Joined ${esc(joined)}${!isSelf ? ' · Last seen ' + esc(timeAgo(user.lastSeen)) : ''}</div>
          <div class="profile-tags">
            ${rankBadge(user.rank)}
            <span class="badge subtle">${icon('bolt', 12)} Level ${lvl.level}</span>
            <span class="badge subtle">${icon('trophy', 12)} ${fmtScore(total.wins)} wins</span>
            <span class="badge subtle">${icon('star', 12)} ${unlockedCount}/${defs.length} achievements</span>
          </div>
          ${user.bio ? `<p class="muted" style="margin-top:10px;max-width:60ch">${esc(user.bio)}</p>` : ''}
          <div style="margin-top:12px;max-width:340px">
            <div class="row" style="justify-content:space-between;font-size:11px;color:var(--muted)">
              <span>Level ${lvl.level}</span><span>${fmt(lvl.into || 0)} / ${fmt(lvl.need || 0)} XP</span>
            </div>
            <div class="progress" style="margin-top:5px"><span style="width:${pct}%"></span></div>
          </div>
        </div>
        ${heroActions()}
      </div>

      <div class="section">
        <div class="stats-strip">
          ${statBlock('Matches', fmtScore(total.matches), 'All modes')}
          ${statBlock('Wins', fmtScore(total.wins), `${winRate}% win rate`)}
          ${statBlock('Losses', fmtScore(total.losses), `${fmtScore(total.draws)} draws`)}
          ${statBlock('Coins', isSelf && user.coins != null ? fmtScore(user.coins) : fmtScore(user.xp || 0), isSelf && user.coins != null ? 'Spendable' : 'Total XP')}
        </div>
      </div>

      <div class="section">
        <div class="section-head"><h2>${isSelf ? 'Your games' : 'Game stats'}</h2><a class="linklike" href="#/leaderboard">Leaderboards ${icon('chevronRight', 13)}</a></div>
        ${gameStats()}
      </div>

      <div class="section">
        <div class="section-head">
          <h2>Achievements</h2>
          ${isSelf ? `<a class="linklike" href="#/achievements">View all ${icon('chevronRight', 13)}</a>` : `<span class="badge subtle">${unlockedCount} unlocked</span>`}
        </div>
        <div class="achievement-grid">${achievementTiles()}</div>
      </div>

      <div class="section">
        <div class="section-head"><h2>Recent matches</h2>${recent.length ? `<span class="badge subtle">Last ${recent.length}</span>` : ''}</div>
        ${
          recent.length
            ? `<div class="card tight"><div class="friend-list">${recent.map(recentRow).join('')}</div></div>`
            : emptyState({
                iconName: 'gamepad',
                title: isSelf ? 'No matches yet' : 'No recent matches',
                text: isSelf ? 'Jump into the arcade and your results will show up here.' : 'This player has not finished a match yet.',
                action: isSelf ? `<a class="btn primary" href="#/games">${icon('play', 15)} Play a game</a>` : ''
              })
        }
      </div>
    `;

    bind();
  }

  function bind() {
    root.querySelector('[data-back]')?.addEventListener('click', () => {
      if (history.length > 1) history.back();
      else navigate('/friends');
    });
    root.querySelector('[data-qr]')?.addEventListener('click', () => openProfileQr(user));
    root.querySelector('[data-edit]')?.addEventListener('click', openEdit);
    root.querySelector('[data-signout]')?.addEventListener('click', signOut);
    root.querySelector('[data-challenge]')?.addEventListener('click', () => challengeFriend(user));
    root.querySelector('[data-add]')?.addEventListener('click', addFriend);
    root.querySelector('[data-accept]')?.addEventListener('click', acceptFriend);
    root.querySelector('[data-decline]')?.addEventListener('click', declineFriend);
    root.querySelector('[data-remove]')?.addEventListener('click', removeFriend);

    root.querySelectorAll('[data-match-user]').forEach((row) => {
      const go = () => {
        if (row.dataset.matchUser) navigate('/u/' + encodeURIComponent(row.dataset.matchUser));
      };
      row.addEventListener('click', go);
      row.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          go();
        }
      });
    });
  }

  function openEdit() {
    let avatar = user.avatar || AVATARS[0];
    let color = user.color || COLORS[0];
    const modal = showModal({
      title: 'Edit profile',
      subtitle: 'Pick a look that stands out in the arena.',
      size: 'md',
      content: `
        <form class="form-grid" data-edit-form>
          <div class="field">
            <span>Avatar</span>
            <div class="avatar-picker" data-avatars>
              ${AVATARS.map((a) => `<button type="button" class="avatar color-option" data-avatar="${esc(a)}" style="--size:42px;font-size:22px">${a}</button>`).join('')}
            </div>
          </div>
          <div class="field">
            <span>Accent colour</span>
            <div class="color-picker" data-colors>
              ${COLORS.map((c) => `<button type="button" class="color-option" data-color="${esc(c)}" style="background:${esc(c)}" aria-label="${esc(c)}"></button>`).join('')}
            </div>
          </div>
          <div class="form-grid two">
            <label class="field"><span>Title</span>
              <input class="input" name="title" maxlength="30" value="${esc(user.title || '')}" placeholder="e.g. Blitz Champion" />
            </label>
            <label class="field"><span>Username</span>
              <input class="input" value="${esc(user.username)}" disabled />
            </label>
          </div>
          <label class="field"><span>Bio</span>
            <textarea class="input" name="bio" rows="3" maxlength="140" placeholder="A line about your playstyle…">${esc(user.bio || '')}</textarea>
          </label>
          <div class="modal-actions">
            <button type="button" class="btn ghost" data-cancel>Cancel</button>
            <button type="submit" class="btn primary">Save changes</button>
          </div>
        </form>
      `,
      onMount: ({ body }) => {
        const avatarsEl = body.querySelector('[data-avatars]');
        const colorsEl = body.querySelector('[data-colors]');
        const paint = () => {
          avatarsEl.querySelectorAll('[data-avatar]').forEach((b) => b.classList.toggle('active', b.dataset.avatar === avatar));
          colorsEl.querySelectorAll('[data-color]').forEach((b) => b.classList.toggle('active', b.dataset.color === color));
        };
        avatarsEl.addEventListener('click', (e) => {
          const btn = e.target.closest('[data-avatar]');
          if (!btn) return;
          avatar = btn.dataset.avatar;
          paint();
        });
        colorsEl.addEventListener('click', (e) => {
          const btn = e.target.closest('[data-color]');
          if (!btn) return;
          color = btn.dataset.color;
          paint();
        });
        paint();
        const form = body.querySelector('[data-edit-form]');
        body.querySelector('[data-cancel]').addEventListener('click', () => modal.close());
        form.addEventListener('submit', async (e) => {
          e.preventDefault();
          const btn = form.querySelector('button[type="submit"]');
          setButtonLoading(btn, true, 'Saving');
          try {
            const res = await api.updateProfile({
              avatar,
              color,
              title: body.querySelector('[name="title"]').value.trim().slice(0, 30),
              bio: body.querySelector('[name="bio"]').value.trim().slice(0, 140)
            });
            if (res.user) {
              setUser(res.user);
              user = res.user;
            }
            bus.emit('user:updated');
            sound.play('notify');
            toast({ type: 'success', title: 'Profile updated', message: 'Your new look is live.', icon: 'check' });
            modal.close();
            render();
          } catch (err) {
            setButtonLoading(btn, false);
            notifyError(err);
          }
        });
      }
    });
  }

  async function addFriend() {
    if (state.mode === 'offline') {
      toast({ type: 'info', message: 'Connect to a server to add friends.', icon: 'wifiOff' });
      return;
    }
    try {
      await api.sendFriendRequest(user.username);
      relationship = 'outgoing';
      toast({ type: 'success', message: 'Friend request sent to @' + user.username + '.', icon: 'send' });
      render();
    } catch (err) {
      notifyError(err);
    }
  }

  async function acceptFriend() {
    const req = (state.incoming || []).find((r) => r.user?.id === user.id || r.user?.username === user.username);
    if (!req) {
      toast({ type: 'error', message: 'That request is no longer available.', icon: 'x' });
      return;
    }
    try {
      const res = await api.respondFriend(req.id, true);
      state.incoming = state.incoming.filter((r) => r.id !== req.id);
      relationship = 'friends';
      toast({ type: 'success', message: 'You are now friends with @' + user.username + '.', icon: 'users' });
      showUnlockedAchievements(res?.achievements);
      render();
    } catch (err) {
      notifyError(err);
    }
  }

  async function declineFriend() {
    const req = (state.incoming || []).find((r) => r.user?.id === user.id || r.user?.username === user.username);
    if (!req) return;
    try {
      await api.respondFriend(req.id, false);
      state.incoming = state.incoming.filter((r) => r.id !== req.id);
      relationship = 'none';
      render();
    } catch (err) {
      notifyError(err);
    }
  }

  async function removeFriend() {
    const ok = await confirmModal({
      title: 'Remove friend?',
      message: `Remove @${user.username} from your squad?`,
      confirmLabel: 'Remove',
      danger: true
    });
    if (!ok) return;
    try {
      await api.removeFriend(user.id);
      state.friends = state.friends.filter((f) => f.id !== user.id);
      relationship = 'none';
      toast({ type: 'info', message: '@' + user.username + ' removed.', icon: 'users' });
      render();
    } catch (err) {
      notifyError(err);
    }
  }

  /* ---------------- subscriptions ---------------- */
  const unsubs = [];
  unsubs.push(
    bus.on('presence:updated', () => {
      if (disposed || isSelf) return;
      if (state.presence.has(user?.id)) user.online = true;
      render();
    })
  );
  unsubs.push(
    bus.on('user:updated', () => {
      if (disposed) return;
      if (isSelf) {
        user = state.user;
        render();
      }
    })
  );

  if (isSelf) {
    await loadSelf();
  } else {
    await loadOther();
  }

  return () => {
    disposed = true;
    for (const unsub of unsubs) {
      try {
        unsub();
      } catch {}
    }
    unsubs.length = 0;
  };
}
