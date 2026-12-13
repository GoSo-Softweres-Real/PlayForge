import { esc } from '../util.js';
import { sound } from '../sound.js';
import { randInt } from '../util.js';

const CHOICES = ['rock', 'paper', 'scissors'];
const HANDS = { rock: '✊', paper: '✋', scissors: '✌️' };
const LABELS = { rock: 'Rock', paper: 'Paper', scissors: 'Scissors' };
const BEATS = { rock: 'scissors', paper: 'rock', scissors: 'paper' };
const COUNTER = { rock: 'paper', paper: 'scissors', scissors: 'rock' };
const TARGET = 3;
const CHOOSE_TIME = 10;
const REVEAL_TIME = 2.6;

function result(a, b) {
  if (a === b) return null;
  return BEATS[a] === b ? 0 : 1;
}

function newLocal() {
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
    target: TARGET
  };
}

function resolveLocal(state, history) {
  let choice = state.choices[0];
  if (!CHOICES.includes(choice)) choice = CHOICES[randInt(0, 2)];
  let ai = CHOICES[randInt(0, 2)];
  const last = history[history.length - 1];
  if (last && Math.random() < 0.34) ai = COUNTER[last];
  state.choices = [choice, ai];
  const winner = result(choice, ai);
  if (winner === 0) state.scores[0] += 1;
  if (winner === 1) state.scores[1] += 1;
  state.reveal = {
    choices: [choice, ai],
    labels: [LABELS[choice], LABELS[ai]],
    winnerIndex: winner,
    draw: winner === null
  };
  state.phase = 'reveal';
  state.phaseTimer = REVEAL_TIME;
  return winner;
}

