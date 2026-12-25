import * as THREE from './vendor/three.module.min.js';
import { buildObject, recolor } from './objects.js';
import { parse, KIND_NAMES } from './voice.js';

const $ = (id) => document.getElementById(id);
const canvas = $('scene');
const video = $('cam');
const statusEl = $('status');
const heardEl = $('heard');
const flashEl = $('flash');
const micBtn = $('btnMic');

const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));

// ---------- scene ----------
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.1;

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(45, 1, 0.1, 100);
camera.position.set(0, 0, 9);

scene.add(new THREE.HemisphereLight(0xffffff, 0x556688, 1.2));
const key = new THREE.DirectionalLight(0xffffff, 1.8);
key.position.set(-4, 8, 6);
key.castShadow = true;
key.shadow.mapSize.set(2048, 2048);
Object.assign(key.shadow.camera, { left: -8, right: 8, top: 8, bottom: -8, near: 1, far: 40 });
key.shadow.camera.updateProjectionMatrix();
key.shadow.bias = -0.0005;
scene.add(key);

// Invisible floor that only shows shadows, so objects look like they sit in the room.
const floor = new THREE.Mesh(new THREE.PlaneGeometry(80, 80), new THREE.ShadowMaterial({ opacity: 0.35 }));
floor.rotation.x = -Math.PI / 2;
floor.position.y = -2.9;
floor.receiveShadow = true;
scene.add(floor);

function resize() {
  const w = window.innerWidth, h = window.innerHeight;
  renderer.setSize(w, h, false);
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
}
window.addEventListener('resize', resize);
resize();

const selBox = new THREE.BoxHelper(new THREE.Object3D(), 0x00e5ff);
selBox.visible = false;
scene.add(selBox);

// ---------- objects and history ----------
const items = [];
let selected = null;
let nextId = 1;
const history = [];

const SPOTS = [];
for (const y of [0.9, -1.0]) for (const x of [-3.6, -2.4, -1.2, 0, 1.2, 2.4, 3.6]) SPOTS.push({ x, y, z: 0 });

function freeSpot() {
  const free = SPOTS.find((p) => items.every((i) => Math.hypot(i.target.x - p.x, i.target.y - p.y) > 1.5));
  return free ?? { x: (Math.random() - 0.5) * 6, y: (Math.random() - 0.5) * 4, z: 0 };
}

function spawn(kind, { x = 0, y = 0, z = 0, s = 1, rx = 0, ry = 0, color = null, pop = true } = {}) {
  const root = buildObject(kind);
  const item = { id: nextId++, kind, root, color, target: { x, y, z, s, rx, ry } };
  root.userData.item = item;
  root.position.set(x, y, z);
  root.rotation.set(rx, ry, 0);
  root.scale.setScalar(pop ? 0.01 : s);
  if (color !== null) recolor(root, color);
  scene.add(root);
  items.push(item);
  return item;
}

function remove(item) {
  scene.remove(item.root);
  item.root.traverse((o) => {
    if (o.isMesh) {
      o.geometry.dispose();
      o.material.dispose();
    }
  });
  const i = items.indexOf(item);
  if (i >= 0) items.splice(i, 1);
  if (selected === item) select(null);
}

function select(item) {
  selected = item;
  selBox.visible = !!item;
  if (item) selBox.setFromObject(item.root);
}

const snapshot = () => items.map((i) => ({ kind: i.kind, color: i.color, t: { ...i.target } }));

function pushHistory() {
  history.push(snapshot());
  if (history.length > 60) history.shift();
}

function restore(snap) {
  [...items].forEach(remove);
  for (const s of snap) spawn(s.kind, { ...s.t, color: s.color, pop: false });
}

// The object a command talks about: the last one of that kind, or the selected one.
function pick(kind) {
  if (!kind) return selected ?? items.at(-1) ?? null;
  for (let i = items.length - 1; i >= 0; i--) if (items[i].kind === kind) return items[i];
  return null;
}

function nothing(kind) {
  say(kind ? `אין ${KIND_NAMES[kind]} על המסך` : 'אין מה לבחור. הוסף משהו קודם', 'warn');
}

function say(msg, kind = 'ok') {
  statusEl.textContent = msg;
  statusEl.dataset.kind = kind;
}

