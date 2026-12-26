import '@/tokens.css';
import './style.css';
import { el } from '@/dom';
import { readMeta, type GameMeta } from '@/meta';
import { strings } from '@/strings';

// 构建时由 vite.config.ts 注入：游戏 id → games/<id>/ 最后一次提交的时间戳（秒）
declare const __GAME_UPDATED__: Record<string, number>;

interface HubGame {
  readonly id: string;
  readonly meta: GameMeta;
  /** 缩略图构建后的地址；没有缩略图时为 undefined */
  readonly thumbnail?: string;
  /** 游戏目录最后更新时间（秒）；没有提交历史时为 undefined */
  readonly updated?: number;
}

// 每个 games/<id>/game.json 都是一条游戏记录，缩略图按其中写的文件名去找。
// 新增游戏不用改这里：放上 game.json 它就会被找到。
const metaFiles: Record<string, unknown> = import.meta.glob('../games/*/game.json', {
  eager: true,
  import: 'default',
});
const imageFiles: Record<string, unknown> = import.meta.glob('../games/*/*.{png,webp,jpg,jpeg}', {
  eager: true,
  query: '?url',
  import: 'default',
});

function loadGames(): HubGame[] {
  const games: HubGame[] = [];
  for (const [path, raw] of Object.entries(metaFiles)) {
    const id = path.split('/').at(-2) ?? '';
    const meta = readMeta(id, raw);
    if (!meta) continue;

    let thumbnail: string | undefined;
    if (meta.thumbnail) {
      const url = imageFiles[`../games/${id}/${meta.thumbnail}`];
      if (typeof url === 'string') thumbnail = url;
      else console.warn(`[GameSet] games/${id}/ 里找不到缩略图 ${meta.thumbnail}`);
    }
    games.push({ id, meta, thumbnail, updated: __GAME_UPDATED__[id] });
  }
  // 最近更新过的排最前；同一时间（或没有更新时间）再按 order、标题排序
  return games.sort(
    (a, b) =>
      (b.updated ?? 0) - (a.updated ?? 0) ||
      (a.meta.order ?? Number.MAX_SAFE_INTEGER) - (b.meta.order ?? Number.MAX_SAFE_INTEGER) ||
      a.meta.title.localeCompare(b.meta.title, 'zh'),
  );
}

/**
 * 没有缩略图时，用 id 算出一个色相，让每张占位卡片的渐变色都不一样。
 * 色相限制在蓝到紫之间，和站点的配色保持一致。
 */
function hueOf(id: string): number {
  let hash = 0;
  for (const char of id) hash = (hash * 31 + char.charCodeAt(0)) % 1000;
  return 200 + (hash % 90);
}

function createCard(game: HubGame): HTMLAnchorElement {
  const card = el('a', 'card');
  card.href = `${import.meta.env.BASE_URL}games/${game.id}/`;

  const thumb = el('div', 'card-thumb');
  if (game.thumbnail) {
    thumb.style.backgroundImage = `url("${game.thumbnail}")`;
  } else {
    thumb.classList.add('card-thumb-empty');
    thumb.style.setProperty('--hue', String(hueOf(game.id)));
  }

  const tags = el('ul', 'tags');
  for (const tag of game.meta.tags ?? []) tags.append(el('li', undefined, tag));

  const body = el('div', 'card-body');
  body.append(el('h2', undefined, game.meta.title), el('p', undefined, game.meta.description), tags);
  body.append(el('span', 'play', `${strings.playNow} →`));

  card.append(thumb, body);
  return card;
}

function render(games: readonly HubGame[]): void {
  const app = document.getElementById('app');
  if (!app) return;

  const intro = el('div');
  intro.append(el('h1', undefined, strings.siteName), el('p', 'tagline', strings.siteTagline));

  const masthead = el('header', 'masthead');
  masthead.append(intro, el('span', 'count', strings.gameCount(games.length)));

  const grid = el('div', 'grid');
  for (const game of games) grid.append(createCard(game));

  const page = el('main', 'page');
  page.append(masthead, games.length > 0 ? grid : el('p', 'empty', strings.emptyHub));
  app.replaceChildren(page);
}

render(loadGames());
