'use strict';

const TARGET = 3;
const MAX_ROUNDS = 7;
const GO_TIMEOUT = 3;
const ROUND_PAUSE = 2.2;

function create() {
  return {
    phase: 'waiting',
    round: 1,
    scores: [0, 0],
    roundWinner: null,
    lastTime: null,
    bestTime: null,
    falseStart: null,
    delay: 1.6 + Math.random() * 2.6,
    goAt: null,
    timer: 0,
    over: false,
    winner: null,
    draw: false,
    target: TARGET,
    maxRounds: MAX_ROUNDS
  };
}

function beginRound(state) {
  state.phase = 'waiting';
  state.roundWinner = null;
  state.lastTime = null;
  state.falseStart = null;
  state.delay = 1.6 + Math.random() * 2.6;
  state.goAt = null;
  state.timer = 0;
}

function finish(state) {
  state.over = true;
  state.phase = 'over';
  state.timer = 0;
  const [a, b] = state.scores;
  if (a === b) {
    state.draw = true;
    state.winner = null;
  } else {
    state.winner = a > b ? 0 : 1;
  }
}

function action(state, index, move) {
  if (state.over) return { ok: false, error: 'The duel is over.' };
  if (!move || move.type !== 'react') return { ok: false, error: 'Invalid action.' };
  if (state.phase === 'go') {
    const ms = Date.now() - state.goAt;
    state.scores[index] += 1;
    state.roundWinner = index;
    state.lastTime = ms;
    if (!state.bestTime || ms < state.bestTime) state.bestTime = ms;
    state.phase = 'roundOver';
    state.timer = ROUND_PAUSE;
    return {
      ok: true,
      changed: true,
      events: [{ type: 'react', index, ms, scores: [...state.scores] }],
      over: null
    };
  }
  if (state.phase === 'waiting') {
    const other = 1 - index;
    state.scores[other] += 1;
    state.roundWinner = other;
    state.falseStart = index;
    state.phase = 'roundOver';
    state.timer = ROUND_PAUSE;
    return {
      ok: true,
      changed: true,
      events: [{ type: 'falseStart', index, scores: [...state.scores] }],
      over: null
    };
  }
  return { ok: false, error: 'Wait for the signal.' };
}

function tick(state, dt) {
  if (state.over) return { changed: false };
  const events = [];
  let changed = false;

  if (state.phase === 'waiting') {
    state.delay -= dt;
    if (state.delay <= 0) {
      state.phase = 'go';
      state.goAt = Date.now();
      state.timer = GO_TIMEOUT;
      events.push({ type: 'go', at: state.goAt });
      changed = true;
    }
    return { changed, events };
  }

  if (state.phase === 'go') {
    state.timer -= dt;
    if (state.timer <= 0) {
      state.phase = 'roundOver';
      state.timer = ROUND_PAUSE;
      state.roundWinner = null;
      events.push({ type: 'timeout' });
      changed = true;
    }
    return { changed, events };
  }

  if (state.phase === 'roundOver') {
    state.timer -= dt;
    if (state.timer <= 0) {
      if (state.scores[0] >= TARGET || state.scores[1] >= TARGET || state.round >= MAX_ROUNDS) {
        finish(state);
        const over = state.draw
          ? { draw: true, winnerIndex: null, scores: [...state.scores], lastTime: state.bestTime }
          : { draw: false, winnerIndex: state.winner, scores: [...state.scores], lastTime: state.bestTime };
        return { changed: true, events: [{ type: 'over' }], over };
      }
      state.round += 1;
      beginRound(state);
      events.push({ type: 'round', round: state.round });
      changed = true;
    }
  }
  return { changed, events };
}

function publicState(state, index) {
  return {
    phase: state.phase,
    round: state.round,
    maxRounds: state.maxRounds,
    target: state.target,
    scores: state.scores,
    roundWinner: state.roundWinner,
    lastTime: state.lastTime,
    bestTime: state.bestTime,
    falseStart: state.falseStart,
    you: index,
    over: state.over,
    winner: state.winner,
    draw: state.draw,
    timer: state.phase === 'roundOver' ? +state.timer.toFixed(2) : null
  };
}

module.exports = { id: 'reaction', create, action, tick, publicState, tickInterval: 100, TARGET };
