'use strict';

const CHOICES = ['rock', 'paper', 'scissors'];
const TARGET = 3;
const CHOOSE_TIME = 10;
const REVEAL_TIME = 2.6;

const BEATS = { rock: 'scissors', paper: 'rock', scissors: 'paper' };
const LABEL = { rock: 'Rock', paper: 'Paper', scissors: 'Scissors' };

function result(a, b) {
  if (a === b) return null;
  return BEATS[a] === b ? 0 : 1;
}

function create() {
  return {
    phase: 'choosing',
    round: 1,
    scores: [0, 0],
    choices: [null, null],
    phaseTimer: CHOOSE_TIME,
    reveal: null,
    over: false,
    winner: null,
    draw: false,
    pendingOver: false,
    target: TARGET
  };
}

function resolve(state) {
  for (let i = 0; i < 2; i++) {
    if (!CHOICES.includes(state.choices[i])) state.choices[i] = CHOICES[Math.floor(Math.random() * 3)];
  }
  const winner = result(state.choices[0], state.choices[1]);
  if (winner === 0) state.scores[0] += 1;
  if (winner === 1) state.scores[1] += 1;
  state.reveal = {
    choices: [...state.choices],
    winnerIndex: winner,
    draw: winner === null,
    labels: state.choices.map((c) => LABEL[c])
  };
  state.phase = 'reveal';
  state.phaseTimer = REVEAL_TIME;
  state.pendingOver = state.scores[0] >= TARGET || state.scores[1] >= TARGET;
  return winner;
}

function action(state, index, move) {
  if (state.over) return { ok: false, error: 'The duel is over.' };
  if (state.phase !== 'choosing') return { ok: false, error: 'Wait for the next round.' };
  if (!move || move.type !== 'choose' || !CHOICES.includes(move.choice)) {
    return { ok: false, error: 'Pick rock, paper or scissors.' };
  }
  if (state.choices[index] !== null) return { ok: false, error: 'You already locked in a choice.' };
  state.choices[index] = move.choice;
  if (state.choices[0] !== null && state.choices[1] !== null) {
    resolve(state);
    return {
      ok: true,
      changed: true,
      events: [{ type: 'reveal', reveal: state.reveal, scores: [...state.scores] }],
      over: null
    };
  }
  return { ok: true, changed: true, events: [{ type: 'locked', index }], over: null };
}

function tick(state, dt) {
  if (state.over) return { changed: false };
  const events = [];
  let changed = false;

  if (state.phase === 'choosing') {
    state.phaseTimer -= dt;
    if (state.phaseTimer <= 0) {
      resolve(state);
      events.push({ type: 'reveal', reveal: state.reveal, scores: [...state.scores] });
      changed = true;
    }
    return { changed, events };
  }

  if (state.phase === 'reveal') {
    state.phaseTimer -= dt;
    if (state.phaseTimer <= 0) {
      if (state.pendingOver || state.scores[0] >= TARGET || state.scores[1] >= TARGET) {
        state.over = true;
        state.phase = 'over';
        const [a, b] = state.scores;
        state.draw = a === b;
        state.winner = a === b ? null : a > b ? 0 : 1;
        const over = state.draw
          ? { draw: true, winnerIndex: null, scores: [...state.scores] }
          : { draw: false, winnerIndex: state.winner, scores: [...state.scores] };
        return { changed: true, events: [{ type: 'over' }], over };
      }
      state.round += 1;
      state.phase = 'choosing';
      state.choices = [null, null];
      state.phaseTimer = CHOOSE_TIME;
      state.reveal = null;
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
    scores: state.scores,
    you: index,
    yourChoice: state.choices[index],
    choiceLocked: state.choices[index] !== null,
    opponentLocked: state.choices[1 - index] !== null,
    phaseTimer: state.phase === 'reveal' ? +state.phaseTimer.toFixed(2) : null,
    reveal: state.reveal,
    over: state.over,
    winner: state.winner,
    draw: state.draw,
    target: TARGET,
    labels: LABEL
  };
}

module.exports = { id: 'rps', create, action, tick, publicState, tickInterval: 100, CHOICES, TARGET };
