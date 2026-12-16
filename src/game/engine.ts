import * as THREE from 'three';
import { weaponById, type MapDef, type ModeId, type Settings, type Team, type Weapon } from './data';
import { buildBomb, buildGrenade, buildMap, buildOperator, buildViewGun, tex, type BotParts, type Collider, type GunParts } from './models';
import * as TEX from './textures';
import { SoundBank } from './audio';

export interface InputState {
  moveX: number; moveY: number; fire: boolean; aim: boolean;
  crouch: boolean; interact: boolean; walk: boolean;
}
export interface FeedItem { id: number; a: string; b: string; w: string; head: boolean; mine: boolean; aTeam: Team; }
export interface Hud {
  hp: number; armor: number; helmet: boolean; money: number; alive: boolean; respawnIn: number;
  weapon: string; ammo: number; reserve: number; reloading: boolean; primary: string | null; secondary: string;
  he: number; smoke: number; kit: boolean; canBuy: boolean; buyIn: number;
  scoreT: number; scoreCT: number; kills: number; deaths: number; assists: number;
  round: number; timer: number; phase: string; aliveT: number; aliveCT: number;
  feed: FeedItem[]; message: string; sub: string; think: number;
  bomb: 'carried' | 'planted' | 'defused' | 'exploded'; bombSite: string; bombT: number;
  prompt: 'plant' | 'defuse' | null; channel: number; site: string;
  scoped: boolean; aiming: boolean; crouching: boolean; spread: number; fps: number; hitAt: number; killAt: number; headAt: number;
  hurtAt: number; hurtDir: number; result: string; resultSub: string;
  shots: number; hits: number; ladder: number; spectating: string;
  player: { x: number; z: number; yaw: number };
  mates: { x: number; z: number; alive: boolean; team: Team; seen: boolean }[];
  bombPos: { x: number; z: number } | null;
}
export interface GameOpts {
  canvas: HTMLCanvasElement; map: MapDef; mode: ModeId; team: Team; difficulty: number;
  settings: Settings; skins: Record<string, string>; startWeapon: string; input: InputState;
  playerName: string; glove: number; sleeve: number; onHud: (h: Hud) => void;
}

const NAMES: Record<Team, string[]> = {
  T: ['آرش', 'SniperX', 'کیان', 'RushB', 'دانیال', 'NoScope'],
  CT: ['سارا', 'Ghost-7', 'مهراد', 'Vandal', 'نیلوفر', 'Captain'],
};
const LADDER = ['glock', 'mp9', 'mac10', 'nova', 'galil', 'ak47', 'm4a4', 'ssg08', 'awp', 'deagle'];
const SITES = [{ id: 'A', x: 28, z: -19 }, { id: 'B', x: -28, z: -19 }];
const NAV: [number, number][] = [
  [0, 26], [-15, 26.5], [15, 26.5], [-29, 25], [29, 25], [-29, 15], [29, 15], [-29, 1], [29, 1],
  [-29, -13], [29, -13], [-28, -19.5], [28, -19.5], [-15, -27], [15, -27], [0, -26.5],
  [0, 17], [0, 8], [0, -.5], [0, -12], [0, -19], [-7.5, 17.5], [7.5, 17.5], [-7, -15], [7, -15],
  [-25, -26], [25, -26], [-25, 26], [25, 26],
];
const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
function angleLerp(a: number, b: number, t: number) {
  let d = (b - a) % (Math.PI * 2);
  if (d > Math.PI) d -= Math.PI * 2; if (d < -Math.PI) d += Math.PI * 2;
  return a + d * clamp(t, 0, 1);
}
function rayBox(o: THREE.Vector3, d: THREE.Vector3, c: Collider, pad = 0): number {
  let t0 = 0, t1 = Infinity;
  const slabs: [number, number, number, number][] = [
    [o.x, d.x, c.x - c.hw - pad, c.x + c.hw + pad],
    [o.y, d.y, 0, c.top],
    [o.z, d.z, c.z - c.hd - pad, c.z + c.hd + pad],
  ];
  for (const [p, v, lo, hi] of slabs) {
    if (Math.abs(v) < 1e-8) { if (p < lo || p > hi) return Infinity; continue; }
    let a = (lo - p) / v, b = (hi - p) / v;
    if (a > b) [a, b] = [b, a];
    t0 = Math.max(t0, a); t1 = Math.min(t1, b);
    if (t0 > t1) return Infinity;
  }
  return t0;
}
function raySphere(o: THREE.Vector3, d: THREE.Vector3, c: THREE.Vector3, r: number): number {
  const oc = new THREE.Vector3().subVectors(o, c);
  const b = oc.dot(d), cc = oc.lengthSq() - r * r, disc = b * b - cc;
  if (disc < 0) return Infinity;
  const t = -b - Math.sqrt(disc);
  return t > 0 ? t : Infinity;
}

interface Bot {
  name: string; team: Team; parts: BotParts; flash: THREE.Sprite; flashT: number;
  pos: THREE.Vector3; yaw: number; hp: number; alive: boolean; weapon: Weapon;
  path: THREE.Vector3[]; dests: THREE.Vector3[]; hold: THREE.Vector3 | null; holdYaw: number;
  target: Bot | 'player' | null; lastSeen: THREE.Vector3; seenT: number; react: number;
  think: number; nextShot: number; burst: number; pauseT: number; walk: number; speedNow: number;
  strafe: number; strafeT: number; deathT: number; crouch: number; channel: number; stuck: number;
  kills: number; idle: number; respawnAt: number;
}

export class Game {
  private o: GameOpts;
  private renderer: THREE.WebGLRenderer;
  private scene = new THREE.Scene();
  private camera: THREE.PerspectiveCamera;
  private vmScene = new THREE.Scene();
  private vmCamera: THREE.PerspectiveCamera;
  private vmPivot = new THREE.Group();
  private gun: GunParts | null = null;
  private vmFlash: THREE.Sprite | null = null;
  private vmLight: THREE.PointLight;
  private worldLight: THREE.PointLight;
  private colliders: Collider[] = [];
  private mapUpdate: (dt: number, t: number) => void = () => {};
  private edges: number[][] = [];
  private sound = new SoundBank();
  private raf = 0; private last = performance.now(); private disposed = false;
  paused = false;
  private t = 0; private fps = 60; private hudT = 0;

  // player
  private pos = new THREE.Vector3(0, 0, 26);
  private vel = new THREE.Vector3();
  private yaw = 0; private pitch = 0; private vy = 0; private grounded = true;
  private hp = 100; private armor = 0; private helmet = false; private money = 800;
  private alive = true; private respawnIn = 0; private crouchAmt = 0; private slideT = 0;
  private wasCrouch = false; private bob = 0; private stepAcc = 0; private landDip = 0;
  private he = 1; private smokeN = 1; private kit = false; private nadeCd = 0;

  // weapon state
  private current = 'ak47'; private primary: string | null = 'ak47'; private secondary = 'glock';
  private ammo: Record<string, { mag: number; reserve: number }> = {};
  private nextShot = 0; private reloadT = 0; private reloadTotal = 1; private drawT = 0;
  private aimAmt = 0; private heat = 0; private kickP = 0; private kickY = 0;
  private vmKick = 0; private vmKickV = 0; private boltT = 0; private swayX = 0; private swayY = 0;
  private prevFire = false; private burstShots = 0; private vmFlashT = 0;
  private kills = 0; private deaths = 0; private shots = 0; private hits = 0; private ladder = 0;

  // match
  private bots: Bot[] = [];
  private phase: 'freeze' | 'live' | 'over' | 'ended' = 'freeze';
  private phaseT = 0; private roundTime = 115; private round = 1; private elapsed = 0;
  private scoreT = 0; private scoreCT = 0;
  private feed: FeedItem[] = []; private feedId = 0;
  private message = ''; private sub = ''; private msgUntil = 0;
  private result = ''; private resultSub = '';
  private bombState: Hud['bomb'] = 'carried'; private bombSite = ''; private bombT = 35;
  private bombPos = new THREE.Vector3(); private bombMesh = buildBomb(); private beepAt = 0;
  private channel = 0; private prompt: Hud['prompt'] = null; private siteHere = '';
  private hitAt = -9; private killAt = -9; private headAt = -9; private hurtAt = -9; private hurtDir = 0;
  private spectating = '';

  // effects
  private tracers: { m: THREE.Mesh; life: number }[] = [];
  private pPos = new Float32Array(700 * 3); private pCol = new Float32Array(700 * 3);
  private pVel = new Float32Array(700 * 3); private pLife = new Float32Array(700); private pGrav = new Float32Array(700);
  private pHead = 0; private pGeo = new THREE.BufferGeometry();
  private smokes: { pos: THREE.Vector3; until: number; sprites: THREE.Sprite[]; born: number }[] = [];
  private flashes: { s: THREE.Sprite; life: number; grow: number }[] = [];
  private nades: { g: THREE.Group; v: THREE.Vector3; kind: 'he' | 'smoke'; fuse: number; team: Team; owner: string }[] = [];
  private flashTex: THREE.Texture; private smokeTex: THREE.Texture;

