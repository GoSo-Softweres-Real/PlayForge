import { api } from '../api.js';
import { state, bus } from '../state.js';
import { icon, esc, avatarHtml, timeAgo } from '../util.js';
import { toast, notifyError, setButtonLoading } from '../ui.js';

export async function renderInbox(root) {
  root.innerHTML = `<div class="page-head"><div><h1 class="page-title">Inbox</h1><p class="page-sub">Direct messages with friends.</p></div></div><div class="card"><div class="loading-state"><span class="spinner"></span><span>Loading messages...</span></div></div>`;
  let messages = [];
  let activeUserId = null;

  async function load() {
    const res = await api.messages();
    messages = res.messages || [];
  }

  function threads() {
    const map = new Map();
    for (const m of messages) {
      const other = m.from === state.user?.id ? m.toUser : m.fromUser;
      const otherId = other?.id;
      if (!otherId) continue;
      if (!map.has(otherId)) map.set(otherId, { user: other, last: m, unread: 0 });
      const t = map.get(otherId);
      if (m.to === state.user?.id && !m.read) t.unread += 1;
      if (m.at > t.last.at) t.last = m;
    }
    return [...map.values()].sort((a,b) => b.last.at - a.last.at);
  }

  function render() {
    const list = threads();
    if (!activeUserId && list[0]) activeUserId = list[0].user.id;
    const active = list.find((t) => t.user.id === activeUserId) || null;
    const convo = messages.filter((m) => (m.from === activeUserId && m.to === state.user?.id) || (m.to === activeUserId && m.from === state.user?.id)).sort((a,b)=>a.at-b.at);
    root.innerHTML = `
      <div class="page-head"><div><h1 class="page-title">Inbox</h1><p class="page-sub">Direct messages with friends. Invite friends from the Friends page.</p></div></div>
      <div class="grid" style="display:grid;grid-template-columns:minmax(240px,320px) 1fr;gap:14px">
        <div class="card">
          <div class="section-head"><h2>Chats</h2></div>
          <div style="margin-top:10px;display:grid;gap:8px">
            ${list.length ? list.map((t) => `
              <button class="friend-row" data-thread="${esc(t.user.id)}" style="text-align:left;width:100%;border:${t.user.id===activeUserId?'1px solid var(--accent)':'1px solid transparent'}">
                ${avatarHtml(t.user, { size: 38 })}
                <div class="grow" style="min-width:0">
                  <div class="name">${esc(t.user.username)}</div>
                  <div class="sub">${esc((t.last.text || '').slice(0, 36))}</div>
                </div>
                ${t.unread ? `<span class="badge warm">${t.unread}</span>` : `<span class="muted small">${esc(timeAgo(t.last.at))}</span>`}
              </button>`).join('') : '<p class="muted small">No messages yet. Open a friend profile and start a chat.</p>'}
          </div>
        </div>
        <div class="card">
          ${active ? `
            <div class="section-head"><h2>${esc(active.user.username)}</h2><span class="muted small">${esc(timeAgo(active.last.at))}</span></div>
            <div style="margin:12px 0;display:grid;gap:8px;max-height:52vh;overflow:auto;padding-right:4px">
              ${convo.map((m) => {
                const mine = m.from === state.user?.id;
                return `<div style="display:flex;justify-content:${mine?'flex-end':'flex-start'}"><div style="max-width:78%;padding:10px 12px;border-radius:14px;background:${mine?'rgba(139,92,246,.22)':'rgba(255,255,255,.06)'};border:1px solid var(--line)">
                  <div style="white-space:pre-wrap;word-break:break-word">${esc(m.text)}</div>
                  <div class="muted small" style="margin-top:4px;text-align:right">${esc(timeAgo(m.at))}</div>
                </div></div>`;
              }).join('') || '<p class="muted small">No messages in this chat yet.</p>'}
            </div>
            <form data-send-form class="row" style="gap:8px">
              <input class="input" name="text" placeholder="Write a message..." maxlength="500" style="flex:1" />
              <button class="btn primary" type="submit">${icon('send', 15)}</button>
            </form>
          ` : `<div class="empty-state" style="padding:30px 10px"><div class="empty-icon">💬</div><h3>No chat selected</h3><p>Your friend conversations will appear here.</p></div>`}
        </div>
      </div>`;

    root.querySelectorAll('[data-thread]').forEach((btn) => btn.addEventListener('click', async () => {
      activeUserId = btn.dataset.thread;
      try { await api.markRead(activeUserId); } catch {}
      render();
    }));

    root.querySelector('[data-send-form]')?.addEventListener('submit', async (e) => {
      e.preventDefault();
      const input = e.currentTarget.querySelector('input[name="text"]');
      const text = input.value.trim();
      if (!text || !activeUserId) return;
      const btn = e.currentTarget.querySelector('button');
      setButtonLoading(btn, true);
      try {
        await api.sendMessage(activeUserId, text);
        input.value = '';
        await load();
        render();
      } catch (err) { notifyError(err); }
      finally { setButtonLoading(btn, false); }
    });
  }

  try {
    await load();
    render();
  } catch (err) {
    root.innerHTML = `<div class="empty-state" style="margin-top:8vh"><div class="empty-icon">💬</div><h3>Inbox unavailable</h3><p>${esc(err.message || 'Could not load messages.')}</p></div>`;
  }

  const unsub = bus.on('message:new', async () => { try { await load(); render(); } catch {} });
  return () => { try { unsub(); } catch {} };
}
