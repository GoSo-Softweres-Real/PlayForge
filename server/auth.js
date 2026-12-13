'use strict';

const crypto = require('crypto');

const USERNAME_RE = /^[A-Za-z0-9_]{3,20}$/;
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

function hashPassword(password, salt) {
  return crypto.scryptSync(String(password), salt, 64, { N: 16384, r: 8, p: 1 }).toString('hex');
}

function makeSalt() {
  return crypto.randomBytes(16).toString('hex');
}

function verifyPassword(password, salt, hash) {
  try {
    const candidate = Buffer.from(hashPassword(password, salt), 'hex');
    const expected = Buffer.from(hash, 'hex');
    if (candidate.length !== expected.length) return false;
    return crypto.timingSafeEqual(candidate, expected);
  } catch {
    return false;
  }
}

function validateUsername(username) {
  const value = String(username || '').trim();
  if (!USERNAME_RE.test(value)) {
    return { ok: false, error: 'Username must be 3–20 characters using letters, numbers or underscores.' };
  }
  return { ok: true, value };
}

function validateEmail(email) {
  const value = String(email || '').trim();
  if (!EMAIL_RE.test(value) || value.length > 120) {
    return { ok: false, error: 'Enter a valid email address.' };
  }
  return { ok: true, value };
}

function validatePassword(password) {
  const value = String(password || '');
  if (value.length < 8) return { ok: false, error: 'Password must be at least 8 characters.' };
  if (value.length > 200) return { ok: false, error: 'Password is too long.' };
  return { ok: true, value };
}

function bearerFrom(req) {
  const header = req.headers.authorization || '';
  if (header.toLowerCase().startsWith('bearer ')) return header.slice(7).trim();
  return '';
}

// Simple fixed-window rate limiter. Good enough for a self-hosted game server.
class RateLimiter {
  constructor({ windowMs = 60000, max = 60 } = {}) {
    this.windowMs = windowMs;
    this.max = max;
    this.hits = new Map();
    setInterval(() => {
      const cutoff = Date.now() - this.windowMs;
      for (const [key, entry] of this.hits) if (entry.start < cutoff) this.hits.delete(key);
    }, Math.min(windowMs, 60000)).unref();
  }

  check(key) {
    const now = Date.now();
    let entry = this.hits.get(key);
    if (!entry || now - entry.start > this.windowMs) {
      entry = { start: now, count: 0 };
      this.hits.set(key, entry);
    }
    entry.count += 1;
    return entry.count <= this.max;
  }

  reset(key) {
    this.hits.delete(key);
  }
}

function clientIp(req) {
  return (req.headers['x-forwarded-for'] || '').split(',')[0].trim() || req.socket.remoteAddress || 'unknown';
}

function sanitiseText(value, max = 160) {
  return String(value || '')
    .replace(/[\u0000-\u001f\u007f]/g, '')
    .trim()
    .slice(0, max);
}

module.exports = {
  hashPassword,
  makeSalt,
  verifyPassword,
  validateUsername,
  validateEmail,
  validatePassword,
  bearerFrom,
  RateLimiter,
  clientIp,
  sanitiseText
};
