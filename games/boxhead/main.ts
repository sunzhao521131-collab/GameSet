import './style.css';
import * as THREE from 'three';
import { Game, WEAPON_NAMES, WEAPON_ORDER, type GameState } from './game';
import { InputManager } from './input';
import { GameRenderer, type RenderBlood, type RenderObject } from './render';
import { createCombatFeedback } from './combat-feedback.js';
import { LEVELS, type LevelDefinition } from './level';
import { createMobileControls, isTouchDevice } from './mobile-controls';

const app = document.querySelector<HTMLElement>('#app');
if (!app) throw new Error('Missing #app element');
app.innerHTML = `
  <main class="game-shell">
    <div class="game-stage">
      <div class="screen-flash" id="screen-flash" aria-hidden="true"></div>
      <div class="hud" hidden>
        <div class="damage-vignette" id="damage-vignette" aria-hidden="true"></div>
        <div class="hud-score" id="score"></div>
        <div class="hud-multiplier"><span class="hud-multiplier-dot"></span><span id="multiplier"></span></div>
        <div class="hud-wave" id="wave"></div>
        <div class="hud-lives hud-lives--p1" id="lives1"></div>
        <div class="hud-lives hud-lives--p2" id="lives2"></div>
        <div class="hud-message" id="message"></div>
        <div class="hud-weapon-bar" id="weapon-bar" aria-label="武器栏"></div>
        <div id="score-popups"></div>
        <div id="player-labels"></div>
        <div id="pickup-labels"></div>
      </div>
      <div class="overlay" id="overlay"></div>
    </div>
  </main>`;

const stage = app.querySelector<HTMLElement>('.game-stage')!;
const hud = app.querySelector<HTMLElement>('.hud')!;
const overlay = app.querySelector<HTMLElement>('#overlay')!;
const score = app.querySelector<HTMLElement>('#score')!;
const multiplier = app.querySelector<HTMLElement>('#multiplier')!;
const wave = app.querySelector<HTMLElement>('#wave')!;
const message = app.querySelector<HTMLElement>('#message')!;
const lives = [app.querySelector<HTMLElement>('#lives1')!, app.querySelector<HTMLElement>('#lives2')!];
const labels = app.querySelector<HTMLElement>('#player-labels')!;
const pickupLabels = app.querySelector<HTMLElement>('#pickup-labels')!;
const weaponBar = app.querySelector<HTMLElement>('#weapon-bar')!;
const popups = app.querySelector<HTMLElement>('#score-popups')!;
const damageVignette = app.querySelector<HTMLElement>('#damage-vignette')!;
const screenFlash = app.querySelector<HTMLElement>('#screen-flash')!;
function flashScreen(kind: 'explosion' | 'rail'): void {
  screenFlash.className = `screen-flash screen-flash--${kind}`;
  // Restart the CSS animation even when blasts chain back to back.
  void screenFlash.offsetWidth;
  screenFlash.classList.add('is-active');
}
// 模型放在站点的 public/games/boxhead/models/ 下，按部署时的 base 路径拼出地址。
const modelBaseUrl = `${import.meta.env.BASE_URL}games/boxhead/models/`;
const hubHref = import.meta.env.BASE_URL;
const renderer = new GameRenderer(stage, { background: 0xd8c6a6, boundary: false, modelBaseUrl });
const feedback = createCombatFeedback(renderer.scene);
const input = new InputManager();
let game: Game | null = null;
let playerCount: 1 | 2 = 1;
let blood: RenderBlood[] = [];
let bloodId = 0;
let lastTime: number | null = null;
let selectedLevel = 0;
let activeLevel = 0;
let gameOverDelay = 0;
let growlTimer = 3;
let growlVariant = 0;
let snarlCooldown = 0;
let screen: 'menu' | 'levels' | 'tutorial' | 'playing' | 'paused' | 'gameOver' = 'menu';
const touchMode = isTouchDevice();
document.documentElement.classList.toggle('touch-ui', touchMode);
const mobile = createMobileControls(input, stage, () => {
  if (screen === 'playing') setPaused(true);
  else if (screen === 'paused') setPaused(false);
});

