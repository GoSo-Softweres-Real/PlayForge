'use strict';

// Convenience entry point used by `npm start`.
process.env.NODE_ENV = process.env.NODE_ENV || 'development';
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
