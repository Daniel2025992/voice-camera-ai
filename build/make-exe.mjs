// Builds voice-camera.exe: Node.js 22 with the whole app packed inside, so nothing needs installing.
// Run from the repo root:
//   node build/make-exe.mjs            -> voice-camera.exe (Windows)
//   node build/make-exe.mjs --linux    -> voice-camera-linux (for testing on this machine)
// The first run downloads the Windows Node binary with npm, and needs `npm install` in build/ once.
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, '..');
const linux = process.argv.includes('--linux');
const out = path.join(root, linux ? 'voice-camera-linux' : 'voice-camera.exe');
const blob = path.join(here, 'sea-prep.blob');
const FUSE = 'NODE_SEA_FUSE_fce680ab2cc467b6e072b8b5df1996b2';
const NODE_VERSION = '22.24.0';

if (process.version !== `v${NODE_VERSION}`) {
  console.warn(`Warning: building with ${process.version}; the Windows binary is v${NODE_VERSION}. Use the same version.`);
}

// Windows builds of Node are code-signed. Adding the app changes the file and breaks that signature,
// so the signature is removed from the copy before the app is injected.
function stripSignature(file) {
  const buf = fs.readFileSync(file);
  if (buf.toString('latin1', 0, 2) !== 'MZ') return;
  const pe = buf.readUInt32LE(0x3c);            // offset of the "PE\0\0" header
  const magic = buf.readUInt16LE(pe + 24);      // start of the optional header
  const dirs = pe + 24 + (magic === 0x20b ? 112 : 96); // data directories (64-bit / 32-bit)
  const at = dirs + 4 * 8;                      // index 4 = certificate table
  const offset = buf.readUInt32LE(at);
  const size = buf.readUInt32LE(at + 4);
  if (!offset || !size) return;
  buf.writeUInt32LE(0, at);
  buf.writeUInt32LE(0, at + 4);
  fs.writeFileSync(file, offset + size === buf.length ? buf.subarray(0, offset) : buf);
  console.log(`Removed the code signature (${size} bytes) from the Node binary.`);
}

const SKIP_DIRS = new Set(['build', '.git', 'node_modules']);
const ASSET_EXT = new Set(['.html', '.css', '.js', '.png', '.json', '.wasm', '.data', '.binarypb']);

// Every file the app needs, relative to the repo root (forward slashes).
function appFiles(dir, prefix = '') {
  const list = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (entry.isDirectory()) {
      if (!SKIP_DIRS.has(entry.name)) list.push(...appFiles(path.join(dir, entry.name), `${prefix}${entry.name}/`));
    } else if (ASSET_EXT.has(path.extname(entry.name).toLowerCase())) {
      list.push(prefix + entry.name);
    }
  }
  return list;
}

// Windows Node binary, from the npm package node-win-x64 (downloaded once).
const winDir = path.join(here, 'win-node');
const winNode = path.join(winDir, 'package', 'bin', 'node.exe');
if (!linux && !fs.existsSync(winNode)) {
  fs.mkdirSync(winDir, { recursive: true });
  const shell = process.platform === 'win32';
  execFileSync('npm', ['pack', `node-win-x64@${NODE_VERSION}`, '--silent'], { cwd: winDir, stdio: 'inherit', shell });
  execFileSync('tar', ['-xzf', `node-win-x64-${NODE_VERSION}.tgz`], { cwd: winDir, stdio: 'inherit' });
}

const postject = path.join(here, 'node_modules', 'postject', 'dist', 'cli.js');
if (!fs.existsSync(postject)) {
  throw new Error('Run "npm install" inside the build folder first (cd build && npm install).');
}

const assets = Object.fromEntries(appFiles(root).map((rel) => [rel, path.join(root, rel)]));
const config = {
  main: path.join(root, 'launcher.cjs'),
  output: blob,
  disableExperimentalSEAWarning: true,
  assets,
};
const configFile = path.join(here, 'sea-config.json');
fs.writeFileSync(configFile, JSON.stringify(config, null, 2));
execFileSync(process.execPath, ['--experimental-sea-config', configFile], { stdio: 'inherit' });

const base = linux ? process.execPath : winNode;
fs.copyFileSync(base, out);
if (linux) fs.chmodSync(out, 0o755);
else stripSignature(out);
execFileSync(process.execPath, [postject, out, 'NODE_SEA_BLOB', blob, '--sentinel-fuse', FUSE], { stdio: 'inherit' });

const mb = (fs.statSync(out).size / 1024 / 1024).toFixed(1);
console.log(`Built ${path.basename(out)} (${mb} MB) with ${Object.keys(assets).length} app files inside.`);
