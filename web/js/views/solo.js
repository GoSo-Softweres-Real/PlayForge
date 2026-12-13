import { api } from '../api.js';
import { state, bus, setUser } from '../state.js';
import { GAME_MAP } from '../data.js';
import { navigate } from '../router.js';
import { icon, esc, fmtScore, avatarHtml, timeAgo } from '../util.js';
import { createGame } from '../games/index.js';
import { toast, notifyError } from '../ui.js';
import { quickMatch, requireOnline, showUnlockedAchievements, showLevelUp } from '../actions.js';
import { sound } from '../sound.js';

export async function renderSolo(root, route, gameId) {
  const game = GAME_MAP[gameId];
  if (!game || !game.solo) {
    root.innerHTML = `<div class="empty-state" style="margin-top:10vh">
      <div class="empty-icon">🕹️</div>
      <h3>Solo mode unavailable</h3>
      <p>That game does not have a solo mode yet.</p>
      <a class="btn primary" href="#/games">Back to the arcade</a>
    </div>`;
    return null;
  }

  const stats = state.user?.stats?.games?.[game.id] || { plays: 0, wins: 0, losses: 0, draws: 0, best: 0 };
  let instance = null;
  let busy = false;
  let disposed = false;
  let completed = false;

  root.innerHTML = `
    <div class="row wrap" style="justify-content:space-between;margin-bottom:14px;gap:10px">
      <div class="row" style="gap:8px">
        <button class="btn ghost tiny" data-back>${icon('arrowLeft', 15)} Arcade</button>
        <a class="btn ghost tiny" href="#/play/${game.id}">${icon('gamepad', 15)} Game details</a>
      </div>
      <div class="row wrap" style="gap:8px">
        <span class="badge subtle">Solo run</span>
        <span class="badge" style="background:${game.accent}22;border-color:${game.accent}55;color:${game.accent}">${esc(game.category)}</span>
      </div>
    </div>

    <div class="game-shell fade-in" data-shell style="--accent:${game.accent}">
      <div class="game-top">
        <div class="gt-title"><span style="font-size:18px">${game.emoji}</span> ${esc(game.name)}</div>
        <span class="badge subtle">Practice</span>
        <div class="gt-score">
          <span class="badge subtle">Best ${fmtScore(stats.best)}</span>
          <span class="badge subtle">Plays ${fmtScore(stats.plays)}</span>
        </div>
      </div>
      <div class="game-stage" data-stage></div>
      <div class="game-foot">
        <button class="btn ghost tiny" data-restart>${icon('refresh', 14)} Restart run</button>
        ${game.online ? `<button class="btn cyan tiny" data-battle>${icon('sword', 14)} Quick battle</button>` : ''}
        <button class="btn ghost tiny" data-back2>${icon('arrowLeft', 14)} Leave</button>
      </div>
    </div>
    <p class="muted small" style="text-align:center;margin-top:12px">${esc(game.how)}</p>
  `;
  const shell = root.querySelector('[data-shell]');
  const stage = root.querySelector('[data-stage]');

  root.querySelector('[data-back]').addEventListener('click', () => navigate('/games'));
  root.querySelector('[data-back2]').addEventListener('click', () => navigate('/play/' + game.id));
  root.querySelector('[data-battle]')?.addEventListener('click', () => {
    if (!requireOnline('Online battles')) return;
    quickMatch(game.id);
  });
  root.querySelector('[data-restart]').addEventListener('click', () => {
    if (busy) return;
    startRun();
  });

  function startRun() {
    completed = false;
    if (instance) {
      try {
        instance.destroy();
      } catch {}
      instance = null;
    }
    stage.innerHTML = '';
    stage.querySelector?.('[data-result]')?.remove();
    stage.style.minHeight = '';
    try {
      instance = createGame(game.id, {
        mount: stage,
        mode: 'solo',
        you: 0,
        players: [],
        send: () => {},
        finish: handleFinish
      });
    } catch (err) {
      console.error('[solo] failed to start', game.id, err);
      stage.innerHTML = `<div class="empty-state" style="border:none;background:none">
        <div class="empty-icon">⚠️</div>
        <h3>Could not start this game</h3>
        <p>${esc(err.message || 'Something went wrong.')}</p>
        <button class="btn primary" data-retry>Try again</button>
      </div>`;
      stage.querySelector('[data-retry]')?.addEventListener('click', startRun);
    }
  }

  async function handleFinish(result = {}) {
    if (disposed || busy) return;
    busy = true;
    const outcome = result.outcome || 'loss';
    const score = Number(result.score) || 0;
    let saved = null;
    let saveError = null;
    try {
      saved = await api.soloResult(game.id, outcome, score, result.meta || {});
    } catch (err) {
      saveError = err;
      console.warn('[solo] score save failed', err);
    }
    if (disposed) return;
    if (saved?.user) {
      setUser(saved.user);
      bus.emit('user:updated');
    }
    if (saved?.reward?.levelUp) setTimeout(() => showLevelUp(saved.reward.levelAfter), 450);
    showUnlockedAchievements(saved?.achievements);
    const best = saved?.best ?? stats.best;
    renderResult({ outcome, score, result, saved, saveError, best });
    busy = false;
  }

  function renderResult({ outcome, score, result, saved, saveError, best }) {
    const isScore = outcome === 'score';
    const win = outcome === 'win';
    const draw = outcome === 'draw';
    const lost = outcome === 'loss';
    const emoji = isScore ? '🏁' : win ? '🏆' : draw ? '🤝' : '💀';
    const title = isScore ? 'Run complete' : win ? 'Victory!' : draw ? 'Dead heat!' : 'Defeat';
    const sub = isScore
      ? `You scored ${fmtScore(score)} points.` + (score >= (best || 0) && score > 0 ? ' That is a new personal best!' : ` Personal best: ${fmtScore(best)}.`)
      : win
      ? 'The arena is yours. Run it back for another win.'
      : draw
      ? 'Nobody blinked. Settle it in a rematch.'
      : 'Close one. Adjust your strategy and go again.';

    const oldOverlay = stage.querySelector('[data-result]');
    if (oldOverlay) oldOverlay.remove();
    const overlay = document.createElement('div');
    overlay.className = 'stage-overlay';
    overlay.dataset.result = '1';
    overlay.innerHTML = `
      <div class="overlay-card">
        <div class="overlay-emoji">${emoji}</div>
        <h2>${title}</h2>
        <p>${esc(sub)}</p>
        ${isScore ? `<div class="overlay-series"><span class="score-pill you">${fmtScore(score)} pts</span><span class="badge subtle">Best ${fmtScore(best)}</span></div>` : ''}
        ${
          saved
            ? `<div class="overlay-rewards">
                <span class="reward-chip xp">${icon('bolt', 14)} +${saved.reward?.xp ?? 0} XP</span>
                <span class="reward-chip coin">${icon('coin', 14)} +${saved.reward?.coins ?? 0}</span>
              </div>`
            : ''
        }
        ${saveError ? `<p class="form-error" style="margin-top:10px">${esc(saveError.message || 'Score could not be saved.')}</p>` : ''}
        <div class="overlay-actions">
          <button class="btn primary" data-again>${icon('refresh', 16)} Play again</button>
          <a class="btn subtle" href="#/play/${game.id}">Game details</a>
          <button class="btn ghost" data-arcade>Arcade</button>
        </div>
        <div class="overlay-series">${icon('trophy', 14)} ${saved ? 'Progress saved' : 'Progress not saved'}</div>
      </div>
    `;
    stage.appendChild(overlay);
    shell.classList.add('result');
    overlay.querySelector('[data-again]').addEventListener('click', () => {
      overlay.remove();
      shell.classList.remove('result');
      startRun();
    });
    overlay.querySelector('[data-arcade]').addEventListener('click', () => navigate('/games'));
    sound.play(isScore ? (score > 0 ? 'win' : 'draw') : win ? 'win' : lost ? 'lose' : 'draw');
  }

  startRun();
  void completed;

  return () => {
    disposed = true;
    if (instance) {
      try {
        instance.destroy();
      } catch {}
    }
    instance = null;
    stage.innerHTML = '';
  };
}
