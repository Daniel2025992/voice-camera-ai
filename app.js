import * as THREE from './vendor/three.module.min.js';
import { RoomEnvironment } from './vendor/addons/RoomEnvironment.js';
import { buildObject, recolor } from './objects.js';
import { parse, KIND_NAMES } from './voice.js';
import { headQuaternion, attachFor, HEAD_KINDS, EYE_RIGHT, EYE_LEFT } from './face.js';

const $ = (id) => document.getElementById(id);
const canvas = $('scene');
const video = $('cam');
const statusEl = $('status');
const heardEl = $('heard');
const flashEl = $('flash');
const micBtn = $('btnMic');

const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
const EYE_WORLD = 1.0; // distance between the outer eye corners, in scene units

// ---------- scene ----------
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.05;

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(45, 1, 0.1, 100);
camera.position.set(0, 0, 9);

// A soft studio reflection map, so metal, gold and glossy plastic look real.
const pmrem = new THREE.PMREMGenerator(renderer);
scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;

scene.add(new THREE.HemisphereLight(0xffffff, 0x556688, 0.6));
const key = new THREE.DirectionalLight(0xffffff, 1.7);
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

// Invisible head: it only writes depth, so parts of objects behind the head are hidden
// while the video behind it still shows. It is placed on the face every frame (see frame()).
const HEAD = { up: -0.1, fwd: -0.9, sx: 0.85, sy: 1.15, sz: 0.95 };
const headMask = new THREE.Mesh(new THREE.SphereGeometry(1, 40, 28), new THREE.MeshBasicMaterial({ colorWrite: false }));
headMask.scale.set(HEAD.sx, HEAD.sy, HEAD.sz);
headMask.visible = false;
scene.add(headMask);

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