const tutorialKey = 'boxhead.tutorialSeen';
function tutorialSeen(): boolean {
  try { return localStorage.getItem(tutorialKey) === '1'; } catch { return false; }
}
function markTutorialSeen(): void {
  try { localStorage.setItem(tutorialKey, '1'); } catch { /* storage can be unavailable */ }
}
function controlHintMarkup(): string {
  return touchMode
    ? '左侧摇杆移动，右侧按钮攻击<br>底部武器栏或 ◀ ▶ 切换武器<br>场地里摆着全部武器，走过即可拾取<br>横屏游玩视野更宽'
    : 'WASD 移动转向，空格攻击<br>1-0 直接选择武器，Q/E 轮换已拾取武器<br>场地里摆着全部武器，走过即可拾取<br>玩家 2：方向键移动，右 Shift 攻击；Esc 暂停';
}
function tutorialMarkup(buttonLabel = '开始战斗'): string {
  const cards = touchMode
    ? `<div class="tutorial-card"><span class="tutorial-touch">◉</span><strong>左侧摇杆</strong><small>移动并转向</small></div>
       <div class="tutorial-card"><span class="tutorial-touch">攻击</span><strong>右侧按钮</strong><small>按住开火</small></div>
       <div class="tutorial-card"><span class="tutorial-touch">◀ ▶</span><strong>切换武器</strong><small>或点底部武器栏</small></div>
       <div class="tutorial-card"><span class="tutorial-touch">Ⅱ</span><strong>暂停</strong><small>右上角按钮</small></div>`
    : `<div class="tutorial-card"><span class="tutorial-keys"><kbd>W</kbd><kbd>A</kbd><kbd>S</kbd><kbd>D</kbd></span><strong>移动 / 转向</strong><small>朝移动方向瞄准</small></div>
       <div class="tutorial-card"><span class="tutorial-keys"><kbd class="wide">空格</kbd></span><strong>攻击 / 开火</strong><small>按住可连续射击</small></div>
       <div class="tutorial-card"><span class="tutorial-keys"><kbd>1</kbd><span>–</span><kbd>0</kbd></span><strong>选择武器</strong><small>直接切到对应武器</small></div>
       <div class="tutorial-card"><span class="tutorial-keys"><kbd>Q</kbd><kbd>E</kbd></span><strong>轮换武器</strong><small>在已拾取武器间切换</small></div>`;
  return `<section class="panel tutorial-panel">
    <span class="eyebrow">操作说明</span><h2>快速上手</h2>
    <div class="tutorial-grid">${cards}</div>
    <p class="tutorial-note">${touchMode ? '手机建议横屏游玩；点击底部武器栏可直接选武器。' : '场地里摆着全部武器，走过即可拾取；Esc 暂停。'}</p>
    <div class="menu-actions"><button class="button button--primary" data-action="start-tutorial">${buttonLabel}</button></div>
  </section>`;
}

const bestScoreKey = (index: number): string => `boxhead.best.${index}`;
function readBestScore(index: number): number {
  try {
    const value = Number(localStorage.getItem(bestScoreKey(index)));
    return Number.isFinite(value) && value > 0 ? value : 0;
  } catch { return 0; }
}
function saveBestScore(index: number, value: number): void {
  if (value <= readBestScore(index)) return;
  try { localStorage.setItem(bestScoreKey(index), String(value)); } catch { /* storage can be unavailable */ }
}

/** Float a white score number above a kill, like the reference game. */
function showScorePopup(position: { x: number; y: number }, value: number): void {
  const projected = new THREE.Vector3(position.x - 0.5, 0.9, position.y - 0.5).project(renderer.camera);
  if (projected.z < -1 || projected.z > 1) return;
  const popup = document.createElement('div');
  popup.className = 'hud-score-popup';
  popup.textContent = `+${value}`;
  popup.style.left = `${(projected.x + 1) * 50}%`;
  popup.style.top = `${(1 - projected.y) * 50}%`;
  popups.appendChild(popup);
  popup.addEventListener('animationend', () => popup.remove());
}

