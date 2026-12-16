// 生成 12 幅原创图案 JSON（逐格人工设计的程序化图形 + 2 格墨色描边 + 底边敞口）。
// 运行：node games/pixel-depart/authoring/gen-pictures.mjs [--preview]
// 输出：data/pictures/<id>.json；--preview 额外输出 analysis/preview/pictures.png（本地评审，不入包）
//
// v2.7 图案放大加彩：E 22×24–26×28 / M 28×30–30×32 / H 32×34–34×36，每幅 5–8 色（含墨描边），
// 底边 3 处 4 格敞口（可支撑 5 个互不重叠的车位入口）。
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { deflateSync } from 'node:zlib';

const here = dirname(fileURLToPath(import.meta.url));
const gameDir = join(here, '..');
const outDir = join(gameDir, 'data', 'pictures');

export const PALETTE = { K: 'ink', W: 'white', R: 'red', O: 'orange', Y: 'yellow', G: 'green', C: 'cyan', P: 'pink' };
const HEX = { K: '#1B1B24', W: '#FFFDF7', R: '#FF4D4D', O: '#FF9838', Y: '#FFD23F', G: '#6EDB58', C: '#35D3D6', P: '#FF78D2', '.': '#9E9BAE' };

class Pic {
  constructor(w, h) {
    this.w = w;
    this.h = h;
    this.g = Array.from({ length: h }, () => Array(w).fill('.'));
  }
  px(x, y, c) {
    const xi = Math.round(x);
    const yi = Math.round(y);
    if (xi >= 0 && yi >= 0 && xi < this.w && yi < this.h) this.g[yi][xi] = c;
  }
  rect(x, y, w, h, c) {
    for (let yy = Math.round(y); yy < Math.round(y + h); yy += 1) for (let xx = Math.round(x); xx < Math.round(x + w); xx += 1) this.px(xx, yy, c);
  }
  ellipse(cx, cy, rx, ry, c) {
    for (let y = 0; y < this.h; y += 1)
      for (let x = 0; x < this.w; x += 1) {
        const dx = (x + 0.5 - cx) / rx;
        const dy = (y + 0.5 - cy) / ry;
        if (dx * dx + dy * dy <= 1) this.g[y][x] = c;
      }
  }
  ring(cx, cy, rx, ry, c, thick = 1) {
    for (let y = 0; y < this.h; y += 1)
      for (let x = 0; x < this.w; x += 1) {
        const dx = (x + 0.5 - cx) / rx;
        const dy = (y + 0.5 - cy) / ry;
        const d = dx * dx + dy * dy;
        if (d <= 1 && d >= (1 - thick / Math.max(rx, ry)) ** 2) this.g[y][x] = c;
      }
  }
  /** 多边形填充（像素中心点测试） */
  poly(points, c) {
    const n = points.length;
    for (let y = 0; y < this.h; y += 1)
      for (let x = 0; x < this.w; x += 1) {
        const px = x + 0.5;
        const py = y + 0.5;
        let inside = false;
        for (let i = 0, j = n - 1; i < n; j = i, i += 1) {
          const [xi, yi] = points[i];
          const [xj, yj] = points[j];
          if (yi > py !== yj > py && px < ((xj - xi) * (py - yi)) / (yj - yi) + xi) inside = !inside;
        }
        if (inside) this.g[y][x] = c;
      }
  }
  /** 以 (cx, cy) 为中心画 2 格厚的十字星（6×6） */
  star(cx, cy, c) {
    const x = Math.round(cx) - 3;
    const y = Math.round(cy) - 3;
    this.rect(x + 2, y, 2, 6, c);
    this.rect(x, y + 2, 6, 2, c);
  }
  mirror() {
    for (let y = 0; y < this.h; y += 1) for (let x = 0; x < Math.floor(this.w / 2); x += 1) this.g[y][this.w - 1 - x] = this.g[y][x];
  }
  /** 求 2 格墨色描边 + 底边敞口 */
  finish(openings) {
    const { w, h } = this;
    // 0) 垂直对齐：让最下方的内部格落在 h-3，使 2 格描边恰好抵到底边（h-2、h-1）
    let maxY = -1;
    for (let y = 0; y < h; y += 1) for (let x = 0; x < w; x += 1) if (this.g[y][x] !== '.') maxY = y;
    const shift = h - 3 - maxY;
    if (shift > 0) {
      const ng = Array.from({ length: h }, () => Array(w).fill('.'));
      for (let y = 0; y < h - shift; y += 1) for (let x = 0; x < w; x += 1) ng[y + shift][x] = this.g[y][x];
      this.g = ng;
    }
    // 1) 计算到最近非空格的 4 邻距离（限制 ≤ 2）
    const dist = Array.from({ length: h }, () => Array(w).fill(99));
    const queue = [];
    for (let y = 0; y < h; y += 1)
      for (let x = 0; x < w; x += 1)
        if (this.g[y][x] !== '.') {
          dist[y][x] = 0;
          queue.push([x, y]);
        }
    for (let head = 0; head < queue.length; head += 1) {
      const [cx, cy] = queue[head];
      if (dist[cy][cx] >= 2) continue;
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const nx = cx + dx;
        const ny = cy + dy;
        if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue;
        if (dist[ny][nx] > dist[cy][cx] + 1) {
          dist[ny][nx] = dist[cy][cx] + 1;
          queue.push([nx, ny]);
        }
      }
    }
    for (let y = 0; y < h; y += 1)
      for (let x = 0; x < w; x += 1) if (this.g[y][x] === '.' && dist[y][x] <= 2) this.g[y][x] = 'K';
    // 2) 底边敞口：从最近的非墨内部格向下灌色替换墨色描边
    for (const cols of openings) {
      for (const c of cols) {
        let src = -1;
        for (let y = h - 1; y >= 0; y -= 1) {
          const ch = this.g[y][c];
          if (ch !== '.' && ch !== 'K') {
            src = y;
            break;
          }
        }
        if (src < 0) continue;
        let ch = this.g[src][c];
        for (let y = src + 1; y < h; y += 1) {
          const cur = this.g[y][c];
          if (cur === 'K' || cur === '.') this.g[y][c] = ch;
          else if (cur !== ch) ch = cur;
        }
      }
    }
    return this.g.map((row) => row.join(''));
  }
}

