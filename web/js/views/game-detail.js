import { api } from '../api.js';
import { state, isOnline } from '../state.js';
import { GAME_MAP } from '../data.js';
import { navigate } from '../router.js';
import { icon, esc, fmtScore, timeAgo, avatarHtml, rankBadge } from '../util.js';
import { quickMatch, createPrivateRoom, openFriendPicker, challengeFriend, requireOnline, openRoomQr } from '../actions.js';
import { toast } from '../ui.js';
import { sound } from '../sound.js';

export async function renderGameDetail(root, route, gameId) {
  const game = GAME_MAP[gameId];
  if (!game) {
    root.innerHTML = `<div class="empty-state" style="margin-top:10vh">
      <div class="empty-icon">🕹️</div>
      <h3>Game not found</h3>
      <p>That arcade cabinet does not exist.</p>
      <a class="btn primary" href="#/games">Back to the arcade</a>
    </div>`;
    return null;
  }

  const stats = state.user?.stats?.games?.[game.id] || { plays: 0, wins: 0, losses: 0, draws: 0, best: 0 };
  const canBattle = game.online && state.mode === 'online';

  root.innerHTML = `
    <div class="row" style="margin-bottom:14px">
      <button class="btn ghost tiny" data-back>${icon('arrowLeft', 15)} Arcade</button>
    </div>

    <section class="detail-hero fade-in" style="--accent:${game.accent}">
      <img src="${game.thumb}" alt="${esc(game.name)}" />
      <div class="detail-hero-body">
        <div class="row wrap" style="margin-bottom:10px">
          <span class="badge" style="background:${game.accent}22;border-color:${game.accent}55;color:${game.accent}">${game.category}</span>
          ${game.online ? `<span class="badge cyan live">Online battles</span>` : `<span class="badge subtle">Solo only</span>`}
          ${game.ai ? `<span class="badge subtle">Practice AI</span>` : ''}
        </div>
        <h1>${game.emoji} ${esc(game.name)}</h1>
        <p>${esc(game.desc)}</p>
        <div class="detail-actions">
          <button class="btn primary" data-solo>${icon('play', 17)} Play solo</button>
          ${game.online ? `<button class="btn cyan" data-quick ${state.mode === 'offline' ? 'disabled' : ''}>${icon('bolt', 17)} Quick battle</button>` : ''}
          ${game.online ? `<button class="btn" data-private ${state.mode === 'offline' ? 'disabled' : ''}>${icon('link', 17)} Private room</button>` : ''}
          ${game.online ? `<button class="btn ghost" data-challenge ${state.mode === 'offline' ? 'disabled' : ''}>${icon('sword', 17)} Challenge a friend</button>` : ''}
        </div>
      </div>
    </section>

    <div class="detail-grid">
      <section class="card">
        <div class="panel-head"><h3>How to play</h3><span class="badge subtle">${game.tags.join(' · ')}</span></div>
        <p class="muted" style="font-size:14px;line-height:1.6">${esc(game.how)}</p>
        <div class="section" style="margin-top:22px">
          <div class="panel-head"><h3>Your record</h3></div>
          <div class="stat-grid">
            <div class="stat-tile"><div class="stat-label">Plays</div><div class="stat-value">${fmtScore(stats.plays)}</div></div>
            <div class="stat-tile"><div class="stat-label">Wins</div><div class="stat-value">${fmtScore(stats.wins)}</div></div>
            <div class="stat-tile"><div class="stat-label">Win rate</div><div class="stat-value">${stats.plays ? Math.round((stats.wins / stats.plays) * 100) : 0}%</div></div>
            <div class="stat-tile"><div class="stat-label">Best</div><div class="stat-value" style="color:var(--amber)">${stats.best ? fmtScore(stats.best) : '—'}</div></div>
          </div>
        </div>
        ${game.online ? `<div class="section" style="margin-top:20px">
          <div class="panel-head"><h3>Battle checklist</h3></div>
          <div class="info-list">
            <div class="info-row"><span>Opponent</span><strong>Quick match or invite</strong></div>
            <div class="info-row"><span>Format</span><strong>${game.id === 'pong' ? 'First to 7 points' : game.id === 'rps' ? 'Best of 5' : game.id === 'reaction' ? 'First to 3 reactions' : 'Single round'}</strong></div>
            <div class="info-row"><span>Rewards</span><strong>XP, coins and rank progress</strong></div>
          </div>
        </div>` : ''}
      </section>

      <aside class="room-side">
        <section class="card">
          <div class="panel-head"><h3>Top players</h3><button class="linklike" data-lb>Full board →</button></div>
          <div data-top><div class="loading-state" style="padding:18px"><span class="spinner"></span></div></div>
        </section>
        <section class="card">
          <div class="panel-head"><h3>Share this game</h3></div>
          <p class="muted small">Invite a friend straight into a ${esc(game.name)} room with a QR code or a 6-character code.</p>
          <button class="btn subtle wide" style="margin-top:12px" data-share ${game.online ? '' : 'disabled'}>${icon('qr', 16)} Create &amp; share room</button>
        </section>
      </aside>
    </div>
  `;

  root.querySelector('[data-back]').addEventListener('click', () => navigate('/games'));
  root.querySelector('[data-solo]').addEventListener('click', () => {
    sound.play('click');
    navigate(`/play/${game.id}/solo`);
  });
  root.querySelector('[data-quick]')?.addEventListener('click', () => {
    if (!requireOnline('Quick battles')) return;
    quickMatch(game.id);
  });
  root.querySelector('[data-private]')?.addEventListener('click', () => {
    if (!requireOnline('Private rooms')) return;
    createPrivateRoom(game.id);
  });
  root.querySelector('[data-challenge]')?.addEventListener('click', () => {
    if (!requireOnline('Challenges')) return;
    openFriendPicker({
      title: 'Challenge a friend',
      subtitle: `Pick a friend for ${game.name}.`,
      onPick: (friend) => challengeFriendTo(friend, game.id)
    });
  });
  root.querySelector('[data-share]')?.addEventListener('click', async () => {
    if (!requireOnline('Private rooms')) return;
    try {
      const { socketRequest } = await import('../state.js');
      const res = await socketRequest('room:create', { gameId: game.id });
      navigate('/room/' + res.code);
    } catch (err) {
      toast({ type: 'error', message: err.message, icon: 'x' });
    }
  });
  root.querySelector('[data-lb]')?.addEventListener('click', () => navigate('/leaderboard?game=' + game.id));

  loadTop(root, game, () => {
    if (state.mode === 'online') return api.leaderboard(game.id);
    return api.leaderboard(game.id);
  });

  return null;
}