// ---------- commands ----------
function run(text) {
  const cmd = parse(text);
  if (!cmd) return say(`לא הבנתי: "${text}". נסה "טלפון אנדרואיד" או "ימינה"`, 'warn');

  switch (cmd.type) {
    case 'clear':
      if (!items.length) return say('כבר ריק');
      pushHistory();
      [...items].forEach(remove);
      return say('נוקה');

    case 'undo':
      if (!history.length) return say('אין מה לבטל', 'warn');
      restore(history.pop());
      return say('בוטל');

    case 'snap':
      return snap();

    case 'delete': {
      const it = pick(cmd.kind);
      if (!it) return nothing(cmd.kind);
      pushHistory();
      remove(it);
      return say('נמחק');
    }

    case 'add': {
      pushHistory();
      let last = null;
      for (const kind of cmd.kinds) {
        last = spawn(kind, { ...freeSpot(), s: cmd.size, color: cmd.color });
      }
      select(last);
      return say(`הוספתי: ${cmd.kinds.map((k) => KIND_NAMES[k]).join(' ו')}`);
    }

    case 'color': {
      const it = pick(cmd.kind);
      if (!it) return nothing(cmd.kind);
      pushHistory();
      it.color = cmd.color;
      recolor(it.root, cmd.color);
      select(it);
      return say('צבעתי');
    }

    case 'scale': {
      const it = pick(cmd.kind);
      if (!it) return nothing(cmd.kind);
      pushHistory();
      it.target.s = clamp(it.target.s * cmd.k, 0.25, 4);
      select(it);
      return say(cmd.k > 1 ? 'הגדלתי' : 'הקטנתי');
    }

    case 'move': {
      const it = pick(cmd.kind);
      if (!it) return nothing(cmd.kind);
      pushHistory();
      const [dx, dy, dz] = cmd.move;
      const t = it.target;
      t.x = clamp(t.x + dx * 1.2, -5.5, 5.5);
      t.y = clamp(t.y + dy * 0.9, -3.2, 3.2);
      t.z = clamp(t.z + dz * 1.5, -6, 3);
      select(it);
      return say('זזתי');
    }

    case 'rotate': {
      const it = pick(cmd.kind);
      if (!it) return nothing(cmd.kind);
      pushHistory();
      it.target.ry += Math.PI / 2;
      select(it);
      return say('סובבתי');
    }
  }
}

// ---------- mouse and touch ----------
const ray = new THREE.Raycaster();
const ndc = new THREE.Vector2();
const hit = new THREE.Vector3();
const pointers = new Map();
let drag = null;
let pinch = null;

function aim(e) {
  const r = canvas.getBoundingClientRect();
  ndc.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
  ray.setFromCamera(ndc, camera);
}

function itemUnderPointer() {
  const hits = ray.intersectObjects(items.map((i) => i.root), true);
  let o = hits[0]?.object;
  while (o && !o.userData.item) o = o.parent;
  return o ? o.userData.item : null;
}

const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);

canvas.addEventListener('pointerdown', (e) => {
  canvas.setPointerCapture(e.pointerId);
  pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
  aim(e);

  if (pointers.size === 2 && selected) {
    const [a, b] = [...pointers.values()];
    pinch = { d: dist(a, b), s: selected.target.s };
    drag = null;
    return;
  }

  const it = itemUnderPointer();
  if (!it) {
    select(null);
    drag = null;
    return;
  }
  select(it);
  const rotating = e.button === 2 || e.shiftKey;
  drag = {
    it, rotating, pending: true,
    x0: e.clientX, y0: e.clientY, rx: it.target.rx, ry: it.target.ry,
    plane: new THREE.Plane(new THREE.Vector3(0, 0, 1), -it.target.z),
    offset: null,
  };
  if (!rotating && ray.ray.intersectPlane(drag.plane, hit)) {
    drag.offset = new THREE.Vector3(it.target.x - hit.x, it.target.y - hit.y, 0);
  }
});

canvas.addEventListener('pointermove', (e) => {
  if (pointers.has(e.pointerId)) pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });

  if (pinch && pointers.size === 2 && selected) {
    const [a, b] = [...pointers.values()];
    selected.target.s = clamp(pinch.s * (dist(a, b) / pinch.d), 0.25, 4);
    return;
  }
  if (!drag) return;

  if (drag.pending) {
    if (Math.hypot(e.clientX - drag.x0, e.clientY - drag.y0) < 4) return;
    pushHistory(); // save the state from before the drag, once it really starts
    drag.pending = false;
  }

  const t = drag.it.target;
  if (drag.rotating) {
    t.ry = drag.ry + (e.clientX - drag.x0) * 0.01;
    t.rx = clamp(drag.rx + (e.clientY - drag.y0) * 0.01, -1.2, 1.2);
    return;
  }
  if (!drag.offset) return;
  aim(e);
  if (ray.ray.intersectPlane(drag.plane, hit)) {
    t.x = hit.x + drag.offset.x;
    t.y = hit.y + drag.offset.y;
    drag.it.root.position.set(t.x, t.y, t.z);
  }
});

const endPointer = (e) => {
  pointers.delete(e.pointerId);
  if (pointers.size < 2) pinch = null;
  if (pointers.size === 0) drag = null;
};
canvas.addEventListener('pointerup', endPointer);
canvas.addEventListener('pointercancel', endPointer);
canvas.addEventListener('contextmenu', (e) => e.preventDefault());

canvas.addEventListener('wheel', (e) => {
  e.preventDefault();
  aim(e);
  const it = itemUnderPointer() ?? selected;
  if (!it) return;
  select(it);
  it.target.s = clamp(it.target.s * (e.deltaY < 0 ? 1.08 : 0.92), 0.25, 4);
}, { passive: false });

