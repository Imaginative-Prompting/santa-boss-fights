// What is left of him: an empty coat in the snow, his hat, and the present he had with him all night.
// Sculpted shapes come from assets/relic_*.bin; if a file is missing the scene goes on without it (the present has a plain stand-in).
import * as THREE from 'three';
import { loadSculpt } from '../sculpt.js';
import { groundHeight } from '../world/terrain.js';

const clamp = (x, a, b) => (x < a ? a : x > b ? b : x);
const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const ground = (x, z) => { try { const h = groundHeight(x, z); return Number.isFinite(h) ? h : 0.12; } catch { return 0.12; } };

// Where things come to rest, in his own axes: x = his left, z = towards the knight.
const HAT = { x: 0.10, y: 0.50, z: 0.34, yaw: 0.7, tilt: 0.26 };
const GIFT = { x: 0.26, z: 1.58, yaw: 0.5 };
const PALM = new THREE.Vector3(0.44, -0.57, 0.06).normalize().multiplyScalar(0.27);

function glowTexture() {
  const c = document.createElement('canvas'); c.width = c.height = 128;
  const g = c.getContext('2d'), r = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  r.addColorStop(0, 'rgba(255,255,255,1)'); r.addColorStop(0.18, 'rgba(255,255,255,.42)'); r.addColorStop(0.5, 'rgba(255,255,255,.09)'); r.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = r; g.fillRect(0, 0, 128, 128);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.NoColorSpace; return t;
}

