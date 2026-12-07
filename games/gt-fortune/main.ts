import './style.css';
import { mountGame } from '@/mountGame';
import meta from './game.json';
import { GtFortune } from './GtFortune';

// 游戏页面的入口：先加载车模，再把游戏交给外壳去跑。
mountGame(meta, async (ctx) => {
  const game = new GtFortune(ctx);
  await game.load();
  // 开发时把实例挂到 window 上，方便在控制台里读状态做验证；构建产物里没有这一行
  if (import.meta.env.DEV) (window as unknown as { __gt?: GtFortune }).__gt = game;
  return game;
});
