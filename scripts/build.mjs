import { build } from 'esbuild';
import { cp, mkdir, readFile, writeFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';

const require = createRequire(import.meta.url);
const fish = dirname(require.resolve('stockfish/package.json'));
const rules = dirname(require.resolve('chess.js/package.json'));
const dist = new URL('../dist/', import.meta.url);
const from = (path) => new URL('../' + path, import.meta.url);

await mkdir(dist, { recursive: true });
const [source, wasm] = await Promise.all([
  readFile(join(fish, 'src/stockfish-18-lite-single.js'), 'utf8'),
  readFile(join(fish, 'src/stockfish-18-lite-single.wasm')),
]);
await Promise.all([
  cp(from('web/index.html'), new URL('index.html', dist)),
  cp(from('web/style.css'), new URL('style.css', dist)),
  cp(join(fish, 'Copying.txt'), new URL('Stockfish-GPL-3.0.txt', dist)),
  cp(join(rules, 'LICENSE'), new URL('chess.js-LICENSE.txt', dist)),
  cp(from('NOTICE.txt'), new URL('NOTICE.txt', dist)),
  writeFile(new URL('engine-resource.js', dist),
    'window.stockfishSource = ' + JSON.stringify(source) + ';\nwindow.stockfishWasm = "' + wasm.toString('base64') + '";\n'),
  build({
    entryPoints: [from('web/app.js').pathname],
    outfile: new URL('app.js', dist).pathname,
    bundle: true,
    format: 'iife',
    platform: 'browser',
    target: 'safari16.4',
  }),
]);
