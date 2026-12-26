// Optional standalone site. Read the pinned Git objects, never run SDK install/build scripts.
const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');

const sdk = process.argv[2];
const revision = 'ae799eefe9eb24729b8b618383e7f55287abbe8f';
const git = (...args) => execFileSync('git', ['-C', sdk, ...args]);
if (!sdk || git('rev-parse', 'HEAD').toString().trim() !== revision) {
  throw new Error(`Pass a Controller+ SDK v0.40.2 checkout at ${revision}`);
}

const root = path.resolve(__dirname, '..');
const out = path.join(root, 'build/phone');
fs.mkdirSync(path.join(out, 'sdk/src'), { recursive: true });
for (const file of [
  'LICENSE',
  'src/js/game.js',
  'src/css/style.css',
  'src/phone/index.html',
  'src/phone/phone.css',
  'src/phone/phone.js',
  'src/phone/controls.js',
]) {
  fs.copyFileSync(path.join(root, file), path.join(out, path.basename(file)));
}
const files = git('ls-tree', '-r', '--name-only', revision, 'src').toString().split('\n');
for (const file of ['LICENSE.md', ...files.filter((name) => name.endsWith('.mjs'))]) {
  fs.writeFileSync(path.join(out, 'sdk', file), git('show', revision + ':' + file));
}
console.log('Built build/phone with Controller+ SDK v0.40.2');