/** Pulse the red side vignette whenever the player loses health. */
function flashDamage(): void {
  damageVignette.classList.remove('is-active');
  void damageVignette.offsetWidth;
  damageVignette.classList.add('is-active');
}

/** Build the DOM-only preview of a level map for the level select card. */
function levelMapMarkup(level: LevelDefinition): string {
  const width = level.map[0].length, height = level.map.length;
  const medkitCells = new Set(level.medkits.map(pos => `${Math.floor(pos.x)},${Math.floor(pos.y)}`));
  const cells = [...level.map]
    .flatMap((row, y) => [...row].map((cell, x) => ({ cell, x, y })))
    .filter(({ cell }) => cell === '.');
  const center = { x: width / 2, y: height / 2 };
  const start = [...cells].sort((a, b) =>
    Math.hypot(a.x + 0.5 - center.x, a.y + 0.5 - center.y) - Math.hypot(b.x + 0.5 - center.x, b.y + 0.5 - center.y),
  )[0];
  let markup = '';
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
    const classes = ['mini-cell'];
    if (level.map[y][x] === 'W') classes.push('mini-cell--wall');
    if (level.map[y][x] === 'B') classes.push('mini-cell--barrel');
    if (medkitCells.has(`${x},${y}`)) classes.push('mini-cell--medkit');
    if (start?.x === x && start.y === y) classes.push('mini-cell--player');
    markup += `<span class="${classes.join(' ')}"></span>`;
  }
  return `<span class="level-map" style="grid-template-columns:repeat(${width},1fr);aspect-ratio:${width}/${height}" aria-hidden="true">${markup}</span>`;
}

function showLevelSelect(count: 1 | 2): void {
  screen = 'levels';
  playerCount = count;
  game = null;
  mobile.setActive(false);
  popups.replaceChildren();
  input.reset();
  hud.hidden = true;
  renderer.clearCombatEffects();
  renderer.render({ players: [], zombies: [], walls: [], floors: [], blood: [] });
  overlay.hidden = false;
  overlay.classList.add('overlay--levels');
  const level = LEVELS[selectedLevel];
  const best = readBestScore(selectedLevel);
  overlay.innerHTML = `<section class="level-select" aria-label="关卡选择">
    <button class="level-back" data-action="menu">返回菜单</button>
    <h2 class="level-title">目标：消灭僵尸</h2>
    <p class="level-subtitle">选择关卡，清理一波又一波僵尸</p>
    <div class="level-stage">
      <button class="level-arrow" data-action="prev-level" aria-label="上一关">‹</button>
      <div class="level-portrait" aria-hidden="true">
        <span class="portrait-badge">1</span>
        <div class="portrait-head">
          <span class="portrait-hair"></span>
          <span class="portrait-eye portrait-eye--left"></span>
          <span class="portrait-eye portrait-eye--right"></span>
          <span class="portrait-mouth"></span>
        </div>
        <div class="portrait-body"></div>
        <span class="portrait-name">BOXHEAD</span>
      </div>
      <div class="level-card" data-action="play" role="button" tabindex="0" aria-label="开始关卡：${level.name}">
        <span class="level-meta"><span>${selectedLevel + 1}/${LEVELS.length}</span><span>最高分 ${best ? best : '—'}</span></span>
        ${levelMapMarkup(level)}
        <span class="level-name">${level.name}</span>
        <span class="level-desc">${level.description}</span>
        <span class="level-hint">点击开始关卡</span>
      </div>
      <button class="level-arrow" data-action="next-level" aria-label="下一关">›</button>
    </div>
    <div class="level-mode" role="group" aria-label="游戏人数">
      <button class="level-mode-button ${count === 1 ? 'is-active' : ''}" data-action="mode-1">单人游戏</button>
      <button class="level-mode-button ${count === 2 ? 'is-active' : ''}" data-action="mode-2">双人游戏</button>
    </div>
    <p class="level-footnote">最高分保存在本机浏览器</p>
  </section>`;
}