/** 三处 4 格敞口：按宽度取左/中/右，避开最外两列描边 */
function openings3(w, centers) {
  return centers.map((cx) => [cx - 2, cx - 1, cx, cx + 1].filter((c) => c >= 2 && c <= w - 3));
}

function buildPictures() {
  const list = [];

  // 1. 三角饭团 rice_ball 22×24 5 色：墨、白、粉（三文鱼馅）、绿（生菜）、橙（鱼籽）
  {
    const p = new Pic(22, 24);
    p.poly([[11, 1.6], [1.8, 18.0], [20.2, 18.0]], 'W');
    p.ellipse(11, 18.2, 9.0, 3.8, 'W');
    // 顶部粉色三文鱼馅
    p.ellipse(11, 7.8, 2.8, 2.2, 'P');
    p.rect(9.8, 5.0, 2.4, 1.8, 'P');
    // 底部两侧绿色生菜叶
    p.ellipse(4.4, 19.4, 2.8, 2.2, 'G');
    p.ellipse(17.6, 19.4, 2.8, 2.2, 'G');
    // 底部左右两块墨色海苔，中间留白
    p.rect(6.4, 14.8, 3.2, 7.4, 'K');
    p.rect(12.4, 14.8, 3.2, 7.4, 'K');
    // 橙色鱼籽 2×2
    p.rect(7.0, 11.2, 2.4, 2.2, 'O');
    p.rect(12.6, 11.8, 2.4, 2.2, 'O');
    p.rect(14.2, 6.6, 2.2, 2.2, 'O');
    p.rect(4.2, 14.2, 2.0, 2.0, 'O');
    const openings = openings3(22, [4, 11, 17]);
    list.push({ id: 'rice_ball', name: '三角饭团', tier: 'E', intro: '海苔抱着热米饭，粉色三文鱼馅配生菜与鱼籽', openings, grid: p.finish(openings) });
  }

  // 2. 小芽苗 sprout 24×26 5 色：墨、绿（叶/茎）、黄（花苞）、橙（花盆）、青（水滴/露珠）
  {
    const p = new Pic(24, 26);
    // 橙色花盆
    p.poly([[6.2, 16.6], [17.8, 16.6], [16.4, 22.2], [7.6, 22.2]], 'O');
    p.ellipse(12, 21.8, 4.6, 1.8, 'O');
    p.rect(4.8, 14.6, 14.4, 2.6, 'O');
    // 花盆上的青色水滴
    p.ellipse(12, 19.4, 1.8, 2.0, 'C');
    p.rect(11.2, 17.6, 1.6, 1.8, 'C');
    // 茎
    p.rect(10.8, 7.8, 2.4, 7.0, 'G');
    // 两片大叶
    p.ellipse(6.4, 8.4, 4.6, 2.6, 'G');
    p.ellipse(17.2, 6.4, 4.6, 2.6, 'G');
    // 顶部黄色花苞
    p.ellipse(12, 4.0, 2.6, 2.6, 'Y');
    // 青色露珠
    p.ellipse(3.2, 4.2, 1.2, 1.6, 'C');
    p.ellipse(21.2, 11.4, 1.2, 1.6, 'C');
    const openings = openings3(24, [7, 12, 17]);
    list.push({ id: 'sprout', name: '小芽苗', tier: 'E', intro: '橙色花盆里冒出两片绿叶，顶着黄色花苞与青色露珠', openings, grid: p.finish(openings) });
  }

  // 3. 小火箭 rocket 26×28 6 色：墨、白、红、青、橙、黄（星星/内焰/腰线）
  {
    const p = new Pic(26, 28);
    // 红色头锥
    p.poly([[13, 1.2], [7.4, 8.2], [18.6, 8.2]], 'R');
    // 白色箭身
    p.rect(7.4, 8.0, 11.2, 10.4, 'W');
    p.ellipse(13, 18.2, 5.6, 2.0, 'W');
    // 黄色腰线
    p.rect(7.4, 15.6, 11.2, 1.8, 'Y');
    // 青色圆窗 + 白色高光
    p.ellipse(13, 11.8, 3.0, 3.0, 'C');
    p.rect(11.4, 10.2, 1.4, 1.4, 'W');
    // 红色尾翼
    p.poly([[7.6, 13.6], [2.0, 21.0], [7.6, 19.2]], 'R');
    p.poly([[18.4, 13.6], [24.0, 21.0], [18.4, 19.2]], 'R');
    // 橙色外焰 + 黄色内焰
    p.poly([[13, 27.2], [8.8, 19.8], [17.2, 19.8]], 'O');
    p.poly([[13, 25.2], [10.8, 20.2], [15.2, 20.2]], 'Y');
    // 黄色星星（两枚大星 + 一枚 2×2 小星）
    p.star(4, 4, 'Y');
    p.star(22, 3, 'Y');
    p.rect(22.0, 11.6, 2.0, 2.0, 'Y');
    const openings = openings3(26, [5, 13, 21]);
    list.push({ id: 'rocket', name: '小火箭', tier: 'E', intro: '青色圆窗，红尾翼，橙黄双层尾焰与三颗黄星', openings, grid: p.finish(openings) });
  }

  // 4. 橘猫脸 cat_face 26×28 7 色：墨、橙、白、粉、红、黄、绿（眼睛）
  {
    const p = new Pic(26, 28);
    // 橙色尖耳
    p.poly([[2.6, 14.0], [4.8, 2.2], [12.4, 9.4]], 'O');
    p.poly([[23.4, 14.0], [21.2, 2.2], [13.6, 9.4]], 'O');
    // 粉色内耳
    p.poly([[5.4, 10.8], [6.2, 5.4], [10.2, 9.4]], 'P');
    p.poly([[20.6, 10.8], [19.8, 5.4], [15.8, 9.4]], 'P');
    // 橙色圆脸
    p.ellipse(13, 15.8, 10.0, 8.4, 'O');
    // 白色口鼻区
    p.ellipse(13, 19.6, 5.6, 3.8, 'W');
    // 粉色腮红
    p.rect(4.0, 17.8, 2.4, 2.0, 'P');
    p.rect(19.6, 17.8, 2.4, 2.0, 'P');
    // 绿色眼睛 + 墨色瞳孔
    p.rect(7.6, 13.0, 3.2, 3.2, 'G');
    p.rect(15.2, 13.0, 3.2, 3.2, 'G');
    p.rect(8.6, 13.8, 1.4, 2.2, 'K');
    p.rect(16.2, 13.8, 1.4, 2.2, 'K');
    // 粉色鼻子
    p.rect(12.0, 17.2, 2.0, 1.8, 'P');
    // 红色项圈 + 黄色铃铛
    p.ellipse(13, 25.4, 8.4, 2.6, 'R');
    p.ellipse(13, 25.2, 2.2, 2.2, 'Y');
    const openings = openings3(26, [6, 13, 20]);
    list.push({ id: 'cat_face', name: '橘猫脸', tier: 'E', intro: '绿眼睛橘猫，粉色内耳与腮红，红项圈挂着黄铃铛', openings, grid: p.finish(openings) });
  }

  // 5. 灯塔 lighthouse 28×30 6 色：墨、白、红、青、黄、橙
  {
    const p = new Pic(28, 30);
    // 黄色光束（左右各一束，细长不抢轮廓）
    p.poly([[10.6, 6.2], [2.2, 4.0], [2.2, 6.6], [10.6, 8.0]], 'Y');
    p.poly([[17.4, 6.2], [25.8, 4.0], [25.8, 6.6], [17.4, 8.0]], 'Y');
    // 橙色太阳
    p.ellipse(22.8, 13.0, 2.8, 2.8, 'O');
    // 红色塔顶
    p.poly([[14, 1.2], [9.8, 6.0], [18.2, 6.0]], 'R');
    // 青色灯室
    p.rect(11.8, 5.8, 4.4, 2.8, 'C');
    // 白色塔身（上窄下宽）
    p.poly([[11.8, 8.6], [16.2, 8.6], [18.2, 23.0], [9.8, 23.0]], 'W');
    // 红色横条（逐行按带宽涂红，三道）
    for (let y = 9; y < 23; y += 1) {
      const band = Math.floor((y - 8.8) / 2.8) % 2;
      if (band !== 0) continue;
      const t = (y - 8.6) / 14.4;
      const x0 = 11.8 - t * 2.0 - 0.5;
      const x1 = 16.2 + t * 2.0 + 0.5;
      for (let x = Math.ceil(x0); x <= Math.floor(x1); x += 1) if (p.g[y][x] === 'W') p.g[y][x] = 'R';
    }
    // 橙色礁石
    p.ellipse(14, 23.6, 8.0, 2.4, 'O');
    // 青色海面 + 白色浪花
    p.rect(1.6, 23.8, 24.8, 4.4, 'C');
    p.ellipse(1.8, 24.0, 1.6, 1.2, 'C');
    p.ellipse(26.2, 24.0, 1.6, 1.2, 'C');
    p.rect(4.4, 25.2, 2.2, 1.4, 'W');
    p.rect(20.8, 26.0, 2.4, 1.4, 'W');
    const openings = openings3(28, [5, 14, 22]);
    list.push({ id: 'lighthouse', name: '灯塔', tier: 'M', intro: '红白塔身，青色灯室射出黄色光束，海面飘着白色浪花', openings, grid: p.finish(openings) });
  }

  // 6. 叮当电车 tram 30×32 6 色：墨、黄、青、白、红、绿
  {
    const p = new Pic(30, 32);
    // 受电弓（墨色）
    p.rect(13.4, 1.0, 3.2, 1.4, 'K');
    p.poly([[15, 2.2], [11.2, 6.0], [12.6, 6.0], [15, 3.6], [17.4, 6.0], [18.8, 6.0]], 'K');
    // 青色车顶
    p.rect(5.4, 5.8, 19.2, 3.4, 'C');
    p.ellipse(6.4, 7.4, 1.8, 1.6, 'C');
    p.ellipse(23.6, 7.4, 1.8, 1.6, 'C');
    // 红色路线牌
    p.rect(11.4, 6.6, 7.2, 2.0, 'R');
    // 黄色车身
    p.rect(2.4, 9.0, 25.2, 12.4, 'Y');
    p.ellipse(4.0, 10.2, 2.0, 2.0, 'Y');
    p.ellipse(26.0, 10.2, 2.0, 2.0, 'Y');
    // 绿色腰线
    p.rect(2.4, 17.6, 25.2, 2.2, 'G');
    // 青色车窗 + 白色高光
    p.rect(5.8, 10.6, 6.6, 5.4, 'C');
    p.rect(17.6, 10.6, 6.6, 5.4, 'C');
    p.rect(6.8, 11.6, 1.6, 1.6, 'W');
    p.rect(18.6, 11.6, 1.6, 1.6, 'W');
    // 红色车铃（两窗之间）
    p.ellipse(15, 12.8, 2.2, 2.2, 'R');
    p.rect(14.2, 10.4, 1.6, 1.8, 'R');
    // 白色保险杠（居中，入口敞口从它向下灌白）
    p.rect(11.4, 20.8, 7.2, 2.6, 'W');
    // 墨色车轮（放在敞口之外，不被灌色冲掉）
    p.ellipse(9.0, 24.6, 2.8, 2.8, 'K');
    p.ellipse(21.0, 24.6, 2.8, 2.8, 'K');
    const openings = openings3(30, [4, 15, 26]);
    list.push({ id: 'tram', name: '叮当电车', tier: 'M', intro: '青色车顶的黄色电车，绿腰线、红路线牌，两扇青色大窗', openings, grid: p.finish(openings) });
  }

  // 7. 企鹅 penguin 30×32 6 色：墨、青、白、橙、黄、粉
  {
    const p = new Pic(30, 32);
    // 青色背羽
    p.ellipse(15, 17.4, 9.4, 11.0, 'C');
    // 白肚皮
    p.ellipse(15, 19.8, 6.0, 7.8, 'W');
    // 白色脸颊
    p.ellipse(15, 12.2, 5.4, 4.2, 'W');
    // 墨色眼睛 + 白色高光
    p.rect(11.6, 10.4, 2.2, 2.6, 'K');
    p.rect(16.2, 10.4, 2.2, 2.6, 'K');
    p.rect(12.0, 10.8, 0.9, 0.9, 'W');
    p.rect(16.6, 10.8, 0.9, 0.9, 'W');
    // 黄色喙
    p.ellipse(15, 13.8, 2.4, 1.6, 'Y');
    // 青色翅膀
    p.ellipse(5.2, 18.6, 1.8, 5.0, 'C');
    p.ellipse(24.8, 18.6, 1.8, 5.0, 'C');
    // 粉色围巾 + 黄色条纹 + 垂下的围巾尾
    p.rect(7.2, 16.2, 15.6, 2.8, 'P');
    p.rect(18.6, 18.8, 2.8, 5.0, 'P');
    p.rect(10.4, 16.2, 1.8, 2.8, 'Y');
    p.rect(15.4, 16.2, 1.8, 2.8, 'Y');
    p.rect(18.6, 21.0, 2.8, 1.6, 'Y');
    // 橙色脚丫
    p.ellipse(10.2, 28.2, 3.6, 1.8, 'O');
    p.ellipse(19.8, 28.2, 3.6, 1.8, 'O');
    const openings = openings3(30, [9, 15, 21]);
    list.push({ id: 'penguin', name: '企鹅', tier: 'M', intro: '青背白肚的企鹅，围着粉黄条纹围巾，橙色小脚丫', openings, grid: p.finish(openings) });
  }

  // 8. 草莓蛋糕 cake 30×32 6 色：墨、白、粉、红、黄、绿
  {
    const p = new Pic(30, 32);
    // 粉色下层蛋糕
    p.rect(4.6, 21.4, 20.8, 5.6, 'P');
    p.ellipse(4.8, 24.2, 1.8, 2.8, 'P');
    p.ellipse(25.2, 24.2, 1.8, 2.8, 'P');
    // 黄色海绵夹层
    p.rect(4.6, 18.0, 20.8, 3.4, 'Y');
    // 白色奶油层 + 滴落奶油
    p.rect(4.4, 14.4, 21.2, 3.6, 'W');
    p.ellipse(8.0, 18.4, 1.5, 1.9, 'W');
    p.ellipse(12.8, 18.8, 1.5, 2.2, 'W');
    p.ellipse(17.6, 18.4, 1.5, 1.9, 'W');
    p.ellipse(22.4, 18.8, 1.5, 2.2, 'W');
    // 顶部奶油波浪边
    for (const cx of [6.2, 10.2, 14.4, 18.6, 22.8, 25.8]) p.ellipse(cx, 13.2, 2.0, 1.8, 'W');
    // 中间大红草莓
    p.ellipse(14.8, 6.6, 3.6, 4.0, 'R');
    p.rect(13.8, 2.0, 2.0, 2.2, 'R');
    // 两侧小草莓
    p.ellipse(7.2, 9.0, 2.4, 2.8, 'R');
    p.ellipse(22.6, 9.2, 2.4, 2.8, 'R');
    // 绿色薄荷叶
    p.ellipse(14.8, 2.2, 3.0, 1.4, 'G');
    p.ellipse(7.2, 5.8, 2.2, 1.2, 'G');
    p.ellipse(22.6, 6.0, 2.2, 1.2, 'G');
    // 草莓白点
    p.rect(13.8, 6.2, 0.9, 0.9, 'W');
    p.rect(16.0, 7.8, 0.9, 0.9, 'W');
    p.rect(6.6, 8.8, 0.9, 0.9, 'W');
    p.rect(22.0, 9.2, 0.9, 0.9, 'W');
    const openings = openings3(30, [8, 15, 22]);
    list.push({ id: 'cake', name: '草莓蛋糕', tier: 'M', intro: '粉黄白三层奶油蛋糕，顶着红草莓与绿薄荷叶', openings, grid: p.finish(openings) });
  }

  // 9. 小狐狸 fox 32×34 7 色：墨、橙、白、红、绿、黄、粉
  {
    const p = new Pic(32, 34);
    // 大尾巴 + 白色尾尖
    p.ellipse(25.6, 23.2, 5.0, 7.6, 'O');
    p.ellipse(28.0, 28.6, 2.8, 3.0, 'W');
    // 身体 + 白色胸毛
    p.ellipse(14.6, 23.6, 8.0, 8.4, 'O');
    p.ellipse(14.6, 24.8, 4.0, 5.0, 'W');
    // 白色小脚
    p.ellipse(9.8, 30.2, 2.6, 1.8, 'W');
    p.ellipse(19.4, 30.2, 2.6, 1.8, 'W');
    // 橙色耳朵 + 红色内耳
    p.poly([[5.2, 12.0], [6.6, 1.8], [13.4, 8.0]], 'O');
    p.poly([[23.6, 12.0], [22.2, 1.8], [15.4, 8.0]], 'O');
    p.poly([[7.4, 10.0], [8.0, 4.8], [11.6, 8.4]], 'R');
    p.poly([[21.4, 10.0], [20.8, 4.8], [17.2, 8.4]], 'R');
    // 橙色头部
    p.ellipse(14.4, 13.2, 8.2, 6.4, 'O');
    // 墨色眼睛 + 白色高光
    p.ellipse(11.0, 13.2, 1.4, 1.6, 'K');
    p.ellipse(17.8, 13.2, 1.4, 1.6, 'K');
    p.rect(10.2, 12.2, 0.9, 0.9, 'W');
    p.rect(17.0, 12.2, 0.9, 0.9, 'W');
    // 白色口鼻 + 墨色鼻子
    p.ellipse(14.4, 16.8, 3.8, 2.4, 'W');
    p.rect(13.6, 15.6, 1.8, 1.6, 'K');
    // 粉色腮红
    p.rect(6.8, 16.4, 2.4, 1.8, 'P');
    p.rect(19.8, 16.4, 2.4, 1.8, 'P');
    // 绿色围巾 + 垂下的围巾尾 + 黄色星星扣
    p.rect(6.2, 19.6, 16.6, 2.8, 'G');
    p.rect(18.0, 22.0, 3.0, 4.8, 'G');
    p.star(14.4, 21.0, 'Y');
    const openings = openings3(32, [9, 15, 22]);
    list.push({ id: 'fox', name: '小狐狸', tier: 'H', intro: '盘坐大尾巴，红内耳、绿围巾配黄星扣，粉腮红', openings, grid: p.finish(openings) });
  }

  // 10. 潜水艇 submarine 34×36 7 色：墨、黄、青、白、红、绿、橙
  {
    const p = new Pic(34, 36);
    // 红色螺旋桨
    p.ellipse(2.8, 17.8, 2.2, 1.4, 'R');
    p.ellipse(2.8, 23.4, 2.2, 1.4, 'R');
    p.rect(3.2, 19.2, 2.2, 2.8, 'R');
    // 黄色艇身
    p.rect(6.0, 15.0, 20.8, 11.2, 'Y');
    p.ellipse(7.4, 20.6, 3.4, 5.6, 'Y');
    p.ellipse(25.4, 20.6, 3.4, 5.6, 'Y');
    // 指挥塔
    p.rect(17.0, 9.6, 6.8, 5.6, 'Y');
    // 墨色潜望镜 + 红色旗
    p.rect(19.6, 5.2, 2.2, 4.6, 'K');
    p.rect(21.6, 5.0, 3.2, 1.8, 'R');
    p.rect(22.0, 5.2, 1.0, 1.0, 'W');
    // 三扇白色舷窗 + 青色玻璃 + 高光
    for (const cx of [11.2, 16.6, 22.0]) {
      p.ellipse(cx, 20.2, 3.0, 3.0, 'W');
      p.ellipse(cx, 20.2, 2.0, 2.0, 'C');
      p.rect(cx - 1.4, 18.8, 1.0, 1.0, 'W');
    }
    // 红色船底条
    p.rect(8.0, 24.8, 17.0, 1.8, 'R');
    // 海面 + 绿色海草
    p.rect(2.4, 29.6, 29.2, 4.2, 'C');
    p.ellipse(2.8, 29.8, 1.6, 1.2, 'C');
    p.ellipse(31.2, 29.8, 1.6, 1.2, 'C');
    p.rect(4.6, 24.8, 2.0, 5.4, 'G');
    p.rect(7.4, 26.4, 2.0, 3.8, 'G');
    p.rect(28.6, 25.0, 2.0, 5.2, 'G');
    // 橙色小鱼
    p.ellipse(29.6, 9.2, 2.4, 1.6, 'O');
    p.poly([[31.6, 9.2], [33.2, 7.8], [33.2, 10.6]], 'O');
    p.rect(28.6, 8.6, 0.9, 0.9, 'K');
    // 白色气泡
    p.ellipse(25.4, 4.6, 1.4, 1.4, 'W');
    p.ellipse(27.8, 2.6, 1.0, 1.0, 'C');
    const openings = openings3(34, [8, 17, 26]);
    list.push({ id: 'submarine', name: '潜水艇', tier: 'H', intro: '黄色艇身三扇青舷窗，红桨红底条，海草间游着橙色小鱼', openings, grid: p.finish(openings) });
  }

  // 11. 蓝鲸 whale 34×36 7 色：墨、青、白、粉、黄、绿、橙
  {
    const p = new Pic(34, 36);
    // 黄色喷水
    p.rect(10.4, 4.4, 2.2, 6.0, 'Y');
    p.ellipse(8.2, 4.2, 2.4, 1.6, 'Y');
    p.ellipse(14.8, 3.8, 2.4, 1.6, 'Y');
    p.ellipse(11.5, 2.4, 2.2, 1.4, 'Y');
    // 青色尾巴
    p.poly([[25.4, 18.6], [31.6, 12.6], [31.2, 21.0]], 'C');
    p.poly([[26.2, 19.6], [32.0, 21.2], [29.8, 26.0]], 'C');
    // 青色身体
    p.ellipse(15.4, 20.2, 12.0, 8.2, 'C');
    // 白色肚皮
    p.ellipse(15.8, 25.0, 9.4, 4.2, 'W');
    // 粉色腮红
    p.ellipse(12.6, 20.6, 2.8, 2.0, 'P');
    // 墨色眼睛 + 白色高光
    p.ellipse(8.4, 18.0, 1.6, 1.8, 'K');
    p.rect(7.6, 17.0, 0.9, 0.9, 'W');
    // 青色胸鳍
    p.ellipse(15.4, 26.2, 3.6, 2.0, 'C');
    // 橙色海星
    p.star(28.4, 29.2, 'O');
    // 绿色海草
    p.rect(3.2, 27.2, 2.0, 5.0, 'G');
    p.rect(6.0, 28.6, 2.0, 3.6, 'G');
    p.rect(31.2, 27.6, 2.0, 4.6, 'G');
    // 青色小水花
    p.ellipse(23.6, 30.2, 2.4, 1.4, 'C');
    const openings = openings3(34, [10, 17, 24]);
    list.push({ id: 'whale', name: '蓝鲸', tier: 'H', intro: '青背白肚的鲸鱼，粉腮红、黄喷水，海草旁趴着橙海星', openings, grid: p.finish(openings) });
  }

  // 12. 花灯 lantern 34×36 8 色：墨、红、黄、绿、粉、青、白、橙
  {
    const p = new Pic(34, 36);
    // 黄色提梁 + 顶盖
    p.rect(15.8, 0.8, 2.4, 3.8, 'Y');
    p.rect(10.6, 4.2, 12.8, 2.8, 'Y');
    // 红色灯身
    p.ellipse(17, 18.6, 10.8, 11.2, 'R');
    // 黄色灯骨（两道竖环）
    p.ring(17, 18.6, 3.6, 10.8, 'Y', 1.2);
    p.ring(17, 18.6, 7.6, 11.0, 'Y', 1.2);
    // 橙色灯芯亮斑
    p.ellipse(17, 13.2, 1.8, 1.8, 'O');
    p.ellipse(17, 23.8, 1.8, 1.8, 'O');
    // 白色高光
    p.ellipse(11.6, 12.2, 1.8, 2.4, 'W');
    // 两侧粉色花结 + 绿叶 + 青色垂珠（贴着灯身，不悬空）
    p.ellipse(4.6, 16.6, 2.8, 2.8, 'P');
    p.ellipse(29.4, 16.6, 2.8, 2.8, 'P');
    p.ellipse(5.2, 21.0, 2.2, 1.6, 'G');
    p.ellipse(28.8, 21.0, 2.2, 1.6, 'G');
    p.ellipse(5.2, 24.2, 1.6, 1.6, 'C');
    p.ellipse(28.8, 24.2, 1.6, 1.6, 'C');
    // 黄色底盖 + 粉色花结 + 红色流苏
    p.rect(10.6, 29.2, 12.8, 2.4, 'Y');
    p.ellipse(17, 32.6, 3.0, 1.6, 'P');
    p.rect(15.8, 33.0, 2.4, 1.6, 'R');
    const openings = openings3(34, [9, 17, 25]);
    list.push({ id: 'lantern', name: '花灯', tier: 'H', intro: '圆形宫灯八色齐备：红灯身、黄灯骨、粉花结、绿叶片、青垂珠', openings, grid: p.finish(openings) });
  }

  return list;
}

