import './style.css';
import { mountGame } from '@/mountGame';
import meta from './game.json';
import { BurrowBlast } from './BurrowBlast';

mountGame(meta, (ctx) => new BurrowBlast(ctx));
