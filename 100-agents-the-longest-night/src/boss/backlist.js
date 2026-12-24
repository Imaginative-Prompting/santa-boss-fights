// @module key=backlist order=47
// The loose end of the parchment on his back is not decoration: it is the page he keeps on YOU.
// Whatever he notes in the fight stands there in the same hand, a tally for every time, a line through what you gave up.
// He never shows it. You have to get behind him to read it.
import * as THREE from 'three';
import { uniforms as boss } from './materials.js';
import { createScribe, measure, paintParchment } from '../ui/quill.js';

const W = 640, H = 760, INK = '#1a100a', GOLD = '#6b4310', SIZE = 33, ROW = 62;
const X0 = -0.345, X1 = 0.265, Y0 = 1.27, Y1 = 2.0;                // the sheet in his bind pose (metres), seen from behind
const OTHERS = ['Aldwin', 'Marthe', 'Tobias', 'Ysolde', 'Anselm', 'Greta', 'Corvin', 'Odile', 'Bertram', 'Lisbeth'];
const sst = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
// comes off the roll at the small of his back (axis y 1.985, z -.735) and hangs in one slow wave
const sheetZ = y => { const t = 1.95 - y; return t > 0 ? -0.857 - 0.05 * Math.sin(t * 5.2) * t : -0.735 - Math.sqrt(0.0157 - (y - 1.985) ** 2); };

export default function create(G) {
  let scribe = null, paper = null, tex = null, ctx = null, mesh = null, hips = null, y = 0, stale = false;
  const lines = new Map();                                       // key -> { id, text, tally }

  function sheet(bones) {
    const nx = 6, ny = 22, pos = [], nor = [], uv = [], si = [], sw = [], idx = [], at = n => bones.findIndex(b => b.name === n);
    const hips = at('hips'), a = at('coatBL'), b = at('coatBL2');
    for (let j = 0; j <= ny; j++) for (let i = 0; i <= nx; i++) {
      const u = i / nx, v = j / ny, yy = Y1 + (Y0 - Y1) * v, x = X1 + (X0 - X1) * u - 0.015 * Math.sin(yy * 9), e = 1e-3, s = (sheetZ(yy + e) - sheetZ(yy - e)) / (2 * e), l = Math.hypot(1, s);
      pos.push(x, yy, sheetZ(yy) - 0.006 * Math.cos(u * 9 + v * 4) * v); nor.push(0, s / l, -1 / l); uv.push(u, 1 - v);
      const h = sst(1.9, 1.97, yy), w = 1 - sst(1.42, 1.78, yy); si.push(hips, a, b, 0); sw.push(h, (1 - h) * (1 - w), (1 - h) * w, 0);
      if (i < nx && j < ny) { const p = j * (nx + 1) + i, q = p + nx + 1; idx.push(p, q, p + 1, p + 1, q, q + 1); }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(si, 4)); g.setAttribute('skinWeight', new THREE.Float32BufferAttribute(sw, 4)); g.setIndex(idx); return g;
  }

  const put = (text, o = {}) => { const id = scribe.write(text, { x: o.x ?? 44, y, size: o.size || SIZE, color: o.color || INK, speed: 9 }); y += o.row || ROW; return id; };
  const show = () => { stale = false; scribe.finish(); ctx.clearRect(0, 0, W, H); ctx.drawImage(paper, 0, 0, W, H); scribe.draw(ctx); tex.needsUpdate = true; };

  function fresh() {                                             // a clean page: those who came before, all crossed out, then you
    scribe = createScribe({ width: W, height: H, scale: 1, quill: 0 }); lines.clear(); y = 128;
    const n = G.attempt || 1; for (let i = 0; i < 3; i++) scribe.strike(put(OTHERS[(n * 3 + i * 7) % OTHERS.length], { x: 60 + (i * 97) % 150, size: 30, row: 54 }));
    y += 22; scribe.underline?.(put('And you', { size: 42, row: 76 }));
    const L = G.list?.entries, old = typeof L === 'function' ? G.list.entries() : L; for (const e of (Array.isArray(old) ? old : [])) if (e?.old) line(e);
    stale = true;
  }
  function line(e) {
    if (!e?.text || y > H - 60) return null;
    const size = Math.min(SIZE, SIZE * (W - 150) / Math.max(1, measure(e.text, SIZE))), id = put(e.text, { size, color: e.good ? GOLD : INK });
    const l = { id, n: 0 }; lines.set(e.key, l); return l;
  }

  return {
    init() {
      const body = G.bossBody; if (!body?.skeleton) return;
      paper = paintParchment(W / 2, H / 2, { seed: 11, edge: 9, burn: 0.7 });
      const c = document.createElement('canvas'); c.width = W; c.height = H; ctx = c.getContext('2d');
      tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 8;
      const mat = new THREE.MeshLambertMaterial({ map: tex, color: 0xcfc6b8, alphaTest: 0.5, side: THREE.DoubleSide }); mat.name = 'boss_list_page';
      mat.onBeforeCompile = sh => {                              // cheap paper; it only has to vanish together with him, from the feet up
        sh.uniforms.uBDissolve = boss.uBDissolve;
        sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying float vRestY;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvRestY = position.y;');
        sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vRestY; uniform float uBDissolve;').replace('#include <color_fragment>', '#include <color_fragment>\nif ( uBDissolve > 0.0 && vRestY * 0.168 + 0.24 - uBDissolve * 1.46 < 0.0 ) discard;');
      };
      mat.customProgramCacheKey = () => 'boss-list-page';
      mesh = new THREE.SkinnedMesh(sheet(body.skeleton.bones), mat); mesh.bind(body.skeleton, new THREE.Matrix4()); mesh.name = 'boss_list_page';
      mesh.frustumCulled = false; mesh.castShadow = false; mesh.receiveShadow = true; mesh.userData.noDamage = true; body.group.add(mesh); hips = body.skeleton.bones.find(b => b.name === 'hips');
      fresh(); show();
      G.bus.on('list:entry', e => { try { const l = lines.get(e.key) || line(e); if (!l) return; if (l.n++ < 10) scribe.tally?.(l.id, 1); stale = true; } catch (err) { G.report?.('back list', err); } });
      G.bus.on('list:strike', e => { const l = lines.get(e.key); if (l) { scribe.strike(l.id); stale = true; } });
    },
    late() {                                                     // his own back hides it from everyone who stands before him
      if (!mesh || !hips || !G.camera) return;
      const e = hips.matrixWorld.elements, c = G.camera.position; mesh.visible = (c.x - e[12]) * e[8] + (c.y - e[13]) * e[9] + (c.z - e[14]) * e[10] < 1.2;
      if (stale && mesh.visible) try { show(); } catch (err) { stale = false; G.report?.('back list', err); }   // written when somebody can read it, not before
    },
    reset() { if (mesh) fresh(); },
  };
}