  constructor(o: GameOpts) {
    this.o = o;
    const q = o.settings.quality;
    this.renderer = new THREE.WebGLRenderer({ canvas: o.canvas, antialias: q !== 'low', powerPreference: 'high-performance' });
    this.renderer.shadowMap.enabled = q !== 'low';
    this.renderer.shadowMap.type = q === 'ultra' || q === 'high' ? THREE.PCFSoftShadowMap : THREE.PCFShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.14;
    this.renderer.autoClear = false;
    this.camera = new THREE.PerspectiveCamera(o.settings.fov, 16 / 9, .07, 520);
    this.camera.rotation.order = 'YXZ';
    this.vmCamera = new THREE.PerspectiveCamera(60, 16 / 9, .01, 12);
    this.flashTex = tex(TEX.spriteCanvas('rgba(255,248,220,1)', 'rgba(255,150,40,.55)'));
    this.smokeTex = tex(TEX.spriteCanvas('rgba(210,212,214,.95)', 'rgba(150,152,155,.55)', 14));

    const built = buildMap(this.scene, o.map, q);
    this.colliders = built.colliders; this.mapUpdate = built.update;
    this.vmScene.add(new THREE.HemisphereLight(0xcfe4ff, 0x8a7355, 1.15));
    const key = new THREE.DirectionalLight(0xffe2b8, 2.2); key.position.set(-2.5, 3, -1.5); this.vmScene.add(key);
    const rim = new THREE.DirectionalLight(0x7fb2d9, .8); rim.position.set(2, 1, -3); this.vmScene.add(rim);
    this.vmLight = new THREE.PointLight(0xffc26b, 0, 4); this.vmLight.position.set(.2, 0, -1); this.vmScene.add(this.vmLight);
    this.vmScene.add(this.vmPivot);
    this.worldLight = new THREE.PointLight(0xffc26b, 0, 16, 1.6); this.scene.add(this.worldLight);

    // particle pool
    for (let i = 0; i < 700; i++) this.pPos[i * 3 + 1] = -999;
    this.pGeo.setAttribute('position', new THREE.BufferAttribute(this.pPos, 3));
    this.pGeo.setAttribute('color', new THREE.BufferAttribute(this.pCol, 3));
    const pts = new THREE.Points(this.pGeo, new THREE.PointsMaterial({
      size: .1, vertexColors: true, transparent: true, opacity: .95, depthWrite: false,
      map: tex(TEX.spriteCanvas('rgba(255,255,255,1)', 'rgba(255,255,255,.25)')), sizeAttenuation: true }));
    pts.frustumCulled = false; this.scene.add(pts);
    for (let i = 0; i < 42; i++) {
      const m = new THREE.Mesh(new THREE.CylinderGeometry(.008, .008, 1, 5),
        new THREE.MeshBasicMaterial({ color: 0xffd98a, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false }));
      m.visible = false; m.frustumCulled = false; this.scene.add(m);
      this.tracers.push({ m, life: 0 });
    }
    this.bombMesh.group.visible = false; this.scene.add(this.bombMesh.group);

    // navigation graph: link every pair of nodes with a clear walk between them
    this.edges = NAV.map(() => []);
    NAV.forEach((a, i) => NAV.forEach((b, j) => {
      if (i >= j) return;
      const d = Math.hypot(a[0] - b[0], a[1] - b[1]);
      if (d > 20) return;
      if (this.navClear(new THREE.Vector3(a[0], 0, a[1]), new THREE.Vector3(b[0], 0, b[1]))) {
        this.edges[i].push(j); this.edges[j].push(i);
      }
    }));

    this.secondary = o.team === 'T' ? 'glock' : 'usp';
    this.money = o.mode === 'competitive' ? 1400 : 16000;
    if (o.mode === 'arms') { this.primary = null; this.current = LADDER[0]; this.secondary = 'glock'; }
    else {
      const s = weaponById(o.startWeapon);
      if (s.type === 'pistol') { this.secondary = s.id; this.primary = null; } else this.primary = s.id;
      this.current = s.id;
    }
    this.giveAmmo(this.secondary); if (this.primary) this.giveAmmo(this.primary);
    this.armor = o.mode === 'competitive' ? 0 : 100; this.helmet = o.mode !== 'competitive';

    // 4 teammates + 5 opponents
    let variant = 0;
    const mk = (team: Team, i: number) => {
      const parts = buildOperator(team, variant++);
      this.scene.add(parts.group);
      const flash = new THREE.Sprite(new THREE.SpriteMaterial({ map: this.flashTex, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }));
      flash.scale.setScalar(.7); flash.visible = false; parts.muzzle.add(flash);
      const b: Bot = {
        name: NAMES[team][i % NAMES[team].length], team, parts, flash, flashT: 0,
        pos: new THREE.Vector3(), yaw: 0, hp: 100, alive: true, weapon: weaponById('ak47'),
        path: [], dests: [], hold: null, holdYaw: 0, target: null, lastSeen: new THREE.Vector3(),
        seenT: 0, react: 0, think: Math.random() * .15, nextShot: 0, burst: 0, pauseT: 0,
        walk: Math.random() * 6, speedNow: 0, strafe: 1, strafeT: 0, deathT: 0, crouch: 0,
        channel: 0, stuck: 0, kills: 0, idle: 0, respawnAt: 1e9,
      };
      this.bots.push(b); return b;
    };
    const enemy: Team = o.team === 'T' ? 'CT' : 'T';
    for (let i = 0; i < 4; i++) mk(o.team, i + 1);
    for (let i = 0; i < 5; i++) mk(enemy, i);

    this.equip(this.current, true);
    this.startRound(true);
    this.sound.setVolume(o.settings.volume);
    this.loop = this.loop.bind(this);
    this.raf = requestAnimationFrame(this.loop);
    this.pushHud();
  }

  /* ---------------- public controls ---------------- */
  resize(w: number, h: number) {
    const q = this.o.settings.quality;
    const dpr = Math.min(window.devicePixelRatio || 1, q === 'ultra' ? 2.2 : q === 'high' ? 1.75 : q === 'medium' ? 1.25 : .85);
    this.renderer.setPixelRatio(dpr);
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h; this.camera.updateProjectionMatrix();
    this.vmCamera.aspect = w / h; this.vmCamera.updateProjectionMatrix();
  }
  /** Finger (or mouse) drag, in pixels of the *game* — already un-rotated by the UI. */
  look(dx: number, dy: number) {
    const s = this.o.settings;
    const scoped = this.aimAmt > .5;
    const k = .0023 * s.sensitivity * (scoped ? s.scopeSens * (1.6 - this.aimAmt) : 1);
    this.yaw -= dx * k;
    this.pitch = clamp(this.pitch - dy * k * (s.invertY ? -1 : 1), -1.45, 1.45);
    this.swayX = clamp(this.swayX + dx * .00022, -.05, .05);
    this.swayY = clamp(this.swayY + dy * .00016, -.035, .035);
  }
  jump() {
    if (!this.alive || this.phase === 'freeze' || !this.grounded) return;
    this.vy = 4.7; this.grounded = false; this.sound.jump(); this.slideT = 0;
  }
  reload() {
    const w = weaponById(this.current), a = this.ammo[this.current];
    if (!a || this.reloadT > 0 || a.mag >= w.mag || a.reserve <= 0 || !this.alive) return;
    this.reloadTotal = w.reload; this.reloadT = w.reload; this.sound.reload(w.reload);
  }
  swap() {
    const other = this.current === this.primary ? this.secondary : this.primary;
    if (other && other !== this.current) this.equip(other);
  }
  setSettings(s: Settings) { this.o.settings = s; this.sound.setVolume(s.volume); }
  setPaused(p: boolean) { this.paused = p; this.last = performance.now(); }
  unlockAudio() { this.sound.init(); }
  dispose() {
    this.disposed = true; cancelAnimationFrame(this.raf); this.sound.close();
    this.renderer.dispose();
  }
  buy(id: string): boolean {
    if (!this.canBuy()) return false;
    if (id === 'armor' || id === 'helmet') {
      const price = id === 'armor' ? 650 : 1000;
      if (this.money < price || (id === 'armor' ? this.armor >= 100 : this.helmet && this.armor >= 100)) return false;
      this.money -= price; this.armor = 100; if (id === 'helmet') this.helmet = true;
    } else if (id === 'he' || id === 'smoke' || id === 'kit') {
      const price = id === 'kit' ? 400 : 300;
      if (this.money < price) return false;
      if (id === 'he' && this.he >= 2) return false;
      if (id === 'smoke' && this.smokeN >= 2) return false;
      if (id === 'kit' && this.kit) return false;
      this.money -= price;
      if (id === 'he') this.he++; else if (id === 'smoke') this.smokeN++; else this.kit = true;
    } else {
      const w = weaponById(id);
      if (this.money < w.price) return false;
      this.money -= w.price;
      if (w.type === 'pistol') this.secondary = w.id; else this.primary = w.id;
      this.giveAmmo(w.id); this.equip(w.id);
    }
    this.sound.init(); this.sound.click(); this.pushHud();
    return true;
  }
  throwNade(kind: 'he' | 'smoke') {
    if (!this.alive || this.nadeCd > 0 || this.phase === 'freeze') return;
    if (kind === 'he' ? this.he <= 0 : this.smokeN <= 0) return;
    if (kind === 'he') this.he--; else this.smokeN--;
    this.nadeCd = .7; this.vmKickV += 2.2;
    const dir = this.viewDir();
    const g = buildGrenade(kind);
    g.position.copy(this.eye()).addScaledVector(dir, .6);
    this.scene.add(g);
    this.nades.push({ g, v: dir.multiplyScalar(17).add(new THREE.Vector3(0, 3.4, 0)).add(this.vel.clone().multiplyScalar(.6)),
      kind, fuse: kind === 'he' ? 1.7 : 2.2, team: this.o.team, owner: this.o.playerName });
    this.pushHud();
  }
  private canBuy() {
    if (!this.alive || this.phase === 'ended') return false;
    if (this.o.mode !== 'competitive') return true;
    return this.phase === 'freeze' || this.elapsed < 20;
  }

