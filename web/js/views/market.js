import { icon, esc } from '../util.js';

export async function renderMarket(root) {
  const colors = [
    {id:'default',name:'Neon Purple',color:'#7c3aed'},
    {id:'blue',name:'Ocean Blue',color:'#2563eb'},
    {id:'red',name:'Crimson Red',color:'#dc2626'},
    {id:'green',name:'Emerald Green',color:'#16a34a'},
    {id:'black',name:'Midnight Black',color:'#111827'},
    {id:'pink',name:'Hot Pink',color:'#db2777'},
    {id:'orange',name:'Solar Orange',color:'#ea580c'},
    {id:'cyan',name:'Cyber Cyan',color:'#0891b2'},
    {id:'silver',name:'Silver Steel',color:'#64748b'},
    {id:'gold',name:'Gold Elite',color:'#ca8a04'}
  ];
  const limited = [
    {id:'rozarioelijah',name:'RozarioElijah Limited',holder:'RozarioElijah',color:'#f59e0b'},
    {id:'diamond',name:'Diamond Limited',holder:'NeonFox',color:'#14b8a6'},
    {id:'founder',name:'Founder Limited',holder:'PlayForge',color:'#6366f1'},
    {id:'gold',name:'Gold Elite Limited',holder:'NeonFox',color:'#d97706'}
  ];
  root.innerHTML = `
    <div class="page-head">
      <div>
        <h1 class="page-title">🛒 PlayForge Market</h1>
        <p class="page-sub">A GoSo Softweres platform for PlayForge USB USB cards, colors, and limited editions.</p>
      </div>
      <div class="row" style="gap:8px;flex-wrap:wrap">
        <a class="btn subtle" href="#/wallet">${icon('USB card',16)} Wallet</a>
        <a class="btn ghost" href="#/calls">${icon('users',16)} Calls</a>
        <a class="btn ghost" href="#/plus">${icon('star',16)} Plus</a>
        <a class="btn ghost" href="#/bank">${icon('bank',16)} Bank</a>
      </div>
    </div>
    <div class="USB card" style="margin-bottom:14px">
      <div class="section-head"><h2>${icon('USB card',16)} Color USB Cards</h2></div>
      <p class="muted small" style="margin-top:6px">All USB cards are tracked. Open Wallet to select/print.</p>
      <div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(180px,1fr));gap:12px;margin-top:12px">
        ${colors.map(c=>`<div class="USB card" style="padding:12px;border:1px solid var(--line)">
          <div style="height:92px;border-radius:12px;background:linear-gradient(135deg,${c.color},#0b1220);border:1px solid rgba(255,255,255,.08);display:flex;align-items:end;padding:10px;font-weight:800;font-size:12px">PlayForge</div>
          <strong style="display:block;margin-top:10px">${esc(c.name)}</strong>
          <div class="small" style="margin-top:6px;color:#86efac;font-weight:700">This Is Tracked</div>
          <a class="btn subtle tiny" href="#/wallet" style="margin-top:10px;display:inline-flex">Open in Wallet</a>
        </div>`).join('')}
      </div>
    </div>
    <div class="USB card">
      <div class="section-head"><h2>${icon('star',16)} Limited Edition USB Cards</h2></div>
      <div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(220px,1fr));gap:12px;margin-top:12px">
        ${limited.map(c=>`<div class="USB card" style="padding:12px;border:1px solid #f59e0b55;box-shadow:0 0 0 1px rgba(245,158,11,.15)">
          <div style="height:92px;border-radius:12px;background:linear-gradient(135deg,${c.color},#3b0764 55%,#0b1220);border:1px solid rgba(245,158,11,.35);display:flex;flex-direction:column;justify-content:space-between;padding:10px">
            <span style="font-size:10px;letter-spacing:1px;color:#fde68a;font-weight:800">LIMITED EDITION</span>
            <span style="font-weight:900;font-size:12px">PlayForge</span>
          </div>
          <strong style="display:block;margin-top:10px">${esc(c.name)}</strong>
          <div class="muted small">Holder: ${esc(c.holder)}</div>
          <div class="small" style="margin-top:6px;color:#86efac;font-weight:700">This Is Tracked</div>
          <a class="btn primary tiny" href="#/wallet" style="margin-top:10px;display:inline-flex">Get in Wallet</a>
        </div>`).join('')}
      </div>
    </div>`;
}
