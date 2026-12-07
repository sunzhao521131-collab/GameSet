// 检查脚本共用的小工具：路径、文件遍历、图片尺寸、git 调用。
// 这些脚本只用 Node 内置模块，不引入新依赖。

import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { dirname, join, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

/** tools/scripts/lib → 仓库根目录 */
export const REPO_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../../..');

export const GATES = ['G0', 'G1', 'G2', 'G3', 'G4', 'G5'];

export function gateIndex(gate) {
  const index = GATES.indexOf(gate);
  if (index < 0) throw new Error(`未知门禁 ${gate}，可用：${GATES.join(' / ')}`);
  return index;
}

export function readText(file) {
  return readFileSync(file, 'utf8');
}

/** 读 JSON。返回 { value } 或 { error }，不抛异常，方便报告具体文件。 */
export function readJson(file) {
  try {
    return { value: JSON.parse(readText(file).replace(/^\uFEFF/, '')) };
  } catch (error) {
    return { error: error instanceof Error ? error.message : String(error) };
  }
}

export function listDirs(dir) {
  if (!existsSync(dir)) return [];
  return readdirSync(dir, { withFileTypes: true })
    .filter((entry) => entry.isDirectory())
    .map((entry) => join(dir, entry.name));
}

/** 递归列出文件；默认跳过 .git / node_modules / dist / analysis。 */
export function walkFiles(dir, options = {}) {
  const { skip = ['node_modules', '.git', 'dist', 'analysis'], filter = () => true } = options;
  const out = [];
  if (!existsSync(dir)) return out;
  const visit = (current) => {
    for (const entry of readdirSync(current, { withFileTypes: true })) {
      if (skip.includes(entry.name)) continue;
      const full = join(current, entry.name);
      if (entry.isDirectory()) visit(full);
      else if (entry.isFile() && filter(full)) out.push(full);
    }
  };
  visit(dir);
  return out;
}

export function isFile(file) {
  return existsSync(file) && statSync(file).isFile();
}

export function isDir(file) {
  return existsSync(file) && statSync(file).isDirectory();
}

/** 统一成正斜杠，写进 JSON / markdown 时更好读 */
export function slash(file) {
  return file.split(sep).join('/');
}

export function rel(root, file) {
  return slash(relative(root, file));
}

export function formatBytes(bytes) {
  if (bytes >= 1024 * 1024) return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
  if (bytes >= 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${bytes} B`;
}

/** 读 PNG / JPEG / WebP 的宽高，读不出来返回 null。 */
export function imageSize(buffer) {
  if (buffer.length >= 24 && buffer.readUInt32BE(0) === 0x89504e47) {
    return { width: buffer.readUInt32BE(16), height: buffer.readUInt32BE(20), format: 'png' };
  }
  if (buffer.length >= 30 && buffer.toString('ascii', 0, 4) === 'RIFF' && buffer.toString('ascii', 8, 12) === 'WEBP') {
    const chunk = buffer.toString('ascii', 12, 16);
    if (chunk === 'VP8X' && buffer.length >= 30) {
      return {
        width: 1 + buffer.readUIntLE(24, 3),
        height: 1 + buffer.readUIntLE(27, 3),
        format: 'webp',
      };
    }
    if (chunk === 'VP8L' && buffer.length >= 25) {
      const bits = buffer.readUInt32LE(21);
      return {
        width: (bits & 0x3fff) + 1,
        height: ((bits >> 14) & 0x3fff) + 1,
        format: 'webp',
      };
    }
    if (chunk === 'VP8 ' && buffer.length >= 30) {
      return {
        width: buffer.readUInt16LE(26) & 0x3fff,
        height: buffer.readUInt16LE(28) & 0x3fff,
        format: 'webp',
      };
    }
    return null;
  }
  if (buffer.length > 4 && buffer[0] === 0xff && buffer[1] === 0xd8) {
    let offset = 2;
    while (offset + 9 < buffer.length) {
      if (buffer[offset] !== 0xff) {
        offset += 1;
        continue;
      }
      const marker = buffer[offset + 1];
      const length = buffer.readUInt16BE(offset + 2);
      if (marker >= 0xc0 && marker <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(marker)) {
        return {
          width: buffer.readUInt16BE(offset + 7),
          height: buffer.readUInt16BE(offset + 5),
          format: 'jpeg',
        };
      }
      offset += 2 + length;
    }
  }
  return null;
}

/** 判断当前文件是不是被 node 直接执行（用于同时支持 import 和 CLI） */
export function isMain(metaUrl) {
  if (!process.argv[1]) return false;
  return resolve(fileURLToPath(metaUrl)) === resolve(process.argv[1]);
}

export function git(args, cwd = REPO_ROOT) {
  try {
    return execFileSync('git', args, { cwd, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim();
  } catch {
    return '';
  }
}

export function today() {
  const now = new Date();
  const pad = (value) => String(value).padStart(2, '0');
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
}
