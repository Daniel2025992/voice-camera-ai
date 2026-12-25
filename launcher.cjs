// Starts the app and opens it in the browser. Used by voice-camera.exe, and by: node launcher.cjs
// The camera and the microphone only work on localhost, so the app is served from here.
'use strict';
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const { spawn } = require('node:child_process');

let sea = null;
try { sea = require('node:sea'); } catch { /* not running as a packed EXE */ }
const packed = Boolean(sea && sea.isSea());
const ROOT = packed ? '' : __dirname;

const TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.wasm': 'application/wasm',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
};

// Reads a file either from inside the EXE or from the folder next to this script.
function readFile(rel) {
  if (packed) {
    try { return Buffer.from(sea.getAsset(rel)); } catch { return null; }
  }
  const full = path.resolve(ROOT, rel);
  if (!full.startsWith(ROOT + path.sep)) return null;
  try { return fs.readFileSync(full); } catch { return null; }
}

const server = http.createServer((req, res) => {
  try {
    let rel = decodeURIComponent(new URL(req.url, 'http://localhost').pathname).replace(/^\/+/, '');
    if (rel === '') rel = 'index.html';
    const body = readFile(rel);
    if (!body) {
      res.writeHead(404, { 'Content-Type': 'text/plain' });
      return res.end('Not found');
    }
    res.writeHead(200, {
      'Content-Type': TYPES[path.extname(rel).toLowerCase()] || 'application/octet-stream',
      'Cache-Control': 'no-cache',
    });
    res.end(body);
  } catch {
    res.writeHead(400);
    res.end('Bad request');
  }
});

function openBrowser(url) {
  const [cmd, args] = process.platform === 'win32'
    ? ['cmd', ['/c', 'start', '', url]]
    : process.platform === 'darwin' ? ['open', [url]] : ['xdg-open', [url]];
  const child = spawn(cmd, args, { detached: true, stdio: 'ignore', windowsHide: true });
  child.on('error', () => console.log(`Open this address in Chrome or Edge: ${url}`));
  child.unref();
}

server.listen(0, '127.0.0.1', () => {
  const url = `http://127.0.0.1:${server.address().port}/`;
  console.log(`Magic Camera 3D is running at ${url}`);
  console.log('Close this window to stop.');
  if (!process.env.NO_OPEN) openBrowser(url);
});
