import { icon } from '../util.js';
import { sound } from '../sound.js';

const SIZE = 4;
const MAX_ANIM = 30;

export function create2048(ctx) {
  const { mount } = ctx;
  let board = empty();
  let score = 0;
  let over = false;
  let finished = false;
  let disposed = false;
  let finishTimer = null;
  let won = false;
  let swipe = null;

  mount.innerHTML = `
    <div class="g2048-wrap">
      <div class="g2048-hud">
        <div class="g2048-score"><small>Score</small><strong data-score>0</strong></div>
        <div class="g2048-score"><small>Best tile</small><strong data-best>2</strong></div>
        <button class="btn ghost tiny" data-end>${icon('check', 14)} End run</button>
      </div>
      <div class="g2048-board" data-board aria-label="2048 board"></div>
      <p class="muted small" style="text-align:center;margin-top:12px" data-status>Slide tiles with arrows, WASD or swipes. Equal tiles merge.</p>
    </div>
  `;
  const boardEl = mount.querySelector('[data-board]');
  const scoreEl = mount.querySelector('[data-score]');
  const bestEl = mount.querySelector('[data-best]');
  const statusEl = mount.querySelector('[data-status]');
  const endBtn = mount.querySelector('[data-end]');

  function empty() {
    return Array.from({ length: SIZE }, () => Array(SIZE).fill(0));
  }

  function tiles() {
    return board.flat();
  }

  function maxTile() {
    return Math.max(0, ...tiles());
  }

  function addRandom() {
    const free = [];
    for (let r = 0; r < SIZE; r++) {
      for (let c = 0; c < SIZE; c++) if (!board[r][c]) free.push([r, c]);
    }
    if (!free.length) return;
    const [r, c] = free[Math.floor(Math.random() * free.length)];
    board[r][c] = Math.random() < 0.9 ? 2 : 4;
  }

  function reset() {
    board = empty();
    score = 0;
    over = false;
    finished = false;
    won = false;
    addRandom();
    addRandom();
    render();
  }

  function render() {
    boardEl.innerHTML = board
      .flat()
      .map((value, index) => {
        const cls = value === 0 ? '' : value > 2048 ? 'tile-big' : 'tile-' + value;
        const anim = value > 0 && value <= MAX_ANIM ? 'style="animation-delay:' + (index % 4) * 8 + 'ms"' : '';
        return `<div class="g2048-cell">${value ? `<div class="g2048-tile ${cls}" ${anim}>${value}</div>` : ''}</div>`;
      })
      .join('');
    scoreEl.textContent = String(score);
    bestEl.textContent = String(maxTile());
    if (!over) {
      statusEl.textContent = won
        ? '2048 reached! Keep sliding for a bigger score.'
        : 'Slide tiles with arrows, WASD or swipes. Equal tiles merge.';
    }
  }

  function compress(line) {
    const vals = line.filter((v) => v);
    const out = [];
    let gained = 0;
    for (let i = 0; i < vals.length; i++) {
      if (i < vals.length - 1 && vals[i] === vals[i + 1]) {
        const merged = vals[i] * 2;
        out.push(merged);
        gained += merged;
        sound.play('merge');
        i++;
      } else {
        out.push(vals[i]);
      }
    }
    while (out.length < SIZE) out.push(0);
    return { line: out, gained };
  }

  function extract(dir, i) {
    if (dir === 'left') return [...board[i]];
    if (dir === 'right') return [...board[i]].reverse();
    if (dir === 'up') return board.map((row) => row[i]);
    return board.map((row) => row[i]).reverse();
  }

  function insert(dir, i, line) {
    if (dir === 'right') line = [...line].reverse();
    if (dir === 'down') line = [...line].reverse();
    if (dir === 'left' || dir === 'right') {
      board[i] = line;
    } else {
      for (let r = 0; r < SIZE; r++) board[r][i] = line[r];
    }
  }

  function move(dir) {
    if (over || disposed) return;
    const before = JSON.stringify(board);
    let gained = 0;
    for (let i = 0; i < SIZE; i++) {
      const line = extract(dir, i);
      const res = compress(line);
      gained += res.gained;
      insert(dir, i, res.line);
    }
    if (JSON.stringify(board) === before) {
      sound.play('back');
      return;
    }
    score += gained;
    addRandom();
    if (!won && maxTile() >= 2048) {
      won = true;
      sound.play('levelup');
    } else if (gained) {
      sound.play('merge');
    }
    render();
    if (!hasMoves()) endRun();
  }

  function hasMoves() {
    for (let r = 0; r < SIZE; r++) {
      for (let c = 0; c < SIZE; c++) {
        if (!board[r][c]) return true;
        if (c + 1 < SIZE && board[r][c] === board[r][c + 1]) return true;
        if (r + 1 < SIZE && board[r][c] === board[r + 1][c]) return true;
      }
    }
    return false;
  }

  function endRun() {
    if (over || finished) return;
    over = true;
    const tile = maxTile();
    statusEl.textContent = 'No moves left — banking your score…';
    sound.play(tile >= 2048 ? 'win' : 'lose');
    finishTimer = setTimeout(() => {
      if (disposed || finished) return;
      finished = true;
      ctx.finish({ outcome: 'score', score, meta: { tile, moves: 0 } });
    }, 850);
  }

  function onKey(e) {
    const tag = document.activeElement?.tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA') return;
    const key = e.key.toLowerCase();
    let dir = null;
    if (key === 'arrowleft' || key === 'a') dir = 'left';
    else if (key === 'arrowright' || key === 'd') dir = 'right';
    else if (key === 'arrowup' || key === 'w') dir = 'up';
    else if (key === 'arrowdown' || key === 's') dir = 'down';
    if (!dir) return;
    e.preventDefault();
    move(dir);
  }

  function onPointerDown(e) {
    swipe = { x: e.clientX, y: e.clientY };
  }

  function onPointerUp(e) {
    if (!swipe) return;
    const dx = e.clientX - swipe.x;
    const dy = e.clientY - swipe.y;
    swipe = null;
    if (Math.abs(dx) < 20 && Math.abs(dy) < 20) return;
    if (Math.abs(dx) > Math.abs(dy)) move(dx > 0 ? 'right' : 'left');
    else move(dy > 0 ? 'down' : 'up');
  }

  window.addEventListener('keydown', onKey);
  boardEl.addEventListener('pointerdown', onPointerDown);
  boardEl.addEventListener('pointerup', onPointerUp);
  endBtn.addEventListener('click', endRun);

  reset();

  return {
    handleState() {},
    handleEvent() {},
    destroy() {
      disposed = true;
      if (finishTimer) clearTimeout(finishTimer);
      finishTimer = null;
      window.removeEventListener('keydown', onKey);
      boardEl.removeEventListener('pointerdown', onPointerDown);
      boardEl.removeEventListener('pointerup', onPointerUp);
    }
  };
}

export const g2048 = (ctx) => create2048(ctx);
