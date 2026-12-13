import { TRIVIA_QUESTIONS } from '../data.js';
import { shuffle, esc } from '../util.js';
import { sound } from '../sound.js';

const TOTAL = 10;
const QUESTION_TIME = 15;

export function createTrivia(ctx) {
  const { mount } = ctx;
  let questions = [];
  let index = 0;
  let correct = 0;
  let results = [];
  let answered = false;
  let over = false;
  let finished = false;
  let disposed = false;
  let deadline = 0;
  let interval = null;
  let nextTimer = null;
  let finishTimer = null;

  mount.innerHTML = `
    <div class="trivia-wrap">
      <div class="trivia-progress" data-progress></div>
      <div class="row" style="justify-content:space-between;margin-bottom:12px">
        <span class="badge subtle" data-count>Question 1 / ${TOTAL}</span>
        <span class="badge warm" data-score>0 correct</span>
      </div>
      <h2 class="trivia-q" data-question>Loading…</h2>
      <div class="trivia-timer" data-timer><span style="width:100%"></span></div>
      <div class="trivia-answers" data-answers></div>
      <p class="muted small" style="margin-top:12px">Press 1–4 to answer quickly. Correct answers build your score.</p>
    </div>
  `;
  const progressEl = mount.querySelector('[data-progress]');
  const countEl = mount.querySelector('[data-count]');
  const scoreEl = mount.querySelector('[data-score]');
  const questionEl = mount.querySelector('[data-question]');
  const timerEl = mount.querySelector('[data-timer]');
  const timerBar = timerEl.querySelector('span');
  const answersEl = mount.querySelector('[data-answers]');

  function build() {
    questions = shuffle(TRIVIA_QUESTIONS)
      .slice(0, TOTAL)
      .map((q) => {
        const correctAnswer = q.a[q.c];
        const answers = shuffle(q.a);
        return { q: q.q, answers, correct: answers.indexOf(correctAnswer) };
      });
    index = 0;
    correct = 0;
    results = Array(TOTAL).fill(null);
    answered = false;
    over = false;
    finished = false;
    renderQuestion();
  }

  function renderProgress() {
    progressEl.innerHTML = Array.from({ length: TOTAL }, (_, i) => {
      const cls = results[i] === 'correct' ? 'correct' : results[i] === 'wrong' ? 'wrong' : i === index && !over ? 'current' : '';
      return `<span class="trivia-pip ${cls}"></span>`;
    }).join('');
  }

  function renderQuestion() {
    const q = questions[index];
    if (!q) return;
    countEl.textContent = `Question ${index + 1} / ${TOTAL}`;
    scoreEl.textContent = `${correct} correct`;
    questionEl.textContent = q.q;
    timerEl.classList.remove('warn');
    timerBar.style.width = '100%';
    answersEl.innerHTML = q.answers
      .map(
        (answer, i) => `<button class="trivia-answer" data-answer="${i}">
          <span class="key">${i + 1}</span>
          <span>${esc(answer)}</span>
        </button>`
      )
      .join('');
    answersEl.querySelectorAll('[data-answer]').forEach((btn) => {
      btn.addEventListener('click', () => answer(Number(btn.dataset.answer)));
    });
    renderProgress();
  }

  function answer(choice) {
    if (answered || over || disposed) return;
    answered = true;
    const q = questions[index];
    const isCorrect = choice === q.correct;
    results[index] = isCorrect ? 'correct' : 'wrong';
    if (isCorrect) {
      correct += 1;
      sound.play('match');
    } else {
      sound.play('wrong');
    }
    scoreEl.textContent = `${correct} correct`;
    renderProgress();
    answersEl.querySelectorAll('[data-answer]').forEach((btn) => {
      const i = Number(btn.dataset.answer);
      btn.disabled = true;
      if (i === q.correct) btn.classList.add('correct');
      else if (i === choice) btn.classList.add('wrong');
    });
    timerBar.style.width = '0%';
    nextTimer = setTimeout(next, isCorrect ? 780 : 1150);
  }

  function next() {
    nextTimer = null;
    if (disposed) return;
    if (index + 1 >= TOTAL) return complete();
    index += 1;
    answered = false;
    deadline = performance.now() + QUESTION_TIME * 1000;
    renderQuestion();
  }

  function complete() {
    if (over) return;
    over = true;
    const score = correct;
    timerEl.classList.remove('warn');
    timerBar.style.width = '0%';
    renderProgress();
    countEl.textContent = 'Run complete';
    scoreEl.textContent = `${score} / ${TOTAL}`;
    questionEl.textContent = score === TOTAL ? 'Perfect run!' : score >= 7 ? 'Sharp mind!' : 'Keep training!';
    answersEl.innerHTML = `
      <div class="trivia-result">
        <div style="font-size:44px;margin-bottom:6px">${score === TOTAL ? '🏆' : score >= 7 ? '🧠' : '📚'}</div>
        <div style="font-family:var(--mono);font-size:34px;font-weight:700;color:var(--cyan)">${score} / ${TOTAL}</div>
        <p class="muted" style="margin-top:6px">${score === TOTAL ? 'You answered every question correctly.' : score >= 7 ? 'Great run — one more for perfection.' : 'A little more practice and you will own the board.'}</p>
      </div>
    `;
    sound.play(score === TOTAL ? 'win' : 'draw');
    finishTimer = setTimeout(() => {
      if (disposed || finished) return;
      finished = true;
      ctx.finish({ outcome: 'score', score, meta: { correct: score, total: TOTAL } });
    }, 1400);
  }

  function tickTimer() {
    if (answered || over || disposed) return;
    const left = Math.max(0, deadline - performance.now());
    const pct = (left / (QUESTION_TIME * 1000)) * 100;
    timerBar.style.width = pct.toFixed(1) + '%';
    timerEl.classList.toggle('warn', left < 5000);
    if (left <= 0) answer(-1);
  }

  function onKey(e) {
    const tag = document.activeElement?.tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA') return;
    const n = Number(e.key);
    if (n >= 1 && n <= 4) {
      e.preventDefault();
      answer(n - 1);
    }
  }
  window.addEventListener('keydown', onKey);

  build();
  deadline = performance.now() + QUESTION_TIME * 1000;
  interval = setInterval(tickTimer, 100);

  return {
    handleState() {},
    handleEvent() {},
    destroy() {
      disposed = true;
      if (interval) clearInterval(interval);
      interval = null;
      if (nextTimer) clearTimeout(nextTimer);
      nextTimer = null;
      if (finishTimer) clearTimeout(finishTimer);
      finishTimer = null;
      window.removeEventListener('keydown', onKey);
    }
  };
}

export const trivia = (ctx) => createTrivia(ctx);
