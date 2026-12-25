import * as THREE from './vendor/three.module.min.js';

// Every object is built from simple 3D parts. Add a new one by writing a function
// that returns a THREE.Group, then adding it to BUILDERS at the bottom.

const V = (x, y, z) => new THREE.Vector3(x, y, z);
const std = (color, o = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.5, metalness: 0.05, ...o });
const glow = (color, intensity = 0.9) =>
  new THREE.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: intensity, roughness: 0.4 });
const sph = (r, seg = 28) => new THREE.SphereGeometry(r, seg, Math.round(seg * 0.75));

// keep: this part keeps its own colour when the user recolours the object
function part(group, geo, material, { p = [0, 0, 0], r = [0, 0, 0], s = [1, 1, 1], keep = false, cast = true } = {}) {
  const m = new THREE.Mesh(geo, material);
  m.position.set(...p);
  m.rotation.set(...r);
  m.scale.set(...s);
  m.castShadow = cast;
  m.userData.keep = keep;
  group.add(m);
  return m;
}

// ---------- shapes ----------
function roundRect(w, h, r) {
  const s = new THREE.Shape();
  const x = -w / 2, y = -h / 2;
  s.moveTo(x + r, y);
  s.lineTo(x + w - r, y);
  s.quadraticCurveTo(x + w, y, x + w, y + r);
  s.lineTo(x + w, y + h - r);
  s.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  s.lineTo(x + r, y + h);
  s.quadraticCurveTo(x, y + h, x, y + h - r);
  s.lineTo(x, y + r);
  s.quadraticCurveTo(x, y, x + r, y);
  return s;
}

// A flat shape with a soft bevel, centred on z = 0.
function extrude(shape, depth, bevel = 0.04) {
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth, bevelEnabled: true, bevelSize: bevel, bevelThickness: bevel, bevelSegments: 4, curveSegments: 16,
  });
  geo.translate(0, 0, -depth / 2);
  return geo;
}

// A flat plane shaped like a rounded rectangle, with UVs 0..1 so a texture fits it.
function screenGeo(w, h, r) {
  const geo = new THREE.ShapeGeometry(roundRect(w, h, r), 12);
  const pos = geo.attributes.position, uv = geo.attributes.uv;
  for (let i = 0; i < pos.count; i++) uv.setXY(i, pos.getX(i) / w + 0.5, pos.getY(i) / h + 0.5);
  return geo;
}

// Android-style home screen, drawn on a canvas and used as the phone's screen.
function androidTexture() {
  const W = 360, H = 780;
  const c = document.createElement('canvas');
  c.width = W;
  c.height = H;
  const g = c.getContext('2d');

  const bg = g.createLinearGradient(0, 0, 0, H);
  bg.addColorStop(0, '#1e3a8a');
  bg.addColorStop(0.5, '#6d28d9');
  bg.addColorStop(1, '#db2777');
  g.fillStyle = bg;
  g.fillRect(0, 0, W, H);

  const rr = (x, y, w, h, r, fill) => {
    g.fillStyle = fill;
    g.beginPath();
    g.roundRect(x, y, w, h, r);
    g.fill();
  };

  const now = new Date();
  const hm = now.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });
  g.fillStyle = '#fff';
  g.textBaseline = 'middle';
  g.font = '600 20px system-ui, Arial';
  g.textAlign = 'left';
  g.fillText(hm, 20, 24);
  g.textAlign = 'right';
  g.fillText('5G  87%', W - 20, 24);

  rr(20, 60, W - 40, 150, 26, 'rgba(255,255,255,0.18)');
  g.textAlign = 'left';
  g.font = '300 96px system-ui, Arial';
  g.fillText(hm, 36, 134);
  g.font = '500 22px system-ui, Arial';
  g.fillText(now.toLocaleDateString('he-IL', { weekday: 'long', day: 'numeric', month: 'long' }), 40, 186);

  rr(20, 240, W - 40, 56, 28, '#ffffff');
  g.font = '700 26px Arial';
  g.fillStyle = '#4285f4';
  g.fillText('G', 40, 268);
  g.font = '400 20px system-ui, Arial';
  g.fillStyle = '#777';
  g.fillText('חיפוש', 80, 268);

  const apps = [
    ['📷', 'מצלמה', '#374151'], ['💬', 'הודעות', '#10b981'], ['🎵', 'מוזיקה', '#f43f5e'], ['🗺️', 'מפות', '#22c55e'],
    ['⚙️', 'הגדרות', '#64748b'], ['🎮', 'משחקים', '#8b5cf6'], ['📞', 'טלפון', '#16a34a'], ['🌐', 'דפדפן', '#0ea5e9'],
    ['📁', 'קבצים', '#f59e0b'], ['📧', 'מייל', '#ef4444'], ['🛒', 'חנות', '#06b6d4'], ['📺', 'יוטיוב', '#dc2626'],
    ['🧭', 'מצפן', '#14b8a6'], ['📝', 'פתקים', '#eab308'], ['⏰', 'שעון', '#334155'], ['🖼️', 'גלריה', '#ec4899'],
  ];
  apps.forEach(([icon, label, color], i) => {
    const cx = 20 + ((W - 40) / 4) * (i % 4 + 0.5);
    const cy = 350 + Math.floor(i / 4) * 92;
    rr(cx - 30, cy - 30, 60, 60, 16, color);
    g.textAlign = 'center';
    g.font = '28px "Segoe UI Emoji", "Apple Color Emoji", sans-serif';
    g.fillStyle = '#fff';
    g.fillText(icon, cx, cy + 1);
    g.font = '500 15px system-ui, Arial';
    g.fillText(label, cx, cy + 46);
  });

  rr(20, 690, W - 40, 74, 30, 'rgba(255,255,255,0.22)');
  ['📞', '💬', '🌐', '📷'].forEach((icon, k) => {
    g.font = '30px "Segoe UI Emoji", "Apple Color Emoji", sans-serif';
    g.fillText(icon, 20 + ((W - 40) / 4) * (k + 0.5), 727);
  });

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

