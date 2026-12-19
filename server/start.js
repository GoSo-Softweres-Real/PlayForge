'use strict';

process.env.NODE_ENV = process.env.NODE_ENV || 'development';
// Load .env (local, optional)
try {
  const envPath = require('path').join(__dirname, '..', '.env');
  if (require('fs').existsSync(envPath)) {
    const lines = require('fs').readFileSync(envPath, 'utf8').replace(/^\uFEFF/, '').split(String.fromCharCode(10));
    for (const raw of lines) {
      const line = raw.replace(String.fromCharCode(13), '');
      const m = line.match(/^s*([A-Za-z_][A-Za-z0-9_]*)s*=s*(.*)s*$/);
      if (!m || process.env[m[1]]) continue;
      let v = m[2];
      if ((v.startsWith('"') && v.endsWith('"')) || (v.startsWith("'") && v.endsWith("'"))) v = v.slice(1, -1);
      process.env[m[1]] = v;
    }
  }
} catch {}

const { startServer } = require('./index');
if (require.main === module) {
  startServer().then((ctx) => {
    const stop = () => { try { ctx.shutdown(); } catch {} process.exit(0); };
    process.on('SIGINT', stop);
    process.on('SIGTERM', stop);
  }).catch((err) => {
    console.error('Failed to start PlayForge:', err);
    process.exit(1);
  });
}
