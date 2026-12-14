// rig.js — small animation helpers shared by characters.js / reunion.js (no state, no scene access).
//   solveTwoBone  analytic 2-bone IK (arms, legs, cat legs): puts the END of `lower` on a world-space target.
//   flattenBone   keeps a foot level with the ground (world yaw only).
import * as THREE from 'three';
const DOWN = new THREE.Vector3(0, -1, 0);
const S = new THREE.Vector3(), D = new THREE.Vector3(), E = new THREE.Vector3(), P = new THREE.Vector3(), T = new THREE.Vector3();
const qp = new THREE.Quaternion(), qu = new THREE.Quaternion(), qd = new THREE.Quaternion(), eu = new THREE.Euler();

/**
 * @param upper  bone whose local -Y axis runs along the first segment (length l1)
 * @param lower  child of `upper` (positioned at (0,-l1,0)); its local -Y axis runs along the second segment (length l2)
 * @param target world position the end of the lower segment should reach (clamped to what the limb can reach)
 * @param pole   world DIRECTION the middle joint (elbow / knee) should bend towards
 * @returns the (possibly clamped) reach ratio 0..1+ (1 = fully stretched)
 */
export function solveTwoBone(upper, lower, l1, l2, target, pole) {
  const parent = upper.parent; parent.updateWorldMatrix(true, false);
  S.copy(upper.position).applyMatrix4(parent.matrixWorld);
  D.subVectors(target, S); const dist = Math.max(D.length(), 1e-6); D.multiplyScalar(1 / dist);
  const dc = Math.min(Math.max(dist, Math.abs(l1 - l2) + 1e-4), l1 + l2 - 1e-4);
  const a = (l1 * l1 - l2 * l2 + dc * dc) / (2 * dc), h = Math.sqrt(Math.max(0, l1 * l1 - a * a));
  P.copy(pole).addScaledVector(D, -pole.dot(D));
  if (P.lengthSq() < 1e-8) { P.set(0, 0, 1).addScaledVector(D, -D.z); if (P.lengthSq() < 1e-8) P.set(1, 0, 0); }
  P.normalize();
  E.copy(S).addScaledVector(D, a).addScaledVector(P, h);                         // middle joint (elbow / knee)
  parent.getWorldQuaternion(qp).invert();
  T.subVectors(E, S).normalize().applyQuaternion(qp);
  upper.quaternion.setFromUnitVectors(DOWN, T); upper.updateMatrixWorld(true);
  upper.getWorldQuaternion(qu).invert();
  T.subVectors(target, E).normalize().applyQuaternion(qu);
  lower.quaternion.setFromUnitVectors(DOWN, T); lower.updateMatrixWorld(true);
  return dist / (l1 + l2);
}

/** Orient `bone` so it faces world yaw `yaw` (+ optional pitch about its own X), independent of the leg above it. */
export function flattenBone(bone, yaw, pitch = 0) {
  bone.parent.updateWorldMatrix(true, false);
  bone.parent.getWorldQuaternion(qp).invert();
  qd.setFromEuler(eu.set(pitch, yaw, 0, 'YXZ')); bone.quaternion.copy(qp.multiply(qd)); bone.updateMatrixWorld(true);
}