function showMenu(): void {
  screen = 'menu';
  game = null;
  mobile.setActive(false);
  blood = [];
  popups.replaceChildren();
  input.reset();
  hud.hidden = true;
  renderer.clearCombatEffects();
  renderer.render({ players: [], zombies: [], walls: [], floors: [], blood: [] });
  overlay.hidden = false;
  overlay.classList.remove('overlay--levels');
  overlay.innerHTML = `<section class="panel"><h1>BoxHead</h1><p>抵御僵尸，尽可能生存更久。</p>
    <div class="menu-actions"><button class="button button--primary" data-action="single">单人游戏</button><button class="button" data-action="double">双人游戏</button><a class="button" href="${hubHref}">返回首页</a></div>
    <p class="control-hint">${controlHintMarkup()}</p></section>`;
}

function startGame(count: 1 | 2): void {
  playerCount = count;
  activeLevel = selectedLevel;
  const level = LEVELS[activeLevel];
  game = new Game({
    players: count, map: level.map, medkits: level.medkits,
    weapons: level.weapons, startWeapons: ['pistol'],
  });
  popups.replaceChildren();
  renderer.clearCombatEffects();
  renderer.render({ players: [], zombies: [], walls: [], floors: [], blood: [] });
  blood = [];
  bloodId = 0;
  input.reset();
  lastTime = null;
  gameOverDelay = 0;
  growlTimer = 2.2;
  growlVariant = 0;
  snarlCooldown = 0;
  screen = 'playing';
  overlay.hidden = true;
  overlay.classList.remove('overlay--levels');
  hud.hidden = false;
  mobile.reset();
  if (!tutorialSeen()) showTutorial();
  else mobile.setActive(true);
}

/** First-run control card. The game is paused underneath until it is dismissed. */
function showTutorial(buttonLabel = '开始战斗'): void {
  if (!game) return;
  game.setPaused(true);
  screen = 'tutorial';
  lastTime = null;
  mobile.reset();
  mobile.setActive(false);
  overlay.hidden = false;
  overlay.classList.remove('overlay--levels');
  overlay.innerHTML = tutorialMarkup(buttonLabel);
}

function setPaused(paused: boolean): void {
  if (!game || game.state.phase === 'gameOver') return;
  game.setPaused(paused);
  screen = paused ? 'paused' : 'playing';
  lastTime = null;
  mobile.reset();
  mobile.setActive(!paused);
  overlay.hidden = !paused;
  overlay.classList.remove('overlay--levels');
  if (paused) overlay.innerHTML = `<section class="panel"><h2>已暂停</h2><div class="menu-actions">
    <button class="button button--primary" data-action="resume">继续游戏</button>
    <button class="button" data-action="help">操作说明</button>
    <button class="button" data-action="restart">重新开始</button>
    <button class="button" data-action="menu">返回菜单</button>
    <a class="button" href="${hubHref}">返回首页</a></div></section>`;
}

function showGameOver(state: GameState): void {
  screen = 'gameOver';
  mobile.setActive(false);
  saveBestScore(activeLevel, state.score);
  overlay.hidden = false;
  overlay.classList.remove('overlay--levels');
  overlay.innerHTML = `<section class="panel"><h2>游戏结束</h2><p>关卡 ${activeLevel + 1} · ${LEVELS[activeLevel].name}<br>得分 ${state.score} · 击杀 ${state.kills}<br>波次 ${state.wave} · 最高倍率 ×${state.highestMultiplier}</p>
    <div class="menu-actions"><button class="button button--primary" data-action="restart">重新开始</button><button class="button" data-action="levels">选择关卡</button><button class="button" data-action="menu">返回菜单</button><a class="button" href="${hubHref}">返回首页</a></div></section>`;
}

