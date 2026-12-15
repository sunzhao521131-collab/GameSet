import './style.css';
import { Game } from './src/Game';

const app = document.querySelector<HTMLElement>('#app');
if (!app) throw new Error('Missing #app element');

const game = new Game(app);
window.__pdGame = game;

if (import.meta.hot) {
  import.meta.hot.dispose(() => {
    game.dispose();
    delete window.__pdGame;
  });
}
