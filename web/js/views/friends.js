import { api } from '../api.js';
import { state, bus, isOnline, refreshFriends } from '../state.js';
import { navigate } from '../router.js';
import { icon, esc, avatarHtml, rankBadge, timeAgo, debounce } from '../util.js';
import { toast, notifyError, confirmModal, emptyState, loadingState } from '../ui.js';
import { openAddFriend, openProfileQr, challengeFriend, messageFriend } from '../actions.js';
import { sound } from '../sound.js';

function presenceLabel(f) {
  if (isOnline(f.id)) return '<span class="presence-dot online"></span> Online now';
  return `<span class="presence-dot offline"></span> Last seen ${esc(timeAgo(f.lastSeen))}`;
}

function friendRow(f, opts = {}) {
  const online = isOnline(f.id);
  return `<div class="friend-row" data-user-row="${esc(f.username)}" role="button" tabindex="0">
    <div style="position:relative">
      ${avatarHtml(f, { size: 42, level: f.level })}
      <span class="presence-dot ${online ? 'online' : 'offline'}" style="position:absolute;right:-1px;bottom:-1px;border:2px solid var(--panel)"></span>
    </div>
    <div class="grow" style="min-width:0">
      <div class="name">${esc(f.username)} ${rankBadge(f.rank)}</div>
      <div class="sub">${presenceLabel(f)} · Lv ${esc(f.level ?? 1)}</div>
    </div>
    <div class="actions" data-no-open>
      ${opts.actions || ''}
    </div>
  </div>`;
}