// s is the absolute size on screen. attach: the object follows the face when one is visible.
function spawn(kind, { x = 0, y = 0, z = 0, s = 1, rx = 0, ry = 0, rz = 0, color = null, pop = true, attach = false } = {}) {
  const root = buildObject(kind);
  const item = { id: nextId++, kind, root, color, attach, target: { x, y, z, s, rx, ry, rz, q: null } };
  root.userData.item = item;
  root.position.set(x, y, z);
  root.rotation.set(rx, ry, rz);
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

function attachItem(it) {
  it.attach = true;
  it.target.s = attachFor(it.kind).s; // default size on the head
  it.target.q = null;
}

// Keeps the current size and pose, so it does not jump when it leaves the head.
function detachItem(it) {
  if (!it.attach) return false;
  const e = new THREE.Euler().setFromQuaternion(it.root.quaternion);
  Object.assign(it.target, { rx: e.x, ry: e.y, rz: e.z, q: null });
  it.attach = false;
  return true;
}

const snapshot = () => items.map((i) => {
  const { q, ...t } = i.target;
  return { kind: i.kind, color: i.color, attach: i.attach, t };
});

function pushHistory() {
  history.push(snapshot());
  if (history.length > 60) history.shift();
}

function restore(snap) {
  [...items].forEach(remove);
  for (const s of snap) spawn(s.kind, { ...s.t, color: s.color, attach: s.attach, pop: false });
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

// Adds objects. Head objects (hat, crown, glasses) go on the head when a face is visible.
function addKinds(kinds, { color = null, size = 1, head = false } = {}) {
  let last = null;
  for (const kind of kinds) {
    const attach = head || HEAD_KINDS.has(kind);
    const s = attach ? attachFor(kind).s * size : size;
    last = spawn(kind, { ...freeSpot(), s, color, attach });
  }
  return last;
}

// ---------- face tracking ----------
let face = null;          // { eyeMid: Vector3, quat: Quaternion } while a face is in view
let faceMesh = null;
let faceBusy = false;
let faceAnnounced = false;

// Video pixel (0..1) to screen pixels. The picture is cover-cropped and mirrored by CSS.
function videoToScreen(nx, ny) {
  const W = window.innerWidth, H = window.innerHeight;
  const vw = video.videoWidth, vh = video.videoHeight;
  const k = Math.max(W / vw, H / vh);
  const ox = (W - vw * k) / 2, oy = (H - vh * k) / 2;
  return { x: W - (ox + nx * vw * k), y: oy + ny * vh * k };
}

// Where a point on the screen is in the scene, on the plane at depth z.
function screenToWorldAt(sx, sy, z) {
  const ndc = new THREE.Vector2((sx / window.innerWidth) * 2 - 1, -(sy / window.innerHeight) * 2 + 1);
  ray.setFromCamera(ndc, camera);
  const out = new THREE.Vector3();
  ray.ray.intersectPlane(new THREE.Plane(new THREE.Vector3(0, 0, 1), -z), out);
  return out;
}

function onFaceResults(results) {
  const lm = results.multiFaceLandmarks?.[0];
  if (!lm || !video.videoWidth) {
    face = null;
    return;
  }
  const a = videoToScreen(lm[EYE_RIGHT].x, lm[EYE_RIGHT].y);
  const b = videoToScreen(lm[EYE_LEFT].x, lm[EYE_LEFT].y);
  const eyePx = Math.hypot(a.x - b.x, a.y - b.y);
  if (eyePx < 4) {
    face = null;
    return;
  }

  // How far away the face is: the eyes must look EYE_WORLD apart on screen.
  const tanHalf = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
  const distance = (EYE_WORLD * window.innerHeight) / (2 * tanHalf * eyePx);
  const z = camera.position.z - distance;
  const mid = videoToScreen((lm[EYE_RIGHT].x + lm[EYE_LEFT].x) / 2, (lm[EYE_RIGHT].y + lm[EYE_LEFT].y) / 2);
  const eyeMid = screenToWorldAt(mid.x, mid.y, z);
  const quat = headQuaternion(lm, video.videoWidth, video.videoHeight);

  if (face) {
    face.eyeMid.lerp(eyeMid, 0.5);
    face.quat.slerp(quat, 0.5);
  } else {
    face = { eyeMid, quat };
  }
  if (!faceAnnounced) {
    faceAnnounced = true;
    say('זיהיתי פנים. כובע, כתר ומשקפיים יושבים על הראש');
  }
}

async function faceLoop() {
  if (faceMesh && !faceBusy && video.readyState >= 2) {
    faceBusy = true;
    try {
      await faceMesh.send({ image: video });
    } catch (err) {
      console.error('face tracking:', err);
    }
    faceBusy = false;
  }
  requestAnimationFrame(faceLoop);
}

function startFaceTracking() {
  if (faceMesh) return;
  if (!window.FaceMesh) {
    say('זיהוי הפנים לא נטען. בדוק שתיקיית vendor/mediapipe קיימת', 'warn');
    return;
  }
  faceMesh = new window.FaceMesh({ locateFile: (f) => `./vendor/mediapipe/${f}` });
  faceMesh.setOptions({ maxNumFaces: 1, refineLandmarks: false, minDetectionConfidence: 0.5, minTrackingConfidence: 0.5 });
  faceMesh.onResults(onFaceResults);
  requestAnimationFrame(faceLoop);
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

    case 'detach': {
      const it = pick(cmd.kind);
      if (!it) return nothing(cmd.kind);
      if (!it.attach) return say('הוא לא על הראש');
      pushHistory();
      detachItem(it);
      select(it);
      return say('הורדתי מהראש');
    }

    case 'delete': {
      const it = pick(cmd.kind);
      if (!it) return nothing(cmd.kind);
      pushHistory();
      remove(it);
      return say('נמחק');
    }

    case 'attach': {
      const it = cmd.kind ? pick(cmd.kind) : selected ?? items.at(-1) ?? null;
      if (it) {
        pushHistory();
        attachItem(it);
        select(it);
        return say(face ? 'שמתי על הראש' : 'הוא ייצמד לראש כשיזוהו פנים');
      }
      if (cmd.kinds?.length) {
        pushHistory();
        const last = addKinds(cmd.kinds, { color: cmd.color, size: cmd.size, head: true });
        select(last);
        return say(face ? `הוספתי על הראש: ${KIND_NAMES[cmd.kinds[0]]}` : 'הוספתי. ייצמד לראש כשיזוהו פנים');
      }
      return say('אין מה לשים על הראש. הוסף משהו קודם', 'warn');
    }

    case 'add': {
      pushHistory();
      const last = addKinds(cmd.kinds, { color: cmd.color, size: cmd.size });
      select(last);
      const names = cmd.kinds.map((k) => KIND_NAMES[k]).join(' ו');
      return say(`הוספתי: ${names}`);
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
      if (it.attach) detachItem(it);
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
      if (it.attach) detachItem(it);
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
  drag = {
    it, rotating: e.button === 2 || e.shiftKey, pending: true,
    x0: e.clientX, y0: e.clientY, rx: it.target.rx, ry: it.target.ry,
    plane: new THREE.Plane(new THREE.Vector3(0, 0, 1), -it.target.z),
    offset: null,
  };
  if (!drag.rotating && ray.ray.intersectPlane(drag.plane, hit)) {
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
    if (drag.it.attach) {
      // moving or turning an object takes it off the head
      detachItem(drag.it);
      drag.rx = drag.it.target.rx;
      drag.ry = drag.it.target.ry;
    }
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
    say('המצלמה פועלת. טוען זיהוי פנים...');
    startFaceTracking();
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
  say('מקשיב... תגיד למשל "כובע" או "טלפון אנדרואיד"');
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
const _up = new THREE.Vector3();
const _fwd = new THREE.Vector3();

function frame() {
  headMask.visible = !!face;
  if (face) {
    _up.set(0, 1, 0).applyQuaternion(face.quat);
    _fwd.set(0, 0, 1).applyQuaternion(face.quat);
    headMask.position.copy(face.eyeMid).addScaledVector(_up, HEAD.up).addScaledVector(_fwd, HEAD.fwd);
    headMask.quaternion.copy(face.quat);
    for (const it of items) {
      if (!it.attach) continue;
      const a = attachFor(it.kind);
      const p = face.eyeMid.clone().addScaledVector(_up, a.up).addScaledVector(_fwd, a.fwd);
      Object.assign(it.target, { x: p.x, y: p.y, z: p.z, q: face.quat });
    }
  }

  for (const it of items) {
    const r = it.root, t = it.target;
    r.position.x += (t.x - r.position.x) * 0.25;
    r.position.y += (t.y - r.position.y) * 0.25;
    r.position.z += (t.z - r.position.z) * 0.25;
    r.scale.setScalar(r.scale.x + (t.s - r.scale.x) * 0.2);
    if (it.attach && t.q) {
      r.quaternion.slerp(t.q, 0.3);
    } else {
      r.rotation.x += (t.rx - r.rotation.x) * 0.15;
      r.rotation.y += (t.ry - r.rotation.y) * 0.15;
      r.rotation.z += (t.rz - r.rotation.z) * 0.15;
    }
  }

  if (selected) selBox.update();
  renderer.render(scene, camera);
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);

// used by the tests
window.app = { run, spawn, items, parse, camera, get face() { return face; } };
