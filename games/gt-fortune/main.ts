import './style.css';
import { mountGame } from '@/mountGame';
import meta from './game.json';
import { GtFortune } from './GtFortune';

// 游戏页面的入口：先加载车模，再把游戏交给外壳去跑。
mountGame(meta, async (ctx) => {
  const game = new GtFortune(ctx);
  await game.load();
  return game;
});
