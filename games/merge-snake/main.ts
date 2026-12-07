import './style.css';
import { mountGame } from '@/mountGame';
import meta from './game.json';
import { MergeSnake } from './MergeSnake';

mountGame(meta, async (ctx) => {
  const game = new MergeSnake(ctx);
  await game.load();
  // TODO(临时调试，发布前删掉)：给 analysis/tools/autopilot.js 一个句柄
  (window as unknown as { __mergeSnake?: MergeSnake }).__mergeSnake = game;
  return game;
});
