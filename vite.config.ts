import type { Plugin } from 'vite';
import { defineConfig } from 'vitest/config';

/**
 * Writes the stylesheet into the page and asks the browser for the three fonts
 * the first screen is set in, ahead of the large index download. The first paint then needs one request: the page.
 */
function firstPaint(): Plugin {
  return {
    name: 'toldot-first-paint',
    apply: 'build',
    enforce: 'post',
    generateBundle(_options, bundle) {
      const files = Object.values(bundle);
      const html = files.find(f => f.type === 'asset' && f.fileName === 'index.html');
      const css = files.find(f => f.type === 'asset' && f.fileName.endsWith('.css'));
      if (!html || html.type !== 'asset' || !css || css.type !== 'asset') return;
      // Font addresses were written relative to the stylesheet's folder; in the page they are relative to the page.
      const styles = String(css.source).replace(/url\((["']?)(?:\.\/|\/assets\/|assets\/)?([^)"'/]+\.woff2)\1\)/g, 'url(./assets/$2)');
      const preload = ['frank-ruhl-libre-hebrew', 'newsreader-latin-wght-normal', 'dm-sans-latin-wght-normal']
        .map(name => files.find(f => f.fileName.includes(name) && f.fileName.endsWith('.woff2'))?.fileName)
        .filter((f): f is string => Boolean(f))
        .map(f => `<link rel="preload" as="font" type="font/woff2" crossorigin href="./${f}" />`)
        .join('\n    ');
      html.source = String(html.source)
        .replace(/\s*<link rel="stylesheet"[^>]*>/, '')
        .replace('</head>', `  ${preload}\n    <style>${styles}</style>\n  </head>`);
      delete bundle[css.fileName];
    },
  };
}

// Relative base: the build works from any folder, GitHub Pages included.
// `--mode single` keeps everything in one script, for the one-file build.
export default defineConfig(({ mode }) => ({
  base: './',
  plugins: [firstPaint()],
  build: {
    target: 'es2022',
    outDir: 'dist',
    rollupOptions: mode === 'single' ? { output: { inlineDynamicImports: true } } : {},
  },
  test: { include: ['tests/**/*.test.ts'] },
}));
