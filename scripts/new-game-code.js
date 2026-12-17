#!/usr/bin/env node
/**
 * Mint a new PlayForge game code.
 *
 *   node scripts/new-game-code.js
 *   node scripts/new-game-code.js "Gary Cotton" "Gift from Rhys"
 *
 * Prints a ready-to-paste codes.json entry. Add it to web/codes.json (status
 * "active") and the code works on the redeem page as soon as Pages redeploys.
 */
const crypto = require('crypto');

// No I, L, O, 0 or 1 so a code is easy to read out over the phone.
const ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
const GROUPS = 4;
const GROUP_LEN = 5;

function group(len = GROUP_LEN) {
  let out = '';
  for (let i = 0; i < len; i++) out += ALPHABET[crypto.randomInt(ALPHABET.length)];
  return out;
}

function newCode() {
  return Array.from({ length: GROUPS }, () => group()).join('-');
}

const [, , forWhom = 'Gary Cotton', note = 'New code'] = process.argv;
const code = newCode();

console.log(JSON.stringify({
  code,
  for: forWhom,
  note,
  status: 'active'
}, null, 2));

console.log(`\nAdd that entry to web/codes.json. Code: ${code}`);
