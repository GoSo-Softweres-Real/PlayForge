'use strict';

const ROWS = 6;
const COLS = 7;

function emptyBoard() {
  return Array(ROWS * COLS).fill(-1);
}

function at(board, row, col) {
  return board[row * COLS + col];
}

function winningCells(board) {
  // horizontal
  for (let r = 0; r < ROWS; r++) {
    for (let c = 0; c <= COLS - 4; c++) {
      const v = at(board, r, c);
      if (v !== -1 && v === at(board, r, c + 1) && v === at(board, r, c + 2) && v === at(board, r, c + 3)) {
        return [r * COLS + c, r * COLS + c + 1, r * COLS + c + 2, r * COLS + c + 3];
      }
    }
  }
  // vertical
  for (let c = 0; c < COLS; c++) {
    for (let r = 0; r <= ROWS - 4; r++) {
      const v = at(board, r, c);
      if (v !== -1 && v === at(board, r + 1, c) && v === at(board, r + 2, c) && v === at(board, r + 3, c)) {
        return [r * COLS + c, (r + 1) * COLS + c, (r + 2) * COLS + c, (r + 3) * COLS + c];
      }
    }
  }
  // diagonal down-right
  for (let r = 0; r <= ROWS - 4; r++) {
    for (let c = 0; c <= COLS - 4; c++) {
      const v = at(board, r, c);
      if (v !== -1 && v === at(board, r + 1, c + 1) && v === at(board, r + 2, c + 2) && v === at(board, r + 3, c + 3)) {
        return [r * COLS + c, (r + 1) * COLS + c + 1, (r + 2) * COLS + c + 2, (r + 3) * COLS + c + 3];
      }
    }
  }
  // diagonal down-left
  for (let r = 0; r <= ROWS - 4; r++) {
    for (let c = 3; c < COLS; c++) {
      const v = at(board, r, c);
      if (v !== -1 && v === at(board, r + 1, c - 1) && v === at(board, r + 2, c - 2) && v === at(board, r + 3, c - 3)) {
        return [r * COLS + c, (r + 1) * COLS + c - 1, (r + 2) * COLS + c - 2, (r + 3) * COLS + c - 3];
      }
    }
  }
  return null;
}

function create() {
  return {
    board: emptyBoard(),
    turn: 0,
    winner: null,
    line: null,
    draw: false,
    over: false,
    lastMove: null,
    rows: ROWS,
    cols: COLS
  };
}

function dropRow(board, col) {
  for (let r = ROWS - 1; r >= 0; r--) {
    if (at(board, r, col) === -1) return r;
  }
  return -1;
}

function action(state, index, move) {
  if (state.over) return { ok: false, error: 'This round is already finished.' };
  if (state.turn !== index) return { ok: false, error: 'It is not your turn yet.' };
  if (!move || move.type !== 'move') return { ok: false, error: 'Invalid move.' };
  const col = Number(move.col);
  if (!Number.isInteger(col) || col < 0 || col >= COLS) return { ok: false, error: 'Invalid column.' };
  const row = dropRow(state.board, col);
  if (row === -1) return { ok: false, error: 'That column is full.' };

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

  const over = state.over
    ? { draw: state.draw, winnerIndex: state.winner, scores: [state.winner === 0 ? 1 : 0, state.winner === 1 ? 1 : 0], line: state.line }
    : null;
  return { ok: true, changed: true, events: [{ type: 'drop', row, col, by: index }], over };
}

function publicState(state, index) {
  return {
    board: state.board,
    turn: state.turn,
    you: index,
    winner: state.winner,
    line: state.line,
    draw: state.draw,
    over: state.over,
    lastMove: state.lastMove,
    rows: ROWS,
    cols: COLS
  };
}

module.exports = { id: 'c4', create, action, publicState, winningCells, ROWS, COLS };