window.addEventListener('keydown', (e) => {
  if (e.target.tagName === 'INPUT') return;
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') {
    e.preventDefault();
    run('תבטל');
    return;
  }
  if (e.key === 'Escape') select(null);
  if (!selected) return;
  if (e.key === 'Delete' || e.key === 'Backspace') {
    pushHistory();
    remove(selected);
    return;
  }
  const arrows = { ArrowLeft: 'שמאלה', ArrowRight: 'ימינה', ArrowUp: 'למעלה', ArrowDown: 'למטה' };
  if (arrows[e.key]) {
    e.preventDefault();
    run(arrows[e.key]);
  }
});

// ---------- camera, photo, voice ----------
async function startCamera() {
  try {
    video.srcObject = await navigator.mediaDevices.getUserMedia({
      video: { width: { ideal: 1280 }, height: { ideal: 720 }, facingMode: 'user' },
      audio: false,
    });
    await video.play();
    $('start').hidden = true;
    say('המצלמה פועלת. לחץ 🎤 ותגיד מה לצייר');
  } catch (err) {
    say(err.name === 'NotAllowedError' ? 'צריך לאשר גישה למצלמה' : 'לא הצלחתי לפתוח את המצלמה: ' + err.message, 'warn');
  }
}

function snap() {
  renderer.render(scene, camera);
  const out = document.createElement('canvas');
  out.width = canvas.width;
  out.height = canvas.height;
  const g = out.getContext('2d');
  if (video.videoWidth) {
    // same mirrored, cover-cropped picture the user sees
    const k = Math.max(out.width / video.videoWidth, out.height / video.videoHeight);
    const w = video.videoWidth * k, h = video.videoHeight * k;
    g.save();
    g.translate(out.width, 0);
    g.scale(-1, 1);
    g.drawImage(video, (out.width - w) / 2, (out.height - h) / 2, w, h);
    g.restore();
  }
  g.drawImage(canvas, 0, 0);

  flashEl.classList.remove('go');
  void flashEl.offsetWidth;
  flashEl.classList.add('go');

  out.toBlob((blob) => {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `magic-camera-${Date.now()}.png`;
    a.click();
  });
  return say('צולם! התמונה ירדה למחשב');
}

const SpeechRec = window.SpeechRecognition || window.webkitSpeechRecognition;
let rec = null;
let listening = false;

function setMic(on) {
  micBtn.classList.toggle('on', on);
  micBtn.textContent = on ? '⏹ עצור' : '🎤 דבר';
}

function toggleMic() {
  if (!SpeechRec) return say('הדפדפן לא תומך בזיהוי דיבור. פתח ב-Chrome או Edge', 'warn');
  if (listening) {
    listening = false;
    rec.stop();
    setMic(false);
    heardEl.textContent = '';
    return say('הדיבור כבוי');
  }
  rec = new SpeechRec();
  rec.lang = 'he-IL';
  rec.continuous = true;
  rec.interimResults = true;
  rec.onresult = (e) => {
    let interim = '';
    for (let i = e.resultIndex; i < e.results.length; i++) {
      const r = e.results[i];
      if (r.isFinal) {
        const said = r[0].transcript.trim();
        heardEl.textContent = said;
        run(said);
      } else {
        interim += r[0].transcript;
      }
    }
    if (interim) heardEl.textContent = interim + ' …';
  };
  rec.onerror = (e) => {
    if (e.error === 'no-speech' || e.error === 'aborted') return;
    const msg = {
      'not-allowed': 'אין הרשאה למיקרופון',
      network: 'זיהוי הדיבור דורש אינטרנט',
      'audio-capture': 'לא נמצא מיקרופון',
    }[e.error] ?? 'שגיאה בזיהוי הדיבור: ' + e.error;
    listening = false;
    setMic(false);
    say(msg, 'warn');
  };
  rec.onend = () => {
    if (listening) {
      try { rec.start(); } catch { /* already running */ }
    }
  };
  listening = true;
  rec.start();
  setMic(true);
  say('מקשיב... תגיד למשל "טלפון אנדרואיד"');
}

// ---------- buttons ----------
$('btnCam').onclick = startCamera;
micBtn.onclick = toggleMic;
$('btnSnap').onclick = () => run('צלם');
$('btnUndo').onclick = () => run('תבטל');
$('btnClear').onclick = () => run('נקה הכל');
$('form').onsubmit = (e) => {
  e.preventDefault();
  const t = $('text').value.trim();
  if (t) run(t);
  $('text').value = '';
};

// ---------- render loop ----------
function frame() {
  for (const it of items) {
    const r = it.root, t = it.target;
    r.position.x += (t.x - r.position.x) * 0.2;
    r.position.y += (t.y - r.position.y) * 0.2;
    r.position.z += (t.z - r.position.z) * 0.2;
    r.scale.setScalar(r.scale.x + (t.s - r.scale.x) * 0.2);
    r.rotation.y += (t.ry - r.rotation.y) * 0.15;
    r.rotation.x += (t.rx - r.rotation.x) * 0.15;
  }
  if (selected) selBox.update();
  renderer.render(scene, camera);
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);

// used by the tests
window.app = { run, spawn, items, parse };
