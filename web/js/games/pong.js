import { icon } from '../util.js';
import { sound } from '../sound.js';

const W = 960;
const H = 540;
const PADDLE_H = 0.12;
const PADDLE_W = 0.02;
const BALL_R = 0.018;
const LEFT_X = 0.045;
const RIGHT_X = 0.955;
const BASE_SPEED = 0.62;
const MAX_SPEED = 1.35;
const WIN_SCORE = 7;

const clamp = (v, min, max) => Math.min(max, Math.max(min, v));
const rand = (min, max) => min + Math.random() * (max - min);

function serve(state, direction) {
  state.ball.x = 0.5;
  state.ball.y = rand(0.25, 0.75);
  const angle = rand(-0.38, 0.38);
  state.ball.vx = Math.cos(angle) * BASE_SPEED * direction;
  state.ball.vy = Math.sin(angle) * BASE_SPEED;
}

function normaliseSpeed(ball) {
  const speed = Math.hypot(ball.vx, ball.vy);
  if (speed > MAX_SPEED) {
    ball.vx = (ball.vx / speed) * MAX_SPEED;
    ball.vy = (ball.vy / speed) * MAX_SPEED;
  } else if (speed < BASE_SPEED) {
    const scale = BASE_SPEED / Math.max(0.0001, speed);
    ball.vx *= scale;
    ball.vy *= scale;
  }
}

