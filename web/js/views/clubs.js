import { state } from '../state.js';
import { icon, esc, timeAgo } from '../util.js';
import { toast, promptModal } from '../ui.js';

export async function renderClubs(root) {
  const key = 'pf_clubs';
  const load = () => { try { return JSON.parse(localStorage.getItem(key) || '[]'); } catch { return []; } };
  const save = (v) => localStorage.setItem(key, JSON.stringify(v));
  const me = state.user?.username || 'Player';

  function render() {
    const clubs = load();
    root.innerHTML = `
      <div class="page-head"><div><h1 class="page-title">Clubs & Parties</h1><p class="page-sub">Create a club, invite players by name, and run party game nights. (Local/social hub; use room codes for live battles.)</p></div></div>
      <div class="card" style="margin-bottom:14px">
        <div class="row" style="gap:8px;flex-wrap:wrap">
          <button class="btn primary" data-create-club>${icon('plus',15)} Create club</button>
          <button class="btn subtle" data-create-party>${icon('gamepad',15)} Start party</button>
        </div>
      </div>
      <div style="display:grid;gap:14px">
        ${clubs.length ? clubs.map((c, idx) => `
          <div class="card">
            <div class="section-head"><h2>${esc(c.name)}</h2><span class="badge subtle">${esc(c.type)}</span></div>
            <p class="muted small" style="margin-top:8px">${esc(c.description || '')}</p>
            <div style="margin-top:10px;display:flex;gap:8px;flex-wrap:wrap">${(c.members||[]).map(m=>`<span class="badge subtle">${esc(m)}</span>`).join('')}</div>
            <div style="margin-top:10px;display:grid;gap:8px">${(c.messages||[]).slice(-10).map(m=>`<div class="card" style="padding:10px"><strong>${esc(m.from)}</strong> <span class="muted small">${esc(timeAgo(m.at))}</span><div>${esc(m.text)}</div></div>`).join('') || '<p class="muted small">No messages yet.</p>'}</div>
            <div class="row" style="gap:8px;margin-top:10px;flex-wrap:wrap">
              <button class="btn subtle tiny" data-post="${idx}">Post message</button>
              <button class="btn ghost tiny" data-join="${idx}">Join</button>
              <button class="btn ghost tiny" data-delete="${idx}">Delete</button>
            </div>
          </div>`).join('') : '<div class="card"><p class="muted">No clubs or parties yet.</p></div>'}
      </div>`;

    root.querySelector('[data-create-club]')?.addEventListener('click', async () => {
      const name = await promptModal({ title:'Create club', label:'Club name', placeholder:'Neon Legends', submitLabel:'Create' });
      if (!name) return;
      const clubs = load(); clubs.unshift({ type:'club', name, description:'A PlayForge club.', members:[me], messages:[], createdAt:Date.now() }); save(clubs); render();
    });
    root.querySelector('[data-create-party]')?.addEventListener('click', async () => {
      const name = await promptModal({ title:'Start party', label:'Party name', placeholder:'Friday Night Battles', submitLabel:'Create' });
      if (!name) return;
      const clubs = load(); clubs.unshift({ type:'party', name, description:'Party lobby. Share a room code in chat to play together.', members:[me], messages:[], createdAt:Date.now() }); save(clubs); render();
    });
    root.querySelectorAll('[data-join]').forEach(btn=>btn.addEventListener('click', ()=>{ const clubs=load(); const c=clubs[Number(btn.dataset.join)]; if(!c.members.includes(me)) c.members.push(me); save(clubs); render(); }));
    root.querySelectorAll('[data-delete]').forEach(btn=>btn.addEventListener('click', ()=>{ const clubs=load(); clubs.splice(Number(btn.dataset.delete),1); save(clubs); render(); }));
    root.querySelectorAll('[data-post]').forEach(btn=>btn.addEventListener('click', async ()=>{ const text = await promptModal({ title:'Post message', label:'Message', placeholder:'Room code: ABCD ...', submitLabel:'Post', maxlength:300 }); if(!text) return; const clubs=load(); clubs[Number(btn.dataset.post)].messages.push({ from:me, text, at:Date.now() }); save(clubs); render(); }));
  }

  render();
  return null;
}
