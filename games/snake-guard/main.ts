import './style.css';
import { mountGame } from '@/mountGame';
import meta from './game.json';
import { SnakeVsHuman } from './SnakeVsHuman';

// 游戏页面的入口：读 game.json，把游戏交给外壳去跑。
mountGame(meta, (ctx) => SnakeVsHuman.create(ctx));