  /* ---------------- helpers ---------------- */
  private giveAmmo(id: string) { const w = weaponById(id); this.ammo[id] = { mag: w.mag, reserve: w.reserve }; }
  private eye() { return new THREE.Vector3(this.pos.x, this.pos.y + 1.68 - this.crouchAmt * .45, this.pos.z); }
  private viewDir() {
    const p = this.pitch + this.kickP, y = this.yaw + this.kickY;
    return new THREE.Vector3(-Math.sin(y) * Math.cos(p), Math.sin(p), -Math.cos(y) * Math.cos(p)).normalize();
  }
  private say(message: string, sub = '', secs = 2.6) {
    this.message = message; this.sub = sub; this.msgUntil = this.t + secs;
  }
  private equip(id: string, instant = false) {
    this.current = id; this.reloadT = 0; this.aimAmt = 0; this.o.input.aim = false;
    if (!this.ammo[id]) this.giveAmmo(id);
    while (this.vmPivot.children.length) this.vmPivot.remove(this.vmPivot.children[0]);
    const w = weaponById(id);
    this.gun = buildViewGun(w, this.o.skins[id] || null, this.o.glove, this.o.sleeve);
    this.vmPivot.add(this.gun.group);
    this.vmFlash = new THREE.Sprite(new THREE.SpriteMaterial({
      map: this.flashTex, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, depthTest: false }));
    this.vmFlash.position.set(0, w.type === 'pistol' ? .035 : .03, this.gun.muzzleZ - .1);
    this.vmFlash.scale.set(.5, .5, 1); this.vmFlash.visible = false; this.vmFlash.renderOrder = 9;
    this.gun.group.add(this.vmFlash);
    this.drawT = instant ? 0 : .38;
    if (!instant) this.sound.draw();
    this.pushHud();
  }
  private navClear(a: THREE.Vector3, b: THREE.Vector3) {
    const d = new THREE.Vector3().subVectors(b, a); const len = Math.hypot(d.x, d.z);
    if (len < .01) return true;
    d.y = 0; d.normalize();
    const o = a.clone(); o.y = 1.0;
    for (const c of this.colliders) {
      if (c.top < 1.25) continue;
      const t = rayBox(o, d, c, .5);
      if (t < len - .1 && t > .05) return false;
    }
    return true;
  }
  private findPath(from: THREE.Vector3, to: THREE.Vector3): THREE.Vector3[] {
    if (this.navClear(from, to)) return [to.clone()];
    const pick = (p: THREE.Vector3) => {
      let best = 0, bd = 1e9;
      NAV.forEach((n, i) => {
        const d = Math.hypot(n[0] - p.x, n[1] - p.z);
        const penalty = this.navClear(p, new THREE.Vector3(n[0], 0, n[1])) ? 0 : 60;
        if (d + penalty < bd) { bd = d + penalty; best = i; }
      });
      return best;
    };
    const s = pick(from), e = pick(to);
    const prev = new Map<number, number>(); const seen = new Set([s]); const q = [s];
    while (q.length) {
      const n = q.shift()!;
      if (n === e) break;
      for (const nb of this.edges[n]) if (!seen.has(nb)) { seen.add(nb); prev.set(nb, n); q.push(nb); }
    }
    if (!seen.has(e)) return [to.clone()];
    const chain = [e]; let cur = e;
    while (cur !== s) { cur = prev.get(cur)!; chain.unshift(cur); }
    const out = chain.map(i => new THREE.Vector3(NAV[i][0], 0, NAV[i][1]));
    out.push(to.clone());
    return out.filter((p, i) => i === 0 || p.distanceTo(out[i - 1]) > 1);
  }
  private los(a: THREE.Vector3, b: THREE.Vector3) {
    const d = new THREE.Vector3().subVectors(b, a); const len = d.length();
    if (len < .01) return true;
    d.divideScalar(len);
    for (const c of this.colliders) {
      const t = rayBox(a, d, c);
      if (t < len - .35 && t > .2) return false;
    }
    for (const s of this.smokes) {
      if (this.t > s.until || this.t - s.born < .8) continue;
      const ap = new THREE.Vector3().subVectors(s.pos, a);
      const t = clamp(ap.dot(d), 0, len);
      if (a.clone().addScaledVector(d, t).distanceTo(s.pos) < 3.2) return false;
    }
    return true;
  }
  private collide(p: THREE.Vector3, r: number, feet: number) {
    for (const c of this.colliders) {
      if (c.top <= feet + .35) continue;
      const dx = p.x - clamp(p.x, c.x - c.hw, c.x + c.hw);
      const dz = p.z - clamp(p.z, c.z - c.hd, c.z + c.hd);
      const d2 = dx * dx + dz * dz;
      if (d2 >= r * r) continue;
      if (d2 > 1e-9) {
        const d = Math.sqrt(d2);
        p.x += dx / d * (r - d); p.z += dz / d * (r - d);
      } else {
        // centre inside the box: leave by the nearest face
        const l = p.x - (c.x - c.hw), rt = c.x + c.hw - p.x;
        const u = p.z - (c.z - c.hd), dn = c.z + c.hd - p.z;
        const mn = Math.min(l, rt, u, dn);
        if (mn === l) p.x = c.x - c.hw - r; else if (mn === rt) p.x = c.x + c.hw + r;
        else if (mn === u) p.z = c.z - c.hd - r; else p.z = c.z + c.hd + r;
      }
    }
    p.x = clamp(p.x, -35.6, 35.6); p.z = clamp(p.z, -29.6, 29.6);
  }
  private groundAt(p: THREE.Vector3) {
    let g = 0;
    for (const c of this.colliders) {
      if (Math.abs(p.x - c.x) <= c.hw + .12 && Math.abs(p.z - c.z) <= c.hd + .12 && c.top <= p.y + .4)
        g = Math.max(g, c.top);
    }
    return g;
  }
  private panOf(p: THREE.Vector3) {
    const d = new THREE.Vector3().subVectors(p, this.pos); d.y = 0;
    if (d.lengthSq() < .01) return 0;
    d.normalize();
    return clamp(d.dot(new THREE.Vector3(Math.cos(this.yaw), 0, -Math.sin(this.yaw))), -1, 1);
  }

