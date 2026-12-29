// Lets Node run the app's own TypeScript, with no phone and no extra packages: TypeScript (already
// installed) turns each file into plain JavaScript, "@/" points at src/, screens draw with
// react-native-web, and phone-only packages are swapped for do-nothing stand-ins.
const { registerHooks } = require('node:module');
const { existsSync, readFileSync } = require('node:fs');
const path = require('node:path');
const { fileURLToPath, pathToFileURL } = require('node:url');
const ts = require('typescript');

const root = path.resolve(__dirname, '..');
const standIn = pathToFileURL(path.join(__dirname, 'stand-in.cjs')).href;
const real = /^((react|react-dom|react-native-web)(\/|$)|node:|\.|\/|file:)/;

registerHooks({
  resolve(name, context, next) {
    if (name === 'react-native') return next('react-native-web', context);
    if (name.startsWith('@/')) {
      const base = path.join(root, name.startsWith('@/assets/') ? '' : 'src', name.slice(2));
      const file = [base, `${base}.ts`, `${base}.tsx`, path.join(base, 'index.tsx')].find((f) => path.extname(f) && existsSync(f));
      if (!file) throw new Error(`Can't find ${name}`);
      return { url: pathToFileURL(file).href, shortCircuit: true };
    }
    const from = context.parentURL ?? '';
    if (from.includes('/mobile/src/') && !real.test(name)) return { url: `${standIn}?${name}`, shortCircuit: true, format: 'commonjs' };
    return next(name, context);
  },
  load(url, context, next) {
    if (url.startsWith('file:') && /\.tsx?$/.test(url)) {
      const file = fileURLToPath(url);
      const { outputText } = ts.transpileModule(readFileSync(file, 'utf8'), {
        fileName: file,
        compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.ReactJSX, esModuleInterop: true },
      });
      return { format: 'commonjs', source: outputText, shortCircuit: true };
    }
    if (/\.(png|jpe?g|webp|ttf|otf)$/.test(url)) return { format: 'commonjs', source: 'module.exports = 1;', shortCircuit: true };
    return next(url, context);
  },
});
globalThis.__DEV__ = false;
