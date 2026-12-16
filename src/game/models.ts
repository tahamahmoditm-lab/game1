import * as THREE from 'three';
import type { MapDef, Team, Weapon } from './data';
import * as T from './textures';

export interface Collider { x: number; z: number; hw: number; hd: number; top: number; }

export function tex(c: HTMLCanvasElement, rx = 1, ry = 1) {
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(rx, ry); t.anisotropy = 4;
  return t;
}
const std = (o: THREE.MeshStandardMaterialParameters) => new THREE.MeshStandardMaterial({ roughness: .92, metalness: 0, ...o });
function box(w: number, h: number, d: number, m: THREE.Material | THREE.Material[], x = 0, y = 0, z = 0) {
  const q = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m); q.position.set(x, y, z); return q;
}
function cyl(r1: number, r2: number, h: number, m: THREE.Material, x = 0, y = 0, z = 0, seg = 14) {
  const q = new THREE.Mesh(new THREE.CylinderGeometry(r1, r2, h, seg), m); q.position.set(x, y, z); return q;
}
/** Cylinder stretched between two points — arms, wires, struts. */
function limb(a: THREE.Vector3, b: THREE.Vector3, r: number, m: THREE.Material) {
  const dir = new THREE.Vector3().subVectors(b, a), len = dir.length();
  const q = new THREE.Mesh(new THREE.CapsuleGeometry(r, Math.max(.01, len - r), 4, 10), m);
  q.position.copy(a).addScaledVector(dir, .5);
  q.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.clone().normalize());
  return q;
}
const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);

/* ================================ MAP ================================ */

export interface BuiltMap { colliders: Collider[]; update: (dt: number, t: number) => void; sun: THREE.DirectionalLight; }