  /* ---------------- effects ---------------- */
  private emit(p: THREE.Vector3, n: number, col: number, speed: number, life: number, grav = 6, dir?: THREE.Vector3) {
    const c = new THREE.Color(col);
    for (let i = 0; i < n; i++) {
      const k = this.pHead = (this.pHead + 1) % 700;
      this.pPos.set([p.x, p.y, p.z], k * 3);
      const v = new THREE.Vector3(Math.random() - .5, Math.random() - .2, Math.random() - .5).normalize()
        .multiplyScalar(speed * (.35 + Math.random()));
      if (dir) v.addScaledVector(dir, speed * .8);
      this.pVel.set([v.x, v.y, v.z], k * 3);
      const f = .75 + Math.random() * .5;
      this.pCol.set([c.r * f, c.g * f, c.b * f], k * 3);
      this.pLife[k] = life * (.6 + Math.random() * .7); this.pGrav[k] = grav;
    }
  }
  private tracer(a: THREE.Vector3, b: THREE.Vector3, heavy = false) {
    const tr = this.tracers.find(x => x.life <= 0) || this.tracers[0];
    const d = new THREE.Vector3().subVectors(b, a); const len = d.length();
    if (len < .01) return;
    tr.m.position.copy(a).addScaledVector(d, .5);
    tr.m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize());
    tr.m.scale.set(heavy ? 2.4 : 1, len, heavy ? 2.4 : 1);
    (tr.m.material as THREE.MeshBasicMaterial).opacity = heavy ? .95 : .7;
    tr.m.visible = true; tr.life = heavy ? .16 : .075;
  }
  private puff(p: THREE.Vector3, scale: number, life: number, col = 0xffffff) {
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: this.flashTex, transparent: true, color: col, depthWrite: false, blending: THREE.AdditiveBlending }));
    s.position.copy(p); s.scale.setScalar(scale); this.scene.add(s);
    this.flashes.push({ s, life, grow: scale * 4 });
  }
  private explode(p: THREE.Vector3, big: boolean, team: Team, owner: string) {
    const radius = big ? 15 : 6.5;
    this.puff(p.clone().setY(p.y + .6), big ? 9 : 3.4, big ? .7 : .32, 0xffc478);
    this.puff(p.clone().setY(p.y + 1.2), big ? 6 : 2.2, big ? 1 : .45, 0xff7a2a);
    this.emit(p, big ? 220 : 90, 0xffa03c, big ? 22 : 13, .7, 9);
    this.emit(p, big ? 140 : 60, 0x5a4c38, big ? 14 : 8, 1.5, 5);
    this.emit(p, 40, 0xffe0a0, 18, .35, 2);
    this.worldLight.position.copy(p).y += 1.5; this.worldLight.intensity = big ? 900 : 260;
    this.sound.explosion(p.distanceTo(this.pos), this.panOf(p));
    const hurt = (dist: number) => Math.max(0, (big ? 220 : 96) * (1 - dist / radius) ** 1.3);
    this.bots.forEach(b => {
      if (!b.alive || b.team === team) return;
      const d = b.pos.distanceTo(p);
      if (d < radius && this.los(p.clone().setY(p.y + .7), b.pos.clone().setY(1.2)))
        this.damageBot(b, hurt(d), owner, team, big ? 'C4' : 'HE', false);
    });
    if (this.alive && this.o.team !== team) {
      const d = this.pos.distanceTo(p);
      if (d < radius) this.damagePlayer(hurt(d), owner, team, big ? 'C4' : 'HE', p, false);
    } else if (this.alive && big) {
      const d = this.pos.distanceTo(p);
      if (d < radius * .8) this.damagePlayer(hurt(d) * .8, owner, team, 'C4', p, false);
    }
    // lingering smoke column
    for (let i = 0; i < (big ? 22 : 8); i++) {
      const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: this.smokeTex, transparent: true, opacity: .55, color: 0x6b6259, depthWrite: false }));
      s.position.set(p.x + (Math.random() - .5) * 3, p.y + 1 + Math.random() * (big ? 6 : 2.5), p.z + (Math.random() - .5) * 3);
      s.scale.setScalar(2.4 + Math.random() * 3); this.scene.add(s);
      this.flashes.push({ s, life: 2.2 + Math.random() * 1.6, grow: .8 });
    }
  }

  /* ---------------- round / match ---------------- */
  private spawnOf(team: Team, i: number) {
    const xs = [0, -5, 5, -10, 10, -2.5];
    return new THREE.Vector3(xs[i % 6], 0, team === 'T' ? 26 : -26);
  }
  private botWeapon(b: Bot, i: number) {
    const comp = this.o.mode === 'competitive';
    if (comp && this.round === 1) return b.team === 'T' ? 'glock' : 'usp';
    if (comp && this.round === 2 && i % 2) return b.team === 'T' ? 'mac10' : 'mp9';
    if (i === 4 && (!comp || this.round >= 4)) return 'awp';
    const pool = b.team === 'T' ? ['ak47', 'ak47', 'galil', 'mac10', 'ssg08'] : ['m4a4', 'm4a1', 'mp9', 'm4a4', 'ssg08'];
    return pool[i % pool.length];
  }
  private assignRoute(b: Bot, slot: number) {
    const attacking = b.team === 'T';
    const lanes = [
      [new THREE.Vector3(-29, 15, 0)], [], [], [],
    ]; void lanes;
    const laneX = [-29, 29, 0, -29, 29][slot % 5];
    const site = laneX < 0 ? SITES[1] : laneX > 0 ? SITES[0] : SITES[slot % 2];
    b.hold = null; b.channel = 0;
    if (this.o.mode === 'competitive' && !attacking) {
      // CTs set up and hold angles instead of running at you
      const spots = [
        { p: new THREE.Vector3(-25.5, 0, -13.5), y: Math.PI }, { p: new THREE.Vector3(26, 0, -12.5), y: Math.PI },
        { p: new THREE.Vector3(2.5, 0, -15), y: Math.PI }, { p: new THREE.Vector3(-22, 0, -25.5), y: 2.6 },
        { p: new THREE.Vector3(22, 0, -25.5), y: -2.6 },
      ];
      // they face south, i.e. +Z, which is a group yaw of 0
      const s = spots[slot % 5];
      b.hold = s.p; b.holdYaw = slot < 3 ? 0 : (slot === 3 ? .5 : -.5);
      b.dests = [s.p]; b.path = this.findPath(b.pos, s.p);
      return;
    }
    const dirZ = attacking ? 1 : -1;   // T push north (-Z), CT in DM push south
    const via = laneX === 0
      ? [new THREE.Vector3(0, 0, 8 * dirZ), new THREE.Vector3(0, 0, -12 * dirZ)]
      : [new THREE.Vector3(laneX, 0, 18 * dirZ), new THREE.Vector3(laneX, 0, 0), new THREE.Vector3(laneX, 0, -14 * dirZ)];
    const siteSpots = [[-1, 0], [3, -2.5], [-3.5, 2.5], [1.5, 3], [-2, -3.5]][slot % 5];
    const end = attacking
      ? new THREE.Vector3(site.x + siteSpots[0] * (site.x > 0 ? 1 : -1) * .7, 0, site.z + siteSpots[1] * .7)
      : new THREE.Vector3(laneX === 0 ? 0 : laneX, 0, 26);
    b.dests = [...via, end];
    b.path = this.findPath(b.pos, b.dests.shift()!);
  }
  private startRound(first = false) {
    const mode = this.o.mode;
    this.bombState = 'carried'; this.bombSite = ''; this.bombT = 35; this.channel = 0;
    this.bombMesh.group.visible = false;
    this.elapsed = 0;
    this.roundTime = mode === 'competitive' ? 115 : 360;
    this.phase = mode === 'competitive' ? 'freeze' : 'live';
    this.phaseT = 2.4;
    this.smokes.forEach(s => s.sprites.forEach(x => this.scene.remove(x))); this.smokes = [];
    this.nades.forEach(n => this.scene.remove(n.g)); this.nades = [];

    this.pos.copy(this.spawnOf(this.o.team, 0)); this.vel.set(0, 0, 0); this.vy = 0;
    this.yaw = this.o.team === 'T' ? 0 : Math.PI; this.pitch = 0;
    this.hp = 100; this.alive = true; this.respawnIn = 0; this.crouchAmt = 0; this.spectating = '';
    if (!first && mode === 'competitive') {
      // you keep what you survived with; dying puts you back on a pistol
      if (this.lostWeapon) {
        this.primary = null; this.armor = 0; this.helmet = false; this.kit = false;
        this.secondary = this.o.team === 'T' ? 'glock' : 'usp';
        this.giveAmmo(this.secondary); this.current = this.secondary;
      } else { Object.keys(this.ammo).forEach(k => { const w = weaponById(k); this.ammo[k].reserve = w.reserve; }); }
      this.he = Math.min(this.he, 1); this.smokeN = Math.min(this.smokeN, 1);
      this.equip(this.current, true);
    }
    this.lostWeapon = false;

    let allyI = 0, enemyI = 0;
    this.bots.forEach(b => {
      const mine = b.team === this.o.team;
      const slot = mine ? allyI++ : enemyI++;
      b.pos.copy(this.spawnOf(b.team, mine ? slot + 1 : slot));
      b.yaw = b.team === 'T' ? Math.PI : 0;   // group +Z must face the enemy
      b.hp = 100; b.target = null; b.seenT = 0; b.react = 0; b.deathT = 0; b.crouch = 0; b.idle = 0;
      b.alive = !(mode === 'practice' && mine);
      b.parts.group.visible = b.alive;
      b.parts.group.rotation.set(0, b.yaw, 0);
      b.parts.group.position.copy(b.pos);
      b.parts.upper.position.y = 0;
      b.weapon = weaponById(this.botWeapon(b, mine ? slot + 1 : slot));
      if (b.alive) this.assignRoute(b, mine ? [0, 1, 3, 4][slot] : slot);
    });
    if (mode === 'competitive')
      this.say(`راند ${this.round}`, this.o.team === 'T' ? 'بمب رو تو سایت A یا B بکار — یا همه رو بزن' : 'از سایت‌ها دفاع کن و نذار بمب کاشته بشه', 2.4);
    else if (first) this.say(this.o.map.name, mode === 'practice' ? 'ربات‌ها شلیک نمی‌کنن؛ با همه‌ی اسلحه‌ها تمرین کن' : mode === 'arms' ? 'هر کشتن یک اسلحه‌ی تازه‌ست' : 'ری‌اسپاون فوریه؛ پولت تموم نمی‌شه', 2.8);
    this.pushHud();
  }
  private lostWeapon = false;
  private endRound(winner: Team, reason: string) {
    if (this.phase === 'ended' || this.phase === 'over') return;
    if (winner === 'T') this.scoreT++; else this.scoreCT++;
    const won = winner === this.o.team;
    this.money = Math.min(16000, this.money + (won ? 3250 : 1900));
    if (won) this.sound.roundWin(); else this.sound.roundLose();
    const done = this.scoreT >= 8 || this.scoreCT >= 8 || this.round >= 15;
    if (done) {
      this.phase = 'ended';
      const tWon = this.scoreT > this.scoreCT;
      this.result = this.scoreT === this.scoreCT ? 'مساوی' : (tWon === (this.o.team === 'T') ? 'پیروزی' : 'شکست');
      this.resultSub = reason;
    } else {
      this.phase = 'over'; this.phaseT = 4.2;
      this.say(won ? 'راند رو بردی' : 'راند رو باختی', `${reason} · +$${won ? 3250 : 1900}`, 4);
    }
    this.pushHud();
  }
  private addFeed(a: string, b: string, w: string, head: boolean, aTeam: Team) {
    this.feed.unshift({ id: ++this.feedId, a, b, w, head, mine: a === this.o.playerName || b === this.o.playerName, aTeam });
    this.feed = this.feed.slice(0, 5);
  }
  private damageBot(b: Bot, dmg: number, from: string, fromTeam: Team, wName: string, head: boolean) {
    if (!b.alive || dmg <= 0) return;
    b.hp -= dmg;
    b.lastSeen.copy(from === this.o.playerName ? this.pos : b.pos); b.seenT = Math.max(b.seenT, .6);
    if (b.hp > 0) return;
    b.alive = false; b.deathT = 0; b.target = null;
    this.addFeed(from, b.name, wName, head, fromTeam);
    this.emit(b.pos.clone().setY(1.2), 26, 0x8a1a12, 3.4, .6, 8);
    if (this.o.mode !== 'competitive') {
      if (fromTeam === 'T') this.scoreT++; else this.scoreCT++;
      b.respawnAt = this.t + (this.o.mode === 'practice' ? 1.2 : 2.4);
    }
    if (from === this.o.playerName) {
      this.kills++; this.killAt = this.t; if (head) this.headAt = this.t;
      this.sound.kill(head);
      this.money = Math.min(16000, this.money + (wName.includes('MAC') ? 600 : 300));
      if (this.o.mode === 'arms') {
        if (this.ladder >= LADDER.length - 1) {
          this.phase = 'ended'; this.result = 'پیروزی'; this.resultSub = 'با دیزرت ایگل کار رو تموم کردی';
        } else {
          this.ladder++;
          const id = LADDER[this.ladder];
          if (weaponById(id).type === 'pistol') { this.secondary = id; this.primary = null; } else this.primary = id;
          this.giveAmmo(id); this.equip(id);
          this.say(weaponById(id).name, `پله‌ی ${this.ladder + 1} از ${LADDER.length}`, 1.4);
        }
      }
    } else {
      const k = this.bots.find(x => x.name === from); if (k) k.kills++;
    }
    this.checkElimination();
    this.pushHud();
  }
  private damagePlayer(dmg: number, from: string, fromTeam: Team, wName: string, at: THREE.Vector3, head: boolean) {
    if (!this.alive || this.phase === 'freeze') return;
    let d = dmg;
    if (this.armor > 0 && (!head || this.helmet)) {
      const absorbed = Math.min(this.armor, d * .5);
      this.armor -= absorbed; d -= absorbed * .9;
    }
    this.hp -= d; this.hurtAt = this.t;
    this.hurtDir = Math.atan2(-(at.x - this.pos.x), -(at.z - this.pos.z)) - this.yaw;
    this.sound.hurt();
    this.kickP += .012; this.vmKickV += 1.4;
    if (this.hp > 0) { this.pushHud(); return; }
    this.hp = 0; this.alive = false; this.deaths++; this.lostWeapon = true; this.channel = 0;
    this.o.input.fire = false; this.o.input.aim = false;
    this.addFeed(from, this.o.playerName, wName, head, fromTeam);
    const k = this.bots.find(x => x.name === from); if (k) k.kills++;
    if (this.o.mode === 'competitive') {
      this.say('کشتنت', 'تا آخر راند از چشم هم‌تیمی‌ها می‌بینی — با انگشت دوربین رو بچرخون', 3);
      this.checkElimination();
    } else {
      if (fromTeam === 'T') this.scoreT++; else this.scoreCT++;
      this.respawnIn = 1.8;
      this.say(from + ' زدت', wName, 1.5);
    }
    this.pushHud();
  }
  private checkElimination() {
    if (this.o.mode !== 'competitive' || this.phase !== 'live') return;
    const alive = (tm: Team) => this.bots.filter(b => b.team === tm && b.alive).length + (this.o.team === tm && this.alive ? 1 : 0);
    const t = alive('T'), ct = alive('CT');
    if (ct === 0) this.endRound('T', 'همه‌ی ضدتروریست‌ها حذف شدن');
    else if (t === 0 && this.bombState !== 'planted') this.endRound('CT', 'همه‌ی تروریست‌ها حذف شدن');
  }
  private plantBomb(at: THREE.Vector3, who: string) {
    const site = SITES.find(s => Math.hypot(s.x - at.x, s.z - at.z) < 6.5) || SITES[0];
    this.bombState = 'planted'; this.bombSite = site.id; this.bombT = 35; this.beepAt = 0;
    this.bombPos.copy(at).setY(0);
    this.bombMesh.group.position.copy(this.bombPos);
    this.bombMesh.group.rotation.y = Math.random() * 3;
    this.bombMesh.group.visible = true;
    this.sound.plant();
    this.say('بمب کاشته شد', `سایت ${site.id} · ${who}`, 3);
    if (who === this.o.playerName) this.money = Math.min(16000, this.money + 300);
    // defenders rotate, attackers set up around the site
    this.bots.forEach(b => {
      if (!b.alive) return;
      if (b.team === 'CT') { b.hold = null; b.dests = []; b.path = this.findPath(b.pos, this.bombPos.clone()); b.idle = 0; }
      else if (b.pos.distanceTo(this.bombPos) > 14) { b.dests = []; b.path = this.findPath(b.pos, new THREE.Vector3(site.x, 0, site.z + 5)); }
    });
    this.pushHud();
  }

  /* ---------------- shooting ---------------- */
  private spreadNow() {
    const w = weaponById(this.current);
    const speed = Math.hypot(this.vel.x, this.vel.z);
    let s = w.spread * (1 - this.aimAmt * .68) + this.heat * .02;
    s += speed * (this.aimAmt > .5 ? .0022 : .0016);
    if (!this.grounded) s += w.type === 'sniper' ? .09 : .04;
    if (w.type === 'sniper' && this.aimAmt < .7) s += .055;
    if (this.crouchAmt > .5) s *= .72;
    return s;
  }
  private shoot() {
    const w = weaponById(this.current), a = this.ammo[this.current];
    if (a.mag <= 0) { this.sound.dry(); this.reload(); this.nextShot = this.t + .3; return; }
    a.mag--; this.shots++;
    this.nextShot = this.t + 60 / w.rpm;
    this.heat = Math.min(1, this.heat + .16);
    this.burstShots++;
    const origin = this.eye();
    const right = new THREE.Vector3(Math.cos(this.yaw), 0, -Math.sin(this.yaw));
    // muzzle sits where the gun looks like it is, not in the middle of your face
    const muzzle = origin.clone().addScaledVector(this.viewDir(), .9)
      .addScaledVector(right, .2 * (1 - this.aimAmt)).add(new THREE.Vector3(0, -.17 * (1 - this.aimAmt * .7), 0));
    this.sound.shot(w.caliber, !!w.suppressor);
    if (this.vmFlash && !w.suppressor) {
      this.vmFlash.visible = true;
      this.vmFlash.material.rotation = Math.random() * 6.28;
      this.vmFlash.scale.setScalar((w.type === 'sniper' ? .85 : .5) * (.8 + Math.random() * .5));
      this.vmFlashT = .05;
    }
    this.vmLight.intensity = w.suppressor ? 2 : 14;
    this.worldLight.position.copy(muzzle); this.worldLight.intensity = w.suppressor ? 3 : 60;
    this.vmKickV += 5.5 + w.caliber * 7; this.boltT = 1;
    this.emit(muzzle, 2, 0xc9a24a, 1.6, .5, 12, right);       // spent brass
    if (w.type === 'sniper') this.o.input.aim = false;

    const spread = this.spreadNow();
    for (let p = 0; p < w.pellets; p++) {
      const dir = this.viewDir();
      const g = () => (Math.random() + Math.random() + Math.random() - 1.5) / 1.5;
      dir.addScaledVector(right, g() * spread).y += g() * spread;
      dir.normalize();
      this.traceShot(origin, dir, muzzle, w);
    }
    // recoil climbs and starts wandering sideways if you hold the trigger
    const climb = w.recoil * (1 - this.aimAmt * .25) * (this.crouchAmt > .5 ? .8 : 1);
    this.kickP += climb;
    if (this.burstShots > 4) this.kickY += Math.sin(this.burstShots * .9) * w.recoil * .55;
    this.pitch = clamp(this.pitch + climb * .22, -1.45, 1.45);
    this.pushHud();
  }
  private traceShot(origin: THREE.Vector3, dir: THREE.Vector3, muzzle: THREE.Vector3, w: Weapon) {
    let bestT = 130, hitBot: Bot | null = null, head = false;
    const groundT = dir.y < -1e-5 ? -origin.y / dir.y : Infinity;
    if (groundT < bestT) bestT = groundT;
    for (const c of this.colliders) {
      const t = rayBox(origin, dir, c);
      if (t < bestT && t > .05) bestT = t;
    }
    let wallT = bestT;
    for (const b of this.bots) {
      if (!b.alive || b.team === this.o.team) continue;
      const crouch = b.crouch * .38;
      const tests: [number, number, boolean][] = [
        [1.74 - crouch, .17, true], [1.34 - crouch, .34, false], [.92 - crouch * .6, .3, false], [.45, .26, false],
      ];
      for (const [y, r, isHead] of tests) {
        const t = raySphere(origin, dir, new THREE.Vector3(b.pos.x, y, b.pos.z), r);
        if (t < bestT) { bestT = t; hitBot = b; head = isHead; }
      }
    }
    const end = origin.clone().addScaledVector(dir, Math.min(bestT, 90));
    if (!w.suppressor) this.tracer(muzzle, end, w.type === 'sniper');
    else if (Math.random() < .5) this.tracer(muzzle, end);
    if (hitBot && bestT <= wallT + .01) {
      const fall = w.type === 'shotgun' ? clamp(1 - bestT / 26, .12, 1) : clamp(1 - bestT / 260, .7, 1);
      const dmg = w.damage * fall * (head ? 3.2 : bestT && end.y < .7 ? .75 : 1);
      this.hits++; this.hitAt = this.t;
      this.sound.hit(head);
      this.emit(end, head ? 22 : 13, 0x9a1c12, 2.6, .5, 7, dir);
      this.damageBot(hitBot, dmg, this.o.playerName, this.o.team, w.name, head);
    } else if (bestT < 90) {
      const back = dir.clone().multiplyScalar(-1);
      this.emit(end, 7, 0xcbb287, 2.2, .55, 6, back);
      this.emit(end, 4, 0xffc26b, 4.5, .22, 10, back);
    }
    void wallT;
  }

  /* ---------------- bots ---------------- */
  private botThink(b: Bot) {
    const eye = b.pos.clone().setY(1.66 - b.crouch * .38);
    const fwd = new THREE.Vector3(Math.sin(b.yaw), 0, Math.cos(b.yaw));
    let best: Bot | 'player' | null = null, bd = 1e9;
    const consider = (who: Bot | 'player', p: THREE.Vector3, alive: boolean) => {
      if (!alive) return;
      const c = p.clone().setY(1.25);
      const d = eye.distanceTo(c);
      if (d > 46 || d > bd) return;
      const to = new THREE.Vector3().subVectors(p, b.pos); to.y = 0; to.normalize();
      if (d > 9 && to.dot(fwd) < -0.25) return;                    // roughly in front of them
      if (!this.los(eye, c)) return;
      best = who; bd = d;
    };
    if (b.team !== this.o.team) consider('player', this.pos, this.alive);
    this.bots.forEach(x => { if (x.team !== b.team) consider(x, x.pos, x.alive); });
    if (best) {
      if (this.o.mode === 'practice') { b.target = null; return; }
      if (b.target !== best) {
        b.react = [0.95, 0.6, 0.36, 0.22][b.team === this.o.team ? 1 : this.o.difficulty] * (0.75 + Math.random() * .6);
        b.burst = 0;
      }
      b.target = best; b.seenT = 1.4;
      b.lastSeen.copy(best === 'player' ? this.pos : (best as Bot).pos);
    } else if (b.seenT <= 0) b.target = null;
  }
  private botShoot(b: Bot, tp: THREE.Vector3, dist: number) {
    const w = b.weapon;
    const diff = b.team === this.o.team ? 1 : this.o.difficulty;
    const acc = [.16, .27, .4, .55][diff];
    const moving = b.target === 'player' ? Math.hypot(this.vel.x, this.vel.z) : (b.target as Bot).speedNow;
    let chance = acc * clamp(1.25 - dist / 52, .25, 1.15) * (b.speedNow > 1.2 ? .6 : 1) * (1 - clamp(moving / 14, 0, .45));
    if (w.type === 'sniper') chance *= 2.1;
    if (b.crouch > .5) chance *= 1.25;
    const hit = Math.random() < chance;
    const head = hit && Math.random() < .09 + diff * .04;
    const muzzle = new THREE.Vector3(); b.parts.muzzle.getWorldPosition(muzzle);
    const end = tp.clone();
    end.y = head ? 1.7 : 1.15 + Math.random() * .3;
    if (!hit) {
      const side = new THREE.Vector3(Math.cos(b.yaw), 0, -Math.sin(b.yaw));
      end.addScaledVector(side, (Math.random() - .5) * (1.2 + dist * .09));
      end.y += (Math.random() - .35) * 1.4;
      // misses still bite into the wall behind you
      const d = new THREE.Vector3().subVectors(end, muzzle).normalize();
      let t = 70;
      for (const c of this.colliders) { const h = rayBox(muzzle, d, c); if (h < t && h > .5) t = h; }
      if (d.y < -1e-5) t = Math.min(t, -muzzle.y / d.y);
      end.copy(muzzle).addScaledVector(d, Math.min(t, 70));
      this.emit(end, 5, 0xcbb287, 2, .5, 6);
    }
    this.tracer(muzzle, end, w.type === 'sniper');
    b.flash.visible = true; b.flashT = .05;
    b.flash.material.rotation = Math.random() * 6;
    this.sound.shot(w.caliber, !!w.suppressor, b.pos.distanceTo(this.pos), this.panOf(b.pos));
    if (!hit) return;
    const factor = [.4, .58, .78, .96][diff];
    const dmg = Math.min(w.damage, 72) * factor * (head ? 2.4 : 1) * (w.type === 'shotgun' ? 3 : 1);
    if (b.target === 'player') this.damagePlayer(dmg, b.name, b.team, w.name, b.pos, head);
    else if (b.target) this.damageBot(b.target, dmg * 1.15, b.name, b.team, w.name, head);
  }
  private updateBot(b: Bot, dt: number) {
    if (b.flashT > 0) { b.flashT -= dt; if (b.flashT <= 0) b.flash.visible = false; }
    if (!b.alive) {
      b.deathT += dt;
      const f = clamp(b.deathT / .55, 0, 1);
      b.parts.group.rotation.x = -f * f * Math.PI / 2 * .96;
      b.parts.group.position.y = -f * .12 - Math.max(0, b.deathT - 4) * .3;
      if (this.o.mode !== 'competitive' && b.deathT > .5 && this.t >= (b.respawnAt ?? 1e9)) {
        const slot = this.bots.filter(x => x.team === b.team).indexOf(b);
        b.pos.copy(this.spawnOf(b.team, b.team === this.o.team ? slot + 1 : slot));
        b.hp = 100; b.alive = true; b.deathT = 0; b.target = null; b.crouch = 0;
        b.parts.group.rotation.set(0, b.yaw, 0); b.parts.group.position.copy(b.pos);
        b.weapon = weaponById(this.botWeapon(b, (slot + Math.floor(this.t / 20)) % 5));
        this.assignRoute(b, slot + (Math.random() < .5 ? 0 : 2));
        this.emit(b.pos.clone().setY(1), 18, b.team === 'CT' ? 0x5fa8d8 : 0xd8a419, 2.4, .5, -2);
      }
      return;
    }
    if (this.phase === 'freeze' || this.phase === 'ended') { this.animateBot(b, dt, 0); return; }

    b.think -= dt; b.seenT -= dt;
    if (b.think <= 0) { b.think = .13; this.botThink(b); }
    if (b.target && (b.target === 'player' ? !this.alive : !b.target.alive)) b.target = null;

    const comp = this.o.mode === 'competitive';
    let want: THREE.Vector3 | null = null;
    let speed = 4.6;
    b.channel = Math.max(0, b.channel - dt * 2);

    // objective work: plant, defuse
    if (comp && !b.target) {
      if (b.team === 'T' && this.bombState === 'carried' && this.elapsed > 14) {
        const site = SITES.find(s => Math.hypot(s.x - b.pos.x, s.z - b.pos.z) < 4.2);
        if (site) { b.channel += dt * 3; if (b.channel > 3.2) { this.plantBomb(b.pos, b.name); b.channel = 0; } this.animateBot(b, dt, 0, true); return; }
      }
      if (b.team === 'CT' && this.bombState === 'planted' && b.pos.distanceTo(this.bombPos) < 1.9) {
        b.channel += dt * 3;
        if (b.channel > 5.5) {
          this.bombState = 'defused'; this.bombMesh.group.visible = false;
          this.endRound('CT', `${b.name} بمب رو خنثی کرد`);
        }
        this.animateBot(b, dt, 0, true); return;
      }
    }

    if (b.target) {
      const tp = (b.target === 'player' ? this.pos : b.target.pos).clone();
      const dist = b.pos.distanceTo(tp);
      const desired = Math.atan2(tp.x - b.pos.x, tp.z - b.pos.z);
      b.yaw = angleLerp(b.yaw, desired, dt * (7 - dist * .05));
      b.crouch = clamp(b.crouch + ((dist > 17 && b.weapon.type !== 'smg') ? dt * 3 : -dt * 4), 0, 1);
      b.strafeT -= dt;
      if (b.strafeT <= 0) { b.strafeT = .7 + Math.random() * 1.4; b.strafe = Math.random() < .72 ? -b.strafe : 0; }
      if (b.crouch < .5) {
        const side = new THREE.Vector3(Math.cos(b.yaw), 0, -Math.sin(b.yaw));
        want = b.pos.clone().addScaledVector(side, b.strafe * 3);
        if (dist > 19) want.lerp(tp, .45);
        if (dist < 5) want.add(new THREE.Vector3(b.pos.x - tp.x, 0, b.pos.z - tp.z).normalize().multiplyScalar(3));
        speed = 2.7;
      }
      b.react -= dt;
      if (b.seenT > .9 && b.react <= 0) {
        if (b.pauseT > 0) b.pauseT -= dt;
        else if (this.t >= b.nextShot) {
          this.botShoot(b, tp, dist);
          b.nextShot = this.t + 60 / (b.weapon.rpm * (b.weapon.type === 'sniper' ? .8 : .62));
          if (++b.burst >= (b.weapon.auto ? 4 + Math.random() * 6 : 1)) { b.burst = 0; b.pauseT = .45 + Math.random() * .8; }
        }
      }
      // the occasional grenade when you're dug in far away
      if (Math.random() < dt * .012 && dist > 13 && dist < 30 && b.team !== this.o.team) {
        const g = buildGrenade('he'); g.position.copy(b.pos).setY(1.7); this.scene.add(g);
        const to = new THREE.Vector3().subVectors(tp, b.pos);
        this.nades.push({ g, v: to.normalize().multiplyScalar(12 + dist * .22).add(new THREE.Vector3(0, 5.5, 0)),
          kind: 'he', fuse: 1.8, team: b.team, owner: b.name });
      }
    } else {
      b.crouch = clamp(b.crouch - dt * 4, 0, 1);
      if (b.seenT > 0 && b.lastSeen.lengthSq() > 0 && b.pos.distanceTo(b.lastSeen) > 4 && !b.hold) {
        want = b.lastSeen; speed = 4.2;
      } else if (b.path.length) {
        want = b.path[0];
        if (Math.hypot(want.x - b.pos.x, want.z - b.pos.z) < 1.4) {
          b.path.shift();
          if (!b.path.length && b.dests.length) b.path = this.findPath(b.pos, b.dests.shift()!);
          want = b.path[0] || null;
        }
      } else if (b.hold) {
        b.yaw = angleLerp(b.yaw, b.holdYaw + Math.sin(this.t * .5 + b.pos.x) * .35, dt * 2);
        b.idle += dt;
        if (b.idle > 6 && comp && this.bombState === 'planted') { b.hold = null; b.path = this.findPath(b.pos, this.bombPos.clone()); }
      } else {
        // arrived: attackers mill around the site, DM bots pick a new fight
        b.idle += dt;
        if (b.idle > (comp ? 5 : 1)) {
          b.idle = 0;
          if (comp) {
            const s = SITES[Math.random() < .5 ? 0 : 1];
            b.path = this.findPath(b.pos, new THREE.Vector3(s.x + (Math.random() - .5) * 6, 0, s.z + 4 + Math.random() * 6));
          } else this.assignRoute(b, Math.floor(Math.random() * 5));
        }
        b.yaw = angleLerp(b.yaw, b.yaw + Math.sin(this.t * .7 + b.pos.z) * .8, dt * 1.5);
      }
      speed = b.weapon.moveSpeed * .92;
    }

    let moved = 0;
    if (want) {
      const d = new THREE.Vector3(want.x - b.pos.x, 0, want.z - b.pos.z);
      const len = d.length();
      if (len > .25) {
        d.divideScalar(len);
        // separation so squads don't stack into one person
        this.bots.forEach(x => {
          if (x === b || !x.alive) return;
          const away = new THREE.Vector3().subVectors(b.pos, x.pos); away.y = 0;
          const dd = away.length();
          if (dd < 1.5 && dd > .01) d.addScaledVector(away.normalize(), (1.5 - dd) * 1.1);
        });
        if (this.alive) {
          const away = new THREE.Vector3().subVectors(b.pos, this.pos); away.y = 0;
          if (away.length() < 1.2 && away.length() > .01) d.addScaledVector(away.normalize(), .8);
        }
        d.normalize();
        const before = b.pos.clone();
        b.pos.addScaledVector(d, Math.min(len, speed * dt));
        this.collide(b.pos, .38, 0);
        moved = b.pos.distanceTo(before) / Math.max(dt, 1e-4);
        if (!b.target) b.yaw = angleLerp(b.yaw, Math.atan2(d.x, d.z), dt * 6);
        if (moved < speed * .18) {
          b.stuck += dt;
          if (b.stuck > .7) {
            b.stuck = 0; b.seenT = 0;
            // close enough to a blocked destination counts as arrived
            if (b.path.length === 1 && b.pos.distanceTo(b.path[0]) < 3.2) b.path = [];
            else if (b.path.length) b.path = this.findPath(b.pos, b.path[b.path.length - 1]);
          }
        } else b.stuck = 0;
      }
    }
    b.speedNow = lerp(b.speedNow, moved, .25);
    this.animateBot(b, dt, moved);
  }
  private animateBot(b: Bot, dt: number, speed: number, kneel = false) {
    const p = b.parts;
    p.group.position.copy(b.pos);
    p.group.rotation.y = b.yaw;
    b.walk += dt * (2.2 + speed * 1.85);
    const amp = clamp(speed / 4.6, 0, 1) * .72;
    const crouch = kneel ? 1 : b.crouch;
    p.legL.rotation.x = Math.sin(b.walk) * amp - crouch * .5;
    p.legR.rotation.x = -Math.sin(b.walk) * amp + crouch * .25;
    p.legL.scale.y = p.legR.scale.y = 1 - crouch * .38;
    p.upper.position.y = -crouch * .4 + Math.abs(Math.sin(b.walk)) * .05 * amp;
    p.upper.rotation.x = amp * .13 + crouch * .12;
    p.upper.rotation.y = Math.sin(b.walk) * .07 * amp;
    p.head.rotation.y = Math.sin(this.t * .6 + b.pos.x) * (b.target ? .05 : .22);
    p.gun.position.y = 1.44 + Math.sin(b.walk * 2) * .012 * amp - (b.target ? 0 : .06);
    p.gun.rotation.x = b.target ? Math.sin(this.t * 9 + b.pos.x) * .012 : .18;
  }

  /* ---------------- main loop ---------------- */
  private loop(now: number) {
    if (this.disposed) return;
    this.raf = requestAnimationFrame(this.loop);
    let dt = (now - this.last) / 1000; this.last = now;
    dt = clamp(dt, 0, .05);
    if (dt > 0) this.fps = lerp(this.fps, 1 / dt, .06);
    if (!this.paused) this.update(dt);
    this.renderer.clear();
    this.renderer.render(this.scene, this.camera);
    if (this.alive && !(this.aimAmt > .72 && weaponById(this.current).scope) && this.phase !== 'ended') {
      this.renderer.clearDepth();
      this.renderer.render(this.vmScene, this.vmCamera);
    }
  }
  private update(dt: number) {
    this.t += dt;
    const inp = this.o.input, w = weaponById(this.current);
    this.mapUpdate(dt, this.t);

    /* ---- match clock ---- */
    if (this.phase === 'freeze') {
      this.phaseT -= dt;
      if (this.phaseT <= 0) { this.phase = 'live'; this.say('حرکت کن!', '', .9); this.sound.plant(); }
    } else if (this.phase === 'over') {
      this.phaseT -= dt;
      if (this.phaseT <= 0) { this.round++; this.startRound(); }
    } else if (this.phase === 'live') {
      this.elapsed += dt;
      if (this.bombState === 'planted') {
        this.bombT -= dt;
        const interval = this.bombT < 8 ? .28 : this.bombT < 18 ? .55 : 1;
        if (this.t >= this.beepAt) {
          this.beepAt = this.t + interval;
          if (this.bombPos.distanceTo(this.pos) < 34) this.sound.beep(this.bombT < 8);
          this.bombMesh.led.visible = !this.bombMesh.led.visible;
        }
        if (this.bombT <= 0) {
          this.bombState = 'exploded'; this.bombMesh.group.visible = false;
          this.explode(this.bombPos.clone(), true, 'T', 'C4');
          this.endRound('T', 'بمب منفجر شد');
        }
      } else {
        this.roundTime -= dt;
        if (this.roundTime <= 0) {
          if (this.o.mode === 'competitive') this.endRound('CT', 'وقت تموم شد و بمب کاشته نشد');
          else {
            this.phase = 'ended';
            const mine = this.o.team === 'T' ? this.scoreT : this.scoreCT;
            const theirs = this.o.team === 'T' ? this.scoreCT : this.scoreT;
            this.result = mine === theirs ? 'مساوی' : mine > theirs ? 'پیروزی' : 'شکست';
            this.resultSub = 'وقت مسابقه به پایان رسید';
          }
        }
      }
      if (this.o.mode === 'deathmatch' && (this.scoreT >= 40 || this.scoreCT >= 40)) {
        this.phase = 'ended';
        this.result = (this.o.team === 'T' ? this.scoreT : this.scoreCT) >= 40 ? 'پیروزی' : 'شکست';
        this.resultSub = 'تیم برنده به ۴۰ کشتن رسید';
      }
    }
    if (!this.alive && this.o.mode !== 'competitive' && this.phase === 'live') {
      this.respawnIn -= dt;
      if (this.respawnIn <= 0) {
        this.alive = true; this.hp = 100; this.armor = 100; this.helmet = true;
        this.pos.copy(this.spawnOf(this.o.team, Math.floor(Math.random() * 3)));
        this.yaw = this.o.team === 'T' ? 0 : Math.PI; this.pitch = 0; this.vel.set(0, 0, 0);
        Object.keys(this.ammo).forEach(k => this.giveAmmo(k));
        this.he = Math.max(this.he, 1); this.smokeN = Math.max(this.smokeN, 1);
        this.equip(this.current, true);
        this.emit(this.pos.clone().setY(1), 22, 0xffc26b, 2.6, .5, -2);
        this.pushHud();
      }
    }

    /* ---- player movement ---- */
    const frozen = this.phase === 'freeze' || this.phase === 'ended';
    if (this.alive && !frozen) {
      const wantCrouch = inp.crouch;
      if (wantCrouch && !this.wasCrouch && Math.hypot(this.vel.x, this.vel.z) > 4.4 && this.grounded) {
        this.slideT = .7; this.sound.land();
        this.emit(this.pos.clone().setY(.2), 16, 0xcbb287, 2, .6, 5);
      }
      this.wasCrouch = wantCrouch;
      this.slideT = Math.max(0, this.slideT - dt);
      const crouchTarget = wantCrouch || this.slideT > 0 ? 1 : 0;
      this.crouchAmt = clamp(this.crouchAmt + (crouchTarget ? dt * 7 : -dt * 6), 0, 1);

      const fwd = new THREE.Vector3(-Math.sin(this.yaw), 0, -Math.cos(this.yaw));
      const right = new THREE.Vector3(Math.cos(this.yaw), 0, -Math.sin(this.yaw));
      const wish = new THREE.Vector3()
        .addScaledVector(fwd, inp.moveY).addScaledVector(right, inp.moveX);
      const mag = Math.min(1, wish.length());
      if (wish.lengthSq() > 0) wish.normalize();
      const max = w.moveSpeed * (this.crouchAmt > .5 && this.slideT <= 0 ? .46 : 1)
        * (this.aimAmt > .5 ? .58 : 1) * (inp.walk ? .52 : 1)
        * (this.channel > 0 ? .25 : 1);
      if (this.slideT > 0) {
        this.vel.multiplyScalar(Math.max(0, 1 - dt * 2.2));
        this.vel.addScaledVector(wish, dt * 3);
      } else if (this.grounded) {
        const target = wish.multiplyScalar(mag * max);
        const k = 1 - Math.exp(-dt * (mag > .05 ? 11 : 14));
        this.vel.x = lerp(this.vel.x, target.x, k);
        this.vel.z = lerp(this.vel.z, target.z, k);
      } else {
        this.vel.addScaledVector(wish, dt * 6.5);
        const s = Math.hypot(this.vel.x, this.vel.z), cap = w.moveSpeed * 1.12;
        if (s > cap) { this.vel.x *= cap / s; this.vel.z *= cap / s; }
      }
      this.pos.addScaledVector(this.vel, dt);
      this.collide(this.pos, .38, this.pos.y);
      // nobody walks through a teammate
      this.bots.forEach(b => {
        if (!b.alive) return;
        const d = new THREE.Vector3().subVectors(this.pos, b.pos); d.y = 0;
        const len = d.length();
        if (len < .72 && len > .01) this.pos.addScaledVector(d.normalize(), .72 - len);
      });

      this.vy -= 13.5 * dt;
      this.pos.y += this.vy * dt;
      const g = this.groundAt(this.pos);
      if (this.pos.y <= g) {
        if (!this.grounded && this.vy < -3) { this.landDip = clamp(-this.vy / 26, 0, .22); this.sound.land();
          this.emit(this.pos.clone().setY(g + .1), 10, 0xcbb287, 1.6, .5, 5); }
        this.pos.y = g; this.vy = 0; this.grounded = true;
      } else if (this.pos.y > g + .02) this.grounded = false;

      const speed = Math.hypot(this.vel.x, this.vel.z);
      if (this.grounded && speed > .6) {
        this.bob += dt * (5 + speed * 1.5);
        this.stepAcc += speed * dt;
        if (this.stepAcc > 2.6) { this.stepAcc = 0; if (speed > 2.6 && this.crouchAmt < .5) this.sound.step(speed > 4); }
      }
      this.landDip = Math.max(0, this.landDip - dt * .55);
    } else {
      this.vel.multiplyScalar(Math.max(0, 1 - dt * 8));
      this.crouchAmt = clamp(this.crouchAmt - dt * 4, 0, 1);
    }

    /* ---- bomb interaction ---- */
    this.prompt = null; this.siteHere = '';
    if (this.o.mode === 'competitive') {
      const site = SITES.find(s => Math.hypot(s.x - this.pos.x, s.z - this.pos.z) < 5.4);
      if (site) this.siteHere = site.id;
      if (this.alive && this.phase === 'live') {
        if (this.o.team === 'T' && this.bombState === 'carried' && site) this.prompt = 'plant';
        if (this.o.team === 'CT' && this.bombState === 'planted' && this.pos.distanceTo(this.bombPos) < 2.2) this.prompt = 'defuse';
      }
    }
    if (this.prompt && inp.interact) {
      const need = this.prompt === 'plant' ? 3 : this.kit ? 5 : 8;
      this.channel += dt / need;
      if (Math.floor(this.channel * 8) !== Math.floor((this.channel - dt / need) * 8)) this.sound.beep();
      if (this.channel >= 1) {
        this.channel = 0;
        if (this.prompt === 'plant') this.plantBomb(this.pos, this.o.playerName);
        else {
          this.bombState = 'defused'; this.bombMesh.group.visible = false;
          this.money = Math.min(16000, this.money + 300);
          this.endRound('CT', 'بمب رو خنثی کردی');
        }
      }
    } else this.channel = 0;

    /* ---- weapon ---- */
    this.nadeCd = Math.max(0, this.nadeCd - dt);
    this.heat = Math.max(0, this.heat - dt * 1.9);
    if (!inp.fire) this.burstShots = 0;
    this.kickP *= Math.exp(-dt * 7.5); this.kickY *= Math.exp(-dt * 7.5);
    this.swayX *= Math.exp(-dt * 6); this.swayY *= Math.exp(-dt * 6);
    this.boltT = Math.max(0, this.boltT - dt * 9);
    this.drawT = Math.max(0, this.drawT - dt);
    const wantAim = inp.aim && this.alive && this.reloadT <= 0 && this.channel <= 0 ? 1 : 0;
    this.aimAmt = clamp(this.aimAmt + (wantAim ? dt * 7 : -dt * 9), 0, 1);
    if (this.reloadT > 0) {
      this.reloadT -= dt;
      if (this.reloadT <= 0) {
        const a = this.ammo[this.current];
        const take = Math.min(w.mag - a.mag, a.reserve);
        a.mag += take; a.reserve -= take; this.pushHud();
      }
    }
    if (this.alive && !frozen && this.reloadT <= 0 && this.channel <= 0) {
      const trigger = w.auto ? inp.fire : inp.fire && !this.prevFire;
      if (trigger && this.t >= this.nextShot) this.shoot();
    }
    this.prevFire = inp.fire;
    if (this.vmFlashT > 0) { this.vmFlashT -= dt; if (this.vmFlashT <= 0 && this.vmFlash) this.vmFlash.visible = false; }
    this.vmLight.intensity *= Math.exp(-dt * 40);
    this.worldLight.intensity *= Math.exp(-dt * 16);

    /* ---- camera ---- */
    const bobY = this.grounded ? Math.abs(Math.sin(this.bob)) * .035 * clamp(Math.hypot(this.vel.x, this.vel.z) / 5, 0, 1) : 0;
    this.spectating = '';
    if (this.alive) {
      const e = this.eye();
      this.camera.position.set(e.x, e.y + bobY - this.landDip, e.z);
    } else {
      const mate = this.bots.find(b => b.team === this.o.team && b.alive);
      if (mate && this.o.mode === 'competitive') {
        this.spectating = mate.name;
        const back = new THREE.Vector3(Math.sin(this.yaw), 0, Math.cos(this.yaw));
        this.camera.position.copy(mate.pos).addScaledVector(back, 4.2).setY(2.6);
        this.pos.x = mate.pos.x; this.pos.z = mate.pos.z;
      } else {
        this.camera.position.set(this.pos.x, Math.min(9, 1.6 + (1.8 - this.respawnIn) * 5), this.pos.z + 4);
      }
    }
    this.camera.rotation.set(this.pitch + this.kickP, this.yaw + this.kickY,
      Math.sin(this.bob) * .004 + this.swayX * .5 + (this.slideT > 0 ? .05 : 0));
    const ads = this.aimAmt * this.aimAmt * (3 - 2 * this.aimAmt);
    const fov = lerp(this.o.settings.fov + (this.slideT > 0 ? 7 : 0), this.o.settings.fov * w.zoom, ads);
    if (Math.abs(fov - this.camera.fov) > .05) { this.camera.fov = fov; this.camera.updateProjectionMatrix(); }

    /* ---- view model ---- */
    if (this.gun) {
      // spring so the gun punches back and settles, instead of teleporting
      this.vmKickV += (-this.vmKick * 190 - this.vmKickV * 17) * dt;
      this.vmKick += this.vmKickV * dt;
      const hip = w.type === 'pistol' ? [.17, -.132, -.46] : w.type === 'sniper' ? [.19, -.158, -.56] : [.215, -.163, -.56];
      const aimPos = [0, -this.gun.sightY, w.type === 'pistol' ? -.42 : -.48];
      const run = clamp(Math.hypot(this.vel.x, this.vel.z) / 5.4, 0, 1) * (1 - ads);
      const reloadPhase = this.reloadT > 0 ? 1 - this.reloadT / this.reloadTotal : 0;
      const rel = Math.sin(reloadPhase * Math.PI);
      const draw = this.drawT > 0 ? (this.drawT / .38) ** 2 : 0;
      const px = lerp(hip[0], aimPos[0], ads) + Math.sin(this.bob) * .012 * run - this.swayX;
      const py = lerp(hip[1], aimPos[1], ads) - Math.abs(Math.cos(this.bob)) * .014 * run
        - rel * .05 - draw * .3 - this.landDip * .6 + this.swayY - this.crouchAmt * .012;
      const pz = lerp(hip[2], aimPos[2], ads) + this.vmKick * .028 + draw * .1;
      this.vmPivot.position.set(px, py, pz);
      this.vmPivot.rotation.set(
        this.vmKick * .055 + rel * .5 + draw * .9 + run * .05 + this.swayY * 2.2 - this.slideT * .1,
        -this.swayX * 3 + rel * .22 + run * .06 * Math.sin(this.bob * .5),
        rel * .3 + run * .1 + draw * .35,
      );
      if (this.gun.mag) {
        const out = reloadPhase > 0 ? Math.sin(clamp(reloadPhase, 0, 1) * Math.PI) : 0;
        this.gun.mag.position.y = (w.type === 'pistol' ? -.23 : -.05) - out * .2;
        this.gun.mag.position.z = (w.type === 'pistol' ? .07 : this.gun.mag.userData.z ??= this.gun.mag.position.z) + out * .05;
        this.gun.mag.rotation.x = out * .5;
        this.gun.mag.visible = !(reloadPhase > .32 && reloadPhase < .62);
      }
      if (this.gun.bolt) this.gun.bolt.position.z = (this.gun.bolt.userData.z ??= this.gun.bolt.position.z) + Math.sin(this.boltT * Math.PI) * .07;
    }

    /* ---- world ---- */
    this.bots.forEach(b => this.updateBot(b, dt));
    this.updateNades(dt);
    this.tracers.forEach(tr => {
      if (tr.life <= 0) return;
      tr.life -= dt;
      (tr.m.material as THREE.MeshBasicMaterial).opacity = clamp(tr.life * 9, 0, .9);
      if (tr.life <= 0) tr.m.visible = false;
    });
    for (let i = this.flashes.length - 1; i >= 0; i--) {
      const f = this.flashes[i]; f.life -= dt;
      f.s.scale.addScalar(f.grow * dt);
      (f.s.material as THREE.SpriteMaterial).opacity = clamp(f.life * 1.6, 0, 1);
      f.s.position.y += dt * .5;
      if (f.life <= 0) { this.scene.remove(f.s); this.flashes.splice(i, 1); }
    }
    for (let i = this.smokes.length - 1; i >= 0; i--) {
      const s = this.smokes[i], age = this.t - s.born, left = s.until - this.t;
      s.sprites.forEach((sp, k) => {
        const target = 3.4 + (k % 5) * .7;
        sp.scale.setScalar(Math.min(target, age * 4.5 + .4));
        (sp.material as THREE.SpriteMaterial).opacity = clamp(Math.min(age * 1.4, left * .5), 0, .93);
        sp.material.rotation += dt * .05 * (k % 2 ? 1 : -1);
      });
      if (left <= 0) { s.sprites.forEach(x => this.scene.remove(x)); this.smokes.splice(i, 1); }
    }
    for (let i = 0; i < 700; i++) {
      if (this.pLife[i] <= 0) continue;
      this.pLife[i] -= dt;
      if (this.pLife[i] <= 0) { this.pPos[i * 3 + 1] = -999; continue; }
      this.pVel[i * 3 + 1] -= this.pGrav[i] * dt;
      this.pPos[i * 3] += this.pVel[i * 3] * dt;
      this.pPos[i * 3 + 1] += this.pVel[i * 3 + 1] * dt;
      this.pPos[i * 3 + 2] += this.pVel[i * 3 + 2] * dt;
      if (this.pPos[i * 3 + 1] < .02) { this.pPos[i * 3 + 1] = .02; this.pVel[i * 3 + 1] *= -.35; }
    }
    this.pGeo.attributes.position.needsUpdate = true;
    this.pGeo.attributes.color.needsUpdate = true;

    this.hudT -= dt;
    if (this.hudT <= 0) { this.hudT = .07; this.pushHud(); }
  }
  private updateNades(dt: number) {
    for (let i = this.nades.length - 1; i >= 0; i--) {
      const n = this.nades[i];
      n.fuse -= dt; n.v.y -= 13.5 * dt;
      n.g.position.addScaledVector(n.v, dt);
      n.g.rotation.x += dt * 9; n.g.rotation.z += dt * 6;
      const p = n.g.position;
      const g = this.groundAt(new THREE.Vector3(p.x, p.y, p.z));
      if (p.y < g + .09) {
        p.y = g + .09;
        if (Math.abs(n.v.y) > 1.6) this.sound.step(false);
        n.v.y *= -.42; n.v.x *= .68; n.v.z *= .68;
        if (n.kind === 'smoke') n.fuse = Math.min(n.fuse, .25);
      }
      for (const c of this.colliders) {
        if (p.y > c.top) continue;
        if (Math.abs(p.x - c.x) < c.hw + .09 && Math.abs(p.z - c.z) < c.hd + .09) {
          if (Math.abs(p.x - c.x) / c.hw > Math.abs(p.z - c.z) / c.hd) {
            p.x = c.x + Math.sign(p.x - c.x || 1) * (c.hw + .1); n.v.x *= -.45;
          } else { p.z = c.z + Math.sign(p.z - c.z || 1) * (c.hd + .1); n.v.z *= -.45; }
        }
      }
      p.x = clamp(p.x, -36, 36); p.z = clamp(p.z, -30, 30);
      if (n.fuse > 0) continue;
      this.scene.remove(n.g); this.nades.splice(i, 1);
      if (n.kind === 'he') this.explode(p.clone(), false, n.team, n.owner);
      else {
        this.sound.smokePop();
        const sprites: THREE.Sprite[] = [];
        for (let k = 0; k < 30; k++) {
          const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: this.smokeTex, transparent: true, opacity: 0, depthWrite: false, color: 0xc4c7ca }));
          const a = Math.random() * 6.28, rad = Math.random() * 2.6;
          s.position.set(p.x + Math.cos(a) * rad, .7 + Math.random() * 2.6, p.z + Math.sin(a) * rad);
          s.material.rotation = Math.random() * 6.28;
          this.scene.add(s); sprites.push(s);
        }
        this.smokes.push({ pos: p.clone().setY(1.4), until: this.t + 16, sprites, born: this.t });
      }
    }
  }
  private pushHud() {
    const a = this.ammo[this.current] || { mag: 0, reserve: 0 };
    const alive = (tm: Team) => this.bots.filter(b => b.team === tm && b.alive).length + (this.o.team === tm && this.alive ? 1 : 0);
    this.o.onHud({
      hp: Math.ceil(this.hp), armor: Math.ceil(this.armor), helmet: this.helmet, money: this.money,
      alive: this.alive, respawnIn: this.respawnIn,
      weapon: this.current, ammo: a.mag, reserve: a.reserve, reloading: this.reloadT > 0,
      primary: this.primary, secondary: this.secondary,
      he: this.he, smoke: this.smokeN, kit: this.kit, canBuy: this.canBuy(),
      buyIn: this.o.mode === 'competitive' ? Math.max(0, 20 - this.elapsed) : 999,
      scoreT: this.scoreT, scoreCT: this.scoreCT, kills: this.kills, deaths: this.deaths, assists: 0,
      round: this.round, timer: Math.max(0, this.roundTime), phase: this.phase,
      aliveT: alive('T'), aliveCT: alive('CT'),
      feed: this.feed, message: this.t < this.msgUntil ? this.message : '',
      sub: this.t < this.msgUntil ? this.sub : '', think: this.t,
      bomb: this.bombState, bombSite: this.bombSite, bombT: Math.max(0, this.bombT),
      prompt: this.prompt, channel: this.channel, site: this.siteHere,
      scoped: this.aimAmt > .72 && !!weaponById(this.current).scope,
      aiming: this.o.input.aim, crouching: this.o.input.crouch,
      spread: this.spreadNow(), fps: Math.round(this.fps),
      hitAt: this.hitAt, killAt: this.killAt, headAt: this.headAt,
      hurtAt: this.hurtAt, hurtDir: this.hurtDir,
      result: this.result, resultSub: this.resultSub,
      shots: this.shots, hits: this.hits, ladder: this.ladder, spectating: this.spectating,
      player: { x: this.pos.x, z: this.pos.z, yaw: this.yaw },
      mates: this.bots.map(b => ({
        x: b.pos.x, z: b.pos.z, alive: b.alive, team: b.team,
        seen: b.team === this.o.team || (b.target === 'player' && b.seenT > .9),
      })),
      bombPos: this.bombState === 'planted' ? { x: this.bombPos.x, z: this.bombPos.z } : null,
    });
  }
}
