import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createDevProxy } from './proxy.config';
import { createPageRedirect } from './vitePageRedirect';

const currentDir = dirname(fileURLToPath(import.meta.url));
const sharedRoot = resolve(currentDir, './src/shared/aideaon');

/** 装配开发代理和未知页面入口，并限制构建模式及接口基址。 */
export default defineConfig(({ command, mode }) => {
  const env = loadEnv(mode, process.cwd(), 'VITE_');
  const proxy = createDevProxy();
  const redirectUnknownPage = createPageRedirect(Object.keys(proxy));

  if (command === 'build' && mode !== 'test' && mode !== 'production') {
    throw new Error(
      `[Aideaon] 只允许 test 或 production 构建，当前 mode: ${mode}。`,
    );
  }

  if (command === 'build') {
    if ((env.VITE_API_BASE || '/api').trim() !== '/api') {
      throw new Error('[Aideaon] 部署构建的 VITE_API_BASE 必须为 /api。');
    }
  }

	  return {
	    base: '/design/',
	    plugins: [react(), tailwindcss(), {
      name: 'tabler-dynamic-imports',
      // 只修正官方加载表的源码后缀；开发请求带版本查询参数时也必须匹配，不改变名称与按需加载方式。
      transform(code, id) {
        if (!id.split('?')[0].replace(/\\/g, '/').endsWith('/@tabler/icons-react/dist/esm/dynamic-imports.mjs')) return;
        return { code: code.replace(/(import\('\.\/icons\/[^']+)\.ts('\))/g, '$1.mjs$2'), map: null };
      },
    }, {
      name: 'unknown-page-redirect',
      // 在 Vite 的基址检查前处理根路径页面，避免显示 Vite 的英文路径提示。
      configureServer(server) {
        server.middlewares.use(redirectUnknownPage);
      },
      // 生产包的本地预览沿用相同页面导航规则；正式部署由站点配置负责。
      configurePreviewServer(server) {
        server.middlewares.use(redirectUnknownPage);
      },
    }],
    css: {
      preprocessorOptions: {
        less: {
          javascriptEnabled: false,
          math: 'strict',
        },
      },
    },
	    resolve: {
	      alias: {
	        '@': resolve(currentDir, './src'),
	        '@aideaon/canvas-layout': resolve(sharedRoot, 'canvas-layout/index.ts'),
	        '@aideaon/flow-anchor-bindings': resolve(sharedRoot, 'flow.anchor-bindings.ts'),
	        '@aideaon/flow-production-metadata': resolve(sharedRoot, 'flow.production-metadata.ts'),
	        '@aideaon/image-view-controls': resolve(sharedRoot, 'image-view-controls/index.mjs'),
	      },
	    },
	    optimizeDeps: {
	      // 视频解析器由 Worker 延迟导入，提前预构建以免首次上传等待依赖重打包。
	      include: ['@aideaon/image-view-controls', 'mediainfo.js'],
	      // 让官方图标加载表先经过后缀修正，避免依赖预打包直接解析不存在的 .ts 模块。
	      exclude: ['@ffmpeg/ffmpeg', '@ffmpeg/util', '@tabler/icons-react/dist/esm/dynamic-imports.mjs'],
	    },
    // Vitest／SSR 同样需要经过加载表修正，而不是交给 Node 直接执行包内的错误路径。
    ssr: { noExternal: ['@tabler/icons-react/dist/esm/dynamic-imports.mjs'] },
	    server: {
	      port: 8888,
	      host: env.VITE_DEV_HOST || true,
      watch: {
        ignored: ['**/artifacts/**', '**/dist/**', '**/docs/**', '**/scripts/**'],
      },
	      fs: {
	        // 共享协议已迁入本项目，无需允许访问外部仓库。
	        allow: [currentDir],
	      },
	      proxy,
    },
    build: {
      // 测试和生产构建共用 dist，后一次构建会覆盖前一次产物。
      outDir: resolve(currentDir, 'dist'),
      emptyOutDir: true,
    },
  };
});
