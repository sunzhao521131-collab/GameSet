import * as THREE from 'three';
import { Input, isInteractive } from './Input';
import { Overlay } from './Overlay';
import type { GameMeta } from './meta';
import { strings } from './strings';
import './tokens.css';
import './shell.css';

/** 一帧最长按多少秒计算，避免切回标签页后一步跳得太远 */
const MAX_DT = 0.05;

/** ctx.end() 之后默认继续播放多少秒收尾画面，再显示结束面板 */
const DEFAULT_OUTRO = 0.6;

/** mountGame 交给游戏的那一半：渲染器、输入、界面和结束本局的办法 */
export interface GameContext {
  readonly meta: GameMeta;
  readonly renderer: THREE.WebGLRenderer;
  readonly canvas: HTMLCanvasElement;
  readonly input: Input;
  /** 放 HUD 内容的容器，叠在画布上方，不拦截指针。可以用 createStat() 创建数值项 */
  readonly hud: HTMLElement;
  /** 画布当前的 CSS 尺寸（像素） */
  readonly size: { readonly width: number; readonly height: number };
  /** 历史最高分，按游戏保存在 localStorage 里 */
  readonly best: number;
  /** 更新当前分数。结束面板会显示它，超过最高分时会记下来 */
  setScore(score: number): void;
  /** 结束本局。先继续播放一小段收尾画面（见 GameModule.outro），然后显示结束面板 */
  end(): void;
  /** 订阅外壳事件，返回取消订阅的函数 */
  on(event: 'resize' | 'pause' | 'resume', listener: () => void): () => void;
}

/** 游戏要实现的那一半：一个场景、一个相机，和几个时机回调 */
export interface GameModule {
  scene: THREE.Scene;
  camera: THREE.Camera;
  /** 每局开始时调用（包括重开），在这里把场景恢复到初始状态 */
  onStart?(): void;
  /** 每帧调用。dt 是距上一帧的秒数（最长 0.05），time 是本局已经进行的秒数 */
  update(dt: number, time: number): void;
  onPause?(): void;
  onResume?(): void;
  /**
   * ctx.end() 之后继续更新多少秒再显示结束面板，用来播放死亡动画之类。
   * 默认 0.6，设为 0 则立即结束。
   */
  outro?: number;
  /** 本局结束的那一刻调用，也就是 ctx.end() 之后、收尾画面开始之前 */
  onEnd?(): void;
  /** 整个外壳被销毁时调用，用来释放几何体、材质等资源 */
  dispose?(): void;
}

type Phase = 'loading' | 'idle' | 'playing' | 'ending' | 'paused' | 'over';
type GameEvent = 'resize' | 'pause' | 'resume';

/**
 * 游戏页面的入口：在 root 里铺一张全屏画布，把 create() 返回的游戏跑起来。
 *
 * 外壳负责渲染器、主循环、尺寸自适应、开始 / 暂停 / 结束面板、重开和最高分；
 * 游戏只需要提供场景和相机，并在 update(dt, time) 里推进玩法。
 *
 * @param root   页面里的容器，默认是 #app
 */