export function createRelics(G) {
  const object = new THREE.Group(); object.name = 'relics';
  const coat = new THREE.Group(), hatObj = new THREE.Group(), box = new THREE.Group();
  coat.name = 'relic-coat'; hatObj.name = 'relic-hat'; box.name = 'relic-gift';
  coat.visible = hatObj.visible = box.visible = false;
  hatObj.scale.setScalar(0.7);          // sculpted large, worn small: the same size as the one on his head
  object.add(coat, hatObj, box);

  const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTexture(), color: new THREE.Color(1.5, 0.86, 0.34), transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending, fog: false }));
  halo.name = 'gift-halo'; halo.scale.setScalar(1.5); halo.visible = false; halo.renderOrder = 15;
  object.add(halo);

  const V = () => new THREE.Vector3();
  const base = V(), tmp = V(), from = V(), to = V(), q = new THREE.Quaternion(), q2 = new THREE.Quaternion(), e = new THREE.Euler();
  let yaw = 0, hatT = -1, giftMode = 'off', giftT = 0, glow = 0, glowTo = 0, light = null;

  const place = (out, x, z, y) => { const s = Math.sin(yaw), c = Math.cos(yaw); return out.set(base.x + x * c + z * s, y, base.z - x * s + z * c); };
  const dust = (p, n, speed) => G.fx?.burst?.('snow', p, { n, speed, dir: [0, 1, 0] });

  function hatRest(pos, quat) {
    place(pos, HAT.x, HAT.z, ground(base.x, base.z) + HAT.y);
    quat.setFromEuler(e.set(HAT.tilt, yaw + HAT.yaw, -0.16, 'YXZ'));
  }
  const gift = {
    show() { giftMode = 'hand'; box.visible = halo.visible = true; glowTo = 1; light = light || G.lights?.borrow?.('kill') || null; },
    // in his open palm
    carry(p, hq, d) {
      if (giftMode !== 'hand') return;
      if (hq) tmp.copy(PALM).applyQuaternion(hq); else tmp.set(0, 0, 0);
      box.position.copy(p).add(tmp); box.position.y += 0.17;
      box.quaternion.setFromEuler(e.set(0.05, Math.atan2(d.x, d.z) + 0.35, 0.03, 'YXZ'));
    },
    // the hand is gone: it sinks to the snow, slower than it should
    drop() {
      if (giftMode === 'off') this.show();
      giftMode = 'fall'; giftT = 0;
      from.copy(box.position); q2.copy(box.quaternion);
      place(to, GIFT.x, GIFT.z, 0); to.y = ground(to.x, to.z) - 0.02;
    },
  };
  const hat = {
    fall(p) { hatT = 0; hatObj.visible = true; hatFrom.copy(p); hatFrom.y += 0.42; },
  };
  const hatFrom = V(), hatTo = V(), hatQ = new THREE.Quaternion(), hatQ0 = new THREE.Quaternion();

  // Everything under one origin. final = already lying there (the scene was cut to later, or skipped).
  function lay(b, y, final, hatless) {
    base.copy(b); yaw = y;
    coat.visible = true;
    coat.position.set(b.x, ground(b.x, b.z) - 0.05, b.z); coat.rotation.y = yaw;
    if (!final) return;
    hatT = 9; hatObj.visible = !hatless; hatRest(hatObj.position, hatObj.quaternion);
    if (giftMode === 'off') gift.show();
    giftMode = 'rest'; glowTo = 1; glow = 1;
    place(box.position, GIFT.x, GIFT.z, 0); box.position.y = ground(box.position.x, box.position.z) - 0.02;
    box.quaternion.setFromEuler(e.set(0.04, yaw + GIFT.yaw, -0.05, 'YXZ'));
  }

  async function init() {
    let mat = null;
    try { const M = (await import('../boss/materials.js')).bossMaterials(G); mat = M.uber({ embroidery: false }); } catch (err) { G.report?.('cine/relics:material', err); }
    if (!mat) mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9 });
    // the present was under his coat: no snow has fallen on it (same program, only its own value)
    let clean = mat;
    try {
      clean = (await import('../boss/materials.js')).bossMaterials(G).uber({ embroidery: false, own: 'gift' });
      const f = clean.onBeforeCompile;
      clean.onBeforeCompile = function (s, r) { f.call(this, s, r); s.uniforms.uBSnow = { value: 0.04 }; };
    } catch { clean = mat; }
    const put = async (name, parent, m0 = mat) => {
      try {
        const { geometry } = await loadSculpt(name);
        const m = new THREE.Mesh(geometry, m0);
        m.castShadow = true; m.receiveShadow = true; m.name = name; m.userData.noCamFade = true;
        parent.add(m);
        return true;
      } catch { return false; }
    };
    const [, , g] = await Promise.all([put('relic_coat', coat), put('relic_hat', hatObj), put('relic_gift', box, clean)]);
    if (!g) {
      const paper = new THREE.MeshStandardMaterial({ color: 0xcdbb8e, roughness: 0.75 }), band = new THREE.MeshStandardMaterial({ color: 0xb5853a, roughness: 0.35, metalness: 0.7 });
      const add = (w, h, d, y, m) => { const o = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m); o.position.y = y; o.castShadow = true; box.add(o); };
      add(0.36, 0.26, 0.36, 0.13, paper); add(0.375, 0.265, 0.06, 0.133, band); add(0.06, 0.265, 0.375, 0.133, band);
    }
  }

  return {
    object, gift, hat, lay, init,
    update(dt, time) {
      if (hatT >= 0 && hatT < 5) {
        const was = hatT; hatT += dt;
        hatRest(hatTo, hatQ);
        const k = clamp(hatT / 0.75, 0, 1), fall = k * k;
        hatObj.position.lerpVectors(hatFrom, hatTo, smooth(0, 1, k));
        hatObj.position.y = hatFrom.y + (hatTo.y - hatFrom.y) * fall;
        hatQ0.setFromEuler(e.set(0, yaw, 0));
        hatObj.quaternion.slerpQuaternions(hatQ0, hatQ, fall);
        if (was < 0.75 && hatT >= 0.75) dust(hatTo, 14, 1.3);
      }
      if (giftMode === 'fall') {
        const was = giftT; giftT += dt;
        const k = clamp((giftT - 0.55) / 1.15, 0, 1), f = k * k * (1.8 - 0.8 * k);
        box.position.lerpVectors(from, to, smooth(0, 1, k));
        box.position.y = from.y + (to.y - from.y) * f + Math.sin(giftT * 3) * 0.02 * (1 - k);
        q.setFromEuler(e.set(0.04, yaw + GIFT.yaw, -0.05, 'YXZ'));
        box.quaternion.slerpQuaternions(q2, q, smooth(0, 1, k));
        if (was < 1.7 && giftT >= 1.7) { dust(to, 10, 0.9); giftMode = 'rest'; }
      }
      if (giftMode !== 'off') {
        glow += (glowTo - glow) * Math.min(1, dt * 1.6);
        const breathe = glow * (0.86 + 0.14 * Math.sin(time * 1.9));
        halo.position.copy(box.position); halo.position.y += 0.15;
        halo.material.opacity = 0.42 * breathe;
        if (light) {
          tmp.copy(G.camera.position).sub(box.position).setY(0); if (tmp.lengthSq() < 1e-4) tmp.set(0, 0, 1);
          light.position.copy(box.position).addScaledVector(tmp.normalize(), 0.62); light.position.y += giftMode === 'rest' ? 0.5 : 0.42;
          light.color?.setRGB?.(1, 0.76, 0.46); light.intensity = (giftMode === 'rest' ? 4.5 : 9) * breathe;
          if ('distance' in light) light.distance = 5.5;
        }
      }
    },
    reset() {
      coat.visible = hatObj.visible = box.visible = halo.visible = false;
      halo.material.opacity = 0; hatT = -1; giftMode = 'off'; giftT = 0; glow = glowTo = 0;
      if (light) { light.intensity = 0; G.lights?.release?.('kill'); light = null; }
    },
  };
}
