import { api } from '../api.js';
import { state, setUser } from '../state.js';
import { navigate } from '../router.js';
import { icon, esc, copyText, avatarHtml, fmt } from '../util.js';
import { toast, confirmModal, notifyError, setButtonLoading, emptyState, promptModal, showModal } from '../ui.js';
import { connectServerPrompt, openServerQr, openProfileQr, signOut, toggleSound } from '../actions.js';
import { sound } from '../sound.js';

export async function renderSettings(root) {
  let disposed = false;
  let health = api.health ? { ok: true, data: api.health } : null;
  let checking = false;

  root.innerHTML = `
    <div class="page-head">
      <div>
        <h1 class="page-title">Settings</h1>
        <p class="page-sub">Tune your audio, manage your server connection and keep your account safe.</p>
      </div>
      <div class="page-head-actions">
        <button class="btn ghost" data-profile>${icon('user', 16)} View profile</button>
      </div>
    </div>

    <div class="settings-grid">
      <div class="card" data-account-card></div>

      <div class="card">
        <div class="section-head" style="margin-bottom:6px"><h2>${icon('wifi', 18)} Server connection</h2></div>
        <p class="muted small" style="margin-bottom:8px">Online battles, friends and leaderboards run through a PlayForge server. Offline mode keeps solo games and local progress.</p>
        <div data-server-status></div>
        <div class="settings-row" style="border-bottom:none;padding-bottom:0;flex-wrap:wrap">
          <button class="btn primary" data-connect>${icon('wifi', 15)} ${api.base ? 'Change server' : 'Connect server'}</button>
          <button class="btn subtle" data-server-qr ${api.base ? '' : 'disabled'}>${icon('qr', 15)} Pairing QR</button>
          <button class="btn ghost" data-recheck ${api.base ? '' : 'disabled'}>${icon('refresh', 15)} Re-check</button>
        </div>
        <div data-offline-actions></div>
      </div>

      <div class="card">
        <div class="section-head" style="margin-bottom:6px"><h2>${icon('volume', 18)} Audio &amp; feedback</h2></div>
        <div class="settings-row">
          <div class="grow">
            <strong>Sound effects</strong>
            <small>Arcade blips, victory stings and chat pings.</small>
          </div>
          <label class="switch">
            <input type="checkbox" data-sound ${sound.isEnabled() ? 'checked' : ''} />
            <span class="switch-track"></span>
          </label>
        </div>
        <div class="settings-row">
          <div class="grow">
            <strong>Vibration</strong>
            <small>Haptic taps on supported Android devices.</small>
          </div>
          <label class="switch">
            <input type="checkbox" data-haptics />
            <span class="switch-track"></span>
          </label>
        </div>
        <p class="muted small" style="margin-top:8px">Sound settings are stored on this device.</p>
      </div>

      <div class="card">
        <div class="section-head" style="margin-bottom:6px"><h2>${icon('shield', 18)} Account &amp; data</h2></div>
        <div class="settings-row">
          <div class="grow">
            <strong>Profile card</strong>
            <small>Share a QR that opens your profile for friend requests.</small>
          </div>
          <button class="btn subtle tiny" data-profile-qr>${icon('qr', 15)} Show</button>
        </div>
        <div class="settings-row">
          <div class="grow">
            <strong>Export progress</strong>
            <small>Download your stats as a JSON file.</small>
          </div>
          <button class="btn subtle tiny" data-export>${icon('download', 15)} Export</button>
        </div>
        ${state.mode === 'online' ? `
        <div class="settings-row">
          <div class="grow">
            <strong>Change password</strong>
            <small>Update your password (other sessions are signed out).</small>
          </div>
          <button class="btn subtle tiny" data-change-password>${icon('shield', 15)} Change</button>
        </div>
        <div class="settings-row">
          <div class="grow">
            <strong>Recovery code</strong>
            <small>Generate a one-time code for password recovery.</small>
          </div>
          <button class="btn subtle tiny" data-recovery-code>${icon('key', 15)} Generate</button>
        </div>` : ''}
        <div class="settings-row">
          <div class="grow">
            <strong>Sign out</strong>
            <small>${state.mode === 'offline' ? 'Return to the local profile picker.' : 'End this session on this device.'}</small>
          </div>
          <button class="btn ghost tiny" data-signout>${icon('logout', 15)} Sign out</button>
        </div>
        <div class="settings-row" style="border-bottom:none;padding-bottom:0">
          <div class="grow">
            <strong style="color:var(--danger,#ff6b7a)">Delete account / local data</strong>
            <small>${state.mode === 'online' ? 'Permanently delete your server account.' : 'Delete local offline profile and progress.'}</small>
          </div>
          <button class="btn ghost tiny" data-delete-account style="color:var(--danger,#ff6b7a)">${icon('trash', 15)} Delete</button>
        </div>
        <div data-danger></div>
      </div>

      ${state.mode === 'online' ? `<div class="card" id="devices-card">
        <div class="section-head" style="margin-bottom:6px"><h2>${icon('shield', 18)} Devices & sessions</h2></div>
        <p class="muted small" style="margin-bottom:10px">See where your PlayForge account is signed in. You can sign out other devices.</p>
        <div id="devices-list"><div class="loading-state"><span class="spinner"></span><span>Loading devices...</span></div></div>
        <div class="row" style="gap:8px;margin-top:12px;flex-wrap:wrap">
          <button class="btn subtle tiny" id="refresh-devices">${icon('refresh',14)} Refresh</button>
          <button class="btn ghost tiny" id="signout-others">${icon('logout',14)} Sign out other devices</button>
        </div>
      </div>` : ''}

      <div class="card" data-pwa-card>
        <div class="section-head" style="margin-bottom:6px"><h2>${icon('download', 18)} Install app (PWA)</h2></div>
        <p class="muted small" style="margin-bottom:8px">Install PlayForge for a full-screen app experience. Your arcade shell and games are cached for faster loads and offline solo play.</p>
        <div class="settings-row">
          <div class="grow">
            <strong>Install PlayForge</strong>
            <small data-pwa-status>${(window.matchMedia && window.matchMedia('(display-mode: standalone)').matches) || window.navigator.standalone ? 'Already installed / running as an app.' : 'Install when your browser offers it, or use the browser menu.'}</small>
          </div>
          <button class="btn primary tiny" data-pwa-install>${icon('download', 15)} Install</button>
        </div>
        <div class="settings-row" style="border-bottom:none;padding-bottom:0">
          <div class="grow">
            <strong>Offline games</strong>
            <small>Solo games, assets and UI are cached by the service worker after the first load.</small>
          </div>
          <span class="badge green">Ready</span>
        </div>
      </div>

      <div class="card">
        <div class="section-head" style="margin-bottom:6px"><h2>${icon('sparkles', 18)} About PlayForge</h2></div>
        <div class="settings-row">
          <div class="grow"><strong>Version</strong><small>PlayForge 1.0.0 · Neon arcade edition</small></div>
          <span class="badge subtle">1.0.0</span>
        </div>
        <div class="settings-row">
          <div class="grow"><strong>Mode</strong><small>${api.base ? 'Connected to a battle server' : 'Offline arcade on this device'}</small></div>
          <span class="badge ${api.base ? 'green live' : 'warm'}">${api.base ? 'Online' : 'Offline'}</span>
        </div>
        <p class="muted small" style="margin-top:10px">Built for quick battles with friends: 9 games, QR invites, live rooms and friendly rivalries. Have fun and play fair.</p>
        <div class="row wrap" style="gap:8px;margin-top:12px">
          <a class="btn ghost tiny" href="#/games">${icon('gamepad', 14)} Games</a>
          <a class="btn ghost tiny" href="#/leaderboard">${icon('trophy', 14)} Leaderboard</a>
          <a class="btn ghost tiny" href="#/achievements">${icon('star', 14)} Achievements</a>
        </div>
      </div>
    </div>
  `;

  const accountCard = root.querySelector('[data-account-card]');
  const serverStatus = root.querySelector('[data-server-status]');
  const offlineActions = root.querySelector('[data-offline-actions]');
  const danger = root.querySelector('[data-danger]');

  /* ---------------- account card ---------------- */
  function renderAccount() {
    const u = state.user;
    accountCard.innerHTML = `
      <div class="section-head" style="margin-bottom:6px"><h2>${icon('user', 18)} Your account</h2></div>
      <div class="row" style="gap:12px;margin:8px 0 14px">
        ${avatarHtml(u, { size: 54, level: u?.level })}
        <div class="grow" style="min-width:0">
          <strong style="font-size:15px">${esc(u?.username || 'Player')}</strong>
          <div class="muted small">${esc(u?.email || (state.mode === 'offline' ? 'Local offline profile' : 'No email on file'))}</div>
          <div class="row" style="gap:6px;margin-top:5px;flex-wrap:wrap">
            <span class="badge subtle">Lv ${esc(u?.level ?? 1)}</span>
            <span class="badge subtle">${esc(u?.rank?.name || 'Bronze')}</span>
            <span class="badge subtle">${icon('trophy', 11)} ${fmt(u?.stats?.total?.wins || 0)} wins</span>
          </div>
        </div>
      </div>
      <div class="settings-row">
        <div class="grow"><strong>Edit profile</strong><small>Change avatar, colour, title and bio.</small></div>
        <button class="btn subtle tiny" data-edit>${icon('edit', 15)} Edit</button>
      </div>
      <div class="settings-row">
        <div class="grow"><strong>Username</strong><small>Usernames are permanent.</small></div>
        <span class="badge subtle">@${esc(u?.username || '')}</span>
      </div>
    `;
    accountCard.querySelector('[data-edit]').addEventListener('click', () => navigate('/me'));
  }

  async function showRecoveryCode(code) {
    return new Promise((resolve) => {
      const modal = showModal({
        title: 'Recovery code',
        subtitle: 'Save this code somewhere safe. It can reset your password if you get locked out.',
        size: 'sm',
        content: `
          <div style="display:grid;gap:12px">
            <div class="card" style="padding:14px;text-align:center;font-family:var(--mono);font-size:20px;letter-spacing:1px">${esc(code)}</div>
            <p class="muted small">This code is shown only now. Generating a new one replaces it.</p>
            <div class="modal-actions">
              <button class="btn ghost" type="button" data-close>Close</button>
              <button class="btn primary" type="button" data-copy>${icon('copy', 15)} Copy</button>
            </div>
          </div>
        `,
        onMount: ({ body, close }) => {
          body.querySelector('[data-close]').addEventListener('click', () => { close(); resolve(); });
          body.querySelector('[data-copy]').addEventListener('click', async () => {
            const ok = await copyText(code);
            toast(ok ? { type: 'success', message: 'Recovery code copied.', icon: 'check' } : { type: 'error', message: 'Could not copy.', icon: 'x' });
          });
        },
        onClose: () => resolve()
      });
      void modal;
    });
  }

  /* ---------------- server ---------------- */
  function renderServer() {
    const base = api.base;
    const data = health?.data || {};
    const version = data.version;
    const name = data.name;
    serverStatus.innerHTML = `
      <div class="status-line" style="margin:6px 0 12px">
        <span class="presence-dot ${base ? 'online' : 'offline'}"></span>
        ${base ? 'Server address' : 'No server connected'}
        ${checking ? '<span class="spinner spinner-sm" style="margin-left:6px"></span>' : ''}
      </div>
      ${
        base
          ? `<div class="row" style="gap:8px;margin-bottom:10px;flex-wrap:wrap">
              <code class="badge subtle" style="font-family:var(--mono);word-break:break-all">${esc(base)}</code>
              <button class="btn ghost tiny" data-copy-server>${icon('copy', 13)} Copy</button>
            </div>
            ${name ? `<p class="muted small" style="margin-bottom:8px">${esc(name)}${version ? ' · v' + esc(version) : ''}${data.online != null ? ' · ' + esc(data.online) + ' online' : ''}</p>` : ''}
            <p class="muted small" style="margin-bottom:10px">${health ? (health.ok ? 'Last check: server reachable.' : 'Last check: server did not respond.') : 'Health not checked yet.'}</p>`
          : `<p class="muted small" style="margin-bottom:10px">Playing offline. Solo games and local progress work without a server; friends and online battles need one.</p>`
      }
    `;
    serverStatus.querySelector('[data-copy-server]')?.addEventListener('click', async () => {
      const ok = await copyText(base);
      toast(ok ? { type: 'success', message: 'Server address copied.', icon: 'check' } : { type: 'error', message: 'Could not copy.', icon: 'x' });
    });

    offlineActions.innerHTML = base
      ? `<div class="settings-row" style="border-bottom:none">
          <div class="grow"><strong>Switch to offline</strong><small>Disconnect from this server and play solo locally. Your server account is untouched.</small></div>
          <button class="btn ghost tiny" data-go-offline>${icon('wifiOff', 14)} Go offline</button>
        </div>`
      : `<div class="settings-row" style="border-bottom:none">
          <div class="grow"><strong>Local profile</strong><small>${api.localExists() ? 'Progress is stored on this device.' : 'No local profile yet — one is created when you start offline.'}</small></div>
          <button class="btn ghost tiny" data-reset-local>${icon('trash', 14)} Reset progress</button>
        </div>`;

    offlineActions.querySelector('[data-go-offline]')?.addEventListener('click', () => {
      confirmModal({
        title: 'Switch to offline?',
        message: 'You will be signed out of this server on this device. You can reconnect later with the address.',
        confirmLabel: 'Go offline',
        danger: true
      }).then((ok) => {
        if (!ok) return;
        api.setBase('');
        api.clearToken();
        toast({ type: 'info', message: 'Switching to offline mode…', icon: 'wifiOff' });
        setTimeout(() => location.reload(), 600);
      });
    });

    offlineActions.querySelector('[data-reset-local]')?.addEventListener('click', () => {
      confirmModal({
        title: 'Reset local progress?',
        message: 'This deletes your offline profile, stats and achievements on this device. This cannot be undone.',
        confirmLabel: 'Delete progress',
        danger: true
      }).then((ok) => {
        if (!ok) return;
        try {
          localStorage.removeItem('pf_local_profile');
        } catch {}
        toast({ type: 'info', message: 'Local profile cleared. Reloading…', icon: 'trash' });
        setTimeout(() => location.reload(), 600);
      });
    });

    danger.innerHTML =
      state.mode === 'online'
        ? ''
        : `<div class="settings-row" style="border-bottom:none">
            <div class="grow"><strong>Connect to play online</strong><small>Add friends, chat and battle in real time.</small></div>
            <button class="btn primary tiny" data-connect-2>${icon('wifi', 14)} Connect</button>
          </div>`;
    danger.querySelector('[data-connect-2]')?.addEventListener('click', connectServerPrompt);
  }

  /* ---------------- events ---------------- */
  root.querySelector('[data-profile]').addEventListener('click', () => navigate('/me'));
  root.querySelector('[data-profile-qr]').addEventListener('click', () => openProfileQr());
  root.querySelector('[data-connect]').addEventListener('click', connectServerPrompt);
  root.querySelector('[data-switch-account]')?.addEventListener('click', () => {
    const panel = root.querySelector('#switch-account-panel');
    if (panel) panel.style.display = panel.style.display === 'none' ? 'block' : 'none';
  });
  root.querySelector('#switch-account-confirm')?.addEventListener('click', async (e) => {
    const btn = e.currentTarget;
    const login = root.querySelector('#switch-login')?.value.trim();
    const password = root.querySelector('#switch-password')?.value || '';
    if (!login || !password) return notifyError(new Error('Enter username/email and password.'));
    setButtonLoading(btn, true, 'Switching...');
    try {
      const data = await api.switchAccount(login, password);
      if (data.user) setUser(data.user);
      toast({ type: 'success', message: 'Switched account. Refreshing...' });
      navigate('/settings', { replace: true });
      setTimeout(() => location.reload(), 350);
    } catch (err) { notifyError(err); setButtonLoading(btn, false); }
  });
  root.querySelector('[data-signout]').addEventListener('click', signOut);
  root.querySelector('[data-server-qr]').addEventListener('click', openServerQr);
  root.querySelector('[data-recheck]').addEventListener('click', async () => {
    if (!api.base) return;
    checking = true;
    renderServer();
    const res = await api.checkHealth();
    health = res.ok ? { ok: true, data: res.data } : { ok: false, reason: res.reason };
    checking = false;
    if (disposed) return;
    renderServer();
    if (res.ok) toast({ type: 'success', message: 'Server is reachable.', icon: 'wifi' });
    else toast({ type: 'error', message: res.reason || 'Server did not respond.', icon: 'wifiOff' });
  });

  root.querySelector('[data-sound]').addEventListener('change', () => {
    toggleSound();
    const input = root.querySelector('[data-sound]');
    if (input) input.checked = sound.isEnabled();
  });

  const hapticsInput = root.querySelector('[data-haptics]');
  const hapticsKey = 'pf_haptics';
  try {
    hapticsInput.checked = localStorage.getItem(hapticsKey) !== 'off';
  } catch {}
  hapticsInput.addEventListener('change', () => {
    try {
      localStorage.setItem(hapticsKey, hapticsInput.checked ? 'on' : 'off');
    } catch {}
    toast({
      type: 'info',
      message: hapticsInput.checked ? 'Vibration enabled on supported devices.' : 'Vibration disabled.',
      icon: 'sparkles',
      timeout: 2000
    });
  });

  root.querySelector('[data-export]').addEventListener('click', async () => {
    try {
      const payload = await api.exportAccount();
      const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'playforge-progress.json';
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 2000);
      toast({ type: 'success', message: 'Progress exported.', icon: 'download' });
    } catch (err) {
      notifyError(err);
    }
  });

  root.querySelector('[data-pwa-install]')?.addEventListener('click', async () => {
    const promptEvent = window.__pfInstallPrompt;
    if (!promptEvent) {
      toast({ type: 'info', message: 'If install is available, use your browser menu: “Install app / Add to Home Screen”.', icon: 'sparkles' });
      return;
    }
    promptEvent.prompt();
    const choice = await promptEvent.userChoice.catch(() => null);
    window.__pfInstallPrompt = null;
    if (choice?.outcome === 'accepted') {
      toast({ type: 'success', title: 'Installed', message: 'PlayForge was added to your device.', icon: 'check' });
    }
  });

  root.querySelector('[data-change-password]')?.addEventListener('click', async () => {
    const currentPassword = await promptModal({ title: 'Change password', label: 'Current password', placeholder: 'Current password', submitLabel: 'Next', type: 'password' });
    if (!currentPassword) return;
    const newPassword = await promptModal({ title: 'New password', label: 'New password (min 8 chars)', placeholder: 'New password', submitLabel: 'Update password', type: 'password' });
    if (!newPassword) return;
    try {
      await api.changePassword(currentPassword, newPassword);
      toast({ type: 'success', message: 'Password updated. Other sessions were signed out.', icon: 'check' });
    } catch (err) {
      notifyError(err);
    }
  });

  root.querySelector('[data-recovery-code]')?.addEventListener('click', async () => {
    const ok = await confirmModal({ title: 'Generate recovery code?', message: 'This creates a new one-time recovery code. Store it safely; it replaces any previous code.', confirmLabel: 'Generate' });
    if (!ok) return;
    try {
      const res = await api.createRecoveryCode();
      await showRecoveryCode(res.code);
    } catch (err) {
      notifyError(err);
    }
  });

  root.querySelector('[data-delete-account]')?.addEventListener('click', async () => {
    if (state.mode === 'offline') {
      const ok = await confirmModal({ title: 'Delete local progress?', message: 'This removes your offline profile and local stats on this device.', confirmLabel: 'Delete', danger: true });
      if (!ok) return;
      await api.deleteAccount();
      toast({ type: 'info', message: 'Local data deleted.', icon: 'trash' });
      location.reload();
      return;
    }
    const ok = await confirmModal({ title: 'Delete account?', message: 'This permanently deletes your PlayForge account, stats, and friends. This cannot be undone.', confirmLabel: 'Continue', danger: true });
    if (!ok) return;
    const password = await promptModal({ title: 'Confirm deletion', label: 'Enter your password', placeholder: 'Password', submitLabel: 'Delete account', type: 'password' });
    if (!password) return;
    try {
      await api.deleteAccount(password);
      api.clearToken();
      toast({ type: 'success', message: 'Account deleted.', icon: 'check' });
      setTimeout(() => location.reload(), 500);
    } catch (err) {
      notifyError(err);
    }
  });

  async function loadDevices() {
    const box = root.querySelector('#devices-list');
    if (!box) return;
    box.innerHTML = '<div class="loading-state"><span class="spinner"></span><span>Loading devices...</span></div>';
    try {
      const res = await api.sessions();
      const sessions = res.sessions || [];
      box.innerHTML = sessions.length ? sessions.map((s) => `
        <div class="settings-row" style="align-items:flex-start">
          <div class="grow">
            <strong>${esc(s.deviceName || 'Unknown device')} ${s.current ? '<span class="badge green" style="margin-left:6px">This device</span>' : ''}</strong>
            <small>${esc(s.platform || 'Web')} • Last active ${esc(timeAgo(s.lastSeen || s.createdAt))} • Signed in ${esc(timeAgo(s.createdAt))}</small>
          </div>
          ${s.current ? '' : `<button class="btn ghost tiny" data-revoke-session="${esc(s.id)}">Sign out</button>`}
        </div>`).join('') : '<p class="muted small">No sessions found.</p>';
      box.querySelectorAll('[data-revoke-session]').forEach((btn) => btn.addEventListener('click', async () => {
        try {
          await api.revokeSession(btn.dataset.revokeSession);
          toast({ type:'success', message:'Device signed out.' });
          loadDevices();
        } catch (err) { notifyError(err); }
      }));
    } catch (err) {
      box.innerHTML = `<p class="muted small">${esc(err.message || 'Could not load devices.')}</p>`;
    }
  }

  root.querySelector('#refresh-devices')?.addEventListener('click', loadDevices);
  root.querySelector('#signout-others')?.addEventListener('click', async () => {
    try {
      await api.revokeOtherSessions();
      toast({ type:'success', message:'Other devices were signed out.' });
      loadDevices();
    } catch (err) { notifyError(err); }
  });

  renderAccount();
  renderServer();
  if (state.mode === 'online') loadDevices();
  if (api.base && !health) {
    api.checkHealth().then((res) => {
      if (disposed) return;
      health = res.ok ? { ok: true, data: res.data } : { ok: false, reason: res.reason };
      if (res.ok) api.goOnline();
      renderServer();
    });
  }

  return () => {
    disposed = true;
  };
}
