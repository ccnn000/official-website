import { defineConfig } from 'astro/config';
import remarkMath from 'remark-math';
import rehypeKatex from 'rehype-katex';

export default defineConfig({
  markdown: {
    remarkPlugins: [remarkMath],
    rehypePlugins: [rehypeKatex],
  },
  build: {
    // src/pages/html/trainings.astro → dist/html/trainings.html（保持原 URL）
    format: 'file',
    // 外链 CSS 产物（dist/_astro/），配合严格 CSP（style-src 'self'，无 unsafe-inline）；
    // 构建脚本负责把 dist/_astro 同步到 public/ 下
    inlineStylesheets: 'never',
  },
  vite: {
    build: {
      // 产物一律走外链文件：内联脚本/样式会被严格 CSP（无 unsafe-inline）拦截
      assetsInlineLimit: 0,
    },
    server: {
      // astro dev 下把其余路径代理到本地后端（5000），保证样式/脚本/图片可加载
      proxy: {
        '/api': 'http://127.0.0.1:5000',
        '/html': {
          target: 'http://127.0.0.1:5000',
          // Astro 开发路由无 .html 后缀；其余手写页面和静态资源继续走后端。
          bypass(req) {
            const match = req.url?.match(/^\/html\/(index|about-association|activities|competition-activities|recreational-activities|honors|trainings|recruitment-operations|recruitment-questions)\.html(\?.*)?$/);
            if (match) return `/html/${match[1]}${match[2] || ''}`;
          },
        },
        '/image': {
          target: 'http://127.0.0.1:5000',
          configure(proxy) {
            // 本地同名换图时，允许浏览器用 ETag 校验最新的 WebP。
            proxy.on('proxyRes', (response) => {
              response.headers['cache-control'] = 'no-cache';
            });
          },
        },
        '/data': 'http://127.0.0.1:5000',
        '/favicon.ico': 'http://127.0.0.1:5000',
      },
    },
  },
});