export function buildMap(scene: THREE.Scene, m: MapDef, quality: string): BuiltMap {
  const colliders: Collider[] = [];
  const add = (x: number, z: number, w: number, d: number, top: number) =>
    colliders.push({ x, z, hw: w / 2, hd: d / 2, top });
  const r = T.rng(123 + m.variant * 7);
  const animated: ((dt: number, t: number) => void)[] = [];

  scene.fog = new THREE.Fog(m.fog, 55, quality === 'low' ? 105 : 165);

  // --- sky dome with a warm horizon band ---
  const sky = new THREE.Mesh(new THREE.SphereGeometry(320, 24, 14), new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false,
    uniforms: { top: { value: new THREE.Color(m.sky) }, mid: { value: new THREE.Color(m.horizon) }, bot: { value: new THREE.Color(m.fog) } },
    vertexShader: 'varying vec3 v; void main(){ v=position; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0); }',
    fragmentShader: `varying vec3 v; uniform vec3 top; uniform vec3 mid; uniform vec3 bot;
      void main(){ float h=normalize(v).y;
        vec3 c = h>0.12 ? mix(mid, top, pow(smoothstep(0.12,0.62,h),0.8)) : mix(bot, mid, smoothstep(-0.08,0.12,h));
        gl_FragColor=vec4(c,1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  }));
  scene.add(sky);

  const sunDir = V(-.55, .78, -.38).normalize();
  const sun = new THREE.DirectionalLight(m.sun, m.sunI);
  sun.position.copy(sunDir).multiplyScalar(80);
  sun.castShadow = quality !== 'low';
  const sh = quality === 'ultra' ? 2048 : quality === 'high' ? 1536 : 1024;
  sun.shadow.mapSize.set(sh, sh);
  Object.assign(sun.shadow.camera, { left: -52, right: 52, top: 52, bottom: -52, near: 10, far: 180 });
  sun.shadow.bias = -0.0006; sun.shadow.normalBias = .03;
  scene.add(sun, sun.target);
  scene.add(new THREE.HemisphereLight(m.sky, new THREE.Color(m.ground2), .85));
  const bounce = new THREE.DirectionalLight(0xffd9ae, .35); bounce.position.set(40, 18, 50); scene.add(bounce);

  const sunSpr = new THREE.Sprite(new THREE.SpriteMaterial({
    map: tex(T.spriteCanvas('rgba(255,246,220,1)', 'rgba(255,205,130,.45)')), transparent: true, depthWrite: false, fog: false }));
  sunSpr.position.copy(sunDir).multiplyScalar(285); sunSpr.scale.setScalar(95); scene.add(sunSpr);

  const cloudTex = tex(T.spriteCanvas('rgba(255,255,255,.92)', 'rgba(240,238,235,.35)', 16));
  const clouds: THREE.Sprite[] = [];
  for (let i = 0; i < 16; i++) {
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: cloudTex, transparent: true, opacity: .5 + r() * .4, depthWrite: false, fog: false }));
    const a = r() * Math.PI * 2, d = 180 + r() * 100;
    s.position.set(Math.cos(a) * d, 52 + r() * 55, Math.sin(a) * d);
    s.scale.set(80 + r() * 90, 18 + r() * 16, 1); scene.add(s); clouds.push(s);
  }
  animated.push(dt => clouds.forEach((c, i) => { c.position.x += dt * (0.7 + i % 4 * .3); if (c.position.x > 300) c.position.x = -300; }));

  // --- ground, streets, site pads ---
  const groundC = T.groundCanvas(m);
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(84, 72), std({ map: tex(groundC, 11, 9) }));
  ground.rotation.x = -Math.PI / 2; ground.receiveShadow = true; scene.add(ground);
  const outer = new THREE.Mesh(new THREE.PlaneGeometry(560, 560), std({ color: new THREE.Color(m.ground2), map: tex(groundC, 40, 40) }));
  outer.rotation.x = -Math.PI / 2; outer.position.y = -.06; scene.add(outer);

  const roadMat = std({ map: tex(groundC, 2, 10), color: 0x8f8a82, roughness: 1 });
  const road = (x: number, z: number, w: number, d: number, y = .015) => {
    const q = new THREE.Mesh(new THREE.PlaneGeometry(w, d), roadMat);
    q.rotation.x = -Math.PI / 2; q.position.set(x, y, z); q.receiveShadow = true; scene.add(q);
  };
  road(0, 0, 8.5, 62); road(-29, 0, 9, 62); road(29, 0, 9, 62);
  road(0, 26.5, 74, 6.5, .02); road(0, -26.5, 74, 6.5, .02); road(0, -13, 20, 5, .018);
  // faded lane paint down mid
  const paint = std({ color: 0xe8ddc2, roughness: 1 });
  for (let z = -27; z < 28; z += 4.5) {
    if (Math.abs(z + 7) < 3) continue;
    const q = box(.18, .012, 2.2, paint, 0, .035, z); q.receiveShadow = true; scene.add(q);
  }
  ([['A', 28], ['B', -28]] as const).forEach(([letter, x]) => {
    const pad = new THREE.Mesh(new THREE.CircleGeometry(5.4, 28), std({ map: tex(groundC, 2, 2), color: 0xbdb2a0 }));
    pad.rotation.x = -Math.PI / 2; pad.position.set(x, .028, -19); pad.receiveShadow = true; scene.add(pad);
    const ring = new THREE.Mesh(new THREE.RingGeometry(5.0, 5.4, 36),
      new THREE.MeshBasicMaterial({ color: 0xc8341f, transparent: true, opacity: .55, side: THREE.DoubleSide }));
    ring.rotation.x = -Math.PI / 2; ring.position.set(x, .045, -19); scene.add(ring);
    const sign = new THREE.Mesh(new THREE.PlaneGeometry(4.6, 4.6),
      new THREE.MeshBasicMaterial({ map: tex(T.signCanvas(letter)), transparent: true, opacity: .8, depthWrite: false }));
    sign.rotation.x = -Math.PI / 2; sign.rotation.z = letter === 'A' ? .2 : -.15;
    sign.position.set(x, .06, -19); scene.add(sign);
    // tall site marker you can navigate by
    const post = cyl(.07, .07, 7.5, std({ color: 0x3c4145, metalness: .6, roughness: .5 }), x + (x > 0 ? 6.4 : -6.4), 3.75, -23.5);
    post.castShadow = true; scene.add(post);
    const board = new THREE.Mesh(new THREE.PlaneGeometry(2.4, 2.4),
      new THREE.MeshBasicMaterial({ map: tex(T.signCanvas(letter)), transparent: true, side: THREE.DoubleSide }));
    board.position.set(post.position.x, 6.6, -23.5); scene.add(board);
    animated.push((_d, t) => { board.rotation.y = Math.sin(t * .4 + x) * .25; });
  });

  // --- buildings ---
  const roofMat = std({ map: tex(groundC, 3, 3), color: 0xa89a86 });
  const trimMat = std({ color: new THREE.Color(m.trim) });
  const darkMetal = std({ color: 0x3a3f42, metalness: .65, roughness: .45 });
  function building(x: number, z: number, w: number, d: number, h: number, seed: number, windows = true) {
    const c = T.buildingCanvas(m, seed, windows);
    const side = (len: number) => std({ map: tex(c, Math.max(1, Math.round(len / 9)), Math.max(1, h / 7)) });
    const b = new THREE.Mesh(new THREE.BoxGeometry(w, h, d),
      [side(d), side(d), roofMat, roofMat, side(w), side(w)]);
    b.position.set(x, h / 2, z); b.castShadow = b.receiveShadow = true; scene.add(b);
    const lip = box(w + .55, .42, d + .55, trimMat, x, h + .16, z); lip.castShadow = true; scene.add(lip);
    const cornice = box(w + .3, .22, d + .3, std({ color: new THREE.Color(m.wall2) }), x, h - .55, z);
    scene.add(cornice);
    const rr = T.rng(seed * 7 + 2);
    for (let i = 0; i < 3; i++) { // rooftop clutter
      const px = x + (rr() - .5) * (w - 3), pz = z + (rr() - .5) * (d - 3);
      if (rr() > .45) {
        const ac = box(1.5, .9, 1.1, std({ map: tex(T.metalCanvas('#9aa0a0', m.accent, seed + i)), metalness: .35, roughness: .7 }), px, h + .8, pz);
        ac.rotation.y = rr() * .8; ac.castShadow = true; scene.add(ac);
      } else {
        const tank = cyl(.85, .85, 1.7, std({ map: tex(T.metalCanvas('#7d8488', m.accent, seed + i + 9)), metalness: .4, roughness: .65 }), px, h + 1.2, pz, 16);
        tank.castShadow = true; scene.add(tank);
        scene.add(cyl(.9, .3, .45, darkMetal, px, h + 2.25, pz, 16));
      }
    }
    const ax = x + (rr() - .5) * (w - 4), az = z + (rr() - .5) * (d - 4);
    scene.add(cyl(.035, .05, 4.6, darkMetal, ax, h + 2.6, az, 6));
    for (let i = 0; i < 3; i++) scene.add(box(1.7 - i * .4, .05, .05, darkMetal, ax, h + 3.6 + i * .55, az));
    if (m.variant === 1 && seed % 2 === 0) { // mirage dome
      const dome = new THREE.Mesh(new THREE.SphereGeometry(Math.min(w, d) * .3, 20, 10, 0, Math.PI * 2, 0, Math.PI / 2),
        std({ color: 0x2f7a76, roughness: .45, metalness: .25 }));
      dome.position.set(x, h + .3, z); dome.castShadow = true; scene.add(dome);
    }
    if (m.variant === 2) { // inferno tiles
      const roof = cyl(.01, Math.max(w, d) * .72, 2.3, std({ color: 0x9c4c30, roughness: .95 }), x, h + 1.4, z, 4);
      roof.rotation.y = Math.PI / 4; roof.scale.set(w / Math.max(w, d), 1, d / Math.max(w, d));
      roof.castShadow = true; scene.add(roof);
    }
    add(x, z, w, d, h);
    return b;
  }
  building(-16, 0, 13, 17, 7.5, 11);
  building(16, 0, 13, 17, 7.5, 23);
  building(-15, -20, 12, 8, 6.5, 37);
  building(15, -20, 12, 8, 6.5, 41);
  building(-15, 19.5, 12, 8, 6, 53);
  building(15, 19.5, 12, 8, 6, 67);

  // tunnel mouths on the two big blocks
  const archShape = new THREE.Shape();
  archShape.moveTo(-1.7, 0); archShape.lineTo(-1.7, 2.2);
  archShape.absarc(0, 2.2, 1.7, Math.PI, 0, true);
  archShape.lineTo(1.7, 0); archShape.closePath();
  const archGeo = new THREE.ShapeGeometry(archShape, 18);
  const archDark = new THREE.MeshBasicMaterial({ color: 0x14100b });
  [[-9.42, 3, Math.PI / 2], [9.42, 3, -Math.PI / 2], [-22.58, -3, -Math.PI / 2], [22.58, -3, Math.PI / 2], [0, 0, 0]].slice(0, 4)
    .forEach(([x, z, ry]) => {
      const a = new THREE.Mesh(archGeo, archDark); a.position.set(x, .02, z); a.rotation.y = ry; scene.add(a);
      const frame = new THREE.Mesh(new THREE.TorusGeometry(1.78, .14, 8, 20, Math.PI), trimMat);
      frame.position.set(x * 1.004, 2.2, z); frame.rotation.y = ry; scene.add(frame);
    });

  // --- mid doors: the iconic wall with a gap in the middle ---
  const wallC = T.buildingCanvas(m, 77, false);
  const wallMat = std({ map: tex(wallC, 1.4, .8) });
  [-6.1, 6.1].forEach(x => {
    const w = box(6.8, 4.2, 1.1, wallMat, x, 2.1, -7); w.castShadow = w.receiveShadow = true; scene.add(w);
    scene.add(box(7.1, .4, 1.5, trimMat, x, 4.35, -7));
    add(x, -7, 6.8, 1.1, 4.2);
  });
  const doorMat = std({ map: tex(T.doorCanvas(m)), metalness: .55, roughness: .55 });
  [[-3.6, .5], [3.6, -.42]].forEach(([x, ry]) => {
    const pivot = new THREE.Group(); pivot.position.set(x > 0 ? 2.7 : -2.7, 0, -7); pivot.rotation.y = ry;
    const d = box(2.6, 3.6, .12, doorMat, x > 0 ? 1.3 : -1.3, 1.8, 0);
    d.castShadow = d.receiveShadow = true; pivot.add(d); scene.add(pivot);
  });
  const lintel = box(6.4, .7, 1.4, trimMat, 0, 4.4, -7); lintel.castShadow = true; scene.add(lintel);
  [-2.75, 2.75].forEach(x => { const p = box(.6, 4.6, 1.4, trimMat, x, 2.3, -7); p.castShadow = true; scene.add(p); add(x, -7, .6, 1.4, 4.6); });

  // --- perimeter + skyline ---
  const perim = (x: number, z: number, w: number, d: number, h = 5.5) => {
    const q = box(w, h, d, std({ map: tex(wallC, Math.max(w, d) / 8, .9) }), x, h / 2, z);
    q.castShadow = q.receiveShadow = true; scene.add(q);
    scene.add(box(w === 2 ? 2.5 : w, .4, d === 2 ? 2.5 : d, trimMat, x, h + .15, z));
  };
  perim(-37.5, 0, 2, 64); perim(37.5, 0, 2, 64); perim(0, -31.5, 78, 2); perim(0, 31.5, 78, 2);
  const backC = T.buildingCanvas(m, 5, true);
  for (let i = 0; i < 30; i++) {
    const a = i / 30 * Math.PI * 2 + r() * .12, d = 62 + r() * 55;
    const w = 14 + r() * 20, h = 12 + r() * 26;
    const b = box(w, h, 14 + r() * 12, std({ map: tex(backC, 2, h / 12), color: 0xcabfa8 }),
      Math.cos(a) * d * 1.25, h / 2 - 1, Math.sin(a) * d);
    b.rotation.y = -a + (r() - .5) * .5; scene.add(b);
  }
  // one landmark per map, so you always know which way is north
  const lm = new THREE.Group(); lm.position.set(-16, 0, -86);
  if (m.variant === 3 || m.variant === 4) {
    const tower = cyl(11, 16, 46, std({ color: 0xaeb6ba, map: tex(backC, 6, 3) }), 0, 23, 0, 26); lm.add(tower);
    lm.add(cyl(.4, .4, 52, darkMetal, 30, 26, 6, 6));
    const jib = box(38, .8, .8, std({ color: 0xd8a419, metalness: .4, roughness: .6 }), 36, 50, 6); jib.rotation.y = .5; lm.add(jib);
  } else if (m.variant === 5) {
    for (let i = 0; i < 6; i++) lm.add(box(52 - i * 7.5, 5, 40 - i * 5.5, std({ map: tex(backC, 4, 1), color: 0xb8b298 }), 0, 2.5 + i * 5, 0));
    lm.add(box(10, 7, 8, trimMat, 0, 33, 0));
  } else if (m.variant === 2) {
    lm.add(box(9, 44, 9, std({ map: tex(backC, 1, 4) }), 0, 22, 0));
    lm.add(cyl(.2, 7.5, 10, std({ color: 0x8a4a30 }), 0, 49, 0, 4));
  } else {
    lm.add(cyl(2.4, 3.4, 46, std({ map: tex(backC, 2, 5) }), 0, 23, 0, 14));
    lm.add(cyl(4.6, 4.6, 1.2, trimMat, 0, 38, 0, 14));
    lm.add(cyl(.15, 2.8, 11, std({ color: new THREE.Color(m.accent), roughness: .6 }), 0, 51, 0, 14));
    const dome = new THREE.Mesh(new THREE.SphereGeometry(13, 22, 12, 0, Math.PI * 2, 0, Math.PI / 2),
      std({ color: 0x2f7a76, roughness: .4, metalness: .3 }));
    dome.position.set(26, 12, 4); lm.add(dome);
    lm.add(box(30, 12, 24, std({ map: tex(backC, 3, 1.4) }), 26, 6, 4));
  }
  scene.add(lm);

  // --- cover: crates, barrels, sandbags, cars ---
  const crateMats = [0, 1, 2, 3].map(i => std({ map: tex(T.crateCanvas(m, i + 1)) }));
  const metalCrate = std({ map: tex(T.metalCanvas(m.variant >= 3 ? '#5c6a62' : '#66707a', m.accent, 8)), metalness: .45, roughness: .6 });
  let crateN = 0;
  const crate = (x: number, z: number, s = 1.35, stack = 1, ry = 0, metal = false) => {
    for (let i = 0; i < stack; i++) {
      const q = box(s, s, s, metal ? metalCrate : crateMats[(crateN + i) % 4], x + (i ? (r() - .5) * .16 : 0), s / 2 + i * s, z);
      q.rotation.y = ry + (i ? (r() - .5) * .22 : 0); q.castShadow = q.receiveShadow = true; scene.add(q);
    }
    crateN++; add(x, z, s + .08, s + .08, s * stack);
  };
  const barrelMats = ['#5a6b5e', '#7a5a3c', '#4d5d6b', m.accent].map((c, i) =>
    std({ map: tex(T.metalCanvas(c, '#2c2c2c', i + 3)), metalness: .5, roughness: .55 }));
  const barrel = (x: number, z: number, tipped = false) => {
    const g = new THREE.Group(); g.position.set(x, 0, z);
    const b = cyl(.34, .34, 1.0, barrelMats[crateN++ % 4], 0, .5, 0, 18); b.castShadow = b.receiveShadow = true; g.add(b);
    [.16, .5, .86].forEach(y => { const t = new THREE.Mesh(new THREE.TorusGeometry(.35, .028, 6, 18), darkMetal);
      t.rotation.x = Math.PI / 2; t.position.y = y; g.add(t); });
    if (tipped) { g.rotation.z = Math.PI / 2; g.position.y = .34; g.rotation.y = r() * 3; }
    scene.add(g); if (!tipped) add(x, z, .72, .72, 1.0);
  };
  const sandMat = std({ map: tex(T.sandbagCanvas(), 2, 1) });
  const sandbags = (x: number, z: number, w = 3.2, ry = 0) => {
    const q = box(w, 1.05, .95, sandMat, x, .52, z); q.rotation.y = ry; q.castShadow = q.receiveShadow = true; scene.add(q);
    const c = Math.abs(Math.cos(ry)), s = Math.abs(Math.sin(ry));
    add(x, z, w * c + .95 * s, w * s + .95 * c, 1.05);
  };
  const car = (x: number, z: number, ry: number, col: number) => {
    const g = new THREE.Group(); g.position.set(x, 0, z); g.rotation.y = ry;
    const paintM = std({ color: col, metalness: .55, roughness: .38 });
    const body = box(1.82, .62, 4.3, paintM, 0, .62, 0); body.castShadow = body.receiveShadow = true; g.add(body);
    g.add(box(1.86, .2, 4.36, darkMetal, 0, .34, 0));
    const glass = std({ color: 0x14202a, metalness: .8, roughness: .12 });
    const cab = box(1.66, .58, 2.1, glass, 0, 1.18, .12); cab.castShadow = true; g.add(cab);
    g.add(box(1.72, .07, 2.2, paintM, 0, 1.5, .12));
    [-1.55, 1.55].forEach(wz => [-.86, .86].forEach(wx => {
      const w = cyl(.37, .37, .26, std({ color: 0x16181a, roughness: .95 }), wx, .37, wz, 18);
      w.rotation.z = Math.PI / 2; w.castShadow = true; g.add(w);
      const hub = cyl(.19, .19, .28, std({ color: 0x9aa0a4, metalness: .8, roughness: .3 }), wx, .37, wz, 12);
      hub.rotation.z = Math.PI / 2; g.add(hub);
    }));
    [-.62, .62].forEach(wx => {
      g.add(box(.42, .16, .06, new THREE.MeshStandardMaterial({ color: 0xfff2c8, emissive: 0x665522 }), wx, .72, -2.16));
      g.add(box(.42, .13, .06, new THREE.MeshStandardMaterial({ color: 0x8a1414, emissive: 0x330505 }), wx, .74, 2.16));
    });
    g.add(box(1.2, .22, .08, darkMetal, 0, .55, -2.17));
    scene.add(g);
    const c = Math.abs(Math.cos(ry)), s = Math.abs(Math.sin(ry));
    add(x, z, 1.9 * c + 4.4 * s, 1.9 * s + 4.4 * c, 1.5);
  };
  const dumpster = (x: number, z: number, ry = 0) => {
    const g = new THREE.Group(); g.position.set(x, 0, z); g.rotation.y = ry;
    const mm = std({ map: tex(T.metalCanvas('#3f5a4c', m.accent, 14)), metalness: .45, roughness: .6 });
    const b = box(2.4, 1.35, 1.3, mm, 0, .78, 0); b.castShadow = b.receiveShadow = true; g.add(b);
    const lid = box(2.44, .1, .7, darkMetal, 0, 1.52, -.28); lid.rotation.x = -.22; g.add(lid);
    g.add(box(2.44, .1, .7, darkMetal, 0, 1.48, .32));
    scene.add(g); add(x, z, Math.abs(ry) > .7 ? 1.4 : 2.5, Math.abs(ry) > .7 ? 2.5 : 1.4, 1.5);
  };

  // mid
  crate(-5.6, 12, 1.4, 2); crate(-4.1, 12.4, 1.15, 1, .2); crate(6, 13.5, 1.4, 1, -.12);
  barrel(7.4, 12.4); barrel(7.9, 13.2); sandbags(-1.5, 4.5, 3.4, .06);
  crate(6.8, -1.5, 1.5, 2, .08); crate(-7, -2.5, 1.3, 1); barrel(-7.6, -4.2, true);
  crate(-6.4, -12, 1.5, 2, -.1); crate(6.6, -12.5, 1.4, 1); sandbags(1.8, -16.5, 3.6, -.05);
  car(-5.5, 21, .12, m.variant >= 3 ? 0x6b7276 : 0xb8a284); dumpster(7.6, 20, .1);
  crate(0, -21, 1.5, 2, 0, m.variant >= 3); barrel(2, -21.4); barrel(-2.2, -20.6);
  // west / B
  crate(-31, 12, 1.5, 2); crate(-26.4, 6, 1.3, 1, .3); barrel(-32.6, 3); barrel(-31.8, 2.2);
  sandbags(-28.5, -3, 3.4, Math.PI / 2); crate(-32, -10, 1.4, 2); car(-30.5, -16, 1.45, 0x7d4a34);
  crate(-25, -21.5, 1.6, 2, .1); crate(-23.3, -19.8, 1.2, 1, -.25); barrel(-33, -22); barrel(-32.2, -23);
  dumpster(-26, 22, 1.57); crate(-33, 24, 1.4, 1);
  // east / A
  crate(31, 12, 1.5, 1); barrel(32.6, 13); crate(26.4, 5, 1.4, 2, -.2);
  sandbags(28.5, -2, 3.4, Math.PI / 2); crate(32.4, -9, 1.5, 2, 0, true); crate(30.7, -11, 1.2, 1, .4);
  crate(25.2, -16.5, 1.6, 2, -.08); crate(27, -22.6, 1.4, 1); barrel(33.2, -20); barrel(32.4, -21.2);
  car(29, 22, -.2, 0x4d5d66); dumpster(33, 5, 1.57);
  // spawn streets
  crate(-19, 26.5, 1.3, 1); barrel(18, 27); crate(19.4, 26.5, 1.3, 2);
  crate(-19, -27, 1.3, 2); barrel(18.4, -27.4); crate(20, -26.8, 1.3, 1);
  // per-map extra cover so the six maps don't play identically
  const extra: [number, number][][] = [
    [[-3, -10.5], [3.4, 8]], [[0, 17], [-28, 16], [28, -13]], [[-2, 0], [29, 8], [-29, -13], [4, -19]],
    [[6, 5], [-6, -17], [30, 17]], [[-30, 18], [3, 13], [27, -6]], [[0, 8], [-27, -6], [31, 16], [-4, -13]],
  ];
  (extra[m.variant] || []).forEach(([x, z], i) => i % 2 ? sandbags(x, z, 3, r() * .6) : crate(x, z, 1.45, 2, r() * .4, m.variant >= 3));

  // --- palms / poles / wires ---
  if (m.variant !== 3 && m.variant !== 4) {
    const trunk = std({ map: tex(T.woodCanvas(), 1, 3), color: 0xa08a6a });
    const leafCv = T.makeCanvas(128, 256); {
      const x = leafCv[1]; x.clearRect(0, 0, 128, 256);
      x.strokeStyle = '#3d5a2c'; x.lineWidth = 5;
      x.beginPath(); x.moveTo(64, 256); x.quadraticCurveTo(60, 120, 74, 4); x.stroke();
      for (let i = 0; i < 46; i++) {
        const t = i / 46, y = 250 - t * 240, len = 58 * Math.sin(Math.min(1, t * 1.25) * Math.PI * .85) + 6;
        x.strokeStyle = i % 3 ? '#46682f' : '#5d7f3a'; x.lineWidth = 3.4;
        [-1, 1].forEach(s => { x.beginPath(); x.moveTo(64 + t * 10, y);
          x.quadraticCurveTo(64 + s * len * .6, y - 14, 64 + s * len, y + 16 + t * 22); x.stroke(); });
      }
    }
    const leafMat = new THREE.MeshStandardMaterial({ map: tex(leafCv[0]), transparent: true, alphaTest: .35, side: THREE.DoubleSide, roughness: 1 });
    const leafGeo = new THREE.PlaneGeometry(1.5, 3.6, 1, 6);
    { const p = leafGeo.attributes.position;
      for (let i = 0; i < p.count; i++) { const y = p.getY(i); p.setZ(i, -(((y + 1.8) / 3.6) ** 2) * 1.5); }
      leafGeo.computeVertexNormals(); }
    [[-34, 18], [34, 19], [-34, -14], [34, -25], [-8, 29], [9, -29.5], [-34, 29], [35, -2]].forEach(([x, z], k) => {
      const g = new THREE.Group(); g.position.set(x, 0, z); g.rotation.z = (r() - .5) * .1;
      const h = 6.5 + r() * 2.5;
      const t = cyl(.15, .26, h, trunk, 0, h / 2, 0, 9); t.castShadow = true; g.add(t);
      animated.push((_d, time) => { g.rotation.x = Math.sin(time * .6 + k * 2) * .012; });
      for (let i = 0; i < 9; i++) {
        const f = new THREE.Mesh(leafGeo, leafMat);
        f.position.y = h; f.rotation.y = i / 9 * Math.PI * 2 + r() * .4;
        f.rotateX(-.5 - r() * .75); f.translateY(1.6); f.castShadow = true; g.add(f);
      }
      for (let i = 0; i < 5; i++) { const n = new THREE.Mesh(new THREE.SphereGeometry(.14, 8, 6), std({ color: 0x6b4e28 }));
        n.position.set((r() - .5) * .5, h - .25, (r() - .5) * .5); g.add(n); }
      scene.add(g); add(x, z, .55, .55, 6);
    });
  }
  const poleTops: THREE.Vector3[] = [];
  [[-8.6, 16], [8.6, 2], [-8.6, -14], [8.6, -18], [-24, 27], [24, -27.5], [24, 27]].forEach(([x, z]) => {
    const p = cyl(.09, .13, 8.4, std({ color: 0x5a4a36, map: tex(T.woodCanvas()) }), x, 4.2, z, 8);
    p.castShadow = true; scene.add(p);
    scene.add(box(1.9, .1, .1, darkMetal, x, 7.9, z));
    scene.add(box(1.4, .1, .1, darkMetal, x, 7.3, z));
    poleTops.push(V(x, 7.9, z)); add(x, z, .3, .3, 8);
  });
  const wireMat = new THREE.LineBasicMaterial({ color: 0x1c1e20, transparent: true, opacity: .75 });
  for (let i = 0; i < poleTops.length - 1; i++) {
    [-0.85, 0, .85].forEach(o => {
      const a = poleTops[i].clone(); a.x += o;
      const b = poleTops[i + 1].clone(); b.x += o;
      const mid = a.clone().lerp(b, .5); mid.y -= 1.6;
      const curve = new THREE.QuadraticBezierCurve3(a, mid, b);
      scene.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(curve.getPoints(18)), wireMat));
    });
  }
  // laundry / banners across the side lanes
  const clothCols = [0xc25e2e, 0x2f7a76, 0xd8cdb4, 0x8a3a4c, 0xd8a419];
  [[-29, 9], [29, -6], [0, 24]].forEach(([x, z], k) => {
    const g = new THREE.Group(); g.position.set(x, 5.4, z); g.rotation.y = k === 2 ? 0 : Math.PI / 2;
    const flags: THREE.Mesh[] = [];
    for (let i = 0; i < 7; i++) {
      const f = new THREE.Mesh(new THREE.PlaneGeometry(1.0, 1.35, 6, 4),
        std({ color: clothCols[(i + k) % 5], side: THREE.DoubleSide, roughness: 1 }));
      f.position.set(-4.5 + i * 1.5, -.75 - Math.sin(i / 6 * Math.PI) * .4, 0);
      f.castShadow = true; g.add(f); flags.push(f);
    }
    scene.add(g);
    animated.push((_d, t) => flags.forEach((f, i) => {
      f.rotation.y = Math.sin(t * 1.7 + i * 1.3 + k) * .35;
      f.rotation.x = Math.sin(t * 2.2 + i) * .12;
    }));
  });

  // drifting dust — sells the heat and gives the camera something to move past
  const N = quality === 'low' ? 260 : quality === 'ultra' ? 1100 : 650;
  const pos = new Float32Array(N * 3);
  for (let i = 0; i < N; i++) { pos[i * 3] = (r() - .5) * 76; pos[i * 3 + 1] = r() * 7; pos[i * 3 + 2] = (r() - .5) * 64; }
  const dustGeo = new THREE.BufferGeometry();
  dustGeo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  const dust = new THREE.Points(dustGeo, new THREE.PointsMaterial({
    map: tex(T.spriteCanvas('rgba(255,232,196,.85)', 'rgba(255,220,170,.2)')), size: .14, transparent: true,
    opacity: .5, depthWrite: false, sizeAttenuation: true }));
  scene.add(dust);
  animated.push((dt, t) => {
    const p = dustGeo.attributes.position;
    for (let i = 0; i < N; i++) {
      let x = p.getX(i) + dt * 1.5, y = p.getY(i) + Math.sin(t + i) * dt * .14;
      if (x > 38) x = -38;
      p.setX(i, x); p.setY(i, Math.max(.15, Math.min(7.5, y)));
    }
    p.needsUpdate = true;
  });

  return { colliders, sun, update: (dt, t) => animated.forEach(f => f(dt, t)) };
}

/* ================================ OPERATOR ================================ */

export interface BotParts {
  group: THREE.Group; upper: THREE.Group; legL: THREE.Group; legR: THREE.Group;
  head: THREE.Group; gun: THREE.Group; muzzle: THREE.Object3D;
}
export function buildOperator(team: Team, variant: number): BotParts {
  const ct = team === 'CT';
  const r = T.rng(variant * 29 + (ct ? 3 : 17));
  const camo = std({ map: tex(ct
    ? T.fabricCanvas('#3d4a58', '#26313d', '#5d7085', variant + 1)
    : T.fabricCanvas('#7a6c4e', '#554a33', '#9a8a66', variant + 5)) });
  const kit = std({ color: ct ? 0x222a33 : 0x3e3729, roughness: .95 });
  const accent = std({ color: ct ? 0x2e6fb0 : 0xc86a1e, roughness: .8 });
  const skin = std({ color: [0xc79a76, 0xa87a5a, 0x8a5f42, 0xdbb08c][variant % 4], roughness: .75 });
  const dark = std({ color: 0x1d2023, roughness: .9 });
  const g = new THREE.Group();

  const mkLeg = (x: number) => {
    const hip = new THREE.Group(); hip.position.set(x, .98, 0);
    const thigh = box(.17, .5, .2, camo, 0, -.24, 0); thigh.castShadow = true; hip.add(thigh);
    hip.add(box(.19, .16, .1, kit, 0, -.5, .1));                       // knee pad
    const shin = box(.15, .42, .17, camo, 0, -.72, -.01); shin.castShadow = true; hip.add(shin);
    hip.add(box(.16, .11, .31, dark, 0, -.94, .06));                   // boot
    hip.add(box(.06, .2, .14, kit, x > 0 ? .12 : -.12, -.3, 0));       // thigh rig
    g.add(hip); return hip;
  };
  const legL = mkLeg(-.12), legR = mkLeg(.12);

  const upper = new THREE.Group(); g.add(upper);
  upper.add(box(.36, .18, .24, kit, 0, 1.02, 0));                      // belt / pelvis
  const torso = box(.45, .56, .26, camo, 0, 1.32, 0); torso.castShadow = true; upper.add(torso);
  const vest = box(.4, .46, .13, kit, 0, 1.32, .17); vest.castShadow = true; upper.add(vest);
  [-.13, 0, .13].forEach(x => upper.add(box(.11, .2, .07, camo, x, 1.2, .26)));  // mag pouches
  upper.add(box(.3, .07, .06, accent, 0, 1.52, .25));                 // team stripe
  const pack = box(.38, .48, .17, camo, 0, 1.34, -.2); pack.castShadow = true; upper.add(pack);
  upper.add(cyl(.05, .05, .5, dark, .24, 1.72, -.2, 6));               // antenna
  [-1, 1].forEach(s => { const sh = new THREE.Mesh(new THREE.SphereGeometry(.125, 12, 9), camo);
    sh.position.set(s * .28, 1.56, 0); sh.scale.set(1, .9, 1); sh.castShadow = true; upper.add(sh); });

  const head = new THREE.Group(); head.position.set(0, 1.74, 0); upper.add(head);
  const skull = new THREE.Mesh(new THREE.SphereGeometry(.135, 18, 14), skin);
  skull.scale.set(.92, 1.08, .98); skull.castShadow = true; head.add(skull);
  const female = variant % 3 === 1;
  if (female) {  // hair + ponytail under a cap
    const hair = new THREE.Mesh(new THREE.SphereGeometry(.142, 16, 12, 0, Math.PI * 2, 0, Math.PI * .62),
      std({ color: [0x2a1d14, 0x14100c, 0x5a3d22][variant % 3], roughness: .95 }));
    hair.scale.set(.95, 1.1, 1); hair.position.y = .012; head.add(hair);
    head.add(limb(V(0, .05, -.13), V(.02, -.34, -.2), .045, std({ color: 0x2a1d14 })));
    head.add(box(.24, .07, .2, kit, 0, .12, .02));
  }
  const helmet = new THREE.Mesh(new THREE.SphereGeometry(.158, 18, 12, 0, Math.PI * 2, 0, Math.PI * .58),
    std({ color: ct ? 0x2b3644 : 0x4d4432, roughness: .8 }));
  helmet.scale.set(.96, 1.05, 1.05); helmet.position.y = female ? .045 : .025; helmet.castShadow = true; head.add(helmet);
  head.add(box(.3, .05, .34, kit, 0, .035, 0));                        // helmet rim
  head.add(box(.07, .09, .1, dark, 0, .1, .14));                       // NVG mount
  const goggles = box(.24, .085, .07, new THREE.MeshStandardMaterial({ color: 0x10181f, roughness: .12, metalness: .7 }), 0, .015, .115);
  head.add(goggles);
  head.add(box(.2, .028, .02, new THREE.MeshStandardMaterial({ color: ct ? 0x2e8fd0 : 0xd0812e, emissive: ct ? 0x0d3a5c : 0x5c2d08, roughness: .2 }), 0, .02, .152));
  head.add(box(.2, .1, .05, kit, 0, -.085, .1));                       // balaclava lower
  [-1, 1].forEach(s => head.add(box(.06, .11, .11, dark, s * .145, -.01, 0)));  // headset
  head.add(limb(V(.15, -.05, .02), V(.07, -.1, .15), .012, dark));      // mic boom

  // gun held up at the shoulder, pointing along +Z
  const gun = new THREE.Group(); gun.position.set(.1, 1.44, .18); upper.add(gun);
  const gm = std({ color: 0x23272a, metalness: .6, roughness: .45 });
  const rec = box(.06, .11, .5, gm, 0, 0, .08); rec.castShadow = true; gun.add(rec);
  gun.add(box(.055, .085, .3, ct ? gm : std({ map: tex(T.woodCanvas()) }), 0, -.005, .46));
  const barrel = cyl(.014, .014, .34, gm, 0, .02, .76, 8); barrel.rotation.x = Math.PI / 2; gun.add(barrel);
  gun.add(box(.045, .09, .2, kit, 0, -.02, -.26));
  const mag = box(.045, .2, .09, gm, 0, -.14, .12); mag.rotation.x = .28; gun.add(mag);
  gun.add(box(.04, .12, .055, dark, 0, -.1, -.08));
  gun.add(box(.05, .07, .09, dark, 0, .1, .02));                       // optic
  const muzzle = new THREE.Object3D(); muzzle.position.set(0, .02, .95); gun.add(muzzle);

  // arms reach to the grip and the handguard
  const sleeve = camo, glove = std({ color: ct ? 0x1e242c : 0x332c20, roughness: 1 });
  upper.add(limb(V(.28, 1.54, 0), V(.34, 1.24, .1), .085, sleeve));
  upper.add(limb(V(.34, 1.24, .1), V(.11, 1.32, .14), .07, sleeve));
  upper.add(limb(V(-.28, 1.54, 0), V(-.26, 1.2, .24), .085, sleeve));
  upper.add(limb(V(-.26, 1.2, .24), V(.07, 1.38, .62), .07, sleeve));
  const hand = (p: THREE.Vector3) => { const h = new THREE.Mesh(new THREE.SphereGeometry(.07, 10, 8), glove);
    h.position.copy(p); h.scale.set(.8, 1, 1.25); upper.add(h); };
  hand(V(.1, 1.32, .13)); hand(V(.08, 1.38, .64));
  upper.add(box(.05, .13, .15, accent, -.3, 1.44, .06));               // armband
  void r;
  return { group: g, upper, legL, legR, head, gun, muzzle };
}

/* ================================ VIEW MODEL ================================ */

export interface GunParts { group: THREE.Group; mag: THREE.Group | null; bolt: THREE.Object3D | null; sightY: number; muzzleZ: number; }

export function buildViewGun(w: Weapon, skinId: string | null, gloveCol = 0x2a2f36, sleeveCol = 0x3d4a58): GunParts {
  const g = new THREE.Group();
  const skinTex = skinId ? tex(T.skinCanvas(skinId)) : null;
  const skinMat = skinTex ? new THREE.MeshStandardMaterial({ map: skinTex, roughness: .38, metalness: .35 }) : null;
  const steel = std({ color: 0x2c3136, metalness: .78, roughness: .34 });
  const black = std({ color: 0x191c1f, metalness: .55, roughness: .5 });
  const polymer = std({ color: w.body, metalness: .15, roughness: .82 });
  const wood = std({ map: tex(T.woodCanvas()), roughness: .7 });
  const bodyMat = skinMat || polymer;
  const furnMat = skinMat || (w.wood ? wood : polymer);
  let mag: THREE.Group | null = null, bolt: THREE.Object3D | null = null;
  let sightY = .125, muzzleZ = -.92 * w.barrel;
  const B = w.barrel;

  const rail = (y: number, z: number, len: number) => {
    g.add(box(.034, .016, len, black, 0, y, z));
    const n = Math.floor(len / .035);
    for (let i = 0; i < n; i++) g.add(box(.042, .014, .016, steel, 0, y + .012, z - len / 2 + .02 + i * .035));
  };
  const barrelWith = (z0: number, len: number, r = .011, y = .022) => {
    const b = cyl(r, r, len, steel, 0, y, z0 - len / 2, 14); b.rotation.x = Math.PI / 2; g.add(b);
    return z0 - len;
  };
  const muzzleBrake = (z: number, y = .022) => {
    if (w.suppressor) {
      const s = cyl(.027, .027, .24, black, 0, y, z - .1, 18); s.rotation.x = Math.PI / 2; g.add(s);
      const cap = cyl(.028, .024, .03, steel, 0, y, z - .23, 18); cap.rotation.x = Math.PI / 2; g.add(cap);
      for (let i = 0; i < 5; i++) { const t = new THREE.Mesh(new THREE.TorusGeometry(.0275, .0025, 6, 18), steel);
        t.position.set(0, y, z - .02 - i * .045); g.add(t); }
      return z - .25;
    }
    const s = cyl(.019, .019, .085, steel, 0, y, z - .04, 14); s.rotation.x = Math.PI / 2; g.add(s);
    for (let i = 0; i < 3; i++) g.add(box(.05, .012, .012, black, 0, y + .016, z - .02 - i * .026));
    return z - .085;
  };
  const grip = (z: number, len = .14) => {
    const q = box(.042, len, .062, black, 0, -len / 2 - .03, z); q.rotation.x = -.34; g.add(q);
    for (let i = 0; i < 4; i++) { const t = box(.046, .012, .066, steel, 0, -.06 - i * .028, z + .01 + i * .008); t.rotation.x = -.34; g.add(t); }
  };
  const trigger = (z: number) => {
    const t = new THREE.Mesh(new THREE.TorusGeometry(.045, .006, 6, 16, Math.PI), steel);
    t.position.set(0, -.055, z); t.rotation.y = Math.PI / 2; t.rotation.z = Math.PI; g.add(t);
    const tr = box(.008, .05, .012, black, 0, -.07, z + .012); tr.rotation.x = .3; g.add(tr);
  };
  const curvedMag = (z: number, curve: number, len = .24, mat: THREE.Material = furnMat) => {
    const grp = new THREE.Group(); grp.position.set(0, -.05, z);
    const segs = 4;
    for (let i = 0; i < segs; i++) {
      const t = i / (segs - 1);
      const s = box(.045, len / segs + .02, .078 - t * .012, mat, 0, -.03 - t * len * .92, -t * t * curve);
      s.rotation.x = t * curve * 2.2; grp.add(s);
      const rib = box(.05, .012, .08 - t * .012, black, 0, -.03 - t * len * .92, -t * t * curve);
      rib.rotation.x = t * curve * 2.2; grp.add(rib);
    }
    const base = box(.055, .022, .085, black, 0, -.03 - len * .98, -curve - .005); base.rotation.x = curve * 2.2; grp.add(base);
    g.add(grp); return grp;
  };

  if (w.type === 'pistol') {
    const slide = box(.048, .062, .34 * B + .1, skinMat || steel, 0, .035, -.1); g.add(slide);
    bolt = slide;
    g.add(box(.04, .05, .3 * B, polymer, 0, -.015, -.09));
    for (let i = 0; i < 7; i++) g.add(box(.052, .05, .008, black, 0, .035, .02 - i * .016)); // serrations
    g.add(box(.012, .03, .02, black, 0, .082, -.26 * B - .04));                            // front sight
    g.add(box(.045, .026, .025, black, 0, .08, .055));
    const dot = new THREE.Mesh(new THREE.SphereGeometry(.006, 8, 6),
      new THREE.MeshBasicMaterial({ color: 0x7dffb0 })); dot.position.set(0, .085, -.26 * B - .04); g.add(dot);
    const gr = box(.045, .2, .075, black, 0, -.13, .045); gr.rotation.x = -.22; g.add(gr);
    mag = new THREE.Group(); mag.position.set(0, -.23, .07);
    mag.add(box(.05, .035, .09, steel, 0, 0, 0)); g.add(mag);
    trigger(-.03);
    g.add(box(.02, .045, .03, steel, 0, .03, .09));                                        // hammer
    muzzleZ = w.suppressor ? muzzleBrake(-.28 * B - .05, .035) : -.28 * B - .06;
    sightY = .088;
  } else {
    const long = w.type === 'sniper';
    // receiver — the skin lives here, so it's the biggest flat surface
    const rec = box(.07, long ? .1 : .115, long ? .5 : .42, bodyMat, 0, 0, 0); g.add(rec);
    g.add(box(.076, .05, .2, black, 0, -.02, -.06));                                       // ejection port area
    bolt = new THREE.Group(); bolt.position.set(.055, .01, .1); g.add(bolt);
    if (long) { const h = cyl(.009, .009, .09, steel, .03, -.02, 0, 8); h.rotation.z = 1.1; bolt.add(h);
      const knob = new THREE.Mesh(new THREE.SphereGeometry(.022, 12, 9), black); knob.position.set(.075, -.05, 0); bolt.add(knob); }
    else bolt.add(box(.05, .018, .03, steel, .02, 0, 0));
    g.add(box(.012, .03, .1, black, .04, -.03, .08));                                      // selector
    [-.16, -.05, .08, .18].forEach(z => { const p = cyl(.009, .009, .078, steel, 0, -.03, z, 8); p.rotation.z = Math.PI / 2; g.add(p); });

    if (long) {
      // one-piece chassis: this is the canvas the Dragon Lore is painted on
      const chassis = box(.062, .105, .62, bodyMat, 0, -.018, -.42); g.add(chassis);
      const fore = box(.055, .075, .3, bodyMat, 0, -.01, -.86); g.add(fore);
      const stock = box(.055, .13, .34, bodyMat, 0, -.015, .38); stock.rotation.x = .06; g.add(stock);
      g.add(box(.06, .17, .04, black, 0, -.02, .56));
      g.add(box(.05, .05, .2, black, 0, .062, .36));                                       // cheek riser
      muzzleZ = muzzleBrake(barrelWith(-.95, .42 * B - .1, .015, .03), .03);
      // bipod
      [-1, 1].forEach(s => g.add(limb(V(0, -.06, -.88), V(s * .11, -.3, -.8), .009, steel)));
      mag = curvedMag(-.02, .015, .13, black);
      grip(.16, .12); trigger(.06);
      // scope
      const sy = .155;
      const tube = cyl(.031, .031, .3, black, 0, sy, -.02, 20); tube.rotation.x = Math.PI / 2; g.add(tube);
      const obj = cyl(.045, .034, .09, black, 0, sy, -.19, 20); obj.rotation.x = Math.PI / 2; g.add(obj);
      const eye = cyl(.036, .04, .07, black, 0, sy, .15, 20); eye.rotation.x = Math.PI / 2; g.add(eye);
      const lens = new THREE.Mesh(new THREE.CircleGeometry(.04, 20),
        new THREE.MeshStandardMaterial({ color: 0x0e2a3d, roughness: .05, metalness: .9, emissive: 0x0a3a55, emissiveIntensity: .8 }));
      lens.position.set(0, sy, -.236); lens.rotation.y = Math.PI; g.add(lens);
      const rear = lens.clone(); rear.position.set(0, sy, .186); rear.rotation.y = 0; g.add(rear);
      const tur = cyl(.03, .03, .045, steel, 0, sy + .05, -.02, 14); g.add(tur);
      const tur2 = cyl(.028, .028, .04, steel, .05, sy, -.02, 14); tur2.rotation.z = Math.PI / 2; g.add(tur2);
      for (let i = 0; i < 12; i++) { const a = i / 12 * Math.PI * 2;
        g.add(box(.008, .04, .008, black, Math.cos(a) * .031, sy + .05, -.02 + Math.sin(a) * .031)); }
      [-.12, .08].forEach(z => { g.add(box(.03, .09, .035, black, 0, .09, z));
        const ring = new THREE.Mesh(new THREE.TorusGeometry(.034, .008, 8, 18), black); ring.position.set(0, sy, z); g.add(ring); });
      sightY = sy;
    } else if (w.type === 'shotgun') {
      g.add(box(.06, .09, .34, furnMat, 0, -.03, -.42));                                   // pump
      for (let i = 0; i < 8; i++) g.add(box(.066, .09, .012, black, 0, -.03, -.3 - i * .036));
      barrelWith(-.2, .62, .017, .035);
      barrelWith(-.2, .56, .013, -.035);                                                   // tube magazine
      muzzleZ = -.84;
      g.add(box(.01, .026, .012, steel, 0, .07, -.8));
      const stock = box(.05, .115, .3, furnMat, 0, -.02, .33); stock.rotation.x = .1; g.add(stock);
      g.add(box(.055, .16, .035, black, 0, -.035, .48));
      grip(.15); trigger(.05); sightY = .075; mag = null;
    } else {
      const smg = w.type === 'smg';
      const hgLen = smg ? .26 : .32;
      const hg = box(.064, .09, hgLen, furnMat, 0, .005, -.21 - hgLen / 2); g.add(hg);
      for (let i = 0; i < 6; i++) [-1, 1].forEach(s =>                     // vent holes
        g.add(box(.006, .03, .05, black, s * .034, .01, -.27 - i * .045)));
      if (w.wood) { const gt = cyl(.014, .014, hgLen + .1, steel, 0, .068, -.3, 10); gt.rotation.x = Math.PI / 2; g.add(gt); }
      const bz = barrelWith(-.21 - hgLen, smg ? .16 : .3 * B, .011);
      if (!smg) { // front sight tower
        g.add(box(.05, .075, .03, black, 0, .07, bz + .07));
        g.add(box(.008, .04, .008, steel, 0, .12, bz + .07));
      }
      muzzleZ = muzzleBrake(bz);
      rail(.068, smg ? -.12 : -.06, smg ? .44 : .5);
      // stock
      if (w.wood) {
        const st = box(.048, .11, .32, furnMat, 0, -.025, .34); st.rotation.x = .13; g.add(st);
        g.add(box(.052, .17, .03, black, 0, -.05, .49));
      } else {
        const tube = cyl(.018, .018, .2, steel, 0, .02, .3, 10); tube.rotation.x = Math.PI / 2; g.add(tube);
        const st = box(.05, .13, .2, furnMat, 0, -.02, .42); st.rotation.x = .06; g.add(st);
        g.add(box(.055, .18, .035, black, 0, -.04, .53));
      }
      mag = curvedMag(smg ? -.04 : -.07, w.id === 'ak47' || w.id === 'galil' ? .12 : smg ? .03 : .06,
        w.id === 'p90' ? .17 : .24, w.id === 'ak47' && !skinMat ? steel : furnMat);
      grip(.14); trigger(.04);
      if (smg || w.id.startsWith('m4')) {
        // red dot
        g.add(box(.045, .03, .07, black, 0, .1, -.05));
        g.add(box(.052, .075, .012, black, 0, .15, -.085));
        g.add(box(.052, .075, .012, black, 0, .15, -.02));
        const glass = new THREE.Mesh(new THREE.PlaneGeometry(.04, .06),
          new THREE.MeshBasicMaterial({ color: 0x9fd8e8, transparent: true, opacity: .22, side: THREE.DoubleSide }));
        glass.position.set(0, .15, -.05); g.add(glass);
        const dot = new THREE.Mesh(new THREE.SphereGeometry(.0045, 8, 6), new THREE.MeshBasicMaterial({ color: 0xff2a2a }));
        dot.position.set(0, .15, -.05); g.add(dot);
        sightY = .15;
      } else {
        g.add(box(.05, .035, .06, black, 0, .095, .12));
        sightY = .125;
      }
      if (smg) { const v = box(.04, .11, .05, black, 0, -.1, -.34); v.rotation.x = .12; g.add(v); }
    }
  }

  /* gloved hands + sleeves */
  const glove = std({ color: gloveCol, roughness: .95 });
  const sleeve = std({ color: sleeveCol, roughness: 1 });
  const watch = std({ color: 0x15181b, metalness: .5, roughness: .4 });
  const mkHand = (p: THREE.Vector3, opts: { wrap?: number; tilt?: number } = {}) => {
    const h = new THREE.Group(); h.position.copy(p); h.rotation.x = opts.tilt || 0;
    const palm = new THREE.Mesh(new THREE.SphereGeometry(.052, 14, 11), glove);
    palm.scale.set(.78, 1.05, 1.3); h.add(palm);
    for (let i = 0; i < 4; i++) {
      const f = new THREE.Mesh(new THREE.CapsuleGeometry(.0135, .045, 3, 8), glove);
      f.position.set(-.028 + (opts.wrap || 0), .01 - i * .004, -.038 + i * .024);
      f.rotation.z = 1.15; f.rotation.x = .1; h.add(f);
      const tip = new THREE.Mesh(new THREE.CapsuleGeometry(.012, .03, 3, 8), glove);
      tip.position.set(-.055 + (opts.wrap || 0), .035, -.038 + i * .024); tip.rotation.x = .2; h.add(tip);
    }
    const thumb = new THREE.Mesh(new THREE.CapsuleGeometry(.015, .05, 3, 8), glove);
    thumb.position.set(.035, .03, -.045); thumb.rotation.set(.5, 0, -.7); h.add(thumb);
    h.add(box(.07, .035, .09, std({ color: 0x1b1e22, roughness: 1 }), .01, -.055, .01)); // wrist strap
    g.add(h); return h;
  };
  if (w.type === 'pistol') {
    mkHand(V(.018, -.115, .06), { tilt: -.2 });
    mkHand(V(-.03, -.14, .05), { tilt: -.2 });
    g.add(limb(V(.05, -.17, .1), V(.3, -.44, .42), .052, sleeve));
    g.add(limb(V(-.05, -.19, .09), V(-.26, -.5, .44), .05, sleeve));
  } else {
    const fore = w.type === 'sniper' ? -.58 : w.type === 'shotgun' ? -.42 : w.type === 'smg' ? -.34 : -.4;
    mkHand(V(.022, -.125, .155), { tilt: -.3 });
    mkHand(V(-.012, -.055, fore), { wrap: .01 });
    g.add(limb(V(.06, -.18, .2), V(.34, -.46, .48), .056, sleeve));
    g.add(limb(V(-.05, -.1, fore + .04), V(-.3, -.52, .3), .052, sleeve));
    const wt = box(.075, .03, .09, watch, -.1, -.16, fore + .16); wt.rotation.set(.5, .3, -.4); g.add(wt);
    const face = new THREE.Mesh(new THREE.PlaneGeometry(.05, .06),
      new THREE.MeshBasicMaterial({ color: 0x1d5c6b })); face.position.set(-.09, -.135, fore + .155); face.rotation.set(-.9, .3, 0); g.add(face);
  }
  if (skinMat && skinTex) {
    // Slice the one skin painting along the length of the gun, so the dragon
    // runs from stock to muzzle instead of repeating on every part.
    const [zMin, zMax] = w.type === 'sniper' ? [-1.02, .58] : w.type === 'pistol' ? [-.34, .12] : [-.56, .56];
    g.updateMatrixWorld(true);
    const parts: THREE.Mesh[] = [];
    g.traverse(o => { const mm = o as THREE.Mesh; if (mm.isMesh && mm.material === skinMat) parts.push(mm); });
    parts.forEach(mm => {
      const depth = (mm.geometry as THREE.BoxGeometry).parameters?.depth ?? .3;
      const centre = new THREE.Vector3(); mm.getWorldPosition(centre);
      const u = (z: number) => 1 - (z - zMin) / (zMax - zMin);
      const t = skinTex.clone();
      t.repeat.set(u(centre.z + depth / 2) - u(centre.z - depth / 2), 1);
      t.offset.x = u(centre.z - depth / 2);
      t.needsUpdate = true;
      mm.material = new THREE.MeshStandardMaterial({ map: t, roughness: .38, metalness: .35 });
    });
  }
  g.traverse(o => { if ((o as THREE.Mesh).isMesh) { o.frustumCulled = false; } });
  return { group: g, mag, bolt, sightY, muzzleZ };
}

export function buildBomb() {
  const g = new THREE.Group();
  const body = box(.46, .16, .34, std({ color: 0x2e3a2c, metalness: .3, roughness: .6 }), 0, .09, 0);
  body.castShadow = true; g.add(body);
  [-.12, .12].forEach(x => { const c = cyl(.055, .055, .3, std({ color: 0xc8b890, roughness: .8 }), x, .2, 0, 12);
    c.rotation.x = Math.PI / 2; g.add(c); });
  const screen = new THREE.Mesh(new THREE.PlaneGeometry(.2, .09),
    new THREE.MeshBasicMaterial({ color: 0xff2a18 }));
  screen.rotation.x = -Math.PI / 2 + .35; screen.position.set(0, .19, .1); g.add(screen);
  const led = new THREE.Mesh(new THREE.SphereGeometry(.028, 10, 8), new THREE.MeshBasicMaterial({ color: 0xff2010 }));
  led.position.set(.18, .22, .12); g.add(led);
  const wireCols = [0xc8202a, 0x2060c8, 0xd8a419];
  wireCols.forEach((c, i) => {
    const curve = new THREE.QuadraticBezierCurve3(V(-.15 + i * .1, .18, -.1), V(-.05 + i * .08, .34, 0), V(.08, .2, .1));
    g.add(new THREE.Mesh(new THREE.TubeGeometry(curve, 12, .008, 6), std({ color: c, roughness: .6 })));
  });
  g.add(box(.03, .1, .2, std({ color: 0x191c1f, metalness: .6, roughness: .4 }), -.24, .12, 0));
  return { group: g, led, screen };
}

export function buildGrenade(kind: 'he' | 'smoke') {
  const g = new THREE.Group();
  const m = std({ color: kind === 'he' ? 0x39452f : 0x5a5f63, metalness: .4, roughness: .55 });
  const b = kind === 'he'
    ? new THREE.Mesh(new THREE.SphereGeometry(.075, 14, 11), m)
    : cyl(.06, .06, .16, m, 0, 0, 0, 14);
  b.castShadow = true; g.add(b);
  g.add(cyl(.025, .025, .05, std({ color: 0x22262a, metalness: .7, roughness: .35 }), 0, .09, 0, 10));
  const ring = new THREE.Mesh(new THREE.TorusGeometry(.035, .006, 6, 14), std({ color: 0x9aa0a4, metalness: .8, roughness: .3 }));
  ring.position.set(.05, .1, 0); g.add(ring);
  g.add(box(.115, .03, .115, std({ color: kind === 'he' ? 0xc8341f : 0xd8d8d8 }), 0, .01, 0));
  return g;
}
