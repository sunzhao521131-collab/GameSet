// 生成 12 幅原创图案 JSON（逐格人工设计的程序化图形 + 2 格墨色描边 + 底边敞口）。
// 运行：node games/pixel-depart/authoring/gen-pictures.mjs [--preview]
// 输出：data/pictures/<id>.json；--preview 额外输出 analysis/preview/pictures.png（本地评审，不入包）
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
    // 3) 清理：被墨色完全包围的孤立 1 格内部空格保持为空（镂空），边缘外的 '.' 清理为 '.'
    return this.g.map((row) => row.join(''));
  }
}

function buildPictures() {
  const list = [];

  // 1. 三角饭团 rice_ball 16×18 (E) 2 色：墨、白（第 1 关要求 2 色、6 辆，故去掉粉色馅点）
  {
    const p = new Pic(16, 18);
    p.poly([[7.5, 0.6], [1.4, 13.6], [14.1, 13.6]], 'W');
    p.ellipse(7.75, 12.2, 6.0, 3.4, 'W');
    p.rect(3.6, 11.4, 3.4, 3.6, 'K');
    p.rect(8.6, 11.4, 3.4, 3.6, 'K');
    list.push({ id: 'rice_ball', name: '三角饭团', tier: 'E', intro: '海苔抱着热米饭，香喷喷' , openings: [[3, 4], [7, 8], [11, 12]], grid: p.finish([[3, 4], [7, 8], [11, 12]]) });
    // 修正：先画内部再 finish；上面的 rect 是内部海苔，finish 时才加描边
  }

  // 2. 小芽苗 sprout 18×20 (E) 2 色：墨、绿
  {
    const p = new Pic(18, 20);
    p.ellipse(9, 15.2, 4.2, 2.6, 'G');
    p.rect(8, 7.5, 2.2, 8, 'G');
    p.ellipse(5.2, 7.2, 3.8, 2.3, 'G');
    p.ellipse(12.8, 6.2, 3.8, 2.3, 'G');
    list.push({ id: 'sprout', name: '小芽苗', tier: 'E', intro: '两片不对称的小叶，一截嫩茎', openings: [[5, 6], [8, 9], [11, 12]], grid: p.finish([[5, 6], [8, 9], [11, 12]]) });
  }

  // 3. 小火箭 rocket 20×22 (E) 5 色：墨、白、红、青、橙
  {
    const p = new Pic(20, 22);
    p.poly([[10, 0.8], [5.4, 6.2], [14.6, 6.2]], 'R');
    p.rect(5.4, 6, 9.2, 8.2, 'W');
    p.ellipse(10, 14.2, 4.6, 1.8, 'W');
    p.ellipse(10, 9.2, 2.3, 2.3, 'C');
    p.poly([[5.6, 11.4], [1.4, 17.6], [5.6, 16.2]], 'R');
    p.poly([[14.4, 11.4], [18.6, 17.6], [14.4, 16.2]], 'R');
    p.poly([[10, 21.4], [6.4, 15.4], [13.6, 15.4]], 'O');
    list.push({ id: 'rocket', name: '小火箭', tier: 'E', intro: '青色圆窗，橙色尾焰三簇', openings: [[3, 4], [9, 10], [15, 16]], grid: p.finish([[3, 4], [9, 10], [15, 16]]) });
  }

  // 4. 橘猫脸 cat_face 22×24 (E) 3 色：墨、橙、白
  {
    const p = new Pic(22, 24);
    p.poly([[3.2, 11.5], [4.8, 2.6], [10.2, 8.2]], 'O');
    p.poly([[18.8, 11.5], [17.2, 2.6], [11.8, 8.2]], 'O');
    p.ellipse(11, 13.4, 8.2, 7.0, 'O');
    p.ellipse(11, 16.2, 4.6, 3.2, 'W');
    p.ellipse(11, 13.4, 1.3, 1.0, 'K'); // 鼻子
    p.rect(6.4, 11.4, 2.4, 2.4, 'K');
    p.rect(13.2, 11.4, 2.4, 2.4, 'K');
    list.push({ id: 'cat_face', name: '橘猫脸', tier: 'E', intro: '圆脸尖耳，白色口鼻区', openings: [[6, 7], [10, 11], [14, 15]], grid: p.finish([[6, 7], [10, 11], [14, 15]]) });
  }

  // 5. 灯塔 lighthouse 22×24 (M) 4 色：墨、白、红、青
  {
    const p = new Pic(22, 24);
    p.rect(1.4, 19.2, 19.2, 3.0, 'C'); // 海面
    p.poly([[8.4, 6.4], [13.6, 6.4], [15.2, 19.4], [6.8, 19.4]], 'W'); // 塔身白
    for (let y = 8; y < 19; y += 1) {
      const band = Math.floor((y - 6.4) / 2.6) % 2;
      if (band === 1) {
        const x0 = 8.4 - ((y - 6.4) / 13) * 1.6 - 0.8;
        const x1 = 13.6 + ((y - 6.4) / 13) * 1.6 + 0.8;
        for (let x = Math.ceil(x0); x <= Math.floor(x1); x += 1) if (p.g[y][x] === 'W') p.g[y][x] = 'R';
      }
    }
    p.rect(8, 4.2, 6, 2.4, 'C'); // 灯室
    p.poly([[11, 0.8], [6.6, 4.6], [15.4, 4.6]], 'R');
    p.rect(6.6, 6.4, 8.8, 1.2, 'K');
    list.push({ id: 'lighthouse', name: '灯塔', tier: 'M', intro: '红白塔身，青色海浪托着灯室', openings: [[3, 4], [10, 11], [17, 18]], grid: p.finish([[3, 4], [10, 11], [17, 18]]) });
  }

  // 6. 叮当电车 tram 24×26 (M) 4 色：墨、黄、青、白
  {
    const p = new Pic(24, 26);
    // 受电弓
    p.poly([[12, 1.4], [9.4, 6.6], [10.6, 6.6], [12, 3.4], [13.4, 6.6], [14.6, 6.6]], 'K');
    p.rect(9.0, 0.9, 6.0, 1.1, 'K');
    p.rect(4.2, 7.2, 15.6, 3.2, 'C'); // 车顶
    p.rect(3.2, 9.8, 17.6, 9.4, 'Y'); // 车身
    p.ellipse(4.2, 10.6, 1.8, 1.8, 'Y');
    p.ellipse(19.8, 10.6, 1.8, 1.8, 'Y');
    p.rect(6.2, 12.0, 4.4, 4.2, 'C');
    p.rect(13.4, 12.0, 4.4, 4.2, 'C');
    p.rect(6.6, 12.4, 1.4, 1.4, 'W');
    p.rect(13.8, 12.4, 1.4, 1.4, 'W');
    p.rect(4.4, 18.8, 15.2, 2.2, 'W'); // 保险杠
    p.ellipse(7.2, 21.2, 2.2, 2.0, 'K');
    p.ellipse(16.8, 21.2, 2.2, 2.0, 'K');
    p.rect(10.2, 17.4, 3.6, 1.2, 'W');
    list.push({ id: 'tram', name: '叮当电车', tier: 'M', intro: '圆头单节电车，顶着受电弓', openings: [[6, 7], [11, 12], [16, 17]], grid: p.finish([[6, 7], [11, 12], [16, 17]]) });
  }

  // 7. 企鹅 penguin 24×26 (M) 4 色：墨、白、青、橙
  {
    const p = new Pic(24, 26);
    p.ellipse(12, 13.2, 7.6, 9.2, 'C'); // 青色背羽
    p.ellipse(12, 15.4, 4.8, 6.4, 'W'); // 白肚皮
    p.ellipse(12, 9.2, 4.4, 3.4, 'W');
    p.rect(9.2, 7.6, 2.0, 2.2, 'K');
    p.rect(12.8, 7.6, 2.0, 2.2, 'K');
    p.poly([[12, 10.2], [9.4, 11.4], [14.6, 11.4]], 'O');
    p.ellipse(6.4, 15.2, 1.6, 4.4, 'C'); // 左翅
    p.ellipse(17.6, 15.2, 1.6, 4.4, 'C');
    p.ellipse(8.2, 22.6, 3.0, 1.8, 'O');
    p.ellipse(15.8, 22.6, 3.0, 1.8, 'O');
    list.push({ id: 'penguin', name: '企鹅', tier: 'M', intro: '青背白肚，橙色小脚丫', openings: [[7, 8], [11, 12], [15, 16]], grid: p.finish([[7, 8], [11, 12], [15, 16]]) });
  }

  // 8. 草莓蛋糕 cake 24×26 (M) 4 色：墨、白、粉、红
  {
    const p = new Pic(24, 26);
    p.poly([[3.4, 14.2], [20.6, 14.2], [18.4, 10.2], [5.6, 10.2]], 'W'); // 奶油顶
    p.rect(4.6, 13.6, 14.8, 7.4, 'P');
    p.ellipse(4.6, 17.0, 1.6, 3.4, 'P');
    p.ellipse(19.4, 17.0, 1.6, 3.4, 'P');
    p.rect(4.6, 13.6, 14.8, 1.6, 'W');
    // 奶油裱花
    p.ellipse(7.0, 11.4, 2.0, 1.8, 'W');
    p.ellipse(12.0, 10.6, 2.2, 2.0, 'W');
    p.ellipse(17.2, 11.6, 1.9, 1.8, 'W');
    // 草莓
    p.ellipse(15.6, 7.0, 2.8, 3.0, 'R');
    p.rect(15.0, 3.0, 1.4, 1.6, 'R');
    p.ellipse(6.4, 8.2, 2.2, 2.4, 'R');
    p.px(15.2, 6.4, 'W');
    p.px(16.6, 7.6, 'W');
    p.px(6.0, 7.8, 'W');
    list.push({ id: 'cake', name: '草莓蛋糕', tier: 'M', intro: '粉色夹层奶油蛋糕，顶着红草莓', openings: [[6, 7], [11, 12], [16, 17]], grid: p.finish([[6, 7], [11, 12], [16, 17]]) });
  }

  // 9. 小狐狸 fox 24×26 (H) 5 色：墨、橙、白、红、绿
  {
    const p = new Pic(24, 26);
    p.poly([[4.2, 9.4], [5.2, 1.4], [10.6, 6.2]], 'O');
    p.poly([[19.8, 9.4], [18.8, 1.4], [13.4, 6.2]], 'O');
    p.poly([[5.6, 8.0], [6.2, 3.6], [9.2, 6.6]], 'R'); // 红色内耳
    p.poly([[18.4, 8.0], [17.8, 3.6], [14.8, 6.6]], 'R');
    p.ellipse(19.4, 18.4, 3.6, 5.2, 'O'); // 大尾巴
    p.ellipse(21.2, 22.0, 2.2, 2.4, 'W');
    p.ellipse(11.6, 18.4, 6.0, 6.2, 'O'); // 身体
    p.ellipse(11.6, 19.4, 3.0, 3.8, 'W');
    p.ellipse(11.4, 10.2, 6.2, 5.0, 'O'); // 头
    p.ellipse(8.4, 11.4, 1.2, 1.4, 'K');
    p.ellipse(14.4, 11.4, 1.2, 1.4, 'K');
    p.ellipse(11.4, 13.2, 2.8, 1.8, 'W'); // 口鼻
    p.rect(10.8, 12.4, 1.4, 1.2, 'K');
    p.rect(5.4, 14.2, 12.2, 1.8, 'G'); // 绿围巾
    p.rect(13.8, 15.6, 2.8, 3.8, 'G');
    list.push({ id: 'fox', name: '小狐狸', tier: 'H', intro: '盘坐大尾巴，围着绿围巾', openings: [[7, 8], [11, 12], [16, 17]], grid: p.finish([[7, 8], [11, 12], [16, 17]]) });
  }

  // 10. 潜水艇 submarine 26×28 (H) 5 色：墨、黄、青、白、红
  {
    const p = new Pic(26, 28);
    p.ellipse(1.4, 19.4, 3.2, 1.2, 'R'); // 螺旋桨
    p.ellipse(1.4, 21.6, 3.2, 1.2, 'R');
    p.rect(2.2, 16.8, 4.4, 4.6, 'Y');
    p.rect(5.6, 12.6, 16.4, 9.0, 'Y');
    p.ellipse(5.8, 17.1, 2.6, 4.5, 'Y');
    p.ellipse(21.8, 17.1, 2.6, 4.5, 'Y');
    p.rect(15.4, 8.4, 5.0, 4.6, 'Y'); // 指挥塔
    p.rect(17.2, 5.0, 1.6, 3.8, 'K'); // 潜望镜
    p.rect(17.2, 4.2, 3.6, 1.4, 'R');
    p.rect(17.2, 5.0, 1.0, 3.8, 'W');
    // 舷窗
    for (const cx of [8.4, 13.0, 17.6]) {
      p.ellipse(cx, 16.8, 2.6, 2.6, 'W');
      p.ellipse(cx, 16.8, 1.8, 1.8, 'C');
    }
    p.rect(6.4, 21.2, 14.2, 1.4, 'R');
    // 气泡
    p.ellipse(22.8, 9.2, 1.2, 1.2, 'W');
    p.ellipse(23.4, 6.2, 0.9, 0.9, 'C');
    // 海面
    p.rect(1.2, 24.4, 23.6, 3.2, 'C');
    list.push({ id: 'submarine', name: '潜水艇', tier: 'H', intro: '黄色艇身三扇青色舷窗，吐着气泡', openings: [[5, 6], [12, 13], [19, 20]], grid: p.finish([[5, 6], [12, 13], [19, 20]]) });
  }

  // 11. 蓝鲸 whale 26×28 (H) 5 色：墨、青、白、粉、黄（“蓝”只是名称，颜色用 cyan）
  {
    const p = new Pic(26, 28);
    // 喷水
    p.rect(8.6, 2.2, 1.8, 5.2, 'Y');
    p.ellipse(6.8, 2.2, 1.8, 1.2, 'Y');
    p.ellipse(12.2, 1.8, 1.8, 1.2, 'Y');
    p.ellipse(8.8, 0.8, 1.6, 1.0, 'Y');
    // 尾巴
    p.poly([[20.4, 14.6], [24.8, 10.4], [24.4, 16.6]], 'C');
    p.poly([[21.0, 15.2], [24.8, 16.4], [23.4, 19.6]], 'C');
    // 身体
    p.ellipse(12.2, 15.6, 9.8, 6.6, 'C');
    p.ellipse(12.6, 19.4, 7.6, 3.2, 'W'); // 白肚皮
    p.ellipse(15.8, 16.0, 2.2, 1.6, 'P'); // 粉腮红
    p.ellipse(7.6, 14.2, 1.3, 1.4, 'K'); // 眼睛
    p.ellipse(13.4, 20.8, 3.0, 1.6, 'C'); // 胸鳍
    p.ellipse(5.2, 17.0, 1.4, 1.0, 'C'); // 小鳍
    list.push({ id: 'whale', name: '蓝鲸', tier: 'H', intro: '青色背、白肚皮，粉腮红喷黄水花', openings: [[8, 9], [13, 14], [18, 19]], grid: p.finish([[8, 9], [13, 14], [18, 19]]) });
  }

  // 12. 花灯 lantern 26×28 (H) 5 色：墨、红、黄、绿、粉
  {
    const p = new Pic(26, 28);
    p.rect(12.2, 0.8, 1.8, 3.2, 'Y'); // 提梁
    p.rect(8.4, 3.6, 9.4, 2.2, 'Y'); // 顶盖
    p.ellipse(13, 14.0, 8.2, 8.8, 'R'); // 灯笼主体
    // 黄色灯骨
    for (const rx of [1.2, 4.4]) p.ring(13, 14.0, rx, 8.6, 'Y', 1.2);
    // 上下粉色装饰
    p.rect(8.2, 22.2, 9.8, 1.6, 'Y');
    p.ellipse(13, 24.4, 2.2, 1.2, 'P');
    p.rect(12.0, 24.8, 2.0, 2.6, 'R'); // 流苏
    // 两侧花结
    p.ellipse(2.4, 13.2, 1.8, 1.8, 'P');
    p.ellipse(23.6, 13.2, 1.8, 1.8, 'P');
    p.ellipse(3.4, 16.4, 1.4, 1.0, 'G');
    p.ellipse(22.6, 16.4, 1.4, 1.0, 'G');
    p.rect(9.2, 9.0, 1.8, 1.8, 'Y'); // 灯内亮斑
    list.push({ id: 'lantern', name: '花灯', tier: 'H', intro: '圆形宫灯，两侧粉花结与流苏', openings: [[8, 9], [12, 13], [16, 17]], grid: p.finish([[8, 9], [12, 13], [16, 17]]) });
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
  const gap = 10;
  const cols = 4;
  const cellW = 26 * scale + gap;
  const cellH = 28 * scale + gap;
  const sheetW = cols * cellW + gap;
  const sheetH = Math.ceil(pics.length / cols) * cellH + gap;
  const rgb = Buffer.alloc(sheetW * sheetH * 3);
  for (let i = 0; i < rgb.length; i += 3) {
    rgb[i] = 70;
    rgb[i + 1] = 68;
    rgb[i + 2] = 92;
  }
  pics.forEach((pic, idx) => {
    const ox = gap + (idx % cols) * cellW + Math.floor((26 - pic.w) / 2) * scale;
    const oy = gap + Math.floor(idx / cols) * cellH + Math.floor((28 - pic.h) / 2) * scale;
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
  const summary = Object.entries(counts)
    .map(([k, v]) => `${k}:${v}`)
    .join(' ');
  console.log(`${pic.id.padEnd(11)} ${pic.w}×${pic.h} ${pic.tier}  ${summary}`);
}