export function createPong(ctx) {
  const { mount, mode } = ctx;
  let serverState = null;
  let local = null;
  let raf = null;
  let lastFrame = 0;
  let rafAcc = 0;
  let finished = false;
  let vibrated = false;
  let finishTimer = null;
  let myTarget = 0.5;
  let lastSent = 0;
  let sendTimer = null;
  let pendingY = null;
  let lastTime = performance.now();
  let aiTarget = 0.5;
  const keys = new Set();
  let disposed = false;

  mount.innerHTML = `
    <div class="pong-wrap">
      <canvas class="pong-canvas" width="${W}" height="${H}" data-canvas></canvas>
      <div class="row wrap" style="justify-content:center;gap:14px">
        <span class="turn-banner yours" data-status>${icon('bolt', 14)} <span>Get ready…</span></span>
        <span class="pong-hint">${mode === 'online' ? 'Move your mouse or finger — first to 7 wins' : 'Mouse, touch or W/S — first to 7 wins'}</span>
      </div>
    </div>
  `;
  const canvas = mount.querySelector('[data-canvas]');
  const statusEl = mount.querySelector('[data-status]');
  const g = canvas.getContext('2d');

  myTarget = 0.5;

  if (mode === 'solo') {
    local = {
      paddles: [0.5, 0.5],
      targets: [0.5, 0.5],
      ball: { x: 0.5, y: 0.5, vx: BASE_SPEED, vy: 0.2 },
      scores: [0, 0],
      status: 'countdown',
      countdown: 1.3,
      winner: null,
      over: false
    };
    aiTarget = 0.5;
    serve(local, Math.random() < 0.5 ? -1 : 1);
  }

  function view() {
    return mode === 'online' ? serverState : local;
  }

  function draw() {
    const v = view();
    const grad = g.createLinearGradient(0, 0, W, H);
    grad.addColorStop(0, '#05070f');
    grad.addColorStop(0.5, '#070b18');
    grad.addColorStop(1, '#04060d');
    g.fillStyle = grad;
    g.fillRect(0, 0, W, H);

    g.strokeStyle = 'rgba(34, 211, 238, 0.06)';
    g.lineWidth = 1;
    for (let x = 0; x <= W; x += 48) {
      g.beginPath();
      g.moveTo(x, 0);
      g.lineTo(x, H);
      g.stroke();
    }
    for (let y = 0; y <= H; y += 48) {
      g.beginPath();
      g.moveTo(0, y);
      g.lineTo(W, y);
      g.stroke();
    }

    g.setLineDash([10, 14]);
    g.strokeStyle = 'rgba(255, 255, 255, 0.16)';
    g.lineWidth = 2;
    g.beginPath();
    g.moveTo(W / 2, 12);
    g.lineTo(W / 2, H - 12);
    g.stroke();
    g.setLineDash([]);

    const scoreA = v?.scores?.[0] ?? 0;
    const scoreB = v?.scores?.[1] ?? 0;
    const mySide = mode === 'online' ? (ctx.you === 1 ? 1 : 0) : 0;
    g.textAlign = 'center';
    g.font = '700 44px "Space Mono", monospace';
    g.fillStyle = 'rgba(34, 211, 238, 0.9)';
    g.fillText(String(scoreA), W / 2 - 70, 62);
    g.fillStyle = 'rgba(244, 114, 182, 0.9)';
    g.fillText(String(scoreB), W / 2 + 70, 62);
    g.font = '600 11px "Space Mono", monospace';
    g.fillStyle = 'rgba(255,255,255,0.3)';
    g.fillText(mySide === 0 ? 'YOU' : mode === 'online' ? 'RIVAL' : 'AI', W / 2 - 70, 84);
    g.fillText(mySide === 1 ? 'YOU' : mode === 'online' ? 'RIVAL' : 'AI', W / 2 + 70, 84);

    if (!v) {
      g.font = '700 22px Outfit, sans-serif';
      g.fillStyle = 'rgba(255,255,255,0.6)';
      g.fillText('Waiting for the ball…', W / 2, H / 2);
      return;
    }

    const paddles = v.paddles || [0.5, 0.5];
    drawPaddle(LEFT_X, paddles[0], '#22d3ee');
    drawPaddle(RIGHT_X, paddles[1], '#f472b6');

    const ball = v.ball;
    if (ball) {
      const px = ball.x * W;
      const py = ball.y * H;
      const r = Math.max(7, BALL_R * H);
      const glow = g.createRadialGradient(px, py, 1, px, py, r * 4);
      glow.addColorStop(0, 'rgba(255,255,255,0.95)');
      glow.addColorStop(0.25, 'rgba(34, 211, 238, 0.8)');
      glow.addColorStop(1, 'rgba(34, 211, 238, 0)');
      g.fillStyle = glow;
      g.beginPath();
      g.arc(px, py, r * 4, 0, Math.PI * 2);
      g.fill();
      g.fillStyle = '#fff';
      g.beginPath();
      g.arc(px, py, r, 0, Math.PI * 2);
      g.fill();
    }

    if (v.status === 'countdown' && !v.over) {
      const n = Math.max(1, Math.ceil(v.countdown));
      g.font = '700 92px "Space Mono", monospace';
      g.fillStyle = 'rgba(34, 211, 238, 0.85)';
      g.fillText(String(n), W / 2, H / 2 + 20);
      g.font = '700 16px Outfit, sans-serif';
      g.fillStyle = 'rgba(255,255,255,0.55)';
      g.fillText('GET READY', W / 2, H / 2 + 58);
    }
    if (v.over) {
      g.font = '700 60px Outfit, sans-serif';
      g.fillStyle = '#fff';
      g.fillText('GAME OVER', W / 2, H / 2 + 10);
    }
  }

  function drawPaddle(x, y, color) {
    const px = x * W;
    const ph = PADDLE_H * H;
    const pw = Math.max(10, PADDLE_W * W);
    g.save();
    g.shadowColor = color;
    g.shadowBlur = 26;
    g.fillStyle = color;
    const top = clamp(y * H - ph / 2, 0, H - ph);
    if (g.roundRect) {
      g.beginPath();
      g.roundRect(px - pw / 2, top, pw, ph, 8);
      g.fill();
    } else {
      g.fillRect(px - pw / 2, top, pw, ph);
    }
    g.restore();
  }

  function tickLocal(dt) {
    if (!local || local.over) return;
    const s = local;
    s.targets[0] = clamp(s.targets[0], 0.06, 0.94);
    s.targets[1] = clamp(s.targets[1], 0.06, 0.94);

    for (let i = 0; i < 2; i++) {
      const diff = s.targets[i] - s.paddles[i];
      if (Math.abs(diff) > 0.0005) s.paddles[i] += diff * Math.min(1, dt * 16);
    }

    if (s.status === 'countdown') {
      s.countdown -= dt;
      if (s.countdown <= 0) {
        s.status = 'playing';
        s.countdown = 0;
        sound.play('go');
      }
      return;
    }

    const ball = s.ball;
    ball.x += ball.vx * dt;
    ball.y += ball.vy * dt;

    if (ball.y < BALL_R) {
      ball.y = BALL_R;
      ball.vy = Math.abs(ball.vy);
      sound.play('wall');
    } else if (ball.y > 1 - BALL_R) {
      ball.y = 1 - BALL_R;
      ball.vy = -Math.abs(ball.vy);
      sound.play('wall');
    }

    const leftPlane = LEFT_X + PADDLE_W / 2;
    if (ball.vx < 0 && ball.x - BALL_R <= leftPlane && ball.x + BALL_R > 0 && Math.abs(ball.y - s.paddles[0]) <= PADDLE_H / 2 + BALL_R) {
      ball.x = leftPlane + BALL_R;
      ball.vx = Math.abs(ball.vx) * 1.045;
      ball.vy += (ball.y - s.paddles[0]) * 2.2;
      normaliseSpeed(ball);
      sound.play('hit');
    }

    const rightPlane = RIGHT_X - PADDLE_W / 2;
    if (ball.vx > 0 && ball.x + BALL_R >= rightPlane && ball.x - BALL_R < 1 && Math.abs(ball.y - s.paddles[1]) <= PADDLE_H / 2 + BALL_R) {
      ball.x = rightPlane - BALL_R;
      ball.vx = -Math.abs(ball.vx) * 1.045;
      ball.vy += (ball.y - s.paddles[1]) * 2.2;
      normaliseSpeed(ball);
      sound.play('hit');
    }

    let scorer = null;
    if (ball.x < -0.08) scorer = 1;
    if (ball.x > 1.08) scorer = 0;
    if (scorer !== null) {
      s.scores[scorer] += 1;
      sound.play('score');
      if (s.scores[scorer] >= WIN_SCORE) {
        s.over = true;
        s.status = 'over';
        s.winner = scorer;
        finishLocal();
      } else {
        s.status = 'countdown';
        s.countdown = 1.15;
        serve(s, scorer === 0 ? 1 : -1);
      }
    }

    aiTarget += (ball.y + Math.sin(performance.now() / 700) * 0.04 - aiTarget) * Math.min(1, dt * 3.1);
    s.targets[1] = clamp(aiTarget, 0.07, 0.93);
  }

  function finishLocal() {
    if (finished || !local) return;
    finished = true;
    setTimeout(() => {
      if (disposed) return;
      ctx.finish({
        outcome: local.scores[0] > local.scores[1] ? 'win' : 'loss',
        score: local.scores[0],
        meta: { opponent: local.scores[1] }
      });
    }, 700);
  }

  function applyInput(y) {
    const val = clamp(y, 0.06, 0.94);
    myTarget = val;
    if (mode === 'solo' && local) local.targets[0] = val;
    if (mode === 'online') queueSend(val);
  }

  function queueSend(y) {
    pendingY = y;
    const now = performance.now();
    if (now - lastSent > 45) {
      flushSend();
    } else if (!sendTimer) {
      sendTimer = setTimeout(flushSend, 45 - (now - lastSent));
    }
  }

  function flushSend() {
    sendTimer = null;
    if (pendingY == null) return;
    lastSent = performance.now();
    const y = pendingY;
    pendingY = null;
    ctx.send({ type: 'paddle', y: Number(y.toFixed(4)) });
  }

  function onPointer(e) {
    const rect = canvas.getBoundingClientRect();
    if (!rect.height) return;
    applyInput((e.clientY - rect.top) / rect.height);
  }

  canvas.addEventListener('pointermove', onPointer);
  canvas.addEventListener('pointerdown', (e) => {
    canvas.setPointerCapture?.(e.pointerId);
    onPointer(e);
  });

  function onKeyDown(e) {
    const k = e.key.toLowerCase();
    if (['arrowup', 'arrowdown', 'w', 's'].includes(k)) {
      e.preventDefault();
      keys.add(k);
    }
  }
  function onKeyUp(e) {
    keys.delete(e.key.toLowerCase());
  }
  window.addEventListener('keydown', onKeyDown);
  window.addEventListener('keyup', onKeyUp);

  function stepKeys(dt) {
    if (!keys.size) return;
    let delta = 0;
    if (keys.has('arrowup') || keys.has('w')) delta -= 1;
    if (keys.has('arrowdown') || keys.has('s')) delta += 1;
    if (!delta) return;
    applyInput(myTarget + delta * dt * 1.7);
  }

  function updateStatus() {
    const v = view();
    if (!v) {
      statusEl.innerHTML = `${icon('clock', 14)} <span>Waiting for the rally…</span>`;
      return;
    }
    if (v.status === 'countdown') {
      statusEl.className = 'turn-banner';
      statusEl.innerHTML = `${icon('clock', 14)} <span>Get ready…</span>`;
    } else if (v.status === 'playing') {
      const mine = v.scores?.[mode === 'online' ? ctx.you : 0] ?? 0;
      const theirs = v.scores?.[mode === 'online' ? 1 - ctx.you : 1] ?? 0;
      statusEl.className = 'turn-banner ' + (mine >= theirs ? 'yours' : 'theirs');
      statusEl.innerHTML = `${icon('bolt', 14)} <span>${mine} — ${theirs} · First to ${WIN_SCORE}</span>`;
    } else {
      statusEl.className = 'turn-banner';
      statusEl.innerHTML = `<span>Match complete</span>`;
    }
  }

  function loop(now) {
    if (disposed) return;
    const dt = Math.min(0.05, (now - lastFrame) / 1000 || 0);
    lastFrame = now;
    stepKeys(dt);
    if (mode === 'solo') {
      rafAcc += dt;
      let guard = 0;
      while (rafAcc > 1 / 60 && guard++ < 4) {
        tickLocal(1 / 60);
        rafAcc -= 1 / 60;
      }
    }
    draw();
    updateStatus();
    raf = requestAnimationFrame(loop);
  }
  raf = requestAnimationFrame(loop);

  return {
    handleState(next) {
      if (mode !== 'online' || !next) return;
      serverState = next;
      if (!vibrated && next.status === 'playing') {
        vibrated = true;
        sound.play('go');
      }
      if (next.over && !finished) {
        finished = true;
        sound.play(next.winner === ctx.you ? 'win' : 'lose');
      }
    },
    handleEvent(ev) {
      if (!ev) return;
      if (ev.type === 'hit') sound.play('hit');
      else if (ev.type === 'wall') sound.play('wall');
      else if (ev.type === 'score') sound.play('score');
      else if (ev.type === 'go') sound.play('go');
    },
    destroy() {
      disposed = true;
      if (raf) cancelAnimationFrame(raf);
      raf = null;
      if (sendTimer) clearTimeout(sendTimer);
      if (finishTimer) clearTimeout(finishTimer);
      canvas.removeEventListener('pointermove', onPointer);
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
    }
  };
}

export const pong = (ctx) => createPong(ctx);