// ---------- objects ----------
function phone() {
  const g = new THREE.Group();
  const W = 1.1, H = 2.3, D = 0.1, B = 0.03;
  const front = D / 2 + B;
  part(g, extrude(roundRect(W, H, 0.18), D, B), std(0x1c1e26, { roughness: 0.25, metalness: 0.4 }));

  const screen = new THREE.Mesh(
    screenGeo(W * 0.9, H * 0.94, 0.12),
    new THREE.MeshBasicMaterial({ map: androidTexture(), toneMapped: false }),
  );
  screen.position.z = front + 0.002;
  screen.userData.keep = true;
  screen.castShadow = false;
  g.add(screen);

  // camera bump on the back
  part(g, extrude(roundRect(0.46, 0.46, 0.12), 0.03, 0.02), std(0x111111, { roughness: 0.2, metalness: 0.5 }), {
    p: [-0.2, 0.75, -front - 0.02], keep: true,
  });
  for (const [x, y] of [[-0.32, 0.85], [-0.1, 0.85], [-0.1, 0.65]]) {
    part(g, new THREE.CylinderGeometry(0.06, 0.06, 0.02, 24), std(0x2b2d44, { metalness: 0.8, roughness: 0.2 }), {
      p: [x, y, -front - 0.05], r: [Math.PI / 2, 0, 0], keep: true,
    });
  }
  return g;
}

function hat() {
  const g = new THREE.Group();
  const black = () => std(0x141414, { roughness: 0.35, metalness: 0.1 });
  part(g, new THREE.CylinderGeometry(0.95, 0.95, 0.07, 48), black(), { p: [0, 0.1, 0] });
  part(g, new THREE.CylinderGeometry(0.5, 0.52, 1.05, 48), black(), { p: [0, 0.65, 0] });
  part(g, new THREE.CylinderGeometry(0.53, 0.53, 0.16, 48), std(0xd7263d), { p: [0, 0.23, 0], keep: true });
  return g;
}

function crown() {
  const g = new THREE.Group();
  const gold = () => std(0xf5c542, { roughness: 0.25, metalness: 0.9 });
  part(g, new THREE.CylinderGeometry(0.85, 0.9, 0.5, 48), gold(), { p: [0, 0, 0] });
  const gems = [0xe53935, 0x1e88e5, 0x43a047, 0xe53935, 0x1e88e5];
  for (let k = 0; k < 5; k++) {
    const a = (k / 5) * Math.PI * 2;
    part(g, new THREE.ConeGeometry(0.2, 0.7, 24), gold(), { p: [Math.cos(a) * 0.82, 0.6, Math.sin(a) * 0.82] });
    const b = a + Math.PI / 5;
    part(g, sph(0.09, 16), std(gems[k], { roughness: 0.1, metalness: 0.3 }), {
      p: [Math.cos(b) * 0.9, 0, Math.sin(b) * 0.9], keep: true,
    });
  }
  return g;
}

