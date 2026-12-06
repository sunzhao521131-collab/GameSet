import { existsSync, readdirSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vite';

const root = fileURLToPath(new URL('.', import.meta.url));

/**
 * 站点部署在哪个路径下。
 *
 * 本地开发时是根路径 "/"。GitHub 项目站挂在 https://<用户名>.github.io/<仓库名>/ 下，
 * 所以发布流程会把 SITE_REPO 设成仓库名。本地想模拟线上的地址时也一样：
 *
 *   SITE_REPO=GameSet npm run build
 *
 * 仓库本身就叫 <用户名>.github.io 时，站点在根路径。
 */
function siteBase(): string {
  // 只取最后一段：这样写成 "/GameSet/" 也行，Git Bash 把它改写成 Windows 路径也没关系
  const repo = (process.env.SITE_REPO ?? '').split(/[/\\]+/).filter(Boolean).at(-1);
  if (!repo || repo.endsWith('.github.io')) return '/';
  return `/${repo}/`;
}

/**
 * games/<id>/index.html 会自动成为一个页面入口，所以新增游戏不需要改这里的配置。
 * 没有被任何代码引用的文件（比如 games/<id>/analysis/ 里的分析产物）不会被构建。
 */
function gameEntries(): Record<string, string> {
  const dir = join(root, 'games');
  if (!existsSync(dir)) return {};

  const entries: Record<string, string> = {};
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    if (entry.isDirectory() && existsSync(join(dir, entry.name, 'index.html'))) {
      entries[`games/${entry.name}`] = join(dir, entry.name, 'index.html');
    }
  }
  return entries;
}

export default defineConfig(() => ({
  base: siteBase(),

  resolve: {
    alias: { '@': resolve(root, 'shared') },
  },

  // 显式列出依赖扫描的入口，免得开发服务器去遍历 tools/ 那棵很大的目录树。
  optimizeDeps: {
    entries: ['index.html', 'games/*/index.html'],
  },

  server: {
    watch: {
      // tools/ 是体量很大的本地工具链，games/<id>/analysis/ 是开发分析产物，都不参与网站。
      ignored: ['**/tools/**', '**/games/**/analysis/**'],
    },
  },

  build: {
    rolldownOptions: {
      input: { main: resolve(root, 'index.html'), ...gameEntries() },
    },
    // three.js 本身就有几百 KB，单个 chunk 超过默认的 500 KB 很正常。
    chunkSizeWarningLimit: 900,
  },
}));
