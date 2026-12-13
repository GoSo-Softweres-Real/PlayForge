import { ttt } from './ttt.js';
import { c4 } from './c4.js';
import { pong } from './pong.js';
import { reaction } from './reaction.js';
import { rps } from './rps.js';
import { memory } from './memory.js';
import { snake } from './snake.js';
import { g2048 } from './g2048.js';
import { trivia } from './trivia.js';

export const GAME_MODULES = {
  ttt,
  c4,
  pong,
  reaction,
  rps,
  memory,
  snake,
  g2048,
  trivia
};

export function createGame(gameId, ctx) {
  const mod = GAME_MODULES[gameId];
  if (!mod) throw new Error('Unknown game: ' + gameId);
  return mod(ctx);
}