function glasses() {
  const g = new THREE.Group();
  const frame = () => std(0x111111, { roughness: 0.3, metalness: 0.4 });
  const lens = () => new THREE.MeshStandardMaterial({ color: 0x8fd8ff, transparent: true, opacity: 0.35, roughness: 0.05, metalness: 0.2 });
  for (const sx of [-1, 1]) {
    part(g, new THREE.TorusGeometry(0.42, 0.05, 16, 48), frame(), { p: [sx * 0.5, 0, 0] });
    part(g, new THREE.CircleGeometry(0.4, 40), lens(), { p: [sx * 0.5, 0, 0.01], keep: true, cast: false });
    part(g, new THREE.BoxGeometry(0.05, 0.05, 1.4), frame(), { p: [sx * 0.95, 0.1, -0.6] });
  }
  part(g, new THREE.CylinderGeometry(0.035, 0.035, 0.2, 12), frame(), { p: [0, 0.12, 0], r: [0, 0, Math.PI / 2] });
  return g;
}

function cat() {
  const g = new THREE.Group();
  const fur = () => std(0xff9a4a, { roughness: 0.85 });
  part(g, sph(0.6), fur(), { p: [0, -0.35, 0], s: [1, 0.9, 0.9] });
  part(g, sph(0.5), fur(), { p: [0, 0.35, 0.05] });
  for (const sx of [-1, 1]) {
    part(g, new THREE.ConeGeometry(0.2, 0.42, 32), fur(), { p: [sx * 0.28, 0.85, 0], r: [0, 0, -sx * 0.22] });
    part(g, new THREE.CapsuleGeometry(0.1, 0.25, 6, 14), fur(), { p: [sx * 0.3, -0.95, 0.25] });
    part(g, new THREE.CapsuleGeometry(0.1, 0.25, 6, 14), fur(), { p: [sx * 0.3, -0.95, -0.2] });
    part(g, sph(0.13, 20), std(0xffffff, { roughness: 0.3 }), { p: [sx * 0.2, 0.42, 0.44], keep: true });
    part(g, sph(0.075, 16), std(0x111111, { roughness: 0.2 }), { p: [sx * 0.2, 0.42, 0.53], keep: true });
    for (const k of [-1, 0, 1]) {
      part(g, new THREE.CylinderGeometry(0.012, 0.012, 0.7, 6), std(0xffffff), {
        p: [sx * 0.55, 0.3 + k * 0.1, 0.48], r: [k * 0.1, 0, -sx * Math.PI / 2], keep: true,
      });
    }
  }
  part(g, sph(0.06, 16), std(0xff6fa0), { p: [0, 0.3, 0.55], keep: true });
  const tail = new THREE.CatmullRomCurve3([V(0, -0.7, -0.4), V(0.5, -0.8, -0.9), V(1, -0.35, -0.9), V(1, 0.2, -0.6)]);
  part(g, new THREE.TubeGeometry(tail, 40, 0.07, 14), fur(), {});
  return g;
}

function dog() {
  const g = new THREE.Group();
  const coat = () => std(0xb7793f, { roughness: 0.85 });
  part(g, sph(0.6), coat(), { p: [0, -0.35, 0], s: [1, 0.9, 0.9] });
  part(g, sph(0.5), coat(), { p: [0, 0.35, 0.05] });
  part(g, sph(0.27), std(0xf1d4a6, { roughness: 0.8 }), { p: [0, 0.2, 0.46], s: [1, 0.8, 1.2] });
  part(g, sph(0.1, 16), std(0x111111, { roughness: 0.2 }), { p: [0, 0.27, 0.7], keep: true });
  for (const sx of [-1, 1]) {
    part(g, sph(0.2, 24), coat(), { p: [sx * 0.42, 0.25, 0.02], s: [0.7, 1.5, 0.5], r: [0, 0, -sx * 0.2] });
    part(g, new THREE.CapsuleGeometry(0.11, 0.25, 6, 14), coat(), { p: [sx * 0.3, -0.95, 0.25] });
    part(g, new THREE.CapsuleGeometry(0.11, 0.25, 6, 14), coat(), { p: [sx * 0.3, -0.95, -0.2] });
    part(g, sph(0.08, 16), std(0x111111, { roughness: 0.2 }), { p: [sx * 0.2, 0.45, 0.45], keep: true });
    part(g, sph(0.025, 10), std(0xffffff), { p: [sx * 0.22, 0.48, 0.52], keep: true });
  }
  const tail = new THREE.CatmullRomCurve3([V(0, -0.4, -0.5), V(0.4, -0.2, -0.85), V(0.6, 0.25, -0.8), V(0.55, 0.6, -0.6)]);
  part(g, new THREE.TubeGeometry(tail, 40, 0.09, 14), coat(), {});
  return g;
}

