import { state } from '../state.js';
import { icon, esc } from '../util.js';
import { toast } from '../ui.js';

function shuffle(arr){ return [...arr].sort(()=>Math.random()-0.5); }

export async function renderTournaments(root) {
  const key = 'pf_tournaments';
  const load = () => { try { return JSON.parse(localStorage.getItem(key) || '[]'); } catch { return []; } };
  const save = (v) => localStorage.setItem(key, JSON.stringify(v));

  function render() {
    const items = load();
    root.innerHTML = `
      <div class="page-head"><div><h1 class="page-title">Tournaments</h1><p class="page-sub">Create quick brackets for your friends (local bracket manager). Play matches in normal rooms and advance winners.</p></div></div>
      <div class="card" style="margin-bottom:14px">
        <div class="section-head"><h2>Create bracket</h2></div>
        <form data-create class="row" style="gap:8px;flex-wrap:wrap;margin-top:10px">
          <input class="input" name="name" placeholder="Tournament name" style="min-width:220px" />
          <input class="input" name="players" placeholder="Player names, comma separated" style="min-width:320px;flex:1" />
          <button class="btn primary" type="submit">${icon('plus',15)} Create</button>
        </form>
      </div>
      <div style="display:grid;gap:14px">
        ${items.length ? items.map((t, idx) => `
          <div class="card">
            <div class="section-head"><h2>${esc(t.name)}</h2><span class="badge subtle">${esc(t.status || 'active')}</span></div>
            <div style="margin-top:10px;display:grid;gap:8px">
              ${(t.rounds || []).map((round, rIdx) => `
                <div>
                  <div class="muted small" style="margin-bottom:6px">Round ${rIdx+1}</div>
                  <div style="display:grid;gap:8px">
                    ${round.map((m, mIdx) => `
                      <div class="row" style="gap:8px;padding:10px;border:1px solid var(--line);border-radius:12px">
                        <div class="grow"><strong>${esc(m.a)}</strong> <span class="muted small">vs</span> <strong>${esc(m.b || 'BYE')}</strong></div>
                        ${m.winner ? `<span class="badge green">Winner: ${esc(m.winner)}</span>` : m.b ? `
                          <button class="btn subtle tiny" data-win="${idx}:${rIdx}:${mIdx}:a">${esc(m.a)}</button>
                          <button class="btn subtle tiny" data-win="${idx}:${rIdx}:${mIdx}:b">${esc(m.b)}</button>` : `<span class="badge subtle">Auto</span>`}
                      </div>`).join('')}
                  </div>
                </div>`).join('')}
            </div>
            <div class="row" style="gap:8px;margin-top:12px"><button class="btn ghost tiny" data-delete="${idx}">Delete</button></div>
          </div>`).join('') : '<div class="card"><p class="muted">No tournaments yet. Create one above.</p></div>'}
      </div>`;

    root.querySelector('[data-create]')?.addEventListener('submit', (e) => {
      e.preventDefault();
      const fd = new FormData(e.currentTarget);
      const name = String(fd.get('name') || 'PlayForge Cup').trim();
      const players = String(fd.get('players') || '').split(',').map(s=>s.trim()).filter(Boolean);
      if (players.length < 2) return toast({ type:'error', message:'Add at least 2 players.' });
      const list = shuffle(players);
      if (list.length % 2 === 1) list.push(null);
      const round1 = [];
      for (let i=0;i<list.length;i+=2) round1.push({ a:list[i], b:list[i+1], winner: list[i+1] ? null : list[i] });
      const items = load();
      items.unshift({ name, status:'active', rounds:[round1], createdAt: Date.now() });
      save(items); render();
    });

    root.querySelectorAll('[data-delete]').forEach((btn)=>btn.addEventListener('click', ()=>{ const items=load(); items.splice(Number(btn.dataset.delete),1); save(items); render(); }));
    root.querySelectorAll('[data-win]').forEach((btn)=>btn.addEventListener('click', ()=>{
      const [t,r,m,side] = btn.dataset.win.split(':').map((v,i)=> i<3?Number(v):v);
      const items=load(); const tour=items[t]; const match=tour.rounds[r][m]; match.winner = side==='a'?match.a:match.b;
      // build next round if all decided
      const round = tour.rounds[r];
      if (round.every(x=>x.winner)) {
        const winners = round.map(x=>x.winner).filter(Boolean);
        if (winners.length === 1) { tour.status = 'finished'; tour.champion = winners[0]; }
        else {
          const next=[]; for(let i=0;i<winners.length;i+=2) next.push({ a:winners[i], b:winners[i+1]||null, winner: winners[i+1]?null:winners[i] });
          tour.rounds.push(next);
        }
      }
      save(items); render();
      if (tour.champion) toast({ type:'success', title:'Champion!', message: tour.champion + ' won ' + tour.name, icon:'trophy' });
    }));
  }
  render();
  return null;
}