export function createRps(ctx) {
  const { mount, mode } = ctx;
  const you = mode === 'online' ? (ctx.you || 0) : 0;
  let online = null;
  let local = null;
  let interval = null;
  let finishTimer = null;
  let finished = false;
  let disposed = false;
  let chooseDeadline = 0;
  let signature = '';
  const history = [];

  mount.innerHTML = `
    <div class="rps-wrap">
      <div class="rps-scoreline" data-score></div>
      <div data-stage></div>
    </div>
  `;
  const scoreEl = mount.querySelector('[data-score]');
  const stage = mount.querySelector('[data-stage]');

  function view() {
    return mode === 'online' ? online : local;
  }

  function rivalName() {
    if (mode !== 'online') return 'AI';
    const rival = (ctx.players || [])[1 - you];
    return rival?.username ? '@' + rival.username : 'Rival';
  }

  function myChoice(s) {
    return mode === 'online' ? s.yourChoice : s.choices?.[0];
  }

  function locked(s) {
    return mode === 'online' ? !!s.choiceLocked : s.choices?.[0] != null;
  }

  function timerText(s) {
    if (s.phase === 'choosing') {
      const left = mode === 'online' ? Math.max(0, (chooseDeadline - Date.now()) / 1000) : s.phaseTimer;
      return `Choose in ${Math.max(0, left).toFixed(1)}s`;
    }
    if (s.phase === 'reveal') return `Next round in ${Math.max(0, s.phaseTimer || 0).toFixed(1)}s`;
    return '';
  }

  function choiceButtons(s, mine, isLocked) {
    return `<div class="rps-choices">${CHOICES.map(
      (c) => `<button class="rps-choice ${mine === c ? 'selected' : ''}" data-choice="${c}" ${isLocked || s.over ? 'disabled' : ''} aria-label="${LABELS[c]}">
        <span class="hand">${HANDS[c]}</span>
        <span>${LABELS[c]}</span>
      </button>`
    ).join('')}</div>`;
  }

  function render() {
    const s = view();
    if (!s) {
      stage.innerHTML = `<div class="turn-banner"><span>Connecting to the arena…</span></div>`;
      return;
    }
    const mine = s.scores?.[you] ?? 0;
    const theirs = s.scores?.[1 - you] ?? 0;
    const myScroll = s.round || 1;
    scoreEl.innerHTML = `
      <span class="score-pill you">You ${mine}</span>
      <span class="vs">BEST OF 5</span>
      <span class="score-pill them">${esc(rivalName())} ${theirs}</span>
      <span class="badge subtle">Round ${myScroll}</span>
    `;

    const phase = s.phase;
    signature = `${phase}:${s.round}:${mine}:${theirs}:${myChoice(s) || ''}:${s.over ? 1 : 0}`;
    const rivalLabel = esc(rivalName());

    if (phase === 'choosing') {
      const isLocked = locked(s);
      stage.innerHTML = `
        <div class="turn-banner ${isLocked ? 'theirs' : 'yours'}">${isLocked ? 'Locked in — waiting for ' + rivalLabel + '…' : 'Lock in your move'}</div>
        ${choiceButtons(s, myChoice(s), isLocked)}
        <div class="rps-countdown" data-countdown>${timerText(s)}</div>
      `;
      bindChoices();
      return;
    }

    if (phase === 'reveal') {
      const reveal = s.reveal || { choices: [null, null], labels: [] };
      const mineHand = reveal.choices?.[you];
      const theirHand = reveal.choices?.[1 - you];
      const won = reveal.winnerIndex === you;
      const lost = reveal.winnerIndex != null && reveal.winnerIndex !== you;
      const verdict = reveal.draw ? 'Draw — nobody scores.' : won ? 'You take the round!' : `${rivalLabel} takes the round.`;
      stage.innerHTML = `
        <div class="turn-banner ${won ? 'yours' : lost ? 'theirs' : ''}">${verdict}</div>
        <div class="rps-reveal">
          <div class="rps-hand-big ${won ? 'winner' : ''}">
            <span class="hand">${HANDS[mineHand] || '❔'}</span>
            <small>You · ${esc(reveal.labels?.[you] || LABELS[mineHand] || '—')}</small>
          </div>
          <span class="vs-badge">VS</span>
          <div class="rps-hand-big ${lost ? 'winner' : ''}">
            <span class="hand">${HANDS[theirHand] || '❔'}</span>
            <small>${rivalLabel} · ${esc(reveal.labels?.[1 - you] || LABELS[theirHand] || '—')}</small>
          </div>
        </div>
        <div class="rps-countdown" data-countdown>${timerText(s)}</div>
      `;
      return;
    }

    const myFinal = s.over ? (s.draw ? 'draw' : s.winner === you ? 'win' : 'loss') : '';
    stage.innerHTML = `
      <div class="turn-banner ${myFinal === 'win' ? 'yours' : ''}">
        ${myFinal === 'win' ? 'You won the duel!' : myFinal === 'draw' ? 'The duel ended level.' : 'Rival takes the duel.'}
      </div>
      <div class="rps-countdown">Final score ${mine} — ${theirs}. Rematch when you are ready.</div>
      ${choiceButtons(s, myChoice(s), true)}
    `;
  }

  function bindChoices() {
    stage.querySelectorAll('[data-choice]').forEach((btn) => {
      btn.addEventListener('click', () => choose(btn.dataset.choice));
    });
  }

  function choose(choice) {
    const s = view();
    if (!s || s.over || s.phase !== 'choosing' || locked(s)) return;
    if (mode === 'online') {
      ctx.send({ type: 'choose', choice });
      sound.play('click');
      return;
    }
    s.choices[0] = choice;
    history.push(choice);
    sound.play('click');
    setTimeout(() => {
      if (disposed || !local || local.phase !== 'choosing' || local.over) return;
      resolveLocal(local, history);
      sound.play(local.reveal?.draw ? 'draw' : local.reveal?.winnerIndex === 0 ? 'score' : 'wrong');
      render();
    }, 420);
    render();
  }

  function updateCountdown() {
    const s = view();
    if (!s) return;
    const el = stage.querySelector('[data-countdown]');
    if (el) el.textContent = timerText(s);
  }

  function tickLocal(dt) {
    if (!local || local.over) return;
    if (local.phase === 'choosing') {
      local.phaseTimer -= dt;
      if (local.phaseTimer <= 0) {
        resolveLocal(local, history);
        sound.play(local.reveal?.draw ? 'draw' : local.reveal?.winnerIndex === 0 ? 'score' : 'wrong');
        render();
      }
      return;
    }
    if (local.phase === 'reveal') {
      local.phaseTimer -= dt;
      if (local.phaseTimer <= 0) {
        if (local.scores[0] >= TARGET || local.scores[1] >= TARGET) {
          local.over = true;
          local.phase = 'over';
          local.draw = local.scores[0] === local.scores[1];
          local.winner = local.draw ? null : local.scores[0] > local.scores[1] ? 0 : 1;
          render();
          sound.play(local.draw ? 'draw' : local.winner === 0 ? 'win' : 'lose');
          finishTimer = setTimeout(() => {
            if (disposed || finished) return;
            finished = true;
            ctx.finish({
              outcome: local.draw ? 'draw' : local.winner === 0 ? 'win' : 'loss',
              score: local.scores[0],
              meta: { rounds: local.round, opponent: local.scores[1] }
            });
          }, 900);
        } else {
          local.round += 1;
          local.phase = 'choosing';
          local.choices = [null, null];
          local.reveal = null;
          local.phaseTimer = CHOOSE_TIME;
          render();
        }
      }
    }
  }

  function onKey(e) {
    const key = e.key.toLowerCase();
    const map = { '1': 'rock', r: 'rock', '2': 'paper', p: 'paper', '3': 'scissors', s: 'scissors' };
    if (map[key]) {
      const tag = document.activeElement?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA') return;
      choose(map[key]);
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
      updateCountdown();
    }, 100);
  } else {
    render();
  }

  return {
    handleState(next) {
      if (mode !== 'online' || !next) return;
      const prevRound = online?.round;
      const prevPhase = online?.phase;
      online = next;
      if (next.phase === 'choosing' && (prevPhase !== 'choosing' || prevRound !== next.round)) {
        chooseDeadline = Date.now() + CHOOSE_TIME * 1000;
      }
      const sig = `${next.phase}:${next.round}:${next.scores?.[0]}:${next.scores?.[1]}:${next.yourChoice || ''}:${next.over ? 1 : 0}`;
      if (sig !== signature) render();
      else updateCountdown();
      if (next.over && !finished) {
        finished = true;
        sound.play(next.draw ? 'draw' : next.winner === you ? 'win' : 'lose');
      }
    },
    handleEvent(ev) {
      if (!ev) return;
      if (ev.type === 'reveal') sound.play(ev.reveal?.draw ? 'draw' : ev.reveal?.winnerIndex === you ? 'score' : 'wrong');
      else if (ev.type === 'round') sound.play('notify');
      else if (ev.type === 'over') sound.play('notify');
    },
    destroy() {
      disposed = true;
      if (interval) clearInterval(interval);
      interval = null;
      if (finishTimer) clearTimeout(finishTimer);
      finishTimer = null;
      window.removeEventListener('keydown', onKey);
    }
  };
}

export const rps = (ctx) => createRps(ctx);