async function challengeFriendTo(friend, gameId) {
  try {
    const { waitForSocket } = await import('../actions.js');
    await waitForSocket();
    const { socketRequest } = await import('../state.js');
    const res = await socketRequest('friend:challenge', { friendId: friend.id, gameId });
    toast({
      type: 'success',
      title: 'Challenge sent',
      message: friend.online ? `Waiting for @${friend.username} in the room.` : `@${friend.username} is offline — share the room code with them.`,
      icon: 'sword'
    });
    navigate('/room/' + res.code);
  } catch (err) {
    toast({ type: 'error', title: 'Challenge failed', message: err.message, icon: 'x' });
  }
}

async function loadTop(root, game, fetcher) {
  const host = root.querySelector('[data-top]');
  if (!host) return;
  try {
    const data = await fetcher();
    const rows = (data.rows || []).slice(0, 5);
    if (!rows.length) {
      host.innerHTML = `<p class="muted small">No scores yet. Be the first to set one.</p>`;
      return;
    }
    host.innerHTML = `<div class="lb-list">${rows
      .map(
        (r) => `<div class="lb-row ${r.user?.id === state.user?.id ? 'me' : ''}">
          <span class="lb-pos">${r.position}</span>
          <span class="lb-user">
            ${avatarHtml(r.user, { size: 30 })}
            <span><strong>${esc(r.user?.username || 'Player')}</strong><small>${esc(r.user?.rank?.name || 'Bronze')}</small></span>
          </span>
          <span class="lb-value">${fmtScore(r.value)}</span>
        </div>`
      )
      .join('')}</div>`;
  } catch {
    host.innerHTML = `<p class="muted small">Leaderboard unavailable right now.</p>`;
  }
}
