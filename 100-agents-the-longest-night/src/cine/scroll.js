// The list itself: fifteen metres of parchment lying in the snow before him, name after name, all struck out.
// The last line is written while you watch. When he stands up, the whole thing burns.
import * as THREE from 'three';

export const LEN = 15, WIDTH = 1.34, NEAR = 1.36;      // metres; NEAR = the sharp part under his hand
const PX = 1024;

const NAMES = [
  'Ansel. Told on his brother.', 'Maud. Counted her gifts.', 'Old Piet. Let the fire die.', 'Wenna. Opened it early.',
  'Ivo. Said thank you. Lied.', 'Brother Aldric. Asked for more.', 'Hob. Pushed.', 'Little Sanne. Bit.',
  'Corin. Blamed the dog.', 'Edda. Wished him dead.', 'The miller\'s boys. All four.', 'Tobias. Knew. Said nothing.',
  'Greta. Gave it to the cat.', 'Rurik. Laughed at the lame.', 'Nobody\'s Anna. Stole bread.', 'Josse. Never wrote back.',
  'Father Lenz. Drank it.', 'Isa. Slammed the door.', 'Bertil. Broke it, hid it.', 'Matthis. Peeked.',
  'All of Nether Hollow.', 'Oda. Kept the other glove.', 'Finn. Ran.', 'Lotte. Would not share.',
  'Gerrit. Blew out the candle.', 'Ada. Said it was the wind.', 'Knud. Stayed up to see.', 'Pim. Cried for more.',
  'The watchman. Slept.', 'Sir Halward. Came with a sword.', 'Dame Orsola. Came with a sword.', 'The Marrow twins. Came with swords.',
];
const LAST = ['Dame Wiebke. Came with an axe.', 'Her daughter. Came with the axe.', 'Old Harm. Came to beg.', 'Ser Maren. Came with a sword.'];

