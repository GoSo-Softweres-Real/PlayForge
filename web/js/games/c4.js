import { icon } from '../util.js';
import { sound } from '../sound.js';

const ROWS = 6;
const COLS = 7;

function emptyBoard() {
  return Array(ROWS * COLS).fill(-1);
}

function at(board, row, col) {
  return board[row * COLS + col];
}

function winningCells(board) {
  for (let r = 0; r < ROWS; r++) {
    for (let c = 0; c <= COLS - 4; c++) {
      const v = at(board, r, c);
      if (v !== -1 && v === at(board, r, c + 1) && v === at(board, r, c + 2) && v === at(board, r, c + 3))
        return [r * COLS + c, r * COLS + c + 1, r * COLS + c + 2, r * COLS + c + 3];
    }
  }
  for (let c = 0; c < COLS; c++) {
    for (let r = 0; r <= ROWS - 4; r++) {
      const v = at(board, r, c);
      if (v !== -1 && v === at(board, r + 1, c) && v === at(board, r + 2, c) && v === at(board, r + 3, c))
        return [r * COLS + c, (r + 1) * COLS + c, (r + 2) * COLS + c, (r + 3) * COLS + c];
    }
  }
  for (let r = 0; r <= ROWS - 4; r++) {
    for (let c = 0; c <= COLS - 4; c++) {
      const v = at(board, r, c);
      if (v !== -1 && v === at(board, r + 1, c + 1) && v === at(board, r + 2, c + 2) && v === at(board, r + 3, c + 3))
        return [r * COLS + c, (r + 1) * COLS + c + 1, (r + 2) * COLS + c + 2, (r + 3) * COLS + c + 3];
    }
  }
  for (let r = 0; r <= ROWS - 4; r++) {
    for (let c = 3; c < COLS; c++) {
      const v = at(board, r, c);
      if (v !== -1 && v === at(board, r + 1, c - 1) && v === at(board, r + 2, c - 2) && v === at(board, r + 3, c - 3))
        return [r * COLS + c, (r + 1) * COLS + c - 1, (r + 2) * COLS + c - 2, (r + 3) * COLS + c - 3];
    }
  }
  return null;
}

function dropRow(board, col) {
  for (let r = ROWS - 1; r >= 0; r--) if (board[r * COLS + col] === -1) return r;
  return -1;
}

function applyDrop(state, index, col) {
  if (state.over || state.turn !== index) return false;
  const row = dropRow(state.board, col);
  if (row === -1) return false;
  state.board[row * COLS + col] = index;
  state.lastMove = { row, col };
  const line = winningCells(state.board);
  if (line) {
    state.over = true;
    state.winner = index;
    state.line = line;
  } else if (state.board.every((v) => v !== -1)) {
    state.over = true;
    state.draw = true;
  } else {
    state.turn = 1 - index;
  }
  return true;
}

/* ---------- AI ---------- */
function scoreWindow(cells, me) {
  const mine = cells.filter((c) => c === me).length;
  const empty = cells.filter((c) => c === -1).length;
  const opp = cells.filter((c) => c !== me && c !== -1).length;
  if (mine && opp) return 0;
  if (mine === 3 && empty === 1) return 60;
  if (mine === 2 && empty === 2) return 8;
  if (mine === 1 && empty === 3) return 1;
  if (opp === 3 && empty === 1) return -70;
  if (opp === 2 && empty === 2) return -9;
  if (opp === 1 && empty === 3) return -1;
  return 0;
}

function evaluate(board, me) {
  const opp = 1 - me;
  let score = 0;
  const windows = [];
  for (let r = 0; r < ROWS; r++) for (let c = 0; c <= COLS - 4; c++) windows.push([at(board, r, c), at(board, r, c + 1), at(board, r, c + 2), at(board, r, c + 3)]);
  for (let c = 0; c < COLS; c++) for (let r = 0; r <= ROWS - 4; r++) windows.push([at(board, r, c), at(board, r + 1, c), at(board, r + 2, c), at(board, r + 3, c)]);
  for (let r = 0; r <= ROWS - 4; r++) for (let c = 0; c <= COLS - 4; c++) windows.push([at(board, r, c), at(board, r + 1, c + 1), at(board, r + 2, c + 2), at(board, r + 3, c + 3)]);
  for (let r = 0; r <= ROWS - 4; r++) for (let c = 3; c < COLS; c++) windows.push([at(board, r, c), at(board, r + 1, c - 1), at(board, r + 2, c - 2), at(board, r + 3, c - 3)]);
  for (const w of windows) score += scoreWindow(w, me);
  if (board[3 * COLS + 3] === me) score += 6;
  if (board[3 * COLS + 3] === opp) score -= 6;
  void opp;
  return score;
}

