// what every street material/pass shares: time, camera, lamp and sky light, police phase
// (pattern ported from ../web/common.js, scaled to the street canyon)
import * as THREE from 'three';
import { NOISE } from './lib.js';

const v3 = (x = 0, y = 0, z = 0) => ({ value: new THREE.Vector3(x, y, z) });
const f1 = (x = 0) => ({ value: x });

export const G = {
  uT: f1(), uPoliceR: f1(), uPoliceB: f1(),
  uCam: v3(), uRes: { value: new THREE.Vector2() },
  uLampCol: v3(1.15, 0.72, 0.34), uSkyCol: v3(0.05, 0.075, 0.13),
  uCopPos: v3(4.8, 1.2, -32),
};

export const STREET = `
uniform float uT, uPoliceR, uPoliceB;
uniform vec3 uCam, uLampCol, uSkyCol, uCopPos;
${NOISE}
`;
