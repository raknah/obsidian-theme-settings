// Builds dist/: main.js, manifest.json and styles.css, exactly the three files Obsidian loads.
import esbuild from 'esbuild';
import { copyFileSync, mkdirSync } from 'node:fs';

const prod = process.argv[2] === 'production';
mkdirSync('dist', { recursive: true });
const ctx = await esbuild.context({
  entryPoints: ['src/theme-settings/main.ts'],
  bundle: true,
  external: ['obsidian', 'electron', '@codemirror/*', '@lezer/*', 'fs', 'os', 'path', 'child_process'],
  format: 'cjs',
  target: 'es2021',
  platform: 'browser',
  logLevel: 'info',
  sourcemap: prod ? false : 'inline',
  outfile: 'dist/main.js',
  plugins: [{ name: 'copy-static', setup(b) { b.onEnd(() => { for (const f of ['manifest.json', 'styles.css']) copyFileSync(f, `dist/${f}`); }); } }],
});
if (prod) { await ctx.rebuild(); await ctx.dispose(); } else await ctx.watch();
