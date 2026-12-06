import './style.css';
import { mountGame } from '@/mountGame';
import meta from './game.json';
import { WaterSlide } from './WaterSlide';

mountGame(meta, async (ctx) => {
  const game = new WaterSlide(ctx);
  await game.load();
  return game;
});
