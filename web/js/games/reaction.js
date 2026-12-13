import { icon, esc } from '../util.js';
import { sound } from '../sound.js';

const TARGET = 3;
const MAX_ROUNDS = 7;
const GO_TIMEOUT = 3;
const ROUND_PAUSE = 2.2;

const rand = (min, max) => min + Math.random() * (max - min);

function newLocal() {
  return {
    phase: 'waiting',
    round: 1,
    scores: [0, 0],
    roundWinner: null,
    lastTime: null,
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

function finishLocal(state) {
  state.over = true;
  state.phase = 'over';
  state.timer = 0;
  const [a, b] = state.scores;
  state.draw = a === b;
  state.winner = a === b ? null : a > b ? 0 : 1;
}

export function createReaction(ctx) {
  const { mount, mode } = ctx;
  const you = mode === 'online' ? (ctx.you || 0) : 0;
  let online = null;
  let local = null;
  let interval = null;
  let aiTimer = null;
  let finishTimer = null;
  let finished = false;
  let disposed = false;
  let lastPhase = '';
  let sentRound = -1;
  let bestTime = null;

  mount.innerHTML = `
    <div class="row wrap" style="justify-content:center;gap:10px;margin-bottom:12px" data-scoreline></div>
    <div class="reaction-arena wait" data-arena tabindex="0" role="button" aria-label="Reaction arena">
      <div class="reaction-emoji" data-emoji>🧘</div>
      <div class="reaction-title" data-title>Get ready…</div>
      <div class="reaction-sub" data-sub>Wait for the green flash, then tap fast.</div>
      <div class="reaction-time" data-time></div>
    </div>
    <p class="muted small" style="margin-top:12px;text-align:center">
      ${mode === 'online' ? 'Tap the arena or press Space the instant it turns green.' : 'Tap the arena or press Space the instant it turns green. First to 3 — false starts give the robot a point.'}
    </p>
  `;
  const arena = mount.querySelector('[data-arena]');
  const scoreline = mount.querySelector('[data-scoreline]');
  const emojiEl = mount.querySelector('[data-emoji]');
  const titleEl = mount.querySelector('[data-title]');
  const subEl = mount.querySelector('[data-sub]');
  const timeEl = mount.querySelector('[data-time]');

  function view() {
    return mode === 'online' ? online : local;
  }

  function rivalName() {
    if (mode !== 'online') return 'The AI';
    const rival = (ctx.players || [])[1 - you];
    return rival?.username ? '@' + rival.username : 'Rival';
  }

  function render() {
    const s = view();
    const rival = rivalName();
    if (!s) {
      scoreline.innerHTML = `<span class="badge subtle">Connecting…</span>`;
      return;
    }
    const mine = s.scores?.[you] ?? 0;
    const theirs = s.scores?.[1 - you] ?? 0;
    scoreline.innerHTML = `
      <span class="score-pill you">You ${mine}</span>
      <span class="badge subtle">Round ${s.round || 1} / ${s.maxRounds || MAX_ROUNDS} · first to ${s.target || TARGET}</span>
      <span class="score-pill them">${esc(rival)} ${theirs}</span>
    `;

    arena.className = 'reaction-arena';
    timeEl.textContent = '';

    if (s.phase === 'waiting') {
      arena.classList.add('wait');
      emojiEl.textContent = '🧘';
      titleEl.textContent = 'Wait for it…';
      subEl.textContent = 'Do not tap until the arena turns green.';
      return;
    }

    if (s.phase === 'go') {
      arena.classList.add('go');
      emojiEl.textContent = '⚡';
      titleEl.textContent = 'TAP NOW!';
      subEl.textContent = 'Go go go!';
      return;
    }

    if (s.phase === 'roundOver') {
      const falseStart = s.falseStart === you;
      const myWin = s.roundWinner === you;
      const noWinner = s.roundWinner == null;
      if (falseStart) {
        arena.classList.add('bad');
        emojiEl.textContent = '🙈';
        titleEl.textContent = 'Too early!';
        subEl.textContent = 'False start — the point goes to ' + rival + '.';
      } else if (myWin) {
        arena.classList.add('go');
        emojiEl.textContent = '🎯';
        titleEl.textContent = 'Nailed it!';
        timeEl.textContent = s.lastTime ? s.lastTime + ' ms' : '';
        subEl.textContent = 'Point secured. Next round incoming…';
      } else if (noWinner) {
        arena.classList.add('wait');
        emojiEl.textContent = '😴';
        titleEl.textContent = 'Too slow';
        subEl.textContent = 'Nobody scored that round.';
      } else {
        arena.classList.add('bad');
        emojiEl.textContent = '💨';
        titleEl.textContent = 'Rival was faster';
        subEl.textContent = (s.lastTime ? s.lastTime + ' ms — ' : '') + 'shake it off and go again.';
      }
      if (s.timer) subEl.textContent += ` (${Math.ceil(s.timer)}s)`;
      return;
    }

    arena.classList.add('over');
    emojiEl.textContent = s.draw ? '🤝' : s.winner === you ? '🏆' : '💀';
    titleEl.textContent = s.draw ? 'Dead heat!' : s.winner === you ? 'You win the duel!' : 'Rival takes it';
    subEl.textContent = s.draw ? 'Perfectly matched reflexes.' : s.winner === you ? 'Lightning fast. Rematch?' : 'Next time, do not blink.';
  }

  function react() {
    if (!view() || view().over || view().phase === 'over') return;
    if (mode === 'online') {
      if (sentRound === online.round) return;
      sentRound = online.round;
      ctx.send({ type: 'react' });
      return;
    }
    const s = local;
    if (s.phase === 'waiting') {
      clearAiTimer();
      s.scores[1] += 1;
      s.roundWinner = 1;
      s.falseStart = 0;
      s.phase = 'roundOver';
      s.timer = ROUND_PAUSE;
      sound.play('wrong');
      render();
      return;
    }
    if (s.phase === 'go') {
      clearAiTimer();
      const ms = Math.max(1, Date.now() - s.goAt);
      s.scores[0] += 1;
      s.roundWinner = 0;
      s.lastTime = ms;
      bestTime = bestTime == null ? ms : Math.min(bestTime, ms);
      s.phase = 'roundOver';
      s.timer = ROUND_PAUSE;
      sound.play('score');
      render();
    }
  }

  function clearAiTimer() {
    if (aiTimer) clearTimeout(aiTimer);
    aiTimer = null;
  }

  function scheduleAi() {
    clearAiTimer();
    if (!local || local.over) return;
    const reaction = rand(210, 470);
    aiTimer = setTimeout(() => {
      aiTimer = null;
      if (!local || local.over || local.phase !== 'go') return;
      const ms = Math.max(1, Date.now() - local.goAt);
      local.scores[1] += 1;
      local.roundWinner = 1;
      local.lastTime = ms;
      local.phase = 'roundOver';
      local.timer = ROUND_PAUSE;
      sound.play('wrong');
      render();
    }, reaction);
  }

  function tickLocal(dt) {
    if (!local || local.over) return;
    const s = local;
    if (s.phase === 'waiting') {
      s.delay -= dt;
      if (s.delay <= 0) {
        s.phase = 'go';
        s.goAt = Date.now();
        s.timer = GO_TIMEOUT;
        sound.play('go');
        scheduleAi();
        render();
      }
      return;
    }
    if (s.phase === 'go') {
      s.timer -= dt;
      if (s.timer <= 0) {
        s.phase = 'roundOver';
        s.timer = ROUND_PAUSE;
        s.roundWinner = null;
        clearAiTimer();
        render();
      }
      return;
    }
    if (s.phase === 'roundOver') {
      s.timer -= dt;
      if (s.timer <= 0) {
        if (s.scores[0] >= TARGET || s.scores[1] >= TARGET || s.round >= MAX_ROUNDS) {
          finishLocal(s);
          render();
          sound.play(s.draw ? 'draw' : s.winner === 0 ? 'win' : 'lose');
          finishTimer = setTimeout(() => {
            if (disposed || finished) return;
            finished = true;
            ctx.finish({
              outcome: s.draw ? 'draw' : s.winner === 0 ? 'win' : 'loss',
              score: s.scores[0],
              meta: { reactionMs: bestTime || 0, rounds: s.round }
            });
          }, 900);
        } else {
          s.round += 1;
          beginRound(s);
          render();
        }
      }
    }
  }

  arena.addEventListener('click', react);
  arena.addEventListener('keydown', (e) => {
    if (e.key === ' ' || e.key === 'Enter') {
      e.preventDefault();
      react();
    }
  });
  function onKey(e) {
    if (e.code === 'Space') {
      const tag = document.activeElement?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA') return;
      e.preventDefault();
      react();
    }
  }
  window.addEventListener('keydown', onKey);

  if (mode === 'solo') {
    local = newLocal();
    render();
    let last = performance.now();
    interval = setInterval(() => {
      const now = performance.now();
      const dt = Math.min(0.2, (now - last) / 1000);
      last = now;
      tickLocal(dt);
    }, 50);
  } else {
    render();
  }

  return {
    handleState(next) {
      if (mode !== 'online' || !next) return;
      online = next;
      if (next.phase === 'go' && lastPhase !== 'go') sound.play('go');
      lastPhase = next.phase;
      if (next.phase !== 'go') {
        // allow a new react in the next round only after the round resets
      }
      if (next.over && !finished) {
        finished = true;
        sound.play(next.draw ? 'draw' : next.winner === you ? 'win' : 'lose');
      }
      render();
    },
    handleEvent(ev) {
      if (!ev) return;
      if (ev.type === 'react') sound.play(ev.index === you ? 'score' : 'wrong');
      else if (ev.type === 'falseStart') sound.play(ev.index === you ? 'wrong' : 'score');
      else if (ev.type === 'timeout') sound.play('tick');
      else if (ev.type === 'go') sound.play('go');
      else if (ev.type === 'over') sound.play('notify');
    },
    destroy() {
      disposed = true;
      if (interval) clearInterval(interval);
      interval = null;
      clearAiTimer();
      if (finishTimer) clearTimeout(finishTimer);
      finishTimer = null;
      window.removeEventListener('keydown', onKey);
    }
  };
}

export const reaction = (ctx) => createReaction(ctx);
