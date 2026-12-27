// Optional standalone site. Read the pinned Git objects, never run SDK install/build scripts.
const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');

const sdk = process.argv[2];
const revision = 'aa98e0969feb7233ed4de19da284c544532e240b';
const git = (...args) => execFileSync('git', ['-C', sdk, ...args]);
if (!sdk || git('rev-parse', 'HEAD').toString().trim() !== revision) {
  throw new Error(`Pass a Controller+ SDK v0.41.0 checkout at ${revision}`);
}

const root = path.resolve(__dirname, '..');
const build = path.join(root, 'build');
const out = path.join(build, 'phone');
fs.mkdirSync(build, { recursive: true });
if (!fs.lstatSync(build).isDirectory()) throw new Error('Expected a directory at build');
const current = fs.lstatSync(out, { throwIfNoEntry: false });
if (current && !current.isDirectory()) throw new Error('Expected a directory at build/phone');

function assemble(dir) {
  fs.mkdirSync(path.join(dir, 'sdk/src'), { recursive: true });
  for (const file of [
    'LICENSE',
    'src/js/game.js',
    'src/css/style.css',
    'src/phone/index.html',
    'src/phone/phone.css',
    'src/phone/phone.js',
    'src/phone/controls.js',
  ]) {
    fs.copyFileSync(path.join(root, file), path.join(dir, path.basename(file)));
  }
  const files = git('ls-tree', '-r', '--name-only', revision, 'src').toString().split('\n');
  for (const file of ['LICENSE.md', ...files.filter((name) => name.endsWith('.mjs'))]) {
    fs.writeFileSync(path.join(dir, 'sdk', file), git('show', revision + ':' + file));
  }
}

// Keep both renames on the same filesystem and the backup outside the served directory.
const temp = fs.mkdtempSync(path.join(build, '.phone-'));
const next = path.join(temp, 'next');
const previous = path.join(temp, 'previous');
let restore = false;
try {
  assemble(next);
  if (current) {
    fs.renameSync(out, previous);
    restore = true;
  }
  fs.renameSync(next, out);
  restore = false;
} finally {
  // If even restoration fails, leave the previous build intact for recovery.
  if (restore) fs.renameSync(previous, out);
  fs.rmSync(temp, { recursive: true, force: true });
}
console.log('Built build/phone with Controller+ SDK v0.41.0');