overlay.addEventListener('click', event => {
  const target = (event.target as Element).closest<HTMLElement>('[data-action]');
  if (!target) return;
  target.blur();
  void feedback.initAudio();
  switch (target.dataset.action) {
    case 'single': showLevelSelect(1); break;
    case 'double': showLevelSelect(2); break;
    case 'prev-level': selectedLevel = (selectedLevel - 1 + LEVELS.length) % LEVELS.length; showLevelSelect(playerCount); break;
    case 'next-level': selectedLevel = (selectedLevel + 1) % LEVELS.length; showLevelSelect(playerCount); break;
    case 'mode-1': showLevelSelect(1); break;
    case 'mode-2': showLevelSelect(2); break;
    case 'play': startGame(playerCount); break;
    case 'levels': showLevelSelect(playerCount); break;
    case 'resume': setPaused(false); break;
    case 'help': showTutorial('继续游戏'); break;
    case 'start-tutorial':
      markTutorialSeen();
      if (game) game.setPaused(false);
      screen = 'playing';
      overlay.hidden = true;
      lastTime = null;
      input.reset();
      mobile.reset();
      mobile.setActive(true);
      break;
    case 'restart': startGame(playerCount); break;
    case 'menu': showMenu(); break;
  }
});

weaponBar.addEventListener('click', event => {
  const slot = (event.target as Element).closest<HTMLElement>('[data-slot]')?.dataset.slot;
  if (!slot) return;
  event.preventDefault();
  void feedback.initAudio();
  input.pressWeaponSlot(Number(slot));
});

document.addEventListener('keydown', event => {
  if (screen !== 'levels' || event.repeat) return;
  if (event.code === 'ArrowLeft') { event.preventDefault(); selectedLevel = (selectedLevel - 1 + LEVELS.length) % LEVELS.length; showLevelSelect(playerCount); }
  else if (event.code === 'ArrowRight') { event.preventDefault(); selectedLevel = (selectedLevel + 1) % LEVELS.length; showLevelSelect(playerCount); }
  else if (event.code === 'Enter' || event.code === 'Space') { event.preventDefault(); startGame(playerCount); }
});
window.addEventListener('blur', () => { if (screen === 'playing') setPaused(true); });
document.addEventListener('visibilitychange', () => {
  if (document.hidden && screen === 'playing') setPaused(true);
});

