'use strict';

const PADDLE_H = 0.12;
const PADDLE_W = 0.02;
const BALL_R = 0.018;
const LEFT_X = 0.045;
const RIGHT_X = 0.955;
const BASE_SPEED = 0.62;
const MAX_SPEED = 1.35;
const WIN_SCORE = 7;

function rand(min, max) {
  return min + Math.random() * (max - min);
}

function serve(state, direction) {
  state.ball.x = 0.5;
  state.ball.y = rand(0.25, 0.75);
  const angle = rand(-0.38, 0.38);
  state.ball.vx = Math.cos(angle) * BASE_SPEED * direction;
  state.ball.vy = Math.sin(angle) * BASE_SPEED;
  state.rally = 0;
}

function create() {
  const state = {
    paddles: [0.5, 0.5],
    targets: [0.5, 0.5],
    ball: { x: 0.5, y: 0.5, vx: BASE_SPEED, vy: 0.2 },
    scores: [0, 0],
    status: 'countdown',
    countdown: 1.6,
    winner: null,
    over: false,
    lastScorer: null,
    rally: 0,
    winScore: WIN_SCORE,
    tickRate: 30
  };
  serve(state, Math.random() < 0.5 ? -1 : 1);
  return state;
}

function action(state, index, move) {
  if (!move || move.type !== 'paddle') return { ok: false, error: 'Invalid action.' };
  const y = Number(move.y);
  if (!Number.isFinite(y)) return { ok: false, error: 'Invalid paddle position.' };
  state.targets[index] = Math.min(0.94, Math.max(0.06, y));
  return { ok: true, changed: false };
}

function bounceSpeed(state) {
  const speed = Math.hypot(state.ball.vx, state.ball.vy);
  if (speed > MAX_SPEED) {
    state.ball.vx = (state.ball.vx / speed) * MAX_SPEED;
    state.ball.vy = (state.ball.vy / speed) * MAX_SPEED;
  }
  if (speed < BASE_SPEED) {
    const scale = BASE_SPEED / Math.max(0.0001, speed);
    state.ball.vx *= scale;
    state.ball.vy *= scale;
  }
}

function tick(state, dt) {
  if (state.over) return { changed: false };
  const events = [];
  let changed = false;

  for (let i = 0; i < 2; i++) {
    const diff = state.targets[i] - state.paddles[i];
    if (Math.abs(diff) > 0.0005) {
      state.paddles[i] += diff * Math.min(1, dt * 16);
      changed = true;
    }
  }

  if (state.status === 'countdown') {
    state.countdown -= dt;
    if (state.countdown <= 0) {
      state.status = 'playing';
      state.countdown = 0;
      events.push({ type: 'go' });
      changed = true;
    }
    return { changed, events };
  }

  const ball = state.ball;
  ball.x += ball.vx * dt;
  ball.y += ball.vy * dt;
  changed = true;

  if (ball.y < BALL_R) {
    ball.y = BALL_R;
    ball.vy = Math.abs(ball.vy);
    events.push({ type: 'wall' });
  } else if (ball.y > 1 - BALL_R) {
    ball.y = 1 - BALL_R;
    ball.vy = -Math.abs(ball.vy);
    events.push({ type: 'wall' });
  }

  const leftPlane = LEFT_X + PADDLE_W / 2;
  if (ball.vx < 0 && ball.x - BALL_R <= leftPlane && ball.x + BALL_R > 0 && Math.abs(ball.y - state.paddles[0]) <= PADDLE_H / 2 + BALL_R) {
    ball.x = leftPlane + BALL_R;
    ball.vx = Math.abs(ball.vx) * 1.045;
    ball.vy += (ball.y - state.paddles[0]) * 2.2;
    state.rally += 1;
    bounceSpeed(state);
    events.push({ type: 'hit', side: 0 });
  }

  const rightPlane = RIGHT_X - PADDLE_W / 2;
  if (ball.vx > 0 && ball.x + BALL_R >= rightPlane && ball.x - BALL_R < 1 && Math.abs(ball.y - state.paddles[1]) <= PADDLE_H / 2 + BALL_R) {
    ball.x = rightPlane - BALL_R;
    ball.vx = -Math.abs(ball.vx) * 1.045;
    ball.vy += (ball.y - state.paddles[1]) * 2.2;
    state.rally += 1;
    bounceSpeed(state);
    events.push({ type: 'hit', side: 1 });
  }

  let scorer = null;
  if (ball.x < -0.08) scorer = 1;
  if (ball.x > 1.08) scorer = 0;
  if (scorer !== null) {
    state.scores[scorer] += 1;
    state.lastScorer = scorer;
    events.push({ type: 'score', by: scorer, scores: [...state.scores] });
    if (state.scores[scorer] >= WIN_SCORE) {
      state.over = true;
      state.status = 'over';
      state.winner = scorer;
    } else {
      state.status = 'countdown';
      state.countdown = 1.1;
      serve(state, scorer === 0 ? 1 : -1);
    }
  }

  const over = state.over
    ? { draw: false, winnerIndex: state.winner, scores: [...state.scores] }
    : null;
  return { changed, events, over };
}

function publicState(state, index) {
  return {
    ball: { x: +state.ball.x.toFixed(4), y: +state.ball.y.toFixed(4), vx: +state.ball.vx.toFixed(4), vy: +state.ball.vy.toFixed(4) },
    paddles: state.paddles.map((p) => +p.toFixed(4)),
    scores: state.scores,
    status: state.status,
    countdown: +state.countdown.toFixed(2),
    winner: state.winner,
    over: state.over,
    you: index,
    winScore: WIN_SCORE,
    serverNow: Date.now()
  };
}

module.exports = {
  id: 'pong',
  create,
  action,
  tick,
  publicState,
  tickInterval: 33,
  WIN_SCORE,
  constants: { PADDLE_H, PADDLE_W, BALL_R, LEFT_X, RIGHT_X }
};