/** 极简 PNG 编码（RGB，无压缩过滤），用于本地预览与颜色计数核对 */
function encodePng(width, height, rgb) {
  const stride = width * 3 + 1;
  const raw = Buffer.alloc(stride * height);
  for (let y = 0; y < height; y += 1) {
    raw[y * stride] = 0;
    rgb.copy(raw, y * stride + 1, y * width * 3, (y + 1) * width * 3);
  }
  const crcTable = [];
  for (let n = 0; n < 256; n += 1) {
    let c = n;
    for (let k = 0; k < 8; k += 1) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    crcTable[n] = c >>> 0;
  }
  const crc32 = (buf) => {
    let c = 0xffffffff;
    for (const b of buf) c = crcTable[(c ^ b) & 0xff] ^ (c >>> 8);
    return (c ^ 0xffffffff) >>> 0;
  };
  const chunk = (type, data) => {
    const len = Buffer.alloc(4);
    len.writeUInt32BE(data.length, 0);
    const body = Buffer.concat([Buffer.from(type, 'ascii'), data]);
    const crc = Buffer.alloc(4);
    crc.writeUInt32BE(crc32(body), 0);
    return Buffer.concat([len, body, crc]);
  };
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8;
  ihdr[9] = 2;
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', ihdr),
    chunk('IDAT', deflateSync(raw)),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}

