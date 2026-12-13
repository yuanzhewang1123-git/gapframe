import { build } from 'esbuild';
import { editorVersion } from './project.mjs';
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
export async function bundle(entry, prod = true) {
  mkdirSync(prod ? 'output' : 'tmp', { recursive: true });
  const js = await build({
    entryPoints: ['source/' + entry + '.mjs'],
    bundle: true,
    minify: prod,
    format: 'iife',
    target: 'es2022',
    write: false,
    loader: { '.gz': 'base64', '.webp': 'dataurl', '.png': 'dataurl', '.csv': 'text' },
    legalComments: 'none',
    logLevel: 'silent',
  });
  const code = js.outputFiles[0].text;
  const css = prod ? readFileSync('source/style.css', 'utf8') : '';
  const notice = readFileSync('node_modules/three/LICENSE', 'utf8');
  const html = (
    prod
      ? readFileSync('source/page.html', 'utf8')
      : '<!doctype html><html><head><meta charset=utf-8><style>body{margin:0}</style></head><body><!--SCRIPT--></body></html>'
  )
    .replace('/*CSS*/', () => css)
    .replaceAll('__GF_VERSION__', editorVersion)
    .replace('</head>', () => '<!-- Three.js\n' + notice + ' -->\n</head>')
    .replace(
      '<!--SCRIPT-->',
      () => '<script>' + code.replace(/<\/script/gi, '<\\/script') + '</script>'
    );
  writeFileSync(prod ? 'output/Gapframe-Director.html' : 'tmp/render.html', html);
}