function car() {
  const g = new THREE.Group();
  part(g, new THREE.BoxGeometry(2.0, 0.55, 1.0), std(0xe53935, { roughness: 0.3, metalness: 0.35 }), { p: [0, 0.45, 0] });
  part(g, new THREE.BoxGeometry(1.0, 0.5, 0.86), std(0x9ad7ff, { roughness: 0.1, metalness: 0.6 }), { p: [-0.1, 0.95, 0], keep: true });
  part(g, new THREE.BoxGeometry(1.1, 0.08, 0.9), std(0xe53935, { roughness: 0.3, metalness: 0.35 }), { p: [-0.1, 1.23, 0] });
  for (const x of [-0.62, 0.62]) {
    for (const z of [-0.5, 0.5]) {
      part(g, new THREE.CylinderGeometry(0.26, 0.26, 0.22, 28), std(0x151515, { roughness: 0.9 }), { p: [x, 0.26, z], r: [Math.PI / 2, 0, 0], keep: true });
      part(g, new THREE.CylinderGeometry(0.12, 0.12, 0.24, 20), std(0xcfd8dc, { metalness: 0.8, roughness: 0.3 }), { p: [x, 0.26, z], r: [Math.PI / 2, 0, 0], keep: true });
    }
  }
  for (const z of [-0.32, 0.32]) {
    part(g, sph(0.08, 16), glow(0xfff176, 1.2), { p: [1.0, 0.5, z], keep: true });
    part(g, sph(0.08, 16), glow(0xff3b3b, 0.9), { p: [-1.0, 0.5, z], keep: true });
  }
  return g;
}

function heart() {
  const s = new THREE.Shape();
  for (let i = 0; i <= 90; i++) {
    const t = (i / 90) * Math.PI * 2;
    const x = 16 * Math.sin(t) ** 3;
    const y = 13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t);
    if (i === 0) s.moveTo(x / 10, y / 10 + 0.6);
    else s.lineTo(x / 10, y / 10 + 0.6);
  }
  const g = new THREE.Group();
  part(g, extrude(s, 0.35, 0.08), std(0xff2d6f, { roughness: 0.3 }));
  return g;
}

function star() {
  const s = new THREE.Shape();
  for (let i = 0; i <= 10; i++) {
    const r = i % 2 ? 0.45 : 1;
    const a = Math.PI / 2 + (i * Math.PI) / 5;
    if (i === 0) s.moveTo(Math.cos(a) * r, Math.sin(a) * r);
    else s.lineTo(Math.cos(a) * r, Math.sin(a) * r);
  }
  const g = new THREE.Group();
  part(g, extrude(s, 0.3, 0.08), std(0xffc233, { roughness: 0.25, metalness: 0.3 }));
  return g;
}

function sun() {
  const g = new THREE.Group();
  part(g, sph(0.85, 32), glow(0xffc233, 0.6), { cast: false });
  for (let k = 0; k < 12; k++) {
    const a = (k / 12) * Math.PI * 2;
    part(g, new THREE.ConeGeometry(0.16, 0.6, 16), glow(0xffc233, 0.6), {
      p: [Math.cos(a) * 1.35, Math.sin(a) * 1.35, 0], r: [0, 0, a - Math.PI / 2],
    });
  }
  return g;
}

