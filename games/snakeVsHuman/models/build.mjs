#!/usr/bin/env node
// build.mjs — 用 Forma 把 src/*.forma 编译成 three.js 能直接加载的 .glb，
// 并给每个模型出一张四视图预览（out/preview/<名字>.png）。
//
// 用法：
//   node games/snakeVsHuman/models/build.mjs               构建 src/ 下的全部模型
//   node games/snakeVsHuman/models/build.mjs --only tree  只构建 src/tree.forma
//   node games/snakeVsHuman/models/build.mjs --size 2048  预览图边长（默认 1024）
//   node games/snakeVsHuman/models/build.mjs --list       只列出模型，不构建
//
// 需要 Forma（npm 包 forma-3d）：先用项目 node_modules 里的，没有就用全局安装的。
// 游戏运行时只读 out/ 里的产物，不需要 Forma。
//
// 源文件里有两种写法会被先替换掉，再交给 Forma：
//   hex("#RRGGBB")   设计稿上的 sRGB 颜色 → 转成 glTF 要求的线性值
//   {{名字}}          shapes.mjs 里算出来的点列（草地、河岸这类不适合手写的轮廓）

import { execFileSync } from "node:child_process";
import fs from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import * as shapes from "./shapes.mjs";

const here = path.dirname(fileURLToPath(import.meta.url));
const args = process.argv.slice(2);
const flag = (name) => {
  const index = args.indexOf(name);
  return index < 0 ? undefined : args[index + 1];
};

const srcDir = path.resolve(flag("--src") ?? path.join(here, "src"));
const outDir = path.resolve(flag("--out") ?? path.join(here, "out"));
const previewSize = Number(flag("--size") ?? 1024);
const only = flag("--only");

/** 把 #RRGGBB 从 sRGB 换到线性空间。glTF 的 baseColorFactor 是线性值，直接填 sRGB 会偏亮。 */
function hexToLinear(hex) {
  const channel = (value) => {
    const s = parseInt(value, 16) / 255;
    return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  };
  const [r, g, b] = [hex.slice(1, 3), hex.slice(3, 5), hex.slice(5, 7)].map(channel);
  return `(${r.toFixed(4)}, ${g.toFixed(4)}, ${b.toFixed(4)})`;
}

function expand(source, file) {
  // 先展开占位符：占位符本身也可能带出 hex("…")
  const code = source
    .replace(/\{\{\s*([A-Za-z0-9_]+)\s*\}\}/g, (_, name) => {
      if (typeof shapes[name] !== "function") {
        throw new Error(`${file}: shapes.mjs 里没有 ${name}()`);
      }
      return shapes[name]();
    })
    .replace(/hex\("(#[0-9a-fA-F]{6})"\)/g, (_, hex) => hexToLinear(hex));
  // 注释里可以随便写 {{…}}，所以只检查去掉注释以后的代码
  if (/\{\{/.test(code.replace(/#.*$/gm, ""))) throw new Error(`${file}: 还有没替换的 {{…}}`);
  return code;
}

/** 找到全局安装的 forma-3d 的入口文件；找不到时返回 null */
function resolveGlobal() {
  const npmCli = path.join(path.dirname(process.execPath), "node_modules", "npm", "bin", "npm-cli.js");
  let root;
  try {
    root = execFileSync(process.execPath, [npmCli, "root", "-g"], { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }).trim();
  } catch {
    return null;
  }
  try {
    return createRequire(path.join(root, "formalookup.cjs")).resolve("forma-3d");
  } catch {
    return null;
  }
}

async function loadForma() {
  let entry = null;
  try {
    entry = createRequire(import.meta.url).resolve("forma-3d");
  } catch {
    entry = resolveGlobal();
  }
  if (!entry) {
    throw new Error("找不到 Forma。安装一下：npm i -g forma-3d");
  }
  // Windows 上绝对路径要先转成 file:// 地址才能 import
  return (await import(pathToFileURL(entry).href)).loadForma();
}

async function main() {
  const files = fs
    .readdirSync(srcDir)
    .filter((name) => name.endsWith(".forma"))
    .filter((name) => !only || path.basename(name, ".forma") === only)
    .sort();
  if (files.length === 0) {
    console.error(`${only ? `src/ 里没有 ${only}.forma` : `${srcDir} 里没有 .forma 文件`}`);
    process.exit(2);
  }
  if (args.includes("--list")) {
    for (const name of files) console.log(path.basename(name, ".forma"));
    return;
  }

  fs.mkdirSync(path.join(outDir, "preview"), { recursive: true });
  const engine = await loadForma();
  const failed = [];

  for (const file of files) {
    const name = path.basename(file, ".forma");
    const session = engine.createSession();
    try {
      const code = expand(fs.readFileSync(path.join(srcDir, file), "utf8"), file);
      const obs = session.eval(code);
      if (!obs.ok) throw new Error([obs.text, ...obs.warnings].filter(Boolean).join("\n"));

      const glb = session.exportSceneBytes();
      const png = session.exportScenePngBytes(previewSize);
      fs.writeFileSync(path.join(outDir, `${name}.glb`), glb);
      fs.writeFileSync(path.join(outDir, "preview", `${name}.png`), png);

      const parts = Object.entries(obs.parts);
      const tris = parts.reduce((sum, [, info]) => sum + info.tris, 0);
      const notWatertight = parts.filter(([, info]) => !info.watertight || info.non_manifold_edges > 0);
      if (notWatertight.length > 0) {
        throw new Error(`不是封闭实体: ${notWatertight.map(([part]) => part).join(", ")}`);
      }
      const size = parts.map(([, info]) => info.size.map((value) => value.toFixed(2)).join("×"));
      console.log(
        `${name.padEnd(18)} ${String(parts.length).padStart(2)} 个部件  ${String(tris).padStart(6)} 三角面  ` +
          `${(glb.length / 1024).toFixed(1).padStart(6)} KB  包围盒 ${[...new Set(size)].join(" / ")}`,
      );
    } catch (error) {
      failed.push(name);
      console.error(`${name}: 失败\n${error instanceof Error ? error.message : error}`);
    } finally {
      session.free();
    }
  }

  if (failed.length > 0) {
    console.error(`\n失败：${failed.join(", ")}`);
    process.exit(1);
  }
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