function renderGame(state: GameState, delta: number): void {
  const walls: RenderObject[] = [];
  const barrels: RenderObject[] = [];
  const floors: RenderObject[] = [];
  state.map.forEach((row, y) => [...row].forEach((cell, x) => {
    const tile = { id: `${x},${y}`, x, z: y };
    floors.push(tile);
    if (cell === 'W') walls.push(tile);
    if (cell === 'B') barrels.push({ id: `barrel-${x},${y}`, x, z: y, rotation: ((x * 47 + y * 89) % 360) * Math.PI / 180 });
  }));
  renderer.render({
    walls, floors, barrels, blood,
    bullets: state.bullets.map(bullet => ({
      id: bullet.id, x: bullet.position.x - 0.5, z: bullet.position.y - 0.5,
      vx: bullet.velocity.x, vz: bullet.velocity.y,
      weapon: bullet.weapon, fuse: bullet.fuse,
    })),
    patches: [{ id: 'arena-patches', x: LEVELS[activeLevel].patches.x, z: LEVELS[activeLevel].patches.z }],
    pickups: [
      ...state.pickups.map(pickup => ({
        id: `weapon-${pickup.weapon}-${pickup.position.x}-${pickup.position.y}`,
        x: pickup.position.x - 0.5, z: pickup.position.y - 0.5, model: pickup.weapon,
      })),
      ...state.explosives.map(explosive => ({
        id: `explosive-${explosive.id}`, x: explosive.position.x - 0.5, z: explosive.position.y - 0.5,
        model: explosive.kind, marker: false, flat: true,
        beacon: explosive.armTime > 0 ? 'arming' as const : 'armed' as const,
      })),
    ],
    medkits: state.medkits.map(medkit => ({ id: `medkit-${medkit.position.x}-${medkit.position.y}`, x: medkit.position.x - 0.5, z: medkit.position.y - 0.5 })),
    players: state.players.filter(player => player.alive).map(player => ({
      id: player.id, x: player.position.x - 0.5, z: player.position.y - 0.5,
      rotation: Math.atan2(-player.facing.x, -player.facing.y), moving: player.moving, weapon: player.weapon,
    })),
    zombies: state.enemies.map(enemy => ({
      id: enemy.id, x: enemy.position.x - 0.5, z: enemy.position.y - 0.5,
      rotation: enemy.facing ? Math.atan2(-enemy.facing.x, -enemy.facing.y) : 0, moving: enemy.moving,
      model: enemy.kind ?? 'zombie',
    })),
  }, delta);
  score.textContent = String(state.score).padStart(11, '0');
  multiplier.textContent = `×${state.multiplier}`;
  wave.textContent = `${LEVELS[activeLevel].name}\n波次 ${state.wave} · 击杀 ${state.kills}`;
  wave.style.whiteSpace = 'pre-line';
  const controlHint = touchMode ? '左侧摇杆移动 · 右侧攻击 · 底部武器栏切换' : 'WASD 移动 · 空格攻击 · 1-0 选武器 · Q/E 切换';
  message.textContent = state.phase === 'preparing' ? `准备开始：${Math.ceil(state.phaseTime)} · ${controlHint}` :
    state.phase === 'cleared' ? `波次完成：${Math.ceil(state.phaseTime)}` : '';
  labels.replaceChildren();
  for (let i = 0; i < lives.length; i++) {
    const player = state.players[i];
    const weaponName = player ? (player.weapon === 'unarmed' ? '空手' : WEAPON_NAMES[player.weapon]) : '';
    lives[i].textContent = player ? `玩家 ${player.id}  生命 ${player.lives}  击杀 ${player.kills}  ${weaponName}` : '';
    if (!player?.alive) continue;
    const position = new THREE.Vector3(player.position.x - 0.5, 1.2, player.position.y - 0.5).project(renderer.camera);
    const label = document.createElement('div');
    label.className = 'hud-player';
    label.style.left = `${(position.x + 1) * 50}%`;
    label.style.top = `${(1 - position.y) * 50}%`;
    label.innerHTML = `${playerCount === 1 ? '' : `P${player.id} · `}${weaponName}<div class="health-bar"><div class="health-bar-fill"></div></div>`;
    label.querySelector<HTMLElement>('.health-bar-fill')!.style.width = `${Math.max(0, Math.min(100, player.health))}%`;
    labels.appendChild(label);
  }
  const first = state.players[0];
  weaponBar.innerHTML = WEAPON_ORDER.map((weapon, index) => {
    const owned = first?.weapons.includes(weapon) ?? false;
    const active = first?.weapon === weapon;
    return `<button type="button" class="weapon-slot${owned ? ' is-owned' : ''}${active ? ' is-active' : ''}" data-slot="${index + 1}"><b>${index === 9 ? 0 : index + 1}</b>${WEAPON_NAMES[weapon]}</button>`;
  }).join('');
  pickupLabels.replaceChildren();
  for (const pickup of state.pickups) {
    const position = new THREE.Vector3(pickup.position.x - 0.5, 0.95, pickup.position.y - 0.5).project(renderer.camera);
    const label = document.createElement('div');
    label.className = 'hud-pickup';
    label.style.left = `${(position.x + 1) * 50}%`;
    label.style.top = `${(1 - position.y) * 50}%`;
    label.textContent = WEAPON_NAMES[pickup.weapon];
    pickupLabels.appendChild(label);
  }
}

