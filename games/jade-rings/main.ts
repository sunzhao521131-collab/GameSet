import { mountGame } from '@/mountGame';
import meta from './game.json';
import { JadeRings } from './JadeRings';
import './style.css';

// 游戏页面的入口：读 game.json，把游戏交给外壳去跑。
mountGame(meta, (ctx) => new JadeRings(ctx));