export async function renderFriends(root, route) {
  let searchTerm = '';
  let results = [];
  let searching = false;
  let searchError = '';
  let disposed = false;

  if (state.mode === 'online') refreshFriends();

  root.innerHTML = `
    <div class="page-head">
      <div>
        <h1 class="page-title">Friends</h1>
        <p class="page-sub">Add rivals, see who is online and challenge them to a battle in a couple of taps.</p>
      </div>
      <div class="page-head-actions">
        <button class="btn primary" data-add>${icon('plus', 16)} Add friend</button>
        <button class="btn subtle" data-my-qr>${icon('qr', 16)} My QR card</button>
      </div>
    </div>

    <div class="friends-grid">
      <div class="card" data-friends-card>
        <div class="loading-state"><span class="spinner"></span><span>Loading your squad…</span></div>
      </div>

      <div class="room-side">
        <div class="card">
          <div class="section-head" style="margin-bottom:10px"><h2>Find players</h2></div>
          <div class="input-wrap">
            ${icon('search', 17)}
            <input class="input" data-search placeholder="Search by username…" autocomplete="off" ${state.mode === 'online' ? '' : 'disabled'} />
          </div>
          <div data-search-results style="margin-top:12px">${state.mode === 'online' ? '<p class="muted small">Type at least 2 characters to search.</p>' : '<p class="muted small">Connect a server to search players.</p>'}</div>
        </div>

        <div class="card tight">
          <div class="row" style="gap:10px">
            ${avatarHtml(state.user, { size: 46, level: state.user?.level })}
            <div class="grow" style="min-width:0">
              <strong style="font-size:14px">${esc(state.user?.username || 'You')}</strong>
              <div class="muted small">${esc(state.user?.title || 'PlayForge player')}</div>
            </div>
            ${icon('qr', 20)}
          </div>
          <button class="btn ghost tiny wide" data-share-card style="margin-top:12px">${icon('qr', 14)} Share my friend card</button>
          <p class="muted small" style="margin-top:8px">Friends can scan your card to open your profile and send a request.</p>
        </div>

        <div class="card" data-recent-card>
          <div class="section-head" style="margin-bottom:8px"><h2>Recent opponents</h2></div>
          <div class="muted small">Loading...</div>
        </div>
      </div>
    </div>
  `;

  const friendsCard = root.querySelector('[data-friends-card]');
  const searchInput = root.querySelector('[data-search]');
  const searchResults = root.querySelector('[data-search-results]');

  root.querySelector('[data-add]').addEventListener('click', openAddFriend);
  root.querySelector('[data-my-qr]').addEventListener('click', () => openProfileQr());
  root.querySelector('[data-share-card]').addEventListener('click', () => openProfileQr());

  /* ---------------- friends list ---------------- */
  function renderFriendsCard() {
    if (!state.mode || state.mode === 'offline') {
      friendsCard.innerHTML = emptyState({
        iconName: 'wifiOff',
        title: 'Friends need a server',
        text: 'Connect to a PlayForge server to add friends and battle online.',
        action: '<a class="btn primary" href="#/settings">Connect a server</a>'
      });
      return;
    }

    const friends = [...(state.friends || [])].sort((a, b) => Number(isOnline(b.id)) - Number(isOnline(a.id)) || (b.lastSeen || 0) - (a.lastSeen || 0));
    const incoming = state.incoming || [];
    const outgoing = state.outgoing || [];

    const sections = [];

    if (incoming.length) {
      sections.push(`<div class="friend-section" data-section="incoming">
        <div class="friend-section-head"><h3>Friend requests</h3><span class="count">${incoming.length}</span></div>
        <div class="friend-list">
          ${incoming
            .map(
              (r) => `<div class="friend-row" data-request="${esc(r.id)}">
                ${avatarHtml(r.user, { size: 42 })}
                <div class="grow" style="min-width:0">
                  <div class="name">${esc(r.user?.username || 'Player')}</div>
                  <div class="sub">wants to be friends · ${esc(timeAgo(r.createdAt))}</div>
                </div>
                <div class="actions">
                  <button class="btn tiny primary" data-accept="${esc(r.id)}">${icon('check', 14)} Accept</button>
                  <button class="btn tiny ghost" data-decline="${esc(r.id)}">Decline</button>
                </div>
              </div>`
            )
            .join('')}
        </div>
      </div>`);
    }

    if (outgoing.length) {
      sections.push(`<div class="friend-section" data-section="outgoing">
        <div class="friend-section-head"><h3>Sent requests</h3><span class="count">${outgoing.length}</span></div>
        <div class="friend-list">
          ${outgoing
            .map(
              (r) => `<div class="friend-row" data-outgoing="${esc(r.id)}">
                ${avatarHtml(r.user, { size: 42 })}
                <div class="grow" style="min-width:0">
                  <div class="name">${esc(r.user?.username || 'Player')}</div>
                  <div class="sub">Request pending · ${esc(timeAgo(r.createdAt))}</div>
                </div>
                <div class="actions">
                  <button class="btn tiny ghost" data-cancel-request="${esc(r.id)}">Cancel</button>
                </div>
              </div>`
            )
            .join('')}
        </div>
      </div>`);
    }

    sections.push(`<div class="friend-section" data-section="friends">
      <div class="friend-section-head"><h3>Your squad</h3><span class="count">${friends.length}</span></div>
      ${
        friends.length
          ? `<div class="friend-list">${friends
              .map((f) =>
                friendRow(f, {
                  actions: `<button class="btn tiny subtle" data-view="${esc(f.username)}" title="View profile">${icon('eye', 14)}</button>
                    <button class="btn tiny primary" data-challenge="${esc(f.id)}" title="Challenge ${esc(f.username)}">${icon('sword', 14)} Challenge</button>
                    <button class="btn tiny ghost" data-remove="${esc(f.id)}" data-name="${esc(f.username)}" title="Remove friend">${icon('trash', 14)}</button>`
                })
              )
              .join('')}</div>`
          : emptyState({
              iconName: 'users',
              title: 'Your squad is empty',
              text: 'Search for a player by username or share your QR card to get your first friend.',
              action: '<button class="btn primary" data-empty-add>Find friends</button>'
            })
      }
    </div>`);

    friendsCard.innerHTML = sections.join('');
    bindFriendsCard();
  }

  function bindFriendsCard() {
    friendsCard.querySelector('[data-empty-add]')?.addEventListener('click', openAddFriend);

    friendsCard.querySelectorAll('[data-accept]').forEach((btn) =>
      btn.addEventListener('click', async () => {
        btn.disabled = true;
        try {
          const res = await api.respondFriend(btn.dataset.accept, true);
          state.incoming = state.incoming.filter((r) => r.id !== btn.dataset.accept);
          toast({ type: 'success', title: 'Friend added', message: 'You can challenge them now.', icon: 'users' });
          sound.play('notify');
          refreshFriends();
          renderFriendsCard();
          if (res?.achievements?.length) (await import('../actions.js')).showUnlockedAchievements(res.achievements);
        } catch (err) {
          btn.disabled = false;
          notifyError(err);
        }
      })
    );

    friendsCard.querySelectorAll('[data-decline]').forEach((btn) =>
      btn.addEventListener('click', async () => {
        btn.disabled = true;
        try {
          await api.respondFriend(btn.dataset.decline, false);
          state.incoming = state.incoming.filter((r) => r.id !== btn.dataset.decline);
          renderFriendsCard();
        } catch (err) {
          btn.disabled = false;
          notifyError(err);
        }
      })
    );

    friendsCard.querySelectorAll('[data-cancel-request]').forEach((btn) =>
      btn.addEventListener('click', async () => {
        btn.disabled = true;
        try {
          await api.request('/api/friends/requests/' + encodeURIComponent(btn.dataset.cancelRequest), { method: 'DELETE' });
          state.outgoing = state.outgoing.filter((r) => r.id !== btn.dataset.cancelRequest);
          renderFriendsCard();
        } catch (err) {
          btn.disabled = false;
          notifyError(err);
        }
      })
    );

    friendsCard.querySelectorAll('[data-view]').forEach((btn) =>
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        navigate('/u/' + encodeURIComponent(btn.dataset.view));
      })
    );

    friendsCard.querySelectorAll('[data-challenge]').forEach((btn) =>
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        const friend = state.friends.find((f) => f.id === btn.dataset.challenge);
        challengeFriend(friend);
      })
    );

    friendsCard.querySelectorAll('[data-message]').forEach((btn) =>
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        const friend = state.friends.find((f) => f.id === btn.dataset.message);
        messageFriend(friend);
      })
    );

    friendsCard.querySelectorAll('[data-remove]').forEach((btn) =>
      btn.addEventListener('click', async (e) => {
        e.stopPropagation();
        const ok = await confirmModal({
          title: 'Remove friend?',
          message: `Remove @${btn.dataset.name} from your squad? You can always send a new request later.`,
          confirmLabel: 'Remove',
          danger: true
        });
        if (!ok) return;
        try {
          await api.removeFriend(btn.dataset.remove);
          state.friends = state.friends.filter((f) => f.id !== btn.dataset.remove);
          toast({ type: 'info', message: '@' + btn.dataset.name + ' removed.', icon: 'users' });
          renderFriendsCard();
        } catch (err) {
          notifyError(err);
        }
      })
    );

    friendsCard.querySelectorAll('[data-user-row]').forEach((row) => {
      const go = () => navigate('/u/' + encodeURIComponent(row.dataset.userRow));
      row.addEventListener('click', (e) => {
        if (e.target.closest('[data-no-open]') || e.target.closest('button')) return;
        go();
      });
      row.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          go();
        }
      });
    });
  }

  /* ---------------- search ---------------- */
  function renderSearch() {
    if (state.mode !== 'online') {
      searchResults.innerHTML = '<p class="muted small">Connect a server to search players.</p>';
      return;
    }
    if (searching) {
      searchResults.innerHTML = loadingState('Searching players…');
      return;
    }
    if (searchError) {
      searchResults.innerHTML = `<p class="form-error">${esc(searchError)}</p>`;
      return;
    }
    if (!searchTerm) {
      searchResults.innerHTML = '<p class="muted small">Type at least 2 characters to search.</p>';
      return;
    }
    if (!results.length) {
      searchResults.innerHTML = `<p class="muted small">No players match “${esc(searchTerm)}”. Check the spelling or try another name.</p>`;
      return;
    }
    searchResults.innerHTML = `<div class="friend-list">${results
      .map((u) => {
        const rel = u.relationship || (u.id === state.user?.id ? 'self' : 'none');
        const action =
          rel === 'self'
            ? '<span class="badge subtle">You</span>'
            : rel === 'friends'
            ? `<button class="btn tiny primary" data-challenge-user="${esc(u.id)}">${icon('sword', 13)} Challenge</button>`
            : rel === 'outgoing'
            ? '<span class="badge subtle">Requested</span>'
            : rel === 'incoming'
            ? `<button class="btn tiny primary" data-view-user="${esc(u.username)}">Respond</button>`
            : `<button class="btn tiny primary" data-add-user="${esc(u.username)}">${icon('plus', 13)} Add</button>`;
        return `<div class="friend-row" style="cursor:pointer" data-open-user="${esc(u.username)}">
          ${avatarHtml(u, { size: 40, level: u.level })}
          <div class="grow" style="min-width:0">
            <div class="name">${esc(u.username)}</div>
            <div class="sub">${isOnline(u.id) ? '<span class="presence-dot online"></span> Online' : '<span class="presence-dot offline"></span> Offline'} · Lv ${esc(u.level ?? 1)} · ${esc(u.rank?.name || 'Bronze')}</div>
          </div>
          <div class="actions">${action}</div>
        </div>`;
      })
      .join('')}</div>`;

    searchResults.querySelectorAll('[data-open-user]').forEach((row) => {
      row.addEventListener('click', (e) => {
        if (e.target.closest('button')) return;
        navigate('/u/' + encodeURIComponent(row.dataset.openUser));
      });
    });

    searchResults.querySelectorAll('[data-add-user]').forEach((btn) =>
      btn.addEventListener('click', async (e) => {
        e.stopPropagation();
        btn.disabled = true;
        try {
          await api.sendFriendRequest(btn.dataset.addUser);
          toast({ type: 'success', message: 'Request sent to @' + btn.dataset.addUser + '.', icon: 'send' });
          btn.outerHTML = '<span class="badge subtle">Requested</span>';
          refreshFriends();
        } catch (err) {
          btn.disabled = false;
          notifyError(err);
        }
      })
    );

    searchResults.querySelectorAll('[data-challenge-user]').forEach((btn) =>
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        const friend = state.friends.find((f) => f.id === btn.dataset.challengeUser) || results.find((u) => u.id === btn.dataset.challengeUser);
        challengeFriend(friend);
      })
    );

    searchResults.querySelectorAll('[data-view-user]').forEach((btn) =>
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        navigate('/u/' + encodeURIComponent(btn.dataset.viewUser));
      })
    );
  }

  const runSearch = debounce(async (term) => {
    if (disposed) return;
    if (state.mode !== 'online') return;
    if (!term || term.length < 2) {
      results = [];
      searching = false;
      searchError = '';
      renderSearch();
      return;
    }
    searching = true;
    searchError = '';
    renderSearch();
    try {
      const res = await api.searchUsers(term);
      if (disposed) return;
      results = res.results || [];
    } catch (err) {
      if (disposed) return;
      results = [];
      searchError = err.message || 'Search failed.';
    } finally {
      if (!disposed) {
        searching = false;
        renderSearch();
      }
    }
  }, 280);

  searchInput?.addEventListener('input', () => {
    searchTerm = searchInput.value.trim();
    runSearch(searchTerm);
  });

  async function loadRecentOpponents() {
    const card = root.querySelector('[data-recent-card]');
    if (!card) return;
    if (state.mode !== 'online') {
      card.innerHTML = '<div class="section-head" style="margin-bottom:8px"><h2>Recent opponents</h2></div><p class="muted small">Connect to a server to see recent opponents.</p>';
      return;
    }
    try {
      const res = await api.recentOpponents();
      if (disposed) return;
      const list = res.opponents || [];
      card.innerHTML = `<div class="section-head" style="margin-bottom:8px"><h2>Recent opponents</h2></div>${
        list.length ? `<div class="friend-list">${list.map((o) => `<div class="friend-row" data-user-row="${esc(o.user?.username || '')}" role="button" tabindex="0">
          ${avatarHtml(o.user, { size: 38 })}
          <div class="grow" style="min-width:0">
            <div class="name">${esc(o.user?.username || 'Player')}</div>
            <div class="sub">${esc(o.gameId || 'match')} ? ${esc(timeAgo(o.lastPlayedAt))}</div>
          </div>
          <div class="actions" data-no-open>
            <button class="btn ghost tiny" data-view-user="${esc(o.user?.username || '')}">View</button>
          </div>
        </div>`).join('')}</div>` : '<p class="muted small">No recent opponents yet. Play a quick match!</p>'
      }`;
      card.querySelectorAll('[data-user-row]').forEach((row) => {
        row.addEventListener('click', (e) => { if (e.target.closest('[data-no-open]')) return; navigate('/u/' + encodeURIComponent(row.dataset.userRow)); });
      });
      card.querySelectorAll('[data-view-user]').forEach((btn) => btn.addEventListener('click', (e) => { e.stopPropagation(); navigate('/u/' + encodeURIComponent(btn.dataset.viewUser)); }));
    } catch {
      if (!disposed) card.innerHTML = '<div class="section-head" style="margin-bottom:8px"><h2>Recent opponents</h2></div><p class="muted small">Could not load recent opponents.</p>';
    }
  }

  /* ---------------- subscriptions ---------------- */
  const unsubs = [];
  unsubs.push(bus.on('friends:updated', () => { if (!disposed) renderFriendsCard(); }));
  unsubs.push(bus.on('presence:updated', () => { if (!disposed) { renderFriendsCard(); renderSearch(); } }));
  unsubs.push(bus.on('connection', ({ connected }) => { if (!disposed && connected) refreshFriends(); }));

  renderFriendsCard();
  renderSearch();
  loadRecentOpponents();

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