function frame(time: number): void {
  const delta = lastTime === null ? 0 : Math.min((time - lastTime) / 1000, 0.1);
  lastTime = time;
  const controls = input.sample();
  const shots: number[] = [];
  const attacks: number[] = [];
  const punches: number[] = [];
  const hurt: number[] = [];
  if (game && (screen === 'playing' || screen === 'paused')) {
    if (controls[0].pause || (playerCount === 2 && controls[1].pause)) setPaused(screen === 'playing');
    if (screen === 'playing') {
      game.update(delta, controls);
      for (const event of game.drainEvents()) {
        if (event.type === 'shot') {
          shots.push(event.playerId);
          // A thrown grenade leaves the hand silently; only guns flash at the muzzle.
          if (event.weapon !== 'grenade') {
            renderer.showMuzzleFlash(event.playerId, event.from, event.direction, event.weapon);
          }
          feedback.playShot();
        }
        if (event.type === 'rail') {
          renderer.showRailBeam(
            { x: event.from.x - 0.5, z: event.from.y - 0.5 },
            { x: event.to.x - 0.5, z: event.to.y - 0.5 },
          );
          flashScreen('rail');
        }
        if (event.type === 'impact') {
          renderer.showImpact({ x: event.position.x - 0.5, z: event.position.y - 0.5 }, 'wall');
        }
        if (event.type === 'enemyHit') {
          renderer.showImpact({ x: event.position.x - 0.5, z: event.position.y - 0.5 }, 'enemy');
          feedback.triggerHit(new THREE.Vector3(event.position.x - 0.5, 0.35, event.position.y - 0.5), { silent: true });
        }
        if (event.type === 'hit' || event.type === 'blast') {
          showScorePopup(event.to, event.score);
          if (event.type === 'hit') feedback.triggerHit(new THREE.Vector3(event.to.x - 0.5, 0.35, event.to.y - 0.5), { variant: 2, silent: true });
          renderer.triggerZombieDeath(event.enemyId);
        }
        if (event.type === 'explosion') {
          renderer.showExplosion({ x: event.position.x - 0.5, z: event.position.y - 0.5 }, event.radius);
          flashScreen('explosion');
          feedback.playExplosion();
        }
        if (event.type === 'damage') {
          if (event.enemyId >= 0) {
            attacks.push(event.enemyId);
            if (snarlCooldown <= 0) {
              feedback.playZombieGrowl({ variant: 2 });
              snarlCooldown = 0.65;
            }
          }
          hurt.push(event.playerId);
          flashDamage();
        }
        if (event.type === 'wave') growlTimer = Math.min(growlTimer, 0.4);
        if (event.type === 'death') {
          renderer.triggerPlayerDeath(event.playerId);
        }
        if (event.type === 'punchSwing') {
          punches.push(event.playerId);
          renderer.showMeleeArc({ x: event.position.x - 0.5, z: event.position.y - 0.5 }, event.facing);
          feedback.playSwing();
        }
        if (event.type === 'punch') {
          showScorePopup(event.to, event.score);
          renderer.showImpact({ x: event.to.x - 0.5, z: event.to.y - 0.5 }, 'enemy');
          feedback.triggerHit(new THREE.Vector3(event.to.x - 0.5, 0.35, event.to.y - 0.5), { silent: true });
          renderer.triggerZombieDeath(event.enemyId);
        }
        if (event.type === 'blood') {
          const id = bloodId++;
          const spread = (id * 0.61803398875) % 1;
          blood.push({
            id, x: event.position.x - 0.5, z: event.position.y - 0.5,
            radius: 0.6 + spread * 0.3,
            rotation: (id * 2.399963229728653) % (Math.PI * 2),
          });
          if (blood.length > 500) blood.shift();
        }
      }
      // Ambient growls keep the horde audible between fights.
      snarlCooldown = Math.max(0, snarlCooldown - delta);
      growlTimer -= delta;
      if (growlTimer <= 0) {
        if (game.state.enemies.length > 0) {
          feedback.playZombieGrowl({ variant: growlVariant++ });
          growlTimer = 3.2 + Math.random() * 3.8;
        } else {
          growlTimer = 1.5;
        }
      }
      if (game.state.phase === 'gameOver') {
        gameOverDelay += delta;
        if (gameOverDelay >= 1.25) showGameOver(game.state);
      }
    }
  }
  if (game) {
    renderGame(game.state, screen === 'playing' ? delta : 0);
    for (const id of shots) renderer.triggerShoot(id);
    for (const id of attacks) renderer.triggerZombieAttack(id);
    for (const id of hurt) renderer.triggerHurt('players', id);
    for (const id of punches) renderer.triggerPunch(id, id % 2 ? 'right' : 'left');
    feedback.update(screen === 'playing' ? delta : 0);
  }
  mobile.setActive(screen === 'playing');
  requestAnimationFrame(frame);
}

window.addEventListener('pagehide', () => { void feedback.dispose(); });
showMenu();
requestAnimationFrame(frame);
