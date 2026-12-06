/**
 * 站点和游戏外壳用到的全部文案，集中放在这里。
 * 以后要支持别的语言时，按语言复制一份即可。
 */
export const strings = {
  siteName: 'GameSet',
  siteTagline: '基于 three.js 的浏览器小游戏，打开即玩。',

  // 首页
  gameCount: (count: number) => `共 ${count} 款游戏`,
  emptyHub: '还没有游戏。在 games/ 下新建一个带 index.html 和 game.json 的文件夹，它就会出现在这里。',
  playNow: '开始试玩',

  // 游戏外壳
  backToHub: '返回首页',
  pause: '暂停',
  loading: '加载中…',
  start: '开始游戏',
  resume: '继续',
  restart: '再来一局',
  paused: '暂停中',
  gameOver: '游戏结束',
  score: '得分',
  best: '最高分',
  newBest: '新纪录！',
  pauseHint: '按 P 或 Esc 暂停',
  failedToLoad: '游戏加载失败，请刷新页面重试。',
  reload: '重新加载',
  webglUnavailable: '你的浏览器或设备不支持 WebGL，暂时玩不了这款游戏。',
} as const;
