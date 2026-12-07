import './style.css';
import { mountGame } from '@/mountGame';
import meta from './game.json';
import { HoleFeast } from './HoleFeast';

mountGame(meta, (ctx) => HoleFeast.create(ctx));
