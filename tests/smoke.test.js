'use strict';
// Quick smoke test: boots the server on an ephemeral port, exercises the core API.
const path = require('path');
const os = require('os');
const fs = require('fs');
const { startServer } = require('../server/index.js');

async function jfetch(base, p, opts = {}) {
  const res = await fetch(base + p, {
    method: opts.method || 'GET',
    headers: {
      ...(opts.body ? { 'Content-Type': 'application/json' } : {}),
      ...(opts.token ? { Authorization: 'Bearer ' + opts.token } : {})
    },
    body: opts.body ? JSON.stringify(opts.body) : undefined
  });
  const text = await res.text();
  let data = null;
  try { data = text ? JSON.parse(text) : null; } catch { data = text; }
  return { status: res.status, data };
}

function assert(cond, msg) {
  if (!cond) { console.error('FAIL:', msg); process.exitCode = 1; }
  else console.log('ok  -', msg);
}

(async () => {
  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'pf-smoke-'));
  const ctx = await startServer({ port: 0, host: '127.0.0.1', dataDir, quiet: true });
  const base = ctx.url;
  try {
    const health = await jfetch(base, '/api/health');
    assert(health.status === 200 && health.data.ok, 'health endpoint responds');

    const reg = await jfetch(base, '/api/auth/register', { method: 'POST', body: { username: 'SmokeFox', email: 'smoke@example.com', password: 'hunter2hunter2' } });
    assert(reg.status >= 200 && reg.status < 300 && reg.data.token, 'register returns a token');
    const token = reg.data.token;

    const me = await jfetch(base, '/api/auth/me', { token });
    assert(me.status === 200 && me.data.user.username === 'SmokeFox', 'me returns the user');

    const reg2 = await jfetch(base, '/api/auth/register', { method: 'POST', body: { username: 'SmokeWolf', email: 'wolf@example.com', password: 'hunter2hunter2' } });
    assert(reg2.status >= 200 && reg2.status < 300 && reg2.data.token, 'second user registers');
    const token2 = reg2.data.token;

    const search = await jfetch(base, '/api/users/search?q=SmokeWolf', { token });
    assert(search.status === 200 && search.data.results.length >= 1, 'user search finds the second user');

    const req = await jfetch(base, '/api/friends/request', { method: 'POST', token, body: { username: 'SmokeWolf' } });
    assert(req.status >= 200 && req.status < 300, 'friend request sent');

    const friends2 = await jfetch(base, '/api/friends', { token: token2 });
    const incoming = friends2.data.incoming || [];
    assert(incoming.length === 1, 'second user sees incoming request');

    const respond = await jfetch(base, '/api/friends/respond', { method: 'POST', token: token2, body: { requestId: incoming[0].id, accept: true } });
    assert(respond.status >= 200 && respond.status < 300, 'friend request accepted');

    const friends1 = await jfetch(base, '/api/friends', { token });
    assert((friends1.data.friends || []).some((f) => f.username === 'SmokeWolf'), 'friend appears in list');

    const solo = await jfetch(base, '/api/solo/result', { method: 'POST', token, body: { gameId: 'snake', outcome: 'score', score: 420 } });
    assert(solo.status >= 200 && solo.status < 300 && solo.data.best === 420, 'solo score recorded');

    const lb = await jfetch(base, '/api/leaderboard?game=xp', { token });
    assert(lb.status === 200 && Array.isArray(lb.data.rows), 'leaderboard returns rows');

    const daily = await jfetch(base, '/api/daily', { token });
    assert(daily.status === 200 && typeof daily.data.available === 'boolean', 'daily status works');

    const claim = await jfetch(base, '/api/daily/claim', { method: 'POST', token });
    assert(claim.status >= 200 && claim.status < 300 && claim.data.coins > 0, 'daily reward claim works');

    const meta = await jfetch(base, '/api/meta', { token });
    assert(meta.status === 200 && Array.isArray(meta.data.achievements), 'meta returns achievements');

    const index = await jfetch(base, '/');
    assert(index.status === 200 || index.status === 503, 'root served (503 until web client exists)');
  } finally {
    ctx.shutdown();
    try { fs.rmSync(dataDir, { recursive: true, force: true }); } catch {}
  }
  console.log(process.exitCode ? '\nSMOKE TEST FAILED' : '\nSMOKE TEST PASSED');
  process.exit(process.exitCode || 0);
})().catch((err) => {
  console.error('Smoke test crashed:', err);
  process.exit(1);
});
