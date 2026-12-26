/**
 * games/<id>/game.json 的内容。
 * id 就是游戏文件夹的名字，也是发布后的地址：…/games/<id>/
 */
export interface GameMeta {
  /** 游戏名，显示在首页卡片和页面标题上 */
  title: string;
  /** 一两句话介绍玩法，显示在首页卡片上 */
  description: string;
  /** 缩略图的文件名（相对游戏文件夹），建议 16:9；省略时首页用渐变色占位 */
  thumbnail?: string;
  /** 标签，例如 ["反应", "街机"] */
  tags?: string[];
  /** 首页排序的次关键字：更新时间相同时数字小的排在前面；省略时按标题排序 */
  order?: number;
  /** 操作说明，显示在游戏的开始面板上 */
  controls?: string;
}

/**
 * 校验 game.json 的内容。
 * 有问题时在控制台提示并返回 null，不让一张坏卡片拖垮整个首页。
 */
export function readMeta(id: string, raw: unknown): GameMeta | null {
  if (!raw || typeof raw !== 'object') {
    console.warn(`[GameSet] games/${id}/game.json 不是一个 JSON 对象`);
    return null;
  }

  const source = raw as Record<string, unknown>;
  const text = (key: 'title' | 'description' | 'thumbnail' | 'controls') => {
    const value = source[key];
    return typeof value === 'string' ? value.trim() : '';
  };

  const meta: GameMeta = { title: text('title'), description: text('description') };
  if (!meta.title || !meta.description) {
    console.warn(`[GameSet] games/${id}/game.json 需要填写 title 和 description`);
    return null;
  }
  if (text('thumbnail')) meta.thumbnail = text('thumbnail');
  if (Array.isArray(source.tags)) {
    meta.tags = source.tags.filter((tag): tag is string => typeof tag === 'string');
  }
  if (typeof source.order === 'number') meta.order = source.order;
  if (text('controls')) meta.controls = text('controls');
  return meta;
}