export function mountGame(
  meta: GameMeta,
  create: (ctx: GameContext) => GameModule | Promise<GameModule>,
  root: HTMLElement = document.getElementById('app') ?? document.body,
): { dispose(): void } {
  const bestKey = `gameset:${gameIdFromLocation()}:best`;
  document.title = `${meta.title} · ${strings.siteName}`;

  let renderer: THREE.WebGLRenderer;
  try {
    renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
  } catch (error) {
    console.error(error);
    root.classList.add('gs-fatal');
    root.textContent = strings.webglUnavailable;
    return { dispose: () => undefined };
  }

  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.shadowMap.enabled = true;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;

  const canvas = renderer.domElement;
  canvas.className = 'gs-canvas';
  canvas.addEventListener('contextmenu', (event) => event.preventDefault());
  root.append(canvas);

  const input = new Input(canvas);
  const size = { width: 1, height: 1 };
  const listeners: Record<GameEvent, Set<() => void>> = {
    resize: new Set(),
    pause: new Set(),
    resume: new Set(),
  };

  let game: GameModule | null = null;
  let phase: Phase = 'loading';
  let score = 0;
  let best = readBest(bestKey);
  let isNewBest = false;
  let elapsed = 0;
  let outroLeft = 0;
  let lastTime = 0;
  // 不在游戏中时只在画面可能变了的那一帧渲染，开始画面和暂停画面不会白白耗电
  let dirty = true;

  const overlay = new Overlay(root, {
    title: meta.title,
    backHref: import.meta.env.BASE_URL,
    onPause: togglePause,
  });

  const ctx: GameContext = {
    meta,
    renderer,
    canvas,
    input,
    hud: overlay.hud,
    size,
    get best() {
      return best;
    },
    setScore(value) {
      if (phase === 'playing' || phase === 'ending') score = value;
    },
    end,
    on(event, listener) {
      listeners[event].add(listener);
      return () => listeners[event].delete(listener);
    },
  };

  function start(): void {
    if (!game) return;
    phase = 'playing';
    score = 0;
    isNewBest = false;
    elapsed = 0;
    input.reset();
    game.onStart?.();
    overlay.hide();
    dirty = true;
  }

  function pause(): void {
    if (!game || phase !== 'playing') return;
    phase = 'paused';
    game.onPause?.();
    overlay.showPaused(resume, start);
    for (const listener of listeners.pause) listener();
    dirty = true;
  }

  function resume(): void {
    if (!game || phase !== 'paused') return;
    phase = 'playing';
    input.reset();
    game.onResume?.();
    overlay.hide();
    for (const listener of listeners.resume) listener();
    dirty = true;
  }

  function togglePause(): void {
    if (phase === 'playing') pause();
    else if (phase === 'paused') resume();
  }

  function end(): void {
    if (!game || phase !== 'playing') return;
    phase = 'ending';
    outroLeft = game.outro ?? DEFAULT_OUTRO;
    isNewBest = score > 0 && score > best;
    if (isNewBest) {
      best = score;
      writeBest(bestKey, best);
    }
    game.onEnd?.();
    dirty = true;
  }

  function finish(): void {
    phase = 'over';
    overlay.showGameOver(Math.floor(score), Math.floor(best), isNewBest, start);
    dirty = true;
  }

  function resize(): void {
    size.width = Math.max(1, root.clientWidth);
    size.height = Math.max(1, root.clientHeight);
    renderer.setSize(size.width, size.height);
    const camera = game?.camera;
    if (camera instanceof THREE.PerspectiveCamera) {
      camera.aspect = size.width / size.height;
      camera.updateProjectionMatrix();
    }
    for (const listener of listeners.resize) listener();
    dirty = true;
  }

  function frame(now: number): void {
    requestAnimationFrame(frame);
    if (!game) return;

    const dt = lastTime ? Math.min((now - lastTime) / 1000, MAX_DT) : 0;
    lastTime = now;

    const running = phase === 'playing' || phase === 'ending';
    if (running) {
      elapsed += dt;
      game.update(dt, elapsed);
      // 收尾画面播完后才显示结束面板；这期间 update 仍然在跑，游戏可以播死亡动画
      if (phase === 'ending') {
        outroLeft -= dt;
        if (outroLeft <= 0) finish();
      }
    }
    if (running || dirty) {
      renderer.render(game.scene, game.camera);
      dirty = false;
    }
    input.endFrame();
  }

  function onKeyDown(event: KeyboardEvent): void {
    if (event.code === 'KeyP' || event.code === 'Escape') {
      togglePause();
      return;
    }
    // 开始画面和结束画面上，主按钮已经拿到了焦点；这里只处理焦点不在按钮上的情况
    const confirm = event.code === 'Enter' || event.code === 'Space';
    if (confirm && (phase === 'idle' || phase === 'over') && !isInteractive(event.target)) start();
  }

  function onVisibilityChange(): void {
    if (document.hidden) pause();
  }

  const observer = new ResizeObserver(resize);
  observer.observe(root);
  window.addEventListener('keydown', onKeyDown);
  document.addEventListener('visibilitychange', onVisibilityChange);
  requestAnimationFrame(frame);

  overlay.showLoading(meta);
  Promise.resolve()
    .then(() => create(ctx))
    .then((created) => {
      game = created;
      resize();
      phase = 'idle';
      overlay.showStart(meta, best, start);
    })
    .catch((error: unknown) => {
      console.error(error);
      overlay.showError(strings.failedToLoad);
    });

  return {
    dispose() {
      game?.dispose?.();
      input.dispose();
      overlay.dispose();
      observer.disconnect();
      window.removeEventListener('keydown', onKeyDown);
      document.removeEventListener('visibilitychange', onVisibilityChange);
      renderer.dispose();
    },
  };
}

function readBest(key: string): number {
  try {
    const value = Number(localStorage.getItem(key));
    return Number.isFinite(value) && value > 0 ? value : 0;
  } catch {
    return 0;
  }
}

function writeBest(key: string, value: number): void {
  try {
    localStorage.setItem(key, String(value));
  } catch {
    // 隐私模式下可能写不进去，这时最高分只在本次会话里有效
  }
}

/** 游戏文件夹的名字，也就是地址里的 id：…/games/<id>/ */
function gameIdFromLocation(): string {
  const segments = location.pathname.split('/').filter(Boolean);
  if (segments.at(-1)?.includes('.')) segments.pop();
  return segments.at(-1) ?? 'game';
}