function hexToRgb(hex) {
  return [parseInt(hex.slice(1, 3), 16), parseInt(hex.slice(3, 5), 16), parseInt(hex.slice(5, 7), 16)];
}

const pics = buildPictures();
for (const pic of pics) {
  pic.w = pic.grid[0].length;
  pic.h = pic.grid.length;
}
mkdirSync(outDir, { recursive: true });

if (process.argv.includes('--preview')) {
  const scale = 6;
  const gap = 12;
  const cols = 4;
  const maxW = Math.max(...pics.map((p) => p.w));
  const maxH = Math.max(...pics.map((p) => p.h));
  const cellW = maxW * scale + gap;
  const cellH = maxH * scale + gap;
  const sheetW = cols * cellW + gap;
  const sheetH = Math.ceil(pics.length / cols) * cellH + gap;
  const rgb = Buffer.alloc(sheetW * sheetH * 3);
  for (let i = 0; i < rgb.length; i += 3) {
    rgb[i] = 70;
    rgb[i + 1] = 68;
    rgb[i + 2] = 92;
  }
  pics.forEach((pic, idx) => {
    const ox = gap + (idx % cols) * cellW + Math.floor((maxW - pic.w) / 2) * scale;
    const oy = gap + Math.floor(idx / cols) * cellH + Math.floor((maxH - pic.h) / 2) * scale;
    for (let y = 0; y < pic.h; y += 1)
      for (let x = 0; x < pic.w; x += 1) {
        const [r, g, b] = hexToRgb(HEX[pic.grid[y][x]] ?? '#FF00FF');
        for (let sy = 0; sy < scale; sy += 1)
          for (let sx = 0; sx < scale; sx += 1) {
            const px = ox + x * scale + sx;
            const py = oy + y * scale + sy;
            const o = (py * sheetW + px) * 3;
            rgb[o] = r;
            rgb[o + 1] = g;
            rgb[o + 2] = b;
          }
      }
  });
  const previewDir = join(gameDir, 'analysis', 'preview');
  mkdirSync(previewDir, { recursive: true });
  writeFileSync(join(previewDir, 'pictures.png'), encodePng(sheetW, sheetH, rgb));
  console.log('preview →', join(previewDir, 'pictures.png'));
}

for (const pic of pics) {
  const counts = {};
  const rows = pic.grid;
  for (const row of rows) for (const ch of row) counts[ch] = (counts[ch] ?? 0) + 1;
  const palette = {};
  for (const ch of Object.keys(counts)) if (ch !== '.' && ch !== '#') palette[ch] = PALETTE[ch];
  const def = { version: 1, id: pic.id, name: pic.name, tier: pic.tier, intro: pic.intro, w: rows[0].length, h: rows.length, palette, cells: rows };
  writeFileSync(join(outDir, `${pic.id}.json`), JSON.stringify(def, null, 2) + '\n', 'utf8');
  const nonEmpty = Object.entries(counts).filter(([k]) => k !== '.').reduce((a, [, v]) => a + v, 0);
  const summary = Object.entries(counts)
    .filter(([k]) => k !== '.')
    .map(([k, v]) => `${k}:${v}`)
    .join(' ');
  console.log(`${pic.id.padEnd(11)} ${pic.w}×${pic.h} ${pic.tier}  colors ${Object.keys(palette).length}  fill ${((nonEmpty / (pic.w * pic.h)) * 100).toFixed(0)}%  ${summary}`);
}
