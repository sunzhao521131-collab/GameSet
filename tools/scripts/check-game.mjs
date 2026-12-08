#!/usr/bin/env node
// 单款游戏的静态门禁检查：G0 准备 → G1 分析 → G2 策划 → G3 切片 → G4 内容 → G5 发布。
// 只查机械项；手感、原创性、真机音频这类判断仍然要人做。
//
// 用法：
//   node tools/scripts/check-game.mjs <id> [--gate G4] [--local] [--json]
//   npm run check:game -- neon-rush

import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import {
  GATES,
  REPO_ROOT,
  formatBytes,
  gateIndex,
  imageSize,
  isDir,
  isFile,
  isMain,
  readJson,
  readText,
  rel,
  today,
  walkFiles,
} from './lib/util.mjs';

const MOBILE_WORDS = /手机|触屏|触摸|按住|拖动|点按|滑动|屏幕/;
const DATE_WORDS = /20\d{2}\s*[-/年.]\s*\d{1,2}/;

/**
 * 检查一款游戏。
 * @param {string} id 游戏 id（等于目录名）
 * @param {{ gate?: string, local?: boolean, root?: string }} options
 */
export function checkGame(id, options = {}) {
  const { gate = 'G4', local = false, root = REPO_ROOT } = options;
  const limit = gateIndex(gate);
  const gameDir = join(root, 'games', id);
  const results = [];

  const add = (level, atGate, message, detail) => {
    if (gateIndex(atGate) > limit) return;
    results.push({ level, gate: atGate, message, ...(detail ? { detail } : {}) });
  };
  const pass = (atGate, message) => add('pass', atGate, message);
  const warn = (atGate, message, detail) => add('warn', atGate, message, detail);
  const fail = (atGate, message, detail) => add('fail', atGate, message, detail);

  if (!isDir(gameDir)) {
    fail('G0', `找不到 games/${id}`);
    return finish(id, gate, results);
  }

  // ---------- G0：目录、game.json、入口、缩略图 ----------
  const metaFile = join(gameDir, 'game.json');
  const metaResult = isFile(metaFile) ? readJson(metaFile) : { error: '文件不存在' };
  const meta = metaResult.value ?? null;
  if (!meta) {
    fail('G0', 'games/' + id + '/game.json 不存在或不是合法 JSON', metaResult.error);
  } else {
    pass('G0', 'game.json 可解析');
    for (const key of ['title', 'description']) {
      if (typeof meta[key] === 'string' && meta[key].trim()) pass('G0', `${key} 已填写`);
      else fail('G0', `game.json 缺少 ${key}`);
    }
    if (!/^[a-z0-9][a-z0-9-]*$/.test(id)) {
      warn('G0', `id "${id}" 建议只用小写字母、数字和连字符`, '它也是发布后的 URL');
    }
    if (meta.order !== undefined && typeof meta.order !== 'number') {
      fail('G0', 'game.json 的 order 必须是数字');
    }
  }

  const indexFile = join(gameDir, 'index.html');
  const mainFile = join(gameDir, 'main.ts');
  if (!isFile(indexFile)) fail('G0', '缺少 index.html');
  else {
    const html = readText(indexFile);
    if (html.includes('id="app"')) pass('G0', 'index.html 有 #app');
    else fail('G0', 'index.html 缺少 <div id="app">');
    if (html.includes('lang="zh-CN"')) pass('G0', 'index.html 的 lang 是 zh-CN');
    else fail('G0', 'index.html 缺少 lang="zh-CN"');
    if (/src="\.\/main\.ts"/.test(html)) pass('G0', 'index.html 引用 ./main.ts');
    else fail('G0', 'index.html 没有引用 ./main.ts');
    if (!html.includes('name="viewport"')) fail('G0', 'index.html 缺少 viewport meta');
  }
  if (!isFile(mainFile)) fail('G0', '缺少 main.ts');
  else if (meta?.shell === 'custom') pass('G0', 'main.ts 使用自定义外壳（game.json shell: custom）');
  else if (readText(mainFile).includes('mountGame')) pass('G0', 'main.ts 调用了 mountGame');
  else fail('G0', 'main.ts 没有调用 mountGame');

  // 缩略图：声明了就必须存在，尺寸只警告不阻塞
  if (meta?.thumbnail) {
    const thumb = join(gameDir, meta.thumbnail);
    if (!isFile(thumb)) {
      fail('G0', `game.json 声明了 thumbnail "${meta.thumbnail}"，但文件不存在`);
    } else {
      pass('G0', `缩略图存在：${meta.thumbnail}`);
      try {
        const size = imageSize(readFileSync(thumb));
        if (!size) warn('G0', '读不出缩略图尺寸，确认它是 PNG/JPEG/WebP');
        else {
          const ratio = size.width / size.height;
          if (Math.abs(ratio - 16 / 9) > 0.08) {
            warn('G0', `缩略图比例 ${ratio.toFixed(2)}:1，首页建议 16:9`);
          }
          if (size.width < 640 || size.width > 1600) {
            warn('G0', `缩略图宽 ${size.width}px，建议 640–1600（约 960）`);
          }
          pass('G0', `缩略图 ${size.width}×${size.height} ${size.format}`);
        }
      } catch {
        warn('G0', '缩略图文件读不出来');
      }
    }
  }

  // order 冲突：只警告，发布负责人统一分配区间
  if (meta && typeof meta.order === 'number') {
    const gamesDir = join(root, 'games');
    const clashes = [];
    for (const entry of walkDirs(gamesDir)) {
      if (entry === id) continue;
      const other = readJson(join(gamesDir, entry, 'game.json'));
      if (other.value && other.value.order === meta.order) clashes.push(entry);
    }
    if (clashes.length) warn('G0', `order ${meta.order} 和 ${clashes.join('、')} 重复`, '排序可能不稳定');
    else pass('G0', `order ${meta.order} 没有冲突`);
  }

  // controls 是发布门槛：G4 前缺失只提醒，G4 起算失败
  const controls = typeof meta?.controls === 'string' ? meta.controls.trim() : '';
  if (!controls) {
    if (limit >= gateIndex('G4')) fail('G4', 'game.json 缺少 controls（开始面板没有操作说明）');
    else warn('G0', 'game.json 还没有 controls，G4 前必须补上手机操作');
  } else if (!MOBILE_WORDS.test(controls)) {
    fail('G4', 'controls 没有写手机操作', '至少写清触屏怎么操作');
  } else {
    pass('G4', 'controls 包含手机操作');
  }

  // ---------- G1：分析与复核包 ----------
  const reviewFile = join(gameDir, 'REVIEW.md');
  if (!isFile(reviewFile)) {
    fail('G1', '缺少 REVIEW.md（原版来源、日期、截图索引）');
  } else {
    const review = readText(reviewFile);
    if (/<id>|<游戏中文名>/.test(review)) fail('G1', 'REVIEW.md 还有模板占位符没替换');
    if (/https?:\/\//.test(review)) pass('G1', 'REVIEW.md 有原版链接');
    else if (hasMiniGameEntry(review)) pass('G1', 'REVIEW.md 记录了微信小游戏名称 / 入口');
    else fail('G1', 'REVIEW.md 没有原版链接，也没有微信小游戏名称 / 入口');
    if (DATE_WORDS.test(review)) pass('G1', 'REVIEW.md 有访问日期');
    else fail('G1', 'REVIEW.md 没有访问日期');
    if (review.includes('analysis/') && review.includes('截图')) pass('G1', 'REVIEW.md 有截图索引');
    else fail('G1', 'REVIEW.md 没有截图索引（指向 analysis/ 下的原图）');
  }

  const analysisFile = join(gameDir, 'analysis', 'ANALYSIS.md');
  const analysisDir = join(gameDir, 'analysis');
  if (local) {
    if (!isFile(analysisFile)) fail('G1', '本地缺少 analysis/ANALYSIS.md');
    else checkAnalysis(analysisFile);
  } else if (isDir(analysisDir)) {
    if (!isFile(analysisFile)) warn('G1', 'analysis/ 存在，但里面没有 ANALYSIS.md');
    else checkAnalysis(analysisFile);
  }

  function checkAnalysis(file) {
    const text = readText(file);
    const hasSource = /https?:\/\//.test(text) || hasMiniGameEntry(text);
    if (hasSource && DATE_WORDS.test(text)) pass('G1', '本地 ANALYSIS.md 有来源和日期');
    else warn('G1', 'analysis/ANALYSIS.md 缺原版来源或访问日期');
  }

  // ---------- G2：DESIGN.md ----------
  const designFile = join(gameDir, 'DESIGN.md');
  if (!isFile(designFile)) {
    fail('G2', '缺少 DESIGN.md（规则、数值、手机操作、验收标准）');
  } else {
    const design = readText(designFile);
    if (/<id>|<游戏中文名>/.test(design)) fail('G2', 'DESIGN.md 还有模板占位符没替换');
    const required = [
      [/原版|https?:\/\//, '原版链接/背景'],
      [/核心循环|规则/, '核心循环/规则'],
      [/手机|触屏/, '手机操作'],
      [/验收/, '验收标准'],
      [/资产/, '资产清单'],
      [/非目标/, '非目标'],
      [/数值|速度|伤害|冷却/, '数值表'],
    ];
    let missing = 0;
    for (const [pattern, label] of required) {
      if (pattern.test(design)) pass('G2', `DESIGN.md 有${label}`);
      else {
        fail('G2', `DESIGN.md 缺少${label}`);
        missing += 1;
      }
    }
    if (!missing && /390\s*×\s*844/.test(design)) pass('G2', 'DESIGN.md 写了手机竖屏验收');
    else if (!missing) warn('G2', 'DESIGN.md 没写 390×844 竖屏验收');
  }

  // ---------- G3：垂直切片 ----------
  const sourceFiles = walkFiles(gameDir, {
    skip: ['node_modules', '.git', 'dist', 'analysis', 'models'],
    filter: (file) => file.endsWith('.ts'),
  });
  const source = sourceFiles.map((file) => readText(file)).join('\n');
  if (/update\s*\(/.test(source)) pass('G3', '游戏实现了 update()');
  else fail('G3', '没有找到 update()，可能还不是可玩的游戏模块');
  if (meta?.shell === 'custom') {
    if (/startGame\s*\(|new Game\s*\(/.test(source)) pass('G3', '自定义外壳通过 startGame()/new Game() 重置状态');
    else warn('G3', '自定义外壳没有明显的重置入口，确认重开会重置状态');
  } else if (/onStart\s*\(/.test(source)) pass('G3', '游戏实现了 onStart()');
  else warn('G3', '没有找到 onStart()，重开时可能不会重置状态');

  // ---------- G4：手机、音频、模型、路径 ----------
  const html = isFile(indexFile) ? readText(indexFile) : '';
  if (html.includes('viewport-fit=cover')) pass('G4', 'index.html 使用 viewport-fit=cover');
  else fail('G4', 'index.html 缺少 viewport-fit=cover');

  if (/input\.pointer|pointerdown|pointermove|touchstart|touchmove/.test(source)) {
    pass('G4', '游戏代码有触屏/指针输入');
  } else {
    fail('G4', '没有找到触屏/指针输入，手机可能玩不了');
  }

  const cssFiles = [
    ...walkFiles(gameDir, { skip: ['node_modules', '.git', 'dist', 'analysis'], filter: (file) => file.endsWith('.css') }),
    ...walkFiles(join(root, 'shared'), { skip: ['node_modules', '.git'], filter: (file) => file.endsWith('.css') }),
  ];
  const css = cssFiles.map((file) => readText(file)).join('\n');
  if (css.includes('safe-area-inset')) pass('G4', '有 safe-area 安全区处理');
  else warn('G4', '游戏和 shared 外壳都没有 safe-area-inset 处理（刘海屏可能遮挡）');

  const audioRefs = [...source.matchAll(/new URL\(\s*['"]\.\/(audio\/[^'"]+)['"]\s*,\s*import\.meta\.url\s*\)/g)];
  for (const match of audioRefs) {
    const file = join(gameDir, match[1]);
    if (isFile(file)) pass('G4', `音频存在：${match[1]}`);
    else fail('G4', `引用了不存在的音频：${match[1]}`);
  }
  const loops = /\.loop\s*=\s*true|loop\s*=\s*true/.test(source);
  const hasOgg = /\.ogg['"]/.test(source);
  const hasMp3 = /\.mp3['"]/.test(source);
  const hasFallback = /canPlayType/.test(source);
  if (loops && hasOgg && !hasFallback) {
    fail('G4', '循环音用了 Ogg，但没有 canPlayType 兜底', 'Safari/WebKit 可能没有声音');
  } else if (loops && hasMp3 && !hasFallback) {
    fail('G4', '循环音用了 mp3，接缝会停顿');
  } else if (hasOgg && !hasFallback) {
    warn('G4', '引用了 Ogg 音效但没有 canPlayType 兜底');
  } else if (loops) {
    pass('G4', '循环音格式和兜底检查通过');
  }

  const modelOut = join(gameDir, 'models', 'out');
  const modelSrc = join(gameDir, 'models', 'src');
  const glbs = walkFiles(modelOut, { skip: [], filter: (file) => file.endsWith('.glb') });
  if (isDir(modelSrc) && glbs.length === 0) warn('G4', 'models/src 存在，但 models/out 没有 GLB');
  for (const glb of glbs) {
    const buffer = readFileSync(glb);
    const magic = buffer.toString('ascii', 0, 4);
    if (magic !== 'glTF') fail('G4', `${rel(root, glb)} 不是合法 GLB`);
    else pass('G4', `GLB 合法：${rel(root, glb)}（${formatBytes(buffer.length)}）`);
    if (buffer.length > 1.5 * 1024 * 1024) warn('G4', `${rel(root, glb)} 超过 1.5 MB，手机加载会慢`);
  }

  if (/new URL\(\s*['"]\//.test(source)) fail('G4', '代码里有以 / 开头的资源路径', '部署到子路径会 404');
  else pass('G4', '资源路径没有以 / 开头');
  if (/new URL\(\s*['"]https?:/.test(source)) warn('G4', '代码里引用了外部 URL 资源', '发布环境可能被墙或跨域');

  // ---------- G5：构建与 smoke ----------
  const distIndex = join(root, 'dist', 'games', id, 'index.html');
  if (isFile(distIndex)) pass('G5', `构建产物存在：dist/games/${id}/index.html`);
  else fail('G5', `dist/games/${id}/index.html 不存在，先跑 npm run build`);

  const smokeFile = join(gameDir, 'analysis', 'smoke', 'report.json');
  if (!isFile(smokeFile)) {
    warn('G5', '没有 smoke 报告，先跑 npm run smoke -- ' + id);
  } else {
    const report = readJson(smokeFile);
    if (!report.value) warn('G5', 'smoke 报告不是合法 JSON');
    else if (report.value.id !== id) fail('G5', `smoke 报告属于 ${report.value.id ?? '未知游戏'}，不是 ${id}`);
    else if (report.value.ok) {
      pass('G5', 'smoke 报告通过（桌面 + 手机视口）');
      if (report.value.date && report.value.date !== today()) {
        warn('G5', `smoke 报告是 ${report.value.date} 的`, '代码改动后重跑 npm run smoke');
      }
    } else {
      const bad = (report.value.viewports ?? []).filter((item) => !item.ok).map((item) => item.name);
      fail('G5', `smoke 报告有失败视口：${bad.join('、') || '未知'}`);
    }
  }

  return finish(id, gate, results);
}

function walkDirs(dir) {
  if (!existsSync(dir)) return [];
  return readdirSync(dir, { withFileTypes: true })
    .filter((entry) => entry.isDirectory())
    .map((entry) => entry.name);
}

/**
 * 微信小游戏没有网页链接：要求某一行的标签带「小游戏 + 入口/名称/搜索」，并且冒号后有内容。
 * 模板里未填写的占位行冒号后为空，不算通过。
 */
function hasMiniGameEntry(text) {
  return text
    .split(/\r?\n/)
    .some(
      (line) =>
        /小游戏/.test(line) &&
        /(入口|名称|搜索)/.test(line) &&
        /[：:]\s*\S/.test(line),
    );
}

function finish(id, gate, results) {
  const limit = gateIndex(gate);
  const fails = results.filter((result) => result.level === 'fail');
  const warns = results.filter((result) => result.level === 'warn');
  let passedGate = null;
  for (let index = 0; index <= limit; index += 1) {
    const gateFails = fails.some((result) => gateIndex(result.gate) <= index);
    if (gateFails) break;
    passedGate = GATES[index];
  }
  return { id, gate, results, fails, warns, passedGate };
}

function printReport(report) {
  const { id, gate, results, fails, warns, passedGate } = report;
  console.log(`GameSet check · ${id} · 目标 ${gate}`);
  const names = { G0: '准备', G1: '分析', G2: '策划', G3: '切片', G4: '内容', G5: '发布' };
  for (const name of GATES.slice(0, gateIndex(gate) + 1)) {
    const items = results.filter((result) => result.gate === name);
    if (!items.length) continue;
    const level = items.some((item) => item.level === 'fail') ? '✗' : items.some((item) => item.level === 'warn') ? '!' : '✓';
    console.log(`\n${name} ${names[name]}  ${level}`);
    for (const item of items) {
      const mark = item.level === 'fail' ? '✗' : item.level === 'warn' ? '!' : '✓';
      console.log(`  ${mark} ${item.message}${item.detail ? `（${item.detail}）` : ''}`);
    }
  }
  console.log('');
  if (fails.length) {
    console.log(`结果：${fails.length} 项失败，${warns.length} 项警告。`);
  } else if (warns.length) {
    console.log(`结果：通过，${warns.length} 项警告。`);
  } else {
    console.log('结果：全部通过。');
  }
  if (passedGate) console.log(`连续通过门禁：${passedGate}`);
}

function main() {
  const args = process.argv.slice(2);
  if (args.includes('--help') || args.includes('-h') || !args.length) {
    console.log('用法：node tools/scripts/check-game.mjs <id> [--gate G0..G5] [--local] [--json]');
    console.log('  --gate   检查到哪一档，默认 G4（发布候选）');
    console.log('  --local  要求本地 analysis/ANALYSIS.md 也存在');
    console.log('  --json   输出机器可读结果');
    process.exit(args.length ? 0 : 2);
  }
  const id = args.find((arg) => !arg.startsWith('-'));
  const gateIndexArg = args.indexOf('--gate');
  const gate = gateIndexArg >= 0 ? args[gateIndexArg + 1] : 'G4';
  const local = args.includes('--local');
  const json = args.includes('--json');
  const report = checkGame(id, { gate, local });
  if (json) console.log(JSON.stringify(report, null, 2));
  else printReport(report);
  process.exit(report.fails.length ? 1 : 0);
}

if (isMain(import.meta.url)) main();
