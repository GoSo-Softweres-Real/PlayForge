'use strict';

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

function create(players, opts = {}) {
  const starter = opts.starter === 1 ? 1 : 0;
  return {
    board: Array(9).fill(-1),
    turn: starter,
    starter,
    marks: ['X', 'O'],
    winner: null,
    line: null,
    draw: false,
    over: false,
    lastMove: null
  };
}

function action(state, index, move) {
  if (state.over) return { ok: false, error: 'This round is already finished.' };
  if (state.turn !== index) return { ok: false, error: 'It is not your turn yet.' };
  if (!move || move.type !== 'move') return { ok: false, error: 'Invalid move.' };
  const cell = Number(move.cell);
  if (!Number.isInteger(cell) || cell < 0 || cell > 8) return { ok: false, error: 'Invalid cell.' };
  if (state.board[cell] !== -1) return { ok: false, error: 'That cell is already taken.' };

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

  const over = state.over
    ? { draw: state.draw, winnerIndex: state.winner, scores: [state.winner === 0 ? 1 : 0, state.winner === 1 ? 1 : 0], line: state.line }
    : null;
  return { ok: true, changed: true, events: [{ type: 'move', cell, by: index }], over };
}

function publicState(state, index) {
  return {
    board: state.board,
    turn: state.turn,
    marks: state.marks,
    you: index,
    starter: state.starter,
    winner: state.winner,
    line: state.line,
    draw: state.draw,
    over: state.over,
    lastMove: state.lastMove
  };
}

module.exports = { id: 'ttt', create, action, publicState, winningLine, LINES };
