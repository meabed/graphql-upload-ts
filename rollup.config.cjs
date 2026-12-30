const { readFileSync } = require('fs');
const esbuild = require('rollup-plugin-esbuild').default;
const json = require('@rollup/plugin-json');
const resolve = require('@rollup/plugin-node-resolve');
const commonjs = require('@rollup/plugin-commonjs');

const pkg = JSON.parse(readFileSync('./package.json', 'utf8'));

// Public entry points — each gets a CJS (.js) and ESM (.mjs) bundle. Mirrors
// the `exports` map in package.json; keep the two in sync when adding/removing
// a public sub-path.
const entries = [
  'index',
  'fs-capacitor',
  'graphql-upload',
  'graphql-upload-express',
  'graphql-upload-koa',
  'ignore-stream',
  'process-request',
  'upload',
  'upload-errors',
  'validation',
];

const external = [
  ...Object.keys(pkg.dependencies || {}),
  ...Object.keys(pkg.peerDependencies || {}),
  'node:fs',
  'node:path',
  'node:stream',
  'node:util',
  'node:events',
  'node:http',
  'node:https',
  'node:crypto',
  'node:buffer',
  'node:assert',
  'node:url',
  'node:querystring',
  'node:zlib',
  'node:child_process',
  'node:os',
  'node:process',
];

const codePlugins = () => [
  json({ compact: true, preferConst: true }),
  resolve({ preferBuiltins: true, extensions: ['.ts', '.js'] }),
  commonjs(),
  esbuild({
    target: 'es2020',
    tsconfig: './tsconfig.json',
    sourceMap: true,
  }),
];

const input = Object.fromEntries(entries.map((name) => [name, `src/${name}.ts`]));

// One build per format, so that all entry points share one copy of each module. Separate builds gave every entry its
// own `Upload` class, and an upload from `graphql-upload-ts/graphql-upload-koa` failed the `instanceof Upload` check
// of `GraphQLUpload` from the main entry.
const bundles = [
  { format: 'cjs', extension: 'js' },
  { format: 'esm', extension: 'mjs' },
].map(({ format, extension }) => ({
  input,
  output: {
    dir: 'dist',
    format,
    sourcemap: true,
    exports: 'named',
    entryFileNames: `[name].${extension}`,
    chunkFileNames: `shared/[name]-[hash].${extension}`,
  },
  external,
  plugins: codePlugins(),
}));

// Declarations come from `tsc -p tsconfig.build.json` (see the build script):
// TypeScript 7 has no JS compiler API for a rollup declaration plugin.
module.exports = bundles;
