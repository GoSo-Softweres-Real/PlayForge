'use strict';
// Card tracker API helper: real tracking events, stored per card.
const store = require('./store');

function listTracked(userId) {
  const data = store.getCardTracking(userId);
  if (!data) return { ok:false, error:'User not found.' };
  return { ok:true, cards:data.cards||[], activeCardId:data.activeCardId||null };
}

function ping(userId, payload) {
  return store.trackCardPing(userId, payload||{});
}

function setLost(userId, cardId, lost) {
  return store.setCardLost(userId, cardId, lost);
}

function events(userId, cardId) {
  const data = store.getCardTracking(userId);
  const cards = (data && data.cards) || [];
  const card = cards.find(c => c.id === cardId) || cards[0];
  if (!card) return { ok:false, error:'Card not found.' };
  return { ok:true, cardId:card.id, events:card.trackingEvents||[], lastLocation:card.lastLocation||null };
}

module.exports = { listTracked, ping, setLost, events };
