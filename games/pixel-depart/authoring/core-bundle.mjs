// 用仓库已有的 rolldown（Vite 8 依赖）把 src/core 的 TypeScript 规则内核打包成临时 ESM，
// 供 authoring/*.mjs 在 Node 中直接调用——线上与离线共用同一份规则实现（GDD 6.5 / 8.1）。
import { rolldown } from 'rolldown';
import { mkdirSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const cacheDir = join(tmpdir(), 'pixel-depart-authoring');

export async function loadCore(name) {
  const entry = join(here, '..', 'src', 'core', `${name}.ts`);
  const bundle = await rolldown({ input: entry, logLevel: 'silent' });
  const { output } = await bundle.generate({ format: 'esm', sourcemap: false });
  await bundle.close();
  mkdirSync(cacheDir, { recursive: true });
  const file = join(cacheDir, `${name}.mjs`);
  writeFileSync(file, output[0].code, 'utf8');
  return import(`${pathToFileURL(file).href}?t=${Date.now()}`);
}
