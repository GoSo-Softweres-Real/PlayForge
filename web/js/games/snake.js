import { icon } from '../util.js';
import { sound } from '../sound.js';

const SIZE = 520;
const GRID = 20;
const CELL = SIZE / GRID;
const START_STEP = 0.14;
const MIN_STEP = 0.072;

export function createSnake(ctx) {
  const { mount } = ctx;
  let raf = null;
  let last = 0;
  let acc = 0;
  let step = START_STEP;
  let snake = [];
  let dir = { x: 1, y: 0 };
  let queue = [];
  let food = { x: 0, y: 0 };
  let score = 0;
  let over = false;
  let started = false;
  let finished = false;
  let disposed = false;
  let finishTimer = null;
  let swipe = null;

  mount.innerHTML = `
    <div class="snake-wrap">
      <div class="snake-hud">
        <span>Score <strong data-score>0</strong></span>
        <span>Length <strong data-length>3</strong></span>
        <span>Speed <strong data-speed>1×</strong></span>
      </div>
      <canvas class="snake-canvas" width="${SIZE}" height="${SIZE}" data-canvas aria-label="Neon Snake board"></canvas>
      <p class="muted small" style="text-align:center;margin-top:10px">Arrows, WASD or swipe. Eat glowing orbs — do not hit the walls or yourself.</p>
    </div>
  `;
  const canvas = mount.querySelector('[data-canvas]');
  const g = canvas.getContext('2d');
  const scoreEl = mount.querySelector('[data-score]');
  const lengthEl = mount.querySelector('[data-length]');
  const speedEl = mount.querySelector('[data-speed]');

  function reset() {
    snake = [
      { x: 9, y: 10 },
      { x: 8, y: 10 },
      { x: 7, y: 10 }
    ];
    dir = { x: 1, y: 0 };
    queue = [];
    score = 0;
    step = START_STEP;
    over = false;
    started = false;
    finished = false;
    placeFood();
    updateHud();
  }

  function placeFood() {
    let guard = 0;
    do {
      food = { x: Math.floor(Math.random() * GRID), y: Math.floor(Math.random() * GRID) };
      guard += 1;
    } while (snake.some((s) => s.x === food.x && s.y === food.y) && guard < 400);
  }

  function updateHud() {
    scoreEl.textContent = String(score);
    lengthEl.textContent = String(snake.length);
    speedEl.textContent = (START_STEP / step).toFixed(1) + '×';
  }

  function turn(x, y) {
    if (over) return;
    const base = queue.length ? queue[queue.length - 1] : dir;
    if (base.x === -x && base.y === -y) return;
    if (base.x === x && base.y === y) return;
    if (queue.length < 2) queue.push({ x, y });
  }

  function advance() {
    if (over) return;
    if (queue.length) dir = queue.shift();
    const head = { x: snake[0].x + dir.x, y: snake[0].y + dir.y };
    if (head.x < 0 || head.y < 0 || head.x >= GRID || head.y >= GRID) return die();
    const bodyLimit = snake.length - 1;
    for (let i = 0; i < bodyLimit; i++) {
      if (snake[i].x === head.x && snake[i].y === head.y) return die();
    }
    snake.unshift(head);
    if (head.x === food.x && head.y === food.y) {
      score += 10;
      step = Math.max(MIN_STEP, START_STEP - Math.floor(score / 60) * 0.008);
      sound.play('coin');
      placeFood();
    } else {
      snake.pop();
    }
    updateHud();
  }

  function die() {
    if (over) return;
    over = true;
    sound.play('lose');
    finishTimer = setTimeout(() => {
      if (disposed || finished) return;
      finished = true;
      ctx.finish({ outcome: 'score', score, meta: { length: snake.length, speed: +(START_STEP / step).toFixed(1) } });
    }, 950);
  }

  function draw() {
    const t = performance.now() / 1000;
    g.fillStyle = '#05070f';
    g.fillRect(0, 0, SIZE, SIZE);

    g.strokeStyle = 'rgba(163, 230, 53, 0.06)';
    g.lineWidth = 1;
    for (let i = 1; i < GRID; i++) {
      g.beginPath();
      g.moveTo(i * CELL, 0);
      g.lineTo(i * CELL, SIZE);
      g.stroke();
      g.beginPath();
      g.moveTo(0, i * CELL);
      g.lineTo(SIZE, i * CELL);
      g.stroke();
    }

    const pulse = 0.85 + Math.sin(t * 5) * 0.15;
    const fx = food.x * CELL + CELL / 2;
    const fy = food.y * CELL + CELL / 2;
    const glow = g.createRadialGradient(fx, fy, 1, fx, fy, CELL * 2.2 * pulse);
    glow.addColorStop(0, 'rgba(34, 211, 238, 0.9)');
    glow.addColorStop(0.35, 'rgba(34, 211, 238, 0.35)');
    glow.addColorStop(1, 'rgba(34, 211, 238, 0)');
    g.fillStyle = glow;
    g.beginPath();
    g.arc(fx, fy, CELL * 2.2 * pulse, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = '#e8fbff';
    g.beginPath();
    g.arc(fx, fy, CELL * 0.26, 0, Math.PI * 2);
    g.fill();

    for (let i = snake.length - 1; i >= 0; i--) {
      const seg = snake[i];
      const isHead = i === 0;
      const ratio = 1 - i / Math.max(1, snake.length);
      const pad = isHead ? 2.5 : 3.5;
      const r = 7;
      g.save();
      g.shadowColor = 'rgba(163, 230, 53, 0.7)';
      g.shadowBlur = isHead ? 22 : 10;
      const grd = g.createLinearGradient(seg.x * CELL, seg.y * CELL, (seg.x + 1) * CELL, (seg.y + 1) * CELL);
      grd.addColorStop(0, `rgba(163, 230, 53, ${0.65 + ratio * 0.35})`);
      grd.addColorStop(1, `rgba(34, 211, 238, ${0.45 + ratio * 0.4})`);
      g.fillStyle = grd;
      const x = seg.x * CELL + pad;
      const y = seg.y * CELL + pad;
      const w = CELL - pad * 2;
      if (g.roundRect) {
        g.beginPath();
        g.roundRect(x, y, w, w, r);
        g.fill();
      } else {
        g.fillRect(x, y, w, w);
      }
      g.restore();
    }

    const head = snake[0];
    if (head) {
      const hx = head.x * CELL + CELL / 2;
      const hy = head.y * CELL + CELL / 2;
      g.fillStyle = '#08130a';
      const off = CELL * 0.16;
      if (dir.x !== 0) {
        g.beginPath();
        g.arc(hx + off, hy - off * 0.8, CELL * 0.09, 0, Math.PI * 2);
        g.arc(hx + off, hy + off * 0.8, CELL * 0.09, 0, Math.PI * 2);
        g.fill();
      } else {
        g.beginPath();
        g.arc(hx - off * 0.8, hy + off, CELL * 0.09, 0, Math.PI * 2);
        g.arc(hx + off * 0.8, hy + off, CELL * 0.09, 0, Math.PI * 2);
        g.fill();
      }
    }

    if (!started) {
      g.fillStyle = 'rgba(6, 8, 18, 0.55)';
      g.fillRect(0, 0, SIZE, SIZE);
      g.textAlign = 'center';
      g.font = '800 26px Outfit, sans-serif';
      g.fillStyle = '#e9ffd6';
      g.fillText('NEON SNAKE', SIZE / 2, SIZE / 2 - 10);
      g.font = '600 13px "Space Mono", monospace';
      g.fillStyle = 'rgba(233, 255, 214, 0.7)';
      g.fillText('PRESS AN ARROW OR SWIPE', SIZE / 2, SIZE / 2 + 22);
    }

    if (over) {
      g.fillStyle = 'rgba(6, 8, 18, 0.6)';
      g.fillRect(0, 0, SIZE, SIZE);
      g.textAlign = 'center';
      g.font = '800 30px Outfit, sans-serif';
      g.fillStyle = '#ffb4c8';
      g.fillText('RUN OVER', SIZE / 2, SIZE / 2 - 4);
      g.font = '700 16px "Space Mono", monospace';
      g.fillStyle = '#e9ffd6';
      g.fillText('Score ' + score, SIZE / 2, SIZE / 2 + 26);
    }
  }

  function loop(now) {
    if (disposed) return;
    const dt = Math.min(0.05, (now - last) / 1000 || 0);
    last = now;
    if (started && !over) {
      acc += dt;
      let guard = 0;
      while (acc >= step && guard++ < 4) {
        acc -= step;
        advance();
        if (over) break;
      }
    }
    draw();
    raf = requestAnimationFrame(loop);
  }

  function start() {
    if (started || over) return;
    started = true;
    sound.play('go');
  }

  function onKey(e) {
    const tag = document.activeElement?.tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA') return;
    const key = e.key.toLowerCase();
    let x = 0;
    let y = 0;
    if (key === 'arrowup' || key === 'w') y = -1;
    else if (key === 'arrowdown' || key === 's') y = 1;
    else if (key === 'arrowleft' || key === 'a') x = -1;
    else if (key === 'arrowright' || key === 'd') x = 1;
    else return;
    e.preventDefault();
    start();
    turn(x, y);
  }

  function onPointerDown(e) {
    swipe = { x: e.clientX, y: e.clientY };
    start();
  }

  function onPointerUp(e) {
    if (!swipe) return;
    const dx = e.clientX - swipe.x;
    const dy = e.clientY - swipe.y;
    swipe = null;
    if (Math.abs(dx) < 18 && Math.abs(dy) < 18) return;
    if (Math.abs(dx) > Math.abs(dy)) turn(dx > 0 ? 1 : -1, 0);
    else turn(0, dy > 0 ? 1 : -1);
  }

  window.addEventListener('keydown', onKey);
  canvas.addEventListener('pointerdown', onPointerDown);
  canvas.addEventListener('pointerup', onPointerUp);

  reset();
  raf = requestAnimationFrame(loop);

  return {
    handleState() {},
    handleEvent() {},
    destroy() {
      disposed = true;
      if (raf) cancelAnimationFrame(raf);
      raf = null;
      if (finishTimer) clearTimeout(finishTimer);
      finishTimer = null;
      window.removeEventListener('keydown', onKey);
      canvas.removeEventListener('pointerdown', onPointerDown);
      canvas.removeEventListener('pointerup', onPointerUp);
    }
  };
}

export const snake = (ctx) => createSnake(ctx);
