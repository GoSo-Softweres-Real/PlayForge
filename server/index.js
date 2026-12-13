'use strict';

const express = require('express');
const http = require('http');
const path = require('path');
const fs = require('fs');
const os = require('os');
const { Server } = require('socket.io');
const { Store } = require('./store');
const { createApi } = require('./api');
const { createRealtime } = require('./realtime');

const VERSION = require('../package.json').version;

function lanAddresses() {
  const out = [];
  const nets = os.networkInterfaces();
  for (const name of Object.keys(nets)) {
    for (const net of nets[name] || []) {
      if (net.family === 'IPv4' && !net.internal) out.push(net.address);
    }
  }
  return out;
}

async function startServer(options = {}) {
  const port = options.port == null ? Number(process.env.PORT) || 3000 : options.port;
  const host = options.host || process.env.HOST || '0.0.0.0';
  const dataDir = options.dataDir || process.env.PLAYFORGE_DATA || path.join(__dirname, '..', 'data');
  const quiet = !!options.quiet;

  const store = new Store(dataDir);
  const app = express();
  app.disable('x-powered-by');

  app.use((req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'same-origin');
    res.setHeader('X-Frame-Options', 'SAMEORIGIN');
    res.setHeader('Permissions-Policy', 'camera=(self), microphone=(), geolocation=()');
    const origin = req.headers.origin;
    if (origin) {
      res.setHeader('Access-Control-Allow-Origin', origin);
      res.setHeader('Vary', 'Origin');
    } else {
      res.setHeader('Access-Control-Allow-Origin', '*');
    }
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');
    res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PATCH, DELETE, OPTIONS');
    res.setHeader('Access-Control-Max-Age', '86400');
    if (req.method === 'OPTIONS') return res.status(204).end();
    next();
  });

  app.use(express.json({ limit: '128kb' }));

  const server = http.createServer(app);
  const io = new Server(server, {
    cors: { origin: true, methods: ['GET', 'POST'] },
    maxHttpBufferSize: 100000,
    pingTimeout: 20000,
    pingInterval: 25000
  });

  const realtime = createRealtime({ io, store });
  const config = {
    version: VERSION,
    serverName: 'PlayForge',
    registrationOpen: true
  };

  app.use('/api', createApi({ store, realtime, config }));

  const webDir = path.join(__dirname, '..', 'web');
  if (fs.existsSync(webDir)) {
    app.use(
      express.static(webDir, {
        extensions: ['html'],
        maxAge: '1h',
        setHeaders(res, filePath) {
          if (filePath.endsWith('sw.js') || filePath.endsWith('index.html')) {
            res.setHeader('Cache-Control', 'no-cache');
          }
          if (filePath.endsWith('.html')) {
            res.setHeader(
              'Content-Security-Policy',
              "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; font-src 'self' data:; media-src 'self' blob:; connect-src 'self' ws: wss: http: https:; object-src 'none'; base-uri 'self'; frame-ancestors 'self'"
            );
          }
          res.setHeader('Cross-Origin-Opener-Policy', 'same-origin-allow-popups');
        }
      })
    );
  }

  app.get('/api/*', (req, res) => res.status(404).json({ error: 'API route not found.' }));

  app.use((req, res, next) => {
    if (req.method !== 'GET' && req.method !== 'HEAD') return next();
    if (req.path.startsWith('/socket.io')) return next();
    if (!fs.existsSync(path.join(webDir, 'index.html'))) {
      return res.status(503).send('PlayForge web client is missing.');
    }
    res.setHeader('Cache-Control', 'no-cache');
    res.sendFile(path.join(webDir, 'index.html'));
  });

  app.use((err, req, res, next) => {
    console.error('[server] error:', err && err.message);
    if (res.headersSent) return next(err);
    if (err && err.type === 'entity.too.large') return res.status(413).json({ error: 'Request is too large.' });
    res.status(500).json({ error: 'Something went wrong on the server.' });
  });

  await new Promise((resolve, reject) => {
    const onError = (err) => {
      server.removeListener('listening', onListening);
      reject(err);
    };
    const onListening = () => {
      server.removeListener('error', onError);
      resolve();
    };
    server.once('error', onError);
    server.once('listening', onListening);
    server.listen(port, host);
  });

  const actualPort = server.address().port;
  const localUrl = `http://127.0.0.1:${actualPort}`;
  const lanUrls = lanAddresses().map((ip) => `http://${ip}:${actualPort}`);

  if (!quiet) {
    console.log('');
    console.log('   ██████╗ ██╗      █████╗ ██╗   ██╗███████╗ ██████╗ ██████╗  ██████╗ ███████╗');
    console.log('   ██╔══██╗██║     ██╔══██╗╚██╗ ██╔╝██╔════╝██╔═══██╗██╔══██╗██╔════╝ ██╔════╝');
    console.log('   ██████╔╝██║     ███████║ ╚████╔╝ █████╗  ██║   ██║██████╔╝██║  ███╗█████╗');
    console.log('   ██╔═══╝ ██║     ██╔══██║  ╚██╔╝  ██╔══╝  ██║   ██║██╔══██╗██║   ██║██╔══╝');
    console.log('   ██║     ███████╗██║  ██║   ██║   ██║     ╚██████╔╝██║  ██║╚██████╔╝███████╗');
    console.log('   ╚═╝     ╚══════╝╚═╝  ╚═╝   ╚═╝   ╚═╝      ╚═════╝ ╚═╝  ╚═╝ ╚═════╝ ╚══════╝');
    console.log('');
    console.log(`  PlayForge ${VERSION} is live!`);
    console.log(`  Open:        ${localUrl}`);
    if (lanUrls.length) {
      console.log(`  LAN / APK:   ${lanUrls.join('   ')}`);
      console.log('  Tip: phone and PC must be on the same Wi-Fi. Allow Node.js through Windows Firewall if prompted.');
    }
    console.log(`  Data file:   ${path.join(dataDir, 'db.json')}`);
    console.log('');
  }

  let closed = false;
  function shutdown() {
    if (closed) return;
    closed = true;
    try { realtime.shutdown(); } catch {}
    try { io.close(); } catch {}
    try { store.close(); } catch {}
    try { server.close(); } catch {}
  }

  return { app, server, io, store, realtime, config, url: localUrl, port: actualPort, lanUrls, host, dataDir, shutdown };
}

if (require.main === module) {
  startServer().then((ctx) => {
    const stop = () => {
      ctx.shutdown();
      process.exit(0);
    };
    process.on('SIGINT', stop);
    process.on('SIGTERM', stop);
  }).catch((err) => {
    console.error('Failed to start PlayForge:', err);
    process.exit(1);
  });
}

module.exports = { startServer, VERSION, lanAddresses };
