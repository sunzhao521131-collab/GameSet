import './style.css';
import './controls.css';
import { mountGame } from '@/mountGame';
import meta from './game.json';
import { NeonRush } from './NeonRush';

mountGame(meta, async (ctx) => {
  const game = new NeonRush(ctx);
  await game.load();
  return game;
});
