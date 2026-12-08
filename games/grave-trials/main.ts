import { mountGame } from '@/mountGame';
import meta from './game.json';
import { GraveTrials } from './GraveTrials';
import './style.css';

mountGame(meta, (ctx) => new GraveTrials(ctx));
