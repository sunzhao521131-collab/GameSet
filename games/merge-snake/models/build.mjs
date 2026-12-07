#!/usr/bin/env node
// 把 src/*.forma 编译成 three.js 能直接加载的 .glb，每份模型再出一张四视图预览。
// 游戏运行时只读 out/ 里的 GLB，不依赖 Forma。
//
//   node games/merge-snake/models/build.mjs
//   node games/merge-snake/models/build.mjs --only palm
//
// Forma 用 npm 包 forma-3d：先找项目里的，再找全局安装的。

import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { execFileSync } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const srcDir = path.join(here, 'src');
const outDir = path.join(here, 'out');
const args = process.argv.slice(2);
const onlyIndex = args.indexOf('--only');
const only = onlyIndex >= 0 ? args[onlyIndex + 1] : undefined;

/** glTF 的 baseColorFactor 是线性值，直接填 sRGB 会偏亮 */
function hexToLinear(hex) {
  const channel = (value) => {
    const s = parseInt(value, 16) / 255;
    return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  };
  const [r, g, b] = [hex.slice(1, 3), hex.slice(3, 5), hex.slice(5, 7)].map(channel);
  return `(${r.toFixed(4)}, ${g.toFixed(4)}, ${b.toFixed(4)})`;
}

function resolveGlobal() {
  const npmCli = path.join(path.dirname(process.execPath), 'node_modules', 'npm', 'bin', 'npm-cli.js');
  let root;
  try {
    root = execFileSync(process.execPath, [npmCli, 'root', '-g'], {
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'ignore'],
    }).trim();
  } catch {
    return null;
  }
  try {
    return createRequire(path.join(root, 'formalookup.cjs')).resolve('forma-3d');
  } catch {
    return null;
  }
}

async function loadForma() {
  let entry;
  try {
    entry = createRequire(import.meta.url).resolve('forma-3d');
  } catch {
    entry = resolveGlobal();
  }
  if (!entry) throw new Error('找不到 Forma，请先 npm i -g forma-3d');
  return (await import(pathToFileURL(entry).href)).loadForma();
}

async function main() {
  const files = fs
    .readdirSync(srcDir)
    .filter((name) => name.endsWith('.forma'))
    .filter((name) => !only || path.basename(name, '.forma') === only)
    .sort();
  if (files.length === 0) throw new Error(`src/ 里没有 ${only ?? ''}.forma`);

  fs.mkdirSync(path.join(outDir, 'preview'), { recursive: true });
  const engine = await loadForma();
  const failed = [];

  for (const file of files) {
    const name = path.basename(file, '.forma');
    const session = engine.createSession();
    try {
      const code = fs.readFileSync(path.join(srcDir, file), 'utf8').replace(
        /hex\("(#[0-9a-fA-F]{6})"\)/g,
        (_, hex) => hexToLinear(hex),
      );
      const result = session.eval(code, { strict: true });
      if (!result.ok) throw new Error([result.text, ...(result.warnings ?? [])].filter(Boolean).join('\n'));

      const glb = session.exportSceneBytes();
      const png = session.exportScenePngBytes(768);
      fs.writeFileSync(path.join(outDir, `${name}.glb`), glb);
      fs.writeFileSync(path.join(outDir, 'preview', `${name}.png`), png);

      const parts = Object.entries(result.parts ?? {});
      const triangles = parts.reduce((sum, [, info]) => sum + (info.tris ?? 0), 0);
      const bad = parts.filter(([, info]) => !info.watertight || info.non_manifold_edges > 0);
      if (bad.length > 0) throw new Error(`不是封闭实体：${bad.map(([part]) => part).join(', ')}`);
      console.log(
        `${name.padEnd(14)} ${String(parts.length).padStart(2)} 个部件  ` +
          `${String(triangles).padStart(6)} 三角面  ${(glb.length / 1024).toFixed(1)} KB`,
      );
    } catch (error) {
      failed.push(name);
      console.error(`${name}: ${error instanceof Error ? error.message : String(error)}`);
    } finally {
      session.free();
    }
  }

  if (failed.length > 0) process.exitCode = 1;
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : String(error));
  process.exit(1);
});
