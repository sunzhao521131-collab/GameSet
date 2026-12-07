import './style.css';
import { mountGame } from '@/mountGame';
import meta from './game.json';
import { MergeSnake } from './MergeSnake';

mountGame(meta, async (ctx) => {
  const game = new MergeSnake(ctx);
  await game.load();
  return game;
});
