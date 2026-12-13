import { icon, esc, shuffle, formatDuration } from '../util.js';
import { sound } from '../sound.js';

const SYMBOLS = ['🚀', '🎧', '👾', '🍄', '⚡', '💎', '🔥', '🌊'];
const PAIRS = SYMBOLS.length;

function calcScore(elapsed, moves) {
  const timeBonus = Math.max(0, 1000 - Math.floor(elapsed) * 18);
  const moveBonus = Math.max(0, 500 - Math.max(0, moves - PAIRS) * 35);
  return Math.max(100, 700 + timeBonus + moveBonus);
}

export function createMemory(ctx) {
  const { mount } = ctx;
  let cards = [];
  let first = null;
  let second = null;
  let lock = false;
  let matched = 0;
  let moves = 0;
  let startAt = 0;
  let elapsed = 0;
  let over = false;
  let finished = false;
  let disposed = false;
  let ticker = null;
  let flipTimer = null;
  let finishTimer = null;

  mount.innerHTML = `
    <div class="memory-wrap">
      <div class="memory-hud">
        <span>Pairs <strong data-pairs>0 / ${PAIRS}</strong></span>
        <span>Moves <strong data-moves>0</strong></span>
        <span>Time <strong data-time>0:00</strong></span>
      </div>
      <div class="memory-grid" data-grid></div>
      <p class="muted small" style="text-align:center;margin-top:12px">Flip two cards at a time. Matching pairs stay face-up.</p>
    </div>
  `;
  const grid = mount.querySelector('[data-grid]');
  const pairsEl = mount.querySelector('[data-pairs]');
  const movesEl = mount.querySelector('[data-moves]');
  const timeEl = mount.querySelector('[data-time]');

  function build() {
    const deck = shuffle(SYMBOLS.flatMap((symbol, i) => [{ id: i, symbol }, { id: i, symbol }]));
    cards = deck.map((card, index) => ({ ...card, index, flipped: false, matched: false, wrong: false }));
    first = null;
    second = null;
    lock = false;
    matched = 0;
    moves = 0;
    startAt = performance.now();
    elapsed = 0;
    over = false;
    finished = false;
    render();
  }

  function render() {
    grid.innerHTML = cards
      .map(
        (c) => `<button class="mem-card ${c.flipped ? 'flipped' : ''} ${c.matched ? 'matched' : ''} ${c.wrong ? 'wrong' : ''}" data-card="${c.index}" ${c.matched || c.flipped ? 'disabled' : ''} aria-label="Card ${c.index + 1}">
          ${c.flipped || c.matched ? c.symbol : `<span class="mem-back">${icon('sparkles', 20)}</span>`}
        </button>`
      )
      .join('');
    grid.querySelectorAll('[data-card]').forEach((btn) => {
      btn.addEventListener('click', () => flip(Number(btn.dataset.card)));
    });
    pairsEl.textContent = `${matched} / ${PAIRS}`;
    movesEl.textContent = String(moves);
    timeEl.textContent = formatDuration(elapsed);
  }

  function updateHud() {
    pairsEl.textContent = `${matched} / ${PAIRS}`;
    movesEl.textContent = String(moves);
    timeEl.textContent = formatDuration(elapsed);
  }

  function flip(index) {
    if (lock || over || disposed) return;
    const card = cards[index];
    if (!card || card.flipped || card.matched) return;
    card.flipped = true;
    sound.play('flip');
    if (!first) {
      first = card;
      render();
      return;
    }
    second = card;
    moves += 1;
    lock = true;
    render();
    if (first.id === second.id) {
      setTimeout(() => {
        if (disposed) return;
        first.matched = true;
        second.matched = true;
        matched += 1;
        sound.play('match');
        first = null;
        second = null;
        lock = false;
        if (matched === PAIRS) complete();
        else render();
      }, 260);
    } else {
      sound.play('wrong');
      first.wrong = true;
      second.wrong = true;
      render();
      flipTimer = setTimeout(() => {
        if (disposed) return;
        if (first) {
          first.flipped = false;
          first.wrong = false;
        }
        if (second) {
          second.flipped = false;
          second.wrong = false;
        }
        first = null;
        second = null;
        lock = false;
        render();
      }, 760);
    }
  }

  function complete() {
    if (over) return;
    over = true;
    elapsed = (performance.now() - startAt) / 1000;
    const score = calcScore(elapsed, moves);
    updateHud();
    sound.play('win');
    finishTimer = setTimeout(() => {
      if (disposed || finished) return;
      finished = true;
      ctx.finish({
        outcome: 'score',
        score,
        meta: { time: Math.round(elapsed * 10) / 10, moves }
      });
    }, 700);
  }

  build();
  ticker = setInterval(() => {
    if (over || disposed) return;
    elapsed = (performance.now() - startAt) / 1000;
    updateHud();
  }, 250);

  return {
    handleState() {},
    handleEvent() {},
    destroy() {
      disposed = true;
      if (ticker) clearInterval(ticker);
      ticker = null;
      if (flipTimer) clearTimeout(flipTimer);
      flipTimer = null;
      if (finishTimer) clearTimeout(finishTimer);
      finishTimer = null;
    }
  };
}

export const memory = (ctx) => createMemory(ctx);