function moon() {
  const g = new THREE.Group();
  part(g, sph(0.95, 40), std(0xe8e8f0, { roughness: 0.9 }));
  for (const [x, y, z] of [[0.3, 0.4, 0.9], [-0.5, -0.2, 0.8], [0.1, -0.6, 0.8], [-0.2, 0.6, 0.75], [0.6, -0.3, 0.6]]) {
    const v = V(x, y, z).normalize().multiplyScalar(0.92);
    part(g, sph(0.17, 16), std(0xc4c4d0, { roughness: 1 }), { p: [v.x, v.y, v.z] });
  }
  return g;
}

function balloon() {
  const g = new THREE.Group();
  part(g, sph(0.75, 32), std(0xff3d6e, { roughness: 0.3 }), { p: [0, 0.9, 0], s: [1, 1.15, 1] });
  part(g, new THREE.ConeGeometry(0.12, 0.25, 16), std(0xff3d6e), { p: [0, -0.1, 0], r: [Math.PI, 0, 0] });
  part(g, new THREE.CylinderGeometry(0.01, 0.01, 1.8, 6), std(0xffffff), { p: [0, -1.125, 0], keep: true });
  return g;
}

function gift() {
  const g = new THREE.Group();
  part(g, new THREE.BoxGeometry(1.1, 1.0, 1.1), std(0x7c4dff, { roughness: 0.5 }), { p: [0, 0.5, 0] });
  const ribbon = () => std(0xffd54f, { roughness: 0.3, metalness: 0.4 });
  part(g, new THREE.BoxGeometry(0.2, 1.04, 1.12), ribbon(), { p: [0, 0.5, 0], keep: true });
  part(g, new THREE.BoxGeometry(1.12, 1.04, 0.2), ribbon(), { p: [0, 0.5, 0], keep: true });
  for (const sx of [-1, 1]) {
    part(g, new THREE.TorusGeometry(0.2, 0.06, 12, 32), ribbon(), { p: [sx * 0.18, 1.2, 0], r: [0, 0, sx * 0.6], keep: true });
  }
  return g;
}

function tree() {
  const g = new THREE.Group();
  part(g, new THREE.CylinderGeometry(0.2, 0.28, 1.0, 20), std(0x8d5a2b, { roughness: 0.9 }), { p: [0, 0.5, 0] });
  part(g, new THREE.ConeGeometry(0.95, 1.4, 32), std(0x2e9e4f), { p: [0, 1.5, 0] });
  part(g, new THREE.ConeGeometry(0.72, 1.2, 32), std(0x2e9e4f), { p: [0, 2.2, 0] });
  part(g, new THREE.ConeGeometry(0.45, 1.0, 32), std(0x35b05a), { p: [0, 2.8, 0] });
  return g;
}

function rocket() {
  const g = new THREE.Group();
  part(g, new THREE.CylinderGeometry(0.3, 0.3, 1.6, 40), std(0xf1f5f9, { roughness: 0.35, metalness: 0.2 }), { p: [0, 0.8, 0] });
  part(g, new THREE.ConeGeometry(0.3, 0.7, 40), std(0xef4444), { p: [0, 2.15, 0] });
  part(g, sph(0.19, 24), std(0x0ea5e9, { roughness: 0.1, metalness: 0.6 }), { p: [0, 1.15, 0.28], keep: true });
  for (const [x, z, sx, sz] of [[0.33, 0, 0.1, 0.5], [-0.33, 0, 0.1, 0.5], [0, 0.33, 0.5, 0.1], [0, -0.33, 0.5, 0.1]]) {
    part(g, new THREE.BoxGeometry(1, 1, 1), std(0xef4444), { p: [x, 0.2, z], s: [sx, 0.7, sz] });
  }
  part(g, new THREE.ConeGeometry(0.22, 0.7, 24), glow(0xff8a00, 1.5), { p: [0, -0.35, 0], r: [Math.PI, 0, 0], keep: true, cast: false });
  return g;
}

function pizza() {
  const g = new THREE.Group();
  const s = new THREE.Shape();
  s.moveTo(-1, 0.9);
  s.lineTo(1, 0.9);
  s.lineTo(0, -1.4);
  s.closePath();
  part(g, extrude(s, 0.12, 0.03), std(0xf6c343, { roughness: 0.6 }));
  part(g, extrude(roundRect(2.1, 0.32, 0.14), 0.22, 0.05), std(0xc98b3d, { roughness: 0.8 }), { p: [0, 0.9, 0] });
  for (const [x, y] of [[-0.4, 0.2], [0.3, 0.1], [0, -0.5], [0.1, 0.55]]) {
    part(g, new THREE.CylinderGeometry(0.14, 0.14, 0.04, 28), std(0xd32f2f), { p: [x, y, 0.1], r: [Math.PI / 2, 0, 0], keep: true });
  }
  return g;
}