function mulberry(a) {
  return () => { a |= 0; a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

function paper(ctx, w, h, seed) {
  const r = mulberry(seed);
  ctx.fillStyle = '#cdb98d'; ctx.fillRect(0, 0, w, h);
  for (let i = 0; i < 90; i++) {                                  // big soft stains
    const x = r() * w, y = r() * h, s = 40 + r() * 230, g = ctx.createRadialGradient(x, y, 0, x, y, s);
    const dark = r() < 0.55;
    g.addColorStop(0, dark ? `rgba(120,88,48,${0.05 + r() * 0.1})` : `rgba(238,222,180,${0.06 + r() * 0.12})`); g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g; ctx.fillRect(x - s, y - s, s * 2, s * 2);
  }
  ctx.lineWidth = 1;
  for (let i = 0; i < 1500; i++) {                                // fibres
    const x = r() * w, y = r() * h, a = r() * 6.28, l = 5 + r() * 22;
    ctx.strokeStyle = r() < 0.5 ? 'rgba(96,70,38,.10)' : 'rgba(250,238,206,.12)';
    ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l * 0.35); ctx.stroke();
  }
  for (const side of [0, 1]) {                                    // burnt, handled edges
    const g = ctx.createLinearGradient(side ? w : 0, 0, side ? w - w * 0.13 : w * 0.13, 0);
    g.addColorStop(0, 'rgba(58,34,14,.75)'); g.addColorStop(0.35, 'rgba(92,60,28,.28)'); g.addColorStop(1, 'rgba(92,60,28,0)');
    ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
  }
}

function strikeOut(ctx, x0, x1, y, r, lw) {
  ctx.strokeStyle = 'rgba(112,16,18,.86)'; ctx.lineCap = 'round';
  for (let k = 0; k < 2; k++) {
    ctx.lineWidth = lw * (0.7 + r() * 0.7); ctx.beginPath(); ctx.moveTo(x0 - 10 - r() * 14, y + (r() - 0.5) * 12);
    for (let i = 1; i <= 6; i++) ctx.lineTo(x0 + (x1 - x0) * i / 6 + r() * 8, y + (r() - 0.5) * 9 + k * 5);
    ctx.stroke();
  }
}

function fit(ctx, text, px, family, max) {
  ctx.font = `${px}px ${family}`;
  const w = ctx.measureText(text).width;
  if (w > max) ctx.font = `${Math.floor(px * max / w)}px ${family}`;
  return Math.min(w, max);
}

const VERT = `
attribute float aS;
varying float vS; varying vec2 vP;`;
const FRAG = `
uniform float uBurn; uniform float uTime;
varying float vS; varying vec2 vP;
float sh(vec2 p){ return fract(sin(dot(p, vec2(41.3, 289.1))) * 43758.5453); }
float sn(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.-2.*f);
  return mix(mix(sh(i), sh(i+vec2(1,0)), f.x), mix(sh(i+vec2(0,1)), sh(i+vec2(1,1)), f.x), f.y); }`;

export function createScroll({ scene, ground = () => 0, at = { x: 0, z: -10.05 }, family = 'Georgia, "Times New Roman", serif' }) {
  const group = new THREE.Group(); group.name = 'the-list';
  const uni = { uBurn: { value: 0 }, uTime: { value: 0 } };

  // a point of the ribbon: s = metres from its lower end, w = -1..1 across (+1 = the reader's right)
  const mid = (s) => at.x + 0.85 * Math.sin(s * 0.43) * smooth(2.2, 8, s) + 0.28 * Math.sin(s * 0.97 + 1) * smooth(2.6, 8, s);
  const place = (s, w, out) => {
    const roll = s - (LEN - 1.5), e = 0.05;
    const tx = (mid(s + e) - mid(s - e)) / (2 * e), tl = Math.hypot(tx, 1);
    const nx = 1 / tl, nz = tx / tl;                               // across the ribbon (reader looks to -Z, right = +X)
    let z = at.z - s, up = 0;
    const calm = smooth(1.5, 3.4, s);
    up += calm * 0.11 * Math.pow(Math.max(0, Math.sin(s * 1.83 + 0.4)), 3) + calm * 0.05 * Math.pow(Math.max(0, Math.sin(s * 3.1 + 2)), 4);
    up += Math.pow(Math.abs(w), 5) * (0.03 + 0.05 * calm * (0.5 + 0.5 * Math.sin(s * 2.3 + w * 1.3)));
    if (roll > 0) {                                                // the far end is still curled up
      const a = roll / 0.17, rr = 0.2 - roll * 0.05; z = at.z - (LEN - 1.5) - Math.sin(a) * rr; up = 0.2 - Math.cos(a) * rr;
    }
    const x = mid(Math.min(s, LEN - 1.5)) + nx * w * WIDTH / 2;
    z += nz * w * WIDTH / 2;
    return out.set(x, ground(x, z) + 0.1 + up, z);
  };

  const texFar = [document.createElement('canvas'), null][0], texNear = document.createElement('canvas');
  texFar.width = PX; texFar.height = PX * 2; texNear.width = PX; texNear.height = PX;
  const cf = texFar.getContext('2d'), cn = texNear.getContext('2d');
  const mapFar = new THREE.CanvasTexture(texFar), mapNear = new THREE.CanvasTexture(texNear);
  for (const m of [mapFar, mapNear]) { m.colorSpace = THREE.SRGBColorSpace; m.anisotropy = 8; }

  const material = (map) => {
    const m = new THREE.MeshStandardMaterial({ map, roughness: 0.88, metalness: 0, side: THREE.DoubleSide, emissive: 0x6b5a38, emissiveMap: map, emissiveIntensity: 0.16 });
    m.onBeforeCompile = (sh) => {
      Object.assign(sh.uniforms, uni);
      sh.vertexShader = VERT + '\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vS = aS; vP = position.xz;');
      sh.fragmentShader = FRAG + '\n' + sh.fragmentShader
        .replace('#include <map_fragment>', `
          float nz1 = sn(vP * 7.) * .6 + sn(vP * 23.) * .4;
          float front = uBurn * ${(LEN + 2.2).toFixed(1)} - .56 - vS - (nz1 - .5) * 1.1;      // > 0: already gone; whole as long as uBurn is 0
          if (front > 0.) discard;
          #include <map_fragment>
          float charred = smoothstep(-.55, -.04, front) * step(.0001, uBurn);
          diffuseColor.rgb *= 1. - .93 * charred;`)
        .replace('#include <emissivemap_fragment>', `
          #include <emissivemap_fragment>
          float edge = smoothstep(-.17, -.0, front) * step(.0001, uBurn);
          totalEmissiveRadiance += vec3(1., .36, .07) * edge * (5. + 3. * sin(uTime * 31. + vP.x * 19. + vP.y * 11.));
          totalEmissiveRadiance += vec3(1., .2, .03) * charred * smoothstep(.55, .8, sn(vP * 31. + uTime)) * 1.6;`);
    };
    m.customProgramCacheKey = () => 'the-list';
    return m;
  };

  const strip = (s0, s1, rows, mat, uv) => {
    const nx = 8, pos = [], uvs = [], ss = [], idx = [], v = new THREE.Vector3();
    for (let j = 0; j <= rows; j++) for (let i = 0; i <= nx; i++) {
      const s = s0 + (s1 - s0) * j / rows, w = (i / nx) * 2 - 1;
      place(s, w, v); pos.push(v.x, v.y, v.z); ss.push(s); uvs.push(...uv(s, i / nx));
      if (j < rows && i < nx) { const a = j * (nx + 1) + i, b = a + 1, c = a + nx + 1, d = c + 1; idx.push(a, b, c, b, d, c); }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    g.setAttribute('aS', new THREE.Float32BufferAttribute(ss, 1));
    g.setIndex(idx); g.computeVertexNormals();
    const m = new THREE.Mesh(g, mat); m.receiveShadow = true; m.castShadow = false; m.frustumCulled = false;
    return m;
  };

  // The far texture holds two columns side by side: the ribbon runs down one and then the other.
  const colLen = (LEN - NEAR) / 2;
  const farMat = material(mapFar);
  group.add(strip(0, NEAR, 26, material(mapNear), (s, u) => [u, s / NEAR]));
  group.add(strip(NEAR, NEAR + colLen, 90, farMat, (s, u) => [u * 0.5, (s - NEAR) / colLen]));
  group.add(strip(NEAR + colLen, LEN, 90, farMat, (s, u) => [0.5 + u * 0.5, (s - NEAR - colLen) / colLen]));
  scene.add(group);

  // ---- writing ----
  const LINE = NEAR / 5;                                           // metres from line to line
  const near = { y: PX * 0.845, size: 132 };                       // the last line
  let font = family, lastText = 'You.', pen = 0, penW = 0, w1 = 0;

  function paint({ deaths = 0, won = false, text = 'You.' } = {}) {
    lastText = text; pen = 0; w1 = 0;
    const r = mulberry(77);
    paper(cf, PX, PX * 2, 5); paper(cn, PX, PX, 9);
    const colW = PX / 2, perCol = Math.floor(colLen / LINE), step = PX * 2 / (colLen / LINE);
    cf.textBaseline = cn.textBaseline = 'alphabetic';
    for (let c = 0; c < 2; c++) for (let i = 0; i < perCol; i++) {   // column 0 is the nearer half, its bottom line the newest
      const k = NAMES.length - 1 - (c * perCol + i), t = NAMES[((k % NAMES.length) + NAMES.length) % NAMES.length];
      const x = c * colW + 52 + r() * 10, y = PX * 2 - 22 - i * step;
      cf.fillStyle = 'rgba(32,20,14,.9)';
      const w = fit(cf, t, 47, font, colW - 104);
      cf.save(); cf.translate(x, y); cf.rotate((r() - 0.5) * 0.022); cf.fillText(t, 0, 0); cf.restore();
      strikeOut(cf, x, x + w, y - 13, r, 5);
    }
    // the sharp part: those who came last. If you have been here before, that is you.
    const mine = Math.min(4, deaths), rows = LAST.slice(0, 4 - mine).concat(Array(mine).fill('You.'));
    rows.slice(-4).forEach((t, i) => {
      const y = near.y - (4 - i) * (PX / 5) * 0.93, x = 92 + r() * 22;      // the top row stays clear of the seam
      cn.fillStyle = 'rgba(30,18,12,.92)';
      const w = fit(cn, t, t === 'You.' ? 118 : 96, font, PX - 190);
      cn.save(); cn.translate(x, y); cn.rotate((r() - 0.5) * 0.03); cn.fillText(t, 0, 0); cn.restore();
      strikeOut(cn, x, x + w, y - 28, r, 11);
      if (won && t === 'You.' && i === 3) { cn.fillStyle = 'rgba(150,104,30,.95)'; cn.font = `54px ${font}`; cn.fillText('forgiven', x + w + 40, y - 6); }
    });
    cn.font = `${near.size}px ${font}`;
    penW = cn.measureText(lastText).width;
    mapFar.needsUpdate = mapNear.needsUpdate = true;
  }

  // The last line, progress 0..1. First he begins another name, two letters of it. He stops. He scratches it out.
  // Then he writes yours.
  const FALSE_START = 'Ni';
  const X0 = 96, seg = { a: 0.24, wait: 0.46, b: 0.56, c: 0.64 };
  const part = (a, b, p) => Math.min(1, Math.max(0, (p - a) / (b - a)));
  function ink(text, x, from, to, w) {
    if (to <= from) return;
    const a = x + w * from - 3, b = x + w * to;
    cn.save(); cn.beginPath(); cn.rect(a, near.y - 150, b - a + 1, 230); cn.clip();
    cn.font = `${near.size}px ${font}`; cn.fillStyle = 'rgba(24,12,8,.96)'; cn.fillText(text, x, near.y); cn.restore();
    mapNear.needsUpdate = true;
  }
  function write(p) {
    p = Math.min(1, Math.max(0, p));
    if (p <= pen) return;
    if (!w1) { cn.font = `${near.size}px ${font}`; w1 = cn.measureText(FALSE_START).width; }
    ink(FALSE_START, X0, part(0, seg.a, pen), part(0, seg.a, p), w1);
    const s0 = part(seg.wait, seg.b, pen), s1 = part(seg.wait, seg.b, p);
    if (s1 > s0) {                                                  // there and back, hard
      cn.strokeStyle = 'rgba(24,12,8,.95)'; cn.lineWidth = 9; cn.lineCap = 'round'; cn.beginPath();
      for (let i = 0; i <= 5; i++) { const q = strikeAt(s0 + (s1 - s0) * i / 5); i ? cn.lineTo(q[0], q[1]) : cn.moveTo(q[0], q[1]); }
      cn.stroke(); mapNear.needsUpdate = true;
    }
    ink(lastText, X0 + w1 + 46, part(seg.c, 1, pen), part(seg.c, 1, p), penW);
    pen = p;
  }
  function strikeAt(k) {
    const z = k * 3, i = Math.floor(z), f = z - i, u = i % 2 ? 1 - f : f;
    return [X0 - 14 + (w1 + 24) * u, near.y - 30 - 16 * k + 9 * Math.sin(k * 17)];
  }

  // where the pen touches the paper, in the world
  function penPoint(out, t = 0) {
    let px = X0, py = near.y;
    const w = w1 || 90, scrib = Math.abs(Math.sin(t * 12)) * 58;
    if (pen <= 0) px = X0;
    else if (pen < seg.a) { px = X0 + w * part(0, seg.a, pen); py -= scrib; }
    else if (pen < seg.wait) { px = X0 + w + 8; py -= 20; }
    else if (pen < seg.b) { const q = strikeAt(part(seg.wait, seg.b, pen)); px = q[0]; py = q[1]; }
    else { px = X0 + w + 46 + penW * part(seg.c, 1, pen); if (pen > seg.c && pen < 1) py -= scrib; }
    return place(NEAR * (1 - py / PX), (px / PX) * 2 - 1, out);
  }

  return {
    group, place, paint, write, penPoint, mid,
    get written() { return pen; },
    setFont(f) { font = f; },
    // 0 = whole, 1 = nothing left. It burns from his feet away to the cathedral.
    setBurn(v) { uni.uBurn.value = v; group.visible = v < 0.999; },
    burnPoint(v, out) { return place(Math.min(LEN - 1.6, Math.max(0, v * (LEN + 2.2) - 0.56)), 0, out); },
    update(dt) { uni.uTime.value += dt; },
    show(on) { group.visible = on; },
  };
}
