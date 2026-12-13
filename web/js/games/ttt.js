import { icon, esc, pick } from '../util.js';
import { sound } from '../sound.js';

const LINES = [
  [0, 1, 2], [3, 4, 5], [6, 7, 8],
  [0, 3, 6], [1, 4, 7], [2, 5, 8],
  [0, 4, 8], [2, 4, 6]
];

function winningLine(board) {
  for (const line of LINES) {
    const [a, b, c] = line;
    if (board[a] !== -1 && board[a] === board[b] && board[a] === board[c]) return line;
  }
  return null;
}

function newBoard() {
  return {
    board: Array(9).fill(-1),
    turn: 0,
    winner: null,
    line: null,
    draw: false,
    over: false,
    lastMove: null
  };
}

function applyMove(state, index, cell) {
  if (state.over || state.turn !== index || state.board[cell] !== -1) return false;
  state.board[cell] = index;
  state.lastMove = cell;
  const line = winningLine(state.board);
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

function bestMove(board, aiMark, humanMark) {
  let bestScore = -Infinity;
  let bestCell = -1;
  const empty = board.map((v, i) => (v === -1 ? i : -1)).filter((i) => i >= 0);
  for (const cell of empty) {
    const next = [...board];
    next[cell] = aiMark;
    const score = minimax(next, 0, false, aiMark, humanMark, -Infinity, Infinity);
    if (score > bestScore) {
      bestScore = score;
      bestCell = cell;
    }
  }
  return bestCell;
}

function minimax(board, depth, maximizing, aiMark, humanMark, alpha, beta) {
  const line = winningLine(board);
  if (line) {
    const who = board[line[0]];
    return who === aiMark ? 10 - depth : depth - 10;
  }
  if (board.every((v) => v !== -1)) return 0;
  if (maximizing) {
    let best = -Infinity;
    for (let i = 0; i < 9; i++) {
      if (board[i] !== -1) continue;
      board[i] = aiMark;
      best = Math.max(best, minimax(board, depth + 1, false, aiMark, humanMark, alpha, beta));
      board[i] = -1;
      alpha = Math.max(alpha, best);
      if (beta <= alpha) break;
    }
    return best;
  }
  let best = Infinity;
  for (let i = 0; i < 9; i++) {
    if (board[i] !== -1) continue;
    board[i] = humanMark;
    best = Math.min(best, minimax(board, depth + 1, true, aiMark, humanMark, alpha, beta));
    board[i] = -1;
    beta = Math.min(beta, best);
    if (beta <= alpha) break;
  }
  return best;
}

export function createTtt(ctx) {
  const { mount, mode } = ctx;
  const you = mode === 'online' ? ctx.you : 0;
  let state = null;
  let aiTimer = null;
  let finished = false;
  let local = null;

  mount.innerHTML = `
    <div class="turn-banner" data-turn>${icon('clock', 14)} <span>Waiting for the board…</span></div>
    <div class="ttt-board" data-board></div>
    <div class="game-foot" style="padding-top:18px">
      <span class="muted small" data-hint>${mode === 'online' ? 'Claim three in a row before your rival.' : 'Classic Tic-Tac-Toe against the house AI.'}</span>
    </div>
  `;
  const turnEl = mount.querySelector('[data-turn]');
  const boardEl = mount.querySelector('[data-board]');
  const hintEl = mount.querySelector('[data-hint]');

  function render() {
    if (!state) return;
    const s = state;
    const myTurn = s.turn === you;
    if (s.over) {
      turnEl.className = 'turn-banner';
      turnEl.innerHTML = `<span>${s.draw ? 'It is a draw.' : s.winner === you ? 'You won the board!' : 'Your rival took this one.'}</span>`;
    } else {
      turnEl.className = 'turn-banner ' + (myTurn ? 'yours' : 'theirs');
      turnEl.innerHTML = myTurn ? `${icon('bolt', 14)}<span>Your move — place an ${s.marks[you]}</span>` : `${icon('clock', 14)}<span>${mode === 'online' ? 'Waiting for your rival…' : 'The AI is thinking…'}</span>`;
    }
    boardEl.innerHTML = s.board
      .map((v, i) => {
        const cls = v === 0 ? 'x' : v === 1 ? 'o' : '';
        const isWin = s.line?.includes(i);
        const last = s.lastMove === i;
        const mark = v === -1 ? '' : s.marks[v];
        const disabled = s.over || v !== -1 || !myTurn || (mode === 'solo' && s.turn !== 0);
        return `<button class="ttt-cell ${cls} ${isWin ? 'win' : ''} ${last ? 'last' : ''} ${v !== -1 ? 'filled' : ''}" data-cell="${i}" ${disabled ? 'disabled' : ''} aria-label="Cell ${i + 1}">${mark}</button>`;
      })
      .join('');
    boardEl.querySelectorAll('[data-cell]').forEach((btn) => {
      btn.addEventListener('click', () => onCell(Number(btn.dataset.cell)));
    });
    hintEl.textContent = s.over
      ? mode === 'online'
        ? 'Rematch when you are ready.'
        : 'Run it back for a better record.'
      : mode === 'online'
      ? 'Claim three in a row before your rival.'
      : 'You are X — the AI is O.';
  }

  function onCell(cell) {
    if (!state || state.over) return;
    if (mode === 'online') {
      if (state.turn !== you || state.board[cell] !== -1) return;
      ctx.send({ type: 'move', cell });
      sound.play('click');
      return;
    }
    if (state.turn !== 0) return;
    if (!applyMove(state, 0, cell)) return;
    sound.play('click');
    render();
    if (state.over) return finishLocal();
    aiTimer = setTimeout(aiMove, 380);
  }

  function aiMove() {
    aiTimer = null;
    if (!state || state.over || state.turn !== 1) return;
    const cell = bestMove([...state.board], 1, 0);
    if (cell >= 0) {
      applyMove(state, 1, cell);
      sound.play('tick');
      render();
      if (state.over) finishLocal();
    }
  }

  function finishLocal() {
    if (finished) return;
    finished = true;
    const outcome = state.draw ? 'draw' : state.winner === 0 ? 'win' : 'loss';
    setTimeout(() => {
      ctx.finish({ outcome, score: state.winner === 0 ? 1 : 0, meta: {} });
    }, 650);
  }

  // solo boot
  if (mode === 'solo') {
    local = newBoard();
    local.marks = ['X', 'O'];
    const starter = Math.random() < 0.5 ? 0 : 1;
    local.turn = starter;
    state = local;
    render();
    if (starter === 1) aiTimer = setTimeout(aiMove, 520);
  } else {
    render();
  }

  return {
    handleState(next) {
      if (mode !== 'online' || !next) return;
      const prevBoard = state?.board;
      state = { ...next, marks: next.marks || ['X', 'O'] };
      if (prevBoard && next.lastMove != null && prevBoard[next.lastMove] === -1) sound.play('tick');
      render();
    },
    handleEvent(ev) {
      if (ev?.type === 'move') sound.play('click');
    },
    destroy() {
      if (aiTimer) clearTimeout(aiTimer);
      aiTimer = null;
    }
  };
}

export const ttt = (ctx) => createTtt(ctx);
