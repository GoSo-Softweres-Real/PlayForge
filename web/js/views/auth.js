import { api } from '../api.js';
import { state, setUser, connectRealtime, loadCoreData, refreshDaily } from '../state.js';
import { AVATARS, COLORS } from '../data.js';
import { navigate } from '../router.js';
import { icon, esc, pick } from '../util.js';
import { toast, promptModal, notifyError, setButtonLoading } from '../ui.js';
import { connectServerPrompt } from '../actions.js';
import { sound } from '../sound.js';

export function renderAuth(root) {
  let mode = 'signin';
  let avatar = pick(AVATARS);
  let color = pick(COLORS);
  let busy = false;

  root.innerHTML = `
    <div class="auth-wrap">
      <aside class="auth-aside">
        <a class="brand" href="#/" aria-label="PlayForge">
          <span class="brand-mark" aria-hidden="true">⚡</span>
          <span class="brand-word">PLAY<em>FORGE</em></span>
        </a>
        <div class="auth-pitch">
          <div class="hero-kicker"><span class="dot"></span> ${api.mode === 'online' ? 'Server connected' : 'Offline arcade'}</div>
          <h2>Your next <span class="grad">rival</span> is one tap away.</h2>
          <p>Nine arcade games, real-time battles, friends, QR invites and a leaderboard that never sleeps. Jump in.</p>
          <div class="auth-features">
            <div class="auth-feature"><span class="tick">${icon('check', 13)}</span> Play solo instantly — no downloads</div>
            <div class="auth-feature"><span class="tick">${icon('check', 13)}</span> Online battles with friends or quick match</div>
            <div class="auth-feature"><span class="tick">${icon('check', 13)}</span> Share rooms with a QR code</div>
            <div class="auth-feature"><span class="tick">${icon('check', 13)}</span> XP, ranks, achievements and daily rewards</div>
          </div>
        </div>
        <div class="auth-testimonial">PlayForge · the neon arcade that fits in your pocket</div>
      </aside>

      <div class="auth-main">
        <div class="auth-card card">
          <a class="brand" href="#/" aria-label="PlayForge">
            <span class="brand-mark" aria-hidden="true">⚡</span>
            <span class="brand-word">PLAY<em>FORGE</em></span>
          </a>
          <div class="tabs auth-tabs" role="tablist">
            <button class="tab ${mode === 'signin' ? 'active' : ''}" type="button" data-tab="signin">Sign in</button>
            <button class="tab ${mode === 'signup' ? 'active' : ''}" type="button" data-tab="signup">Create account</button>
          </div>
          <div data-form-host></div>
          <div class="auth-foot">
            <span>${api.mode === 'online' ? 'Connected to ' + esc(api.base.replace(/^https?:\/\//, '')) : 'No server connected — solo play still works.'}</span>
            <br />
            <button type="button" data-connect>Connect to a PlayForge server</button>
          </div>
        </div>
      </div>
    </div>
  `;

  const host = root.querySelector('[data-form-host]');
  const tabs = root.querySelectorAll('[data-tab]');

  tabs.forEach((tab) => {
    tab.addEventListener('click', () => {
      if (busy) return;
      mode = tab.dataset.tab;
      tabs.forEach((t) => t.classList.toggle('active', t.dataset.tab === mode));
      sound.play('click');
      renderForm();
    });
  });

  root.querySelector('[data-connect]').addEventListener('click', () => connectServerPrompt());

  function renderForm() {
    const isSignup = mode === 'signup';
    host.innerHTML = `
      <h1 class="auth-title">${isSignup ? 'Join the forge' : 'Welcome back'}</h1>
      <p class="auth-sub">${isSignup ? 'Create your player card and start earning XP.' : 'Sign in to keep your streak, friends and rank.'}</p>
      <form class="form-grid" novalidate>
        <label class="field">
          <span>${isSignup ? 'Username' : 'Username or email'}</span>
          <input class="input" name="login" autocomplete="${isSignup ? 'username' : 'username'}" placeholder="${isSignup ? 'NeonFox' : 'NeonFox or you@example.com'}" maxlength="40" required />
        </label>
        ${isSignup ? `<label class="field"><span>Email</span><input class="input" name="email" type="email" autocomplete="email" placeholder="you@example.com" required /></label>` : ''}
        <label class="field">
          <span>Password</span>
          <input class="input" name="password" type="password" autocomplete="${isSignup ? 'new-password' : 'current-password'}" placeholder="${isSignup ? 'At least 8 characters' : 'Your password'}" minlength="8" required />
        </label>
        ${isSignup ? `
          <div class="field">
            <span>Pick an avatar</span>
            <div class="avatar-picker" data-avatars>
              ${AVATARS.map((a) => `<button type="button" class="avatar-option ${a === avatar ? 'active' : ''}" data-avatar="${a}">${a}</button>`).join('')}
            </div>
          </div>
          <div class="field">
            <span>Pick your glow</span>
            <div class="color-picker" data-colors>
              ${COLORS.map((c) => `<button type="button" class="color-option ${c === color ? 'active' : ''}" data-color="${c}" style="background:${c}" aria-label="Colour ${c}"></button>`).join('')}
            </div>
          </div>
        ` : ''}
        <div class="form-error" data-error></div>
        <button class="btn primary wide" type="submit" data-submit>${isSignup ? 'Create account' : 'Sign in'} ${icon('arrowRight', 17)}</button>
      </form>
      ${!isSignup ? `<button class="btn ghost wide" type="button" data-forgot style="margin-top:10px">${icon('key', 15)} Forgot password? Use recovery code</button>` : ''}
      <button class="btn ${api.mode !== 'online' ? 'primary' : 'subtle'} wide" type="button" data-offline style="margin-top:10px">
        ${icon('wifiOff', 16)} ${api.localExists() ? 'Continue offline as ' + esc(api.localName() || 'Arcade Hero') : 'Play as guest (offline)'}
      </button>
      ${api.mode !== 'online' ? '<p class="muted small" style="margin-top:10px;text-align:center">No server connected — tap "Play as guest" for instant solo games.</p>' : ''}
    `;

    const form = host.querySelector('form');
    const errorEl = host.querySelector('[data-error]');
    const submit = host.querySelector('[data-submit]');

    host.querySelectorAll('[data-avatar]').forEach((btn) => {
      btn.addEventListener('click', () => {
        avatar = btn.dataset.avatar;
        host.querySelectorAll('[data-avatar]').forEach((b) => b.classList.toggle('active', b === btn));
        sound.play('tick');
      });
    });
    host.querySelectorAll('[data-color]').forEach((btn) => {
      btn.addEventListener('click', () => {
        color = btn.dataset.color;
        host.querySelectorAll('[data-color]').forEach((b) => b.classList.toggle('active', b === btn));
        sound.play('tick');
      });
    });

    host.querySelector('[data-offline]').addEventListener('click', goOffline);
    host.querySelector('[data-forgot]')?.addEventListener('click', async () => {
      if (api.mode !== 'online') {
        toast({ type: 'info', message: 'Connect to a server first to reset a server account password.', icon: 'wifiOff' });
        return;
      }
      const login = await promptModal({ title: 'Reset password', subtitle: 'Use the recovery code you generated in Settings.', label: 'Username or email', placeholder: 'NeonFox', submitLabel: 'Next' });
      if (!login) return;
      const recoveryCode = await promptModal({ title: 'Recovery code', label: 'Recovery code', placeholder: 'XXXXXX-XXXXXX', submitLabel: 'Next' });
      if (!recoveryCode) return;
      const newPassword = await promptModal({ title: 'New password', label: 'New password (min 8 chars)', placeholder: 'New password', submitLabel: 'Reset password', type: 'password' });
      if (!newPassword) return;
      try {
        await api.resetPassword(login, recoveryCode, newPassword);
        toast({ type: 'success', title: 'Password reset', message: 'You can sign in with your new password now.', icon: 'check' });
      } catch (err) {
        notifyError(err);
      }
    });

    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      if (busy) return;
      errorEl.textContent = '';
      const data = new FormData(form);
      if (api.mode !== 'online') {
        errorEl.textContent = 'No server connected. Use "Play offline" or connect to a server below.';
        return;
      }
      const login = String(data.get('login') || '').trim();
      const password = String(data.get('password') || '');
      if (!login || !password) {
        errorEl.textContent = 'Fill in every field to continue.';
        return;
      }
      busy = true;
      setButtonLoading(submit, true, isSignup ? 'Creating…' : 'Signing in…');
      try {
        const res = isSignup
          ? await api.register({ username: login, email: String(data.get('email') || '').trim(), password, avatar, color })
          : await api.login(login, password);
        setUser(res.user);
        state.mode = 'online';
        sound.play('levelup');
        toast({ type: 'success', title: isSignup ? 'Welcome to PlayForge!' : 'Welcome back!', message: 'Loading your arena…', icon: 'bolt' });
        connectRealtime();
        loadCoreData();
        navigate('/', { replace: true });
      } catch (err) {
        errorEl.textContent = err.message || 'Could not sign in.';
        errorEl.classList.add('shake');
        setTimeout(() => errorEl.classList.remove('shake'), 420);
        sound.play('error');
      } finally {
        busy = false;
        setButtonLoading(submit, false);
      }
    });

    setTimeout(() => host.querySelector('input')?.focus(), 60);
  }

  async function goOffline() {
    const existing = api.localName();
    let name = existing;
    if (!existing) {
      name = await promptModal({
        title: 'Play offline',
        subtitle: 'Solo games and local progress. You can connect a server later.',
        label: 'Choose a nickname',
        placeholder: 'Arcade Hero',
        value: '',
        submitLabel: 'Start playing',
        maxlength: 20,
        required: true
      });
      if (!name) return;
    }
    try {
      if (api.base) api.goOffline();
      const res = api.continueOffline(name || existing);
      setUser(res.user);
      state.mode = 'offline';
      state.friends = [];
      state.incoming = [];
      state.outgoing = [];
      refreshDaily();
      toast({ type: 'success', title: 'Offline mode', message: 'Solo games are ready. Connect a server any time.', icon: 'wifiOff' });
      navigate('/', { replace: true });
    } catch (err) {
      notifyError(err);
    }
  }

  renderForm();
  return null;
}
