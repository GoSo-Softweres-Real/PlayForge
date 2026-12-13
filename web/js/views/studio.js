import { state } from '../state.js';
import { icon, esc } from '../util.js';
import { toast, promptModal } from '../ui.js';

const KEY = 'pf_studio';

function load() { try { return JSON.parse(localStorage.getItem(KEY) || '{"cards":[],"packs":[],"challenges":[]}'); } catch { return { cards:[], packs:[], challenges:[] }; } }
function save(v) { localStorage.setItem(KEY, JSON.stringify(v)); }

export async function renderStudio(root) {
  function render() {
    const data = load();
    root.innerHTML = `
      <div class="page-head">
        <div>
          <h1 class="page-title">PlayForge Creation Studio</h1>
          <p class="page-sub">Create custom PlayForge Cards, trivia packs, and challenges.</p>
        </div>
      </div>

      <div class="grid" style="display:grid;grid-template-columns:repeat(auto-fit,minmax(280px,1fr));gap:14px">
        <div class="card">
          <div class="section-head"><h2>${icon('star',16)} Create Card</h2></div>
          <form data-card-form style="display:grid;gap:10px;margin-top:10px">
            <input class="input" name="name" placeholder="Card name" maxlength="40" required />
            <input class="input" name="art" placeholder="Emoji/art (e.g. 🔥)" maxlength="4" />
            <select class="input" name="rarity"><option>common</option><option>rare</option><option>epic</option><option>legendary</option></select>
            <input class="input" name="perk" placeholder="Perk/description" maxlength="80" />
            <button class="btn primary" type="submit">Save Card</button>
          </form>
        </div>

        <div class="card">
          <div class="section-head"><h2>${icon('chat',16)} Create Trivia Pack</h2></div>
          <form data-pack-form style="display:grid;gap:10px;margin-top:10px">
            <input class="input" name="name" placeholder="Pack name" maxlength="40" required />
            <textarea class="input" name="questions" placeholder="One per line: Question | Answer A | Answer B | Answer C | Answer D | CorrectIndex(0-3)" style="min-height:140px"></textarea>
            <button class="btn primary" type="submit">Save Pack</button>
          </form>
        </div>

        <div class="card">
          <div class="section-head"><h2>${icon('trophy',16)} Create Challenge</h2></div>
          <form data-challenge-form style="display:grid;gap:10px;margin-top:10px">
            <input class="input" name="title" placeholder="Challenge title" maxlength="50" required />
            <select class="input" name="gameId"><option value="snake">Neon Snake</option><option value="g2048">2048 Rush</option><option value="trivia">Trivia Blitz</option><option value="memory">Memory Matrix</option></select>
            <input class="input" name="target" type="number" min="1" placeholder="Target score" required />
            <button class="btn primary" type="submit">Save Challenge</button>
          </form>
        </div>
      </div>

      <div class="grid" style="display:grid;grid-template-columns:repeat(auto-fit,minmax(280px,1fr));gap:14px;margin-top:14px">
        <div class="card"><div class="section-head"><h2>Your Cards</h2></div><div style="display:grid;gap:8px;margin-top:10px">${data.cards.length ? data.cards.map((c,i)=>`<div class="row" style="justify-content:space-between;gap:8px;padding:10px;border:1px solid var(--line);border-radius:12px"><div><strong>${esc(c.art||'🃏')} ${esc(c.name)}</strong><div class="muted small">${esc(c.rarity)} • ${esc(c.perk||'')}</div></div><button class="btn ghost tiny" data-del-card="${i}">Delete</button></div>`).join('') : '<p class="muted small">No custom cards yet.</p>'}</div></div>
        <div class="card"><div class="section-head"><h2>Your Trivia Packs</h2></div><div style="display:grid;gap:8px;margin-top:10px">${data.packs.length ? data.packs.map((p,i)=>`<div class="row" style="justify-content:space-between;gap:8px;padding:10px;border:1px solid var(--line);border-radius:12px"><div><strong>${esc(p.name)}</strong><div class="muted small">${p.questions.length} questions</div></div><button class="btn ghost tiny" data-del-pack="${i}">Delete</button></div>`).join('') : '<p class="muted small">No packs yet.</p>'}</div></div>
        <div class="card"><div class="section-head"><h2>Your Challenges</h2></div><div style="display:grid;gap:8px;margin-top:10px">${data.challenges.length ? data.challenges.map((c,i)=>`<div class="row" style="justify-content:space-between;gap:8px;padding:10px;border:1px solid var(--line);border-radius:12px"><div><strong>${esc(c.title)}</strong><div class="muted small">${esc(c.gameId)} • target ${esc(c.target)}</div></div><button class="btn ghost tiny" data-del-challenge="${i}">Delete</button></div>`).join('') : '<p class="muted small">No challenges yet.</p>'}</div></div>
      </div>`;

    root.querySelector('[data-card-form]').addEventListener('submit', (e) => {
      e.preventDefault();
      const fd = new FormData(e.currentTarget);
      const data = load();
      data.cards.unshift({ name:String(fd.get('name')||'').trim(), art:String(fd.get('art')||'🃏').trim(), rarity:String(fd.get('rarity')||'common'), perk:String(fd.get('perk')||'').trim(), createdAt:Date.now(), by: state.user?.username || 'Player' });
      save(data); toast({ type:'success', message:'Card saved.', icon:'check' }); render();
    });
    root.querySelector('[data-pack-form]').addEventListener('submit', (e) => {
      e.preventDefault();
      const fd = new FormData(e.currentTarget);
      const name = String(fd.get('name')||'').trim();
      const lines = String(fd.get('questions')||'').split('\n').map(l=>l.trim()).filter(Boolean);
      const questions = lines.map(line => {
        const [q,a,b,c,d,correct] = line.split('|').map(s=>String(s||'').trim());
        return { q, choices:[a,b,c,d], answer:Number(correct||0) };
      }).filter(q=>q.q && q.choices.filter(Boolean).length>=2);
      const data = load();
      data.packs.unshift({ name, questions, createdAt:Date.now(), by: state.user?.username || 'Player' });
      save(data); toast({ type:'success', message:'Trivia pack saved.', icon:'check' }); render();
    });
    root.querySelector('[data-challenge-form]').addEventListener('submit', (e) => {
      e.preventDefault();
      const fd = new FormData(e.currentTarget);
      const data = load();
      data.challenges.unshift({ title:String(fd.get('title')||'').trim(), gameId:String(fd.get('gameId')||'snake'), target:Number(fd.get('target')||0), createdAt:Date.now(), by: state.user?.username || 'Player' });
      save(data); toast({ type:'success', message:'Challenge saved.', icon:'check' }); render();
    });

    root.querySelectorAll('[data-del-card]').forEach(b=>b.addEventListener('click', ()=>{ const d=load(); d.cards.splice(Number(b.dataset.delCard),1); save(d); render(); }));
    root.querySelectorAll('[data-del-pack]').forEach(b=>b.addEventListener('click', ()=>{ const d=load(); d.packs.splice(Number(b.dataset.delPack),1); save(d); render(); }));
    root.querySelectorAll('[data-del-challenge]').forEach(b=>b.addEventListener('click', ()=>{ const d=load(); d.challenges.splice(Number(b.dataset.delChallenge),1); save(d); render(); }));
  }

  render();
  return null;
}