function icecream() {
  const g = new THREE.Group();
  part(g, new THREE.ConeGeometry(0.42, 1.1, 32), std(0xd8a35a, { roughness: 0.8 }), { p: [0, -0.4, 0], r: [Math.PI, 0, 0] });
  part(g, sph(0.5), std(0xff8fb1), { p: [0, 0.45, 0], s: [1, 0.9, 1] });
  part(g, sph(0.12, 16), std(0xe53935), { p: [0, 1.0, 0], keep: true });
  return g;
}

function ball() {
  const g = new THREE.Group();
  part(g, sph(0.9, 36), std(0xffffff, { roughness: 0.35 }));
  const phi = (1 + Math.sqrt(5)) / 2;
  const dirs = [
    [0, 1, phi], [0, -1, phi], [0, 1, -phi], [0, -1, -phi],
    [1, phi, 0], [-1, phi, 0], [1, -phi, 0], [-1, -phi, 0],
    [phi, 0, 1], [-phi, 0, 1], [phi, 0, -1], [-phi, 0, -1],
  ];
  for (const d of dirs) {
    const n = V(...d).normalize().multiplyScalar(0.9);
    part(g, new THREE.DodecahedronGeometry(0.26, 0), std(0x111111, { roughness: 0.5 }), { p: [n.x, n.y, n.z], keep: true });
  }
  return g;
}

function robot() {
  const g = new THREE.Group();
  const metal = () => std(0xc9d3dd, { roughness: 0.3, metalness: 0.7 });
  part(g, new THREE.BoxGeometry(1.0, 1.0, 0.8), metal(), { p: [0, 0.9, 0] });
  part(g, new THREE.BoxGeometry(0.4, 0.2, 0.4), metal(), { p: [0, 1.47, 0] });
  part(g, new THREE.BoxGeometry(1.2, 0.9, 0.9), metal(), { p: [0, 2.0, 0] });
  for (const sx of [-1, 1]) {
    part(g, sph(0.13, 20), glow(0x22d3ee, 1.2), { p: [sx * 0.26, 2.1, 0.46], keep: true });
    part(g, new THREE.BoxGeometry(0.22, 0.9, 0.22), metal(), { p: [sx * 0.62, 0.95, 0] });
    part(g, new THREE.BoxGeometry(0.3, 0.5, 0.4), metal(), { p: [sx * 0.25, 0.15, 0] });
  }
  part(g, new THREE.BoxGeometry(0.5, 0.08, 0.05), std(0x1f2937), { p: [0, 1.8, 0.46], keep: true });
  part(g, sph(0.08, 16), glow(0x34d399, 1.2), { p: [0, 1.1, 0.42], keep: true });
  part(g, new THREE.CylinderGeometry(0.03, 0.03, 0.5, 8), metal(), { p: [0, 2.7, 0] });
  part(g, sph(0.1, 16), glow(0xff3b3b, 1.2), { p: [0, 3.1, 0], keep: true });
  return g;
}

function diamond() {
  const g = new THREE.Group();
  part(
    g,
    new THREE.OctahedronGeometry(0.9, 0),
    new THREE.MeshStandardMaterial({ color: 0x7fe7ff, roughness: 0.08, metalness: 0.3, flatShading: true, emissive: 0x0b4f63, emissiveIntensity: 0.5 }),
    { s: [1, 1.35, 1] },
  );
  return g;
}

const BUILDERS = {
  phone, hat, crown, glasses, cat, dog, car, heart, star, sun, moon, balloon, gift,
  tree, rocket, pizza, icecream, ball, robot, diamond,
};

export function buildObject(kind) {
  return BUILDERS[kind]();
}

// Changes the colour of every part that is not marked "keep".
export function recolor(root, hex) {
  root.traverse((o) => {
    if (o.isMesh && !o.userData.keep && o.material?.color) o.material.color.set(hex);
  });
}
