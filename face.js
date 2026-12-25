import * as THREE from './vendor/three.module.min.js';

// MediaPipe Face Mesh landmark numbers used for the head pose.
const RIGHT_EYE_OUTER = 33;
const LEFT_EYE_OUTER = 263;
const FOREHEAD = 10;
const CHIN = 152;

// Where each kind of object sits on a face, in units of the distance between the outer eye corners.
// up / fwd: offset along the head's up and forward directions.  s: default size on the head.
export const ATTACH = {
  hat: { up: 0.95, fwd: 0, s: 0.9 },
  crown: { up: 1.0, fwd: 0, s: 0.9 },
  glasses: { up: 0, fwd: 0.25, s: 0.7 },
};
export const DEFAULT_ATTACH = { up: 1.2, fwd: 0, s: 0.5 };
export const attachFor = (kind) => ATTACH[kind] ?? DEFAULT_ATTACH;

// These kinds go on the head as soon as they are added.
export const HEAD_KINDS = new Set(['hat', 'crown', 'glasses']);

export const EYE_RIGHT = RIGHT_EYE_OUTER;
export const EYE_LEFT = LEFT_EYE_OUTER;

// Orientation of the head as a quaternion, in scene axes (x right, y up, z towards the viewer).
// lm: 468+ landmarks, x and y in 0..1 of the video frame, z about the same scale as x.
// vw, vh: video size in pixels.
export function headQuaternion(lm, vw, vh) {
  // Same mirrored, scene-like axes as the picture on the screen.
  const P = (i) => new THREE.Vector3(-lm[i].x * vw, -lm[i].y * vh, -lm[i].z * vw);

  const across = P(LEFT_EYE_OUTER).sub(P(RIGHT_EYE_OUTER)).normalize();
  const up = P(FOREHEAD).sub(P(CHIN));
  up.sub(across.clone().multiplyScalar(up.dot(across))).normalize();

  const x = across.clone();
  const z = new THREE.Vector3().crossVectors(x, up);
  if (z.z < 0) {
    // the face points away from the viewer, so flip the frame to face them
    x.negate();
    z.negate();
  }
  const m = new THREE.Matrix4().makeBasis(x, up, z);
  return new THREE.Quaternion().setFromRotationMatrix(m);
}
