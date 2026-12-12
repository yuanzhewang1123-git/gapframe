import { copyFileSync } from 'node:fs';
import { bundle } from './source/bundle.mjs';

await bundle('editor', true);
copyFileSync('output/Gapframe-Director.html', 'index.html');
