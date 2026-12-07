import './style.css';
import { mountGame } from '@/mountGame';
import meta from './game.json';
import { WaterSlide } from './WaterSlide';

mountGame(meta, async (ctx) => {
  const game = new WaterSlide(ctx);
  await game.load();
  // 开发时把实例挂到 window 上，方便在控制台里直接改状态做验证；构建产物里没有这一行
  if (import.meta.env.DEV) (window as unknown as { __ws?: WaterSlide }).__ws = game;
  return game;
});