function aiChoose(state, me) {
  const board = state.board;
  const valid = [];
  for (let c = 0; c < COLS; c++) if (dropRow(board, c) !== -1) valid.push(c);
  if (!valid.length) return -1;
  // win now
  for (const c of valid) {
    const copy = [...board];
    const row = dropRow(copy, c);
    copy[row * COLS + c] = me;
    if (winningCells(copy)) return c;
  }
  // block
  const opp = 1 - me;
  for (const c of valid) {
    const copy = [...board];
    const row = dropRow(copy, c);
    copy[row * COLS + c] = opp;
    if (winningCells(copy)) return c;
  }
  let best = valid[0];
  let bestScore = -Infinity;
  for (const c of valid) {
    const copy = [...board];
    const row = dropRow(copy, c);
    copy[row * COLS + c] = me;
    let score = evaluate(copy, me);
    score += Math.abs(3 - c) * -1.2;
    if (score > bestScore) {
      bestScore = score;
      best = c;
    }
  }
  return best;
}

export function createC4(ctx) {
  const { mount, mode } = ctx;
  const you = mode === 'online' ? ctx.you : 0;
  let state = null;
  let timer = null;
  let finished = false;

  mount.innerHTML = `
    <div class="turn-banner" data-turn>${icon('clock', 14)} <span>Waiting for the board…</span></div>
    <div class="c4-wrap">
      <div class="c4-cols" data-cols>${Array.from({ length: COLS }, (_, i) => `<button class="c4-col-btn" data-col="${i}" aria-label="Drop in column ${i + 1}">▼</button>`).join('')}</div>
      <div class="c4-board" data-board></div>
    </div>
    <div class="game-foot" style="padding-top:16px"><span class="muted small" data-hint></span></div>
  `;
  const turnEl = mount.querySelector('[data-turn]');
  const boardEl = mount.querySelector('[data-board]');
  const colsEl = mount.querySelector('[data-cols]');
  const hintEl = mount.querySelector('[data-hint]');

  function render() {
    if (!state) return;
    const s = state;
    const myTurn = s.turn === you && !s.over;
    turnEl.className = 'turn-banner ' + (s.over ? '' : myTurn ? 'yours' : 'theirs');
    if (s.over) turnEl.innerHTML = `<span>${s.draw ? 'Board full — draw.' : s.winner === you ? 'Four in a row! You win.' : 'Your rival connected four.'}</span>`;
    else turnEl.innerHTML = myTurn ? `${icon('bolt', 14)}<span>Your drop — pick a column</span>` : `${icon('clock', 14)}<span>${mode === 'online' ? 'Waiting for your rival…' : 'AI is plotting…'}</span>`;

    boardEl.innerHTML = s.board
      .map((v, i) => {
        const win = s.line?.includes(i);
        return `<div class="c4-cell ${win ? 'win' : ''}" data-cell="${i}">
          ${v === -1 ? '' : `<span class="c4-disc on p${v}"></span>`}
        </div>`;
      })
      .join('');

    colsEl.querySelectorAll('[data-col]').forEach((btn) => {
      const col = Number(btn.dataset.col);
      const full = dropRow(s.board, col) === -1;
      btn.disabled = s.over || full || !myTurn || (mode === 'solo' && s.turn !== 0);
    });
    hintEl.textContent = mode === 'online' ? 'Drop discs, build four — blocked columns are full.' : 'You are red. The AI is yellow. Block its lines.';
  }

  function chooseCol(col) {
    if (!state || state.over) return;
    if (mode === 'online') {
      if (state.turn !== you) return;
      ctx.send({ type: 'move', col });
      sound.play('click');
      return;
    }
    if (state.turn !== 0) return;
    if (!applyDrop(state, 0, col)) return;
    sound.play('hit');
    render();
    if (state.over) return finishLocal();
    timer = setTimeout(aiMove, 420);
  }

  function aiMove() {
    timer = null;
    if (!state || state.over || state.turn !== 1) return;
    const col = aiChoose(state, 1);
    if (col >= 0) {
      applyDrop(state, 1, col);
      sound.play('hit');
      render();
      if (state.over) finishLocal();
    }
  }

  function finishLocal() {
    if (finished) return;
    finished = true;
    const outcome = state.draw ? 'draw' : state.winner === 0 ? 'win' : 'loss';
    setTimeout(() => ctx.finish({ outcome, score: state.winner === 0 ? 1 : 0, meta: {} }), 700);
  }

  colsEl.querySelectorAll('[data-col]').forEach((btn) => btn.addEventListener('click', () => chooseCol(Number(btn.dataset.col))));

  if (mode === 'solo') {
    state = { board: emptyBoard(), turn: 0, winner: null, line: null, draw: false, over: false, lastMove: null };
    render();
  } else {
    render();
  }

  return {
    handleState(next) {
      if (mode !== 'online' || !next) return;
      const prev = state?.board;
      state = next;
      if (prev && next.lastMove && prev[next.lastMove.row * COLS + next.lastMove.col] === -1) sound.play('hit');
      render();
    },
    handleEvent(ev) {
      if (ev?.type === 'drop') sound.play('hit');
    },
    destroy() {
      if (timer) clearTimeout(timer);
    }
  };
}

export const c4 = (ctx) => createC4(ctx);
