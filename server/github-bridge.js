const https = require('https');

function enabled() {
  const v = String(process.env.PLAYFORGE_GITHUB_ALERTS || '').toLowerCase();
  return v === '1' || v === 'true' || v === 'yes';
}

function cfg() {
  return {
    token: process.env.PLAYFORGE_GITHUB_TOKEN || process.env.GH_TOKEN || '',
    repo: process.env.PLAYFORGE_GITHUB_REPO || 'GoSo-Softweres-Real/PlayForge',
    label: process.env.PLAYFORGE_GITHUB_ALERT_LABEL || 'card-tracker-alert'
  };
}

function postJson(url, token, body) {
  return new Promise((resolve) => {
    try {
      const u = new URL(url);
      const data = JSON.stringify(body);
      const req = https.request({
        hostname: u.hostname,
        path: u.pathname + u.search,
        method: 'POST',
        headers: {
          'Accept': 'application/vnd.github+json',
          'Authorization': 'Bearer ' + token,
          'User-Agent': 'PlayForge-Tracker-Bridge',
          'Content-Type': 'application/json',
          'Content-Length': Buffer.byteLength(data),
          'X-GitHub-Api-Version': '2022-11-28'
        }
      }, (res) => {
        let out = '';
        res.on('data', (d) => { out += d; });
        res.on('end', () => resolve({ ok: res.statusCode >= 200 && res.statusCode < 300, status: res.statusCode, body: out.slice(0, 500) }));
      });
      req.on('error', (e) => resolve({ ok: false, error: String(e.message || e) }));
      req.write(data);
      req.end();
    } catch (e) {
      resolve({ ok: false, error: String(e.message || e) });
    }
  });
}

async function notifyCardAlert({ user, card, status, location }) {
  if (!enabled()) return { ok: false, skipped: 'disabled' };
  const { token, repo, label } = cfg();
  if (!token) return { ok: false, skipped: 'no-token' };
  const [owner, name] = String(repo).split('/');
  if (!owner || !name) return { ok: false, skipped: 'bad-repo' };

  const when = new Date().toISOString();
  const loc = location && Number.isFinite(Number(location.lat))
    ? (Number(location.lat).toFixed(5) + ', ' + Number(location.lon).toFixed(5) + ' (±' + Math.round(Number(location.accuracy || 0)) + 'm)')
    : 'unknown';
  const title = 'PlayForge Tracker Alert: card ' + status;
  const body = [
    '## PlayForge Credit Card Tracker Alert',
    '',
    '- Status: **' + String(status).toUpperCase() + '**',
    '- Message: ur credit card is ' + status,
    '- Time: ' + when,
    '- Card: ' + (card && card.name || 'Card') + ' (' + (card && card.cardNumber || 'n/a') + ')',
    '- User: ' + (user && (user.username || user.id) || 'unknown'),
    '- Last location: ' + loc,
    '',
    '> Optional GitHub bridge notification. Real tracker alert/sound is handled by PlayForge app notifications.',
    '',
    'Open in Octobox: https://octobox.io/?q=repo%3A' + encodeURIComponent(repo) + '+label%3A' + encodeURIComponent(label)
  ].join('\n');

  return await postJson('https://api.github.com/repos/' + owner + '/' + name + '/issues', token, { title, body, labels: [label] });
}

module.exports = { notifyCardAlert, enabled };
