import type { MapDef } from './data';

export function rng(seed = 1) {
  let s = seed * 9301 + 49297;
  return () => { s = (s * 9301 + 49297) % 233280; return s / 233280; };
}
export function makeCanvas(w: number, h: number) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  return [c, c.getContext('2d')!] as const;
}
function grain(x: CanvasRenderingContext2D, w: number, h: number, n: number, r: () => number, alpha = .12, dark = true) {
  for (let i = 0; i < n; i++) {
    const v = r();
    x.fillStyle = dark && v > .5 ? `rgba(0,0,0,${alpha * r()})` : `rgba(255,255,255,${alpha * .8 * r()})`;
    x.fillRect(r() * w, r() * h, 1 + r() * 3, 1 + r() * 3);
  }
}
function stains(x: CanvasRenderingContext2D, w: number, h: number, n: number, r: () => number, col = '60,45,28') {
  for (let i = 0; i < n; i++) {
    const gx = r() * w, gy = r() * h, rad = 20 + r() * 90;
    const g = x.createRadialGradient(gx, gy, 0, gx, gy, rad);
    g.addColorStop(0, `rgba(${col},${.10 + r() * .16})`); g.addColorStop(1, `rgba(${col},0)`);
    x.fillStyle = g; x.beginPath(); x.arc(gx, gy, rad, 0, 7); x.fill();
  }
}
function scratches(x: CanvasRenderingContext2D, w: number, h: number, n: number, r: () => number, col = 'rgba(220,220,220,.35)') {
  x.strokeStyle = col;
  for (let i = 0; i < n; i++) {
    x.lineWidth = .6 + r() * 1.2; x.beginPath();
    const a = r() * w, b = r() * h; x.moveTo(a, b);
    x.lineTo(a + (r() - .3) * 70, b + (r() - .5) * 14); x.stroke();
  }
}

/* ---------------- world textures ---------------- */

export function groundCanvas(m: MapDef) {
  const [c, x] = makeCanvas(512, 512); const r = rng(7 + m.variant);
  x.fillStyle = m.ground; x.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 90; i++) { // patches
    x.fillStyle = i % 2 ? m.ground2 : m.ground; x.globalAlpha = .16 + r() * .3;
    x.beginPath(); x.ellipse(r() * 512, r() * 512, 20 + r() * 90, 12 + r() * 50, r() * 3, 0, 7); x.fill();
  }
  x.globalAlpha = 1;
  // paving seams
  x.strokeStyle = 'rgba(0,0,0,.20)'; x.lineWidth = 2;
  for (let i = 0; i <= 4; i++) {
    x.beginPath(); x.moveTo(0, i * 128 + (r() - .5) * 4); x.lineTo(512, i * 128); x.stroke();
    x.beginPath(); x.moveTo(i * 128, 0); x.lineTo(i * 128 + (r() - .5) * 4, 512); x.stroke();
  }
  // cracks
  x.strokeStyle = 'rgba(40,30,18,.45)';
  for (let i = 0; i < 16; i++) {
    x.lineWidth = .8 + r(); let a = r() * 512, b = r() * 512; x.beginPath(); x.moveTo(a, b);
    for (let j = 0; j < 7; j++) { a += (r() - .5) * 70; b += (r() - .5) * 70; x.lineTo(a, b); }
    x.stroke();
  }
  for (let i = 0; i < 500; i++) { // pebbles
    x.fillStyle = r() > .5 ? 'rgba(0,0,0,.25)' : 'rgba(255,240,210,.3)';
    x.beginPath(); x.arc(r() * 512, r() * 512, 1 + r() * 2.6, 0, 7); x.fill();
  }
  stains(x, 512, 512, 22, r); grain(x, 512, 512, 5200, r, .14);
  return c;
}

export function buildingCanvas(m: MapDef, seed: number, windows = true) {
  const [c, x] = makeCanvas(512, 512); const r = rng(seed * 13 + m.variant * 101 + 3);
  const g = x.createLinearGradient(0, 0, 0, 512);
  g.addColorStop(0, m.wall); g.addColorStop(.75, m.wall2); g.addColorStop(1, m.wall2);
  x.fillStyle = g; x.fillRect(0, 0, 512, 512);
  // stone courses
  const row = 42;
  for (let y = 0; y < 512; y += row) {
    x.fillStyle = 'rgba(0,0,0,.16)'; x.fillRect(0, y, 512, 2);
    x.fillStyle = 'rgba(255,255,255,.10)'; x.fillRect(0, y + 2, 512, 2);
    const off = (y / row) % 2 ? 64 : 0;
    for (let bx = -64; bx < 512; bx += 128) {
      x.fillStyle = 'rgba(0,0,0,.13)'; x.fillRect(bx + off, y, 2, row);
      if (r() > .55) { x.fillStyle = `rgba(${r() > .5 ? '0,0,0' : '255,240,210'},${.04 + r() * .07})`; x.fillRect(bx + off + 2, y + 2, 124, row - 4); }
    }
  }
  stains(x, 512, 512, 26, r);
  // rain streaks from the top
  for (let i = 0; i < 40; i++) {
    const sx = r() * 512, len = 40 + r() * 200;
    const lg = x.createLinearGradient(0, 0, 0, len);
    lg.addColorStop(0, 'rgba(50,38,22,.28)'); lg.addColorStop(1, 'rgba(50,38,22,0)');
    x.fillStyle = lg; x.fillRect(sx, 0, 2 + r() * 6, len);
  }
  if (windows) {
    const cols = 3, rows = 2;
    for (let i = 0; i < cols; i++) for (let j = 0; j < rows; j++) {
      if (r() < .14) continue;
      const wx = 52 + i * 160, wy = 62 + j * 200, ww = 82, wh = 128;
      x.fillStyle = 'rgba(0,0,0,.35)'; x.fillRect(wx - 6, wy - 8, ww + 12, wh + 16); // recess
      x.fillStyle = m.trim; x.fillRect(wx - 10, wy - 14, ww + 20, 10);               // lintel
      x.fillStyle = 'rgba(255,255,255,.18)'; x.fillRect(wx - 10, wy - 14, ww + 20, 3);
      const glass = x.createLinearGradient(wx, wy, wx + ww, wy + wh);
      glass.addColorStop(0, '#3d5563'); glass.addColorStop(.45, '#16242e'); glass.addColorStop(.55, '#5d7d8c'); glass.addColorStop(1, '#101c24');
      x.fillStyle = glass; x.fillRect(wx, wy, ww, wh);
      if (r() > .45) { // shutters
        x.fillStyle = m.accent; x.globalAlpha = .85;
        x.fillRect(wx - 30, wy, 28, wh); x.fillRect(wx + ww + 2, wy, 28, wh); x.globalAlpha = 1;
        x.fillStyle = 'rgba(0,0,0,.35)';
        for (let s = 0; s < wh; s += 8) { x.fillRect(wx - 30, wy + s, 28, 2); x.fillRect(wx + ww + 2, wy + s, 28, 2); }
      }
      x.strokeStyle = 'rgba(20,16,10,.9)'; x.lineWidth = 5; x.strokeRect(wx, wy, ww, wh);
      x.lineWidth = 4; x.beginPath(); x.moveTo(wx + ww / 2, wy); x.lineTo(wx + ww / 2, wy + wh);
      x.moveTo(wx, wy + wh * .38); x.lineTo(wx + ww, wy + wh * .38); x.stroke();
      x.fillStyle = 'rgba(0,0,0,.30)'; x.fillRect(wx - 8, wy + wh + 6, ww + 16, 7); // sill shadow
      if (r() > .62) { // AC unit
        x.fillStyle = '#b9bcbb'; x.fillRect(wx + 8, wy + wh + 16, 66, 42);
        x.fillStyle = '#6d7272'; for (let s = 4; s < 40; s += 6) x.fillRect(wx + 13, wy + wh + 16 + s, 56, 2);
        x.strokeStyle = 'rgba(0,0,0,.4)'; x.lineWidth = 2; x.strokeRect(wx + 8, wy + wh + 16, 66, 42);
      }
    }
  }
  // conduit / pipe
  const px = 18 + r() * 470;
  x.fillStyle = 'rgba(0,0,0,.3)'; x.fillRect(px + 5, 0, 7, 512);
  x.fillStyle = '#7a7d78'; x.fillRect(px, 0, 7, 512);
  x.fillStyle = 'rgba(255,255,255,.35)'; x.fillRect(px + 1, 0, 2, 512);
  for (let y = 40; y < 512; y += 120) { x.fillStyle = '#565a55'; x.fillRect(px - 3, y, 13, 8); }
  // grime at the base
  const bg = x.createLinearGradient(0, 400, 0, 512);
  bg.addColorStop(0, 'rgba(45,34,20,0)'); bg.addColorStop(1, 'rgba(45,34,20,.55)');
  x.fillStyle = bg; x.fillRect(0, 400, 512, 112);
  grain(x, 512, 512, 4200, r, .12);
  return c;
}

export function crateCanvas(m: MapDef, seed = 1) {
  const [c, x] = makeCanvas(256, 256); const r = rng(seed * 31 + 5);
  x.fillStyle = m.crate; x.fillRect(0, 0, 256, 256);
  for (let p = 0; p < 5; p++) {
    const y = p * 51.2;
    x.fillStyle = `rgba(${r() > .5 ? '0,0,0' : '255,225,180'},${.05 + r() * .12})`; x.fillRect(0, y, 256, 51);
    x.fillStyle = 'rgba(0,0,0,.45)'; x.fillRect(0, y, 256, 3);
    x.fillStyle = 'rgba(255,255,255,.12)'; x.fillRect(0, y + 3, 256, 2);
    for (let i = 0; i < 26; i++) { // wood grain
      x.strokeStyle = `rgba(60,40,18,${.12 + r() * .25})`; x.lineWidth = .8 + r();
      x.beginPath(); const gy = y + 5 + r() * 42; x.moveTo(0, gy);
      x.bezierCurveTo(70, gy + (r() - .5) * 8, 180, gy + (r() - .5) * 8, 256, gy); x.stroke();
    }
    if (r() > .5) { const kx = r() * 256, ky = y + 25; x.strokeStyle = 'rgba(50,32,12,.6)';
      for (let k = 2; k < 11; k += 3) { x.beginPath(); x.ellipse(kx, ky, k * 1.7, k, 0, 0, 7); x.stroke(); } }
  }
  // frame battens
  x.fillStyle = 'rgba(0,0,0,.22)';
  x.fillRect(0, 0, 256, 26); x.fillRect(0, 230, 256, 26); x.fillRect(0, 0, 26, 256); x.fillRect(230, 0, 26, 256);
  x.strokeStyle = 'rgba(0,0,0,.5)'; x.lineWidth = 3; x.strokeRect(13, 13, 230, 230); x.strokeRect(26, 26, 204, 204);
  x.save(); x.translate(128,128); x.rotate(-.785); x.fillStyle='rgba(0,0,0,.14)'; x.fillRect(-150,-13,300,26); x.restore();
  x.fillStyle = 'rgba(30,24,16,.85)';
  [[13,13],[243,13],[13,243],[243,243],[128,13],[128,243]].forEach(([a,b])=>{ x.beginPath(); x.arc(a,b,4,0,7); x.fill(); });
  // stencil
  x.save(); x.translate(128, 118); x.rotate((r()-.5)*.05);
  x.fillStyle = 'rgba(35,30,22,.62)'; x.font = '700 30px "Arial Narrow", Arial'; x.textAlign = 'center';
  x.fillText(['7.62  NATO','AMMUNITION','FRAGILE','SUPPLY  04','KEEP DRY'][seed % 5], 0, 0);
  x.font = '700 17px Arial'; x.fillText('NO. ' + (100 + ((seed * 37) % 800)) + '  ·  32 KG', 0, 28);
  x.strokeStyle = 'rgba(35,30,22,.5)'; x.lineWidth = 2; x.strokeRect(-86, -34, 172, 76); x.restore();
  stains(x, 256, 256, 10, r); grain(x, 256, 256, 1600, r, .13);
  return c;
}

export function metalCanvas(base = '#5d6a6e', accent = '#c25e2e', seed = 2) {
  const [c, x] = makeCanvas(256, 256); const r = rng(seed * 17);
  x.fillStyle = base; x.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 8; i++) { // ribs
    x.fillStyle = 'rgba(255,255,255,.14)'; x.fillRect(i * 32, 0, 6, 256);
    x.fillStyle = 'rgba(0,0,0,.30)'; x.fillRect(i * 32 + 20, 0, 9, 256);
  }
  x.fillStyle = accent; x.globalAlpha = .75; x.fillRect(0, 196, 256, 18); x.globalAlpha = 1;
  for (let i = 0; i < 46; i++) { // rust
    const gx = r() * 256, gy = 120 + r() * 136, rad = 4 + r() * 26;
    const g = x.createRadialGradient(gx, gy, 0, gx, gy, rad);
    g.addColorStop(0, `rgba(122,66,32,${.35 + r() * .4})`); g.addColorStop(1, 'rgba(122,66,32,0)');
    x.fillStyle = g; x.beginPath(); x.arc(gx, gy, rad, 0, 7); x.fill();
  }
  x.fillStyle = 'rgba(20,22,22,.8)';
  for (let i = 0; i <= 256; i += 32) [10, 246].forEach(y => { x.beginPath(); x.arc(i, y, 3.4, 0, 7); x.fill(); });
  scratches(x, 256, 256, 40, r, 'rgba(210,220,220,.3)'); grain(x, 256, 256, 1800, r, .12);
  return c;
}

export function doorCanvas(m: MapDef) {
  const [c, x] = makeCanvas(256, 384); const r = rng(99);
  x.fillStyle = '#4e5d5f'; x.fillRect(0, 0, 256, 384);
  for (let i = 0; i < 6; i++) {
    x.fillStyle = 'rgba(255,255,255,.12)'; x.fillRect(i * 43, 0, 8, 384);
    x.fillStyle = 'rgba(0,0,0,.34)'; x.fillRect(i * 43 + 28, 0, 11, 384);
  }
  [44, 192, 332].forEach(y => {
    x.fillStyle = '#39464a'; x.fillRect(0, y, 256, 30);
    x.fillStyle = 'rgba(255,255,255,.16)'; x.fillRect(0, y, 256, 4);
    x.fillStyle = 'rgba(0,0,0,.4)'; x.fillRect(0, y + 26, 256, 4);
    for (let i = 16; i < 256; i += 32) { x.fillStyle = '#222a2d'; x.beginPath(); x.arc(i, y + 15, 5, 0, 7); x.fill();
      x.fillStyle = 'rgba(255,255,255,.35)'; x.beginPath(); x.arc(i - 1.5, y + 13, 1.8, 0, 7); x.fill(); }
  });
  x.fillStyle = m.accent; x.font = '900 54px Arial'; x.textAlign = 'center'; x.globalAlpha = .8;
  x.fillText('MID', 128, 150); x.globalAlpha = 1;
  for (let i = 0; i < 60; i++) {
    const gx = r() * 256, gy = 240 + r() * 144, rad = 5 + r() * 30;
    const g = x.createRadialGradient(gx, gy, 0, gx, gy, rad);
    g.addColorStop(0, `rgba(130,70,34,${.3 + r() * .45})`); g.addColorStop(1, 'rgba(130,70,34,0)');
    x.fillStyle = g; x.beginPath(); x.arc(gx, gy, rad, 0, 7); x.fill();
  }
  // bullet dents
  for (let i = 0; i < 26; i++) { const a = r() * 256, b = 60 + r() * 260;
    x.fillStyle = 'rgba(10,10,10,.8)'; x.beginPath(); x.arc(a, b, 3 + r() * 3, 0, 7); x.fill();
    x.strokeStyle = 'rgba(200,210,210,.5)'; x.lineWidth = 1.4; x.beginPath(); x.arc(a, b, 6 + r() * 4, 0, 7); x.stroke(); }
  grain(x, 256, 384, 2400, r, .12);
  return c;
}

export function signCanvas(letter: string, col = '#c8341f') {
  const [c, x] = makeCanvas(256, 256); const r = rng(letter === 'A' ? 4 : 9);
  x.clearRect(0, 0, 256, 256);
  x.fillStyle = col; x.globalAlpha = .92;
  x.beginPath(); x.arc(128, 128, 104, 0, 7); x.fill();
  x.globalAlpha = 1; x.strokeStyle = 'rgba(255,245,225,.9)'; x.lineWidth = 7;
  x.beginPath(); x.arc(128, 128, 88, 0, 7); x.stroke();
  x.fillStyle = '#fff3dc'; x.font = '900 150px Arial'; x.textAlign = 'center'; x.textBaseline = 'middle';
  x.fillText(letter, 128, 134);
  // worn paint
  x.globalCompositeOperation = 'destination-out';
  for (let i = 0; i < 700; i++) { x.globalAlpha = r() * .8; x.fillRect(r() * 256, r() * 256, 1 + r() * 5, 1 + r() * 3); }
  x.globalCompositeOperation = 'source-over'; x.globalAlpha = 1;
  return c;
}

export function spriteCanvas(inner: string, outer: string, puffs = 1) {
  const [c, x] = makeCanvas(128, 128); const r = rng(puffs * 7 + 1);
  for (let i = 0; i < puffs; i++) {
    const gx = puffs === 1 ? 64 : 30 + r() * 68, gy = puffs === 1 ? 64 : 34 + r() * 60, rad = puffs === 1 ? 62 : 22 + r() * 30;
    const g = x.createRadialGradient(gx, gy, 0, gx, gy, rad);
    g.addColorStop(0, inner); g.addColorStop(.55, outer); g.addColorStop(1, 'rgba(0,0,0,0)');
    x.fillStyle = g; x.beginPath(); x.arc(gx, gy, rad, 0, 7); x.fill();
  }
  return c;
}

export function sandbagCanvas() {
  const [c, x] = makeCanvas(256, 128); const r = rng(21);
  x.fillStyle = '#7c6a4a'; x.fillRect(0, 0, 256, 128);
  for (let j = 0; j < 4; j++) for (let i = 0; i < 5; i++) {
    const bx = i * 54 + (j % 2 ? -24 : 2), by = j * 32;
    const g = x.createLinearGradient(0, by, 0, by + 32);
    g.addColorStop(0, '#a38a5e'); g.addColorStop(.5, '#8a744e'); g.addColorStop(1, '#5d4c32');
    x.fillStyle = g; x.beginPath(); x.roundRect(bx + 2, by + 2, 50, 28, 13); x.fill();
    x.strokeStyle = 'rgba(50,38,20,.55)'; x.lineWidth = 1.6; x.setLineDash([4, 4]);
    x.beginPath(); x.roundRect(bx + 7, by + 6, 40, 20, 9); x.stroke(); x.setLineDash([]);
  }
  grain(x, 256, 128, 2200, r, .16);
  return c;
}

export function fabricCanvas(base: string, dark: string, light: string, seed = 1) {
  const [c, x] = makeCanvas(256, 256); const r = rng(seed * 41);
  x.fillStyle = base; x.fillRect(0, 0, 256, 256);
  // camo blotches
  [dark, light, dark].forEach((col, k) => {
    x.fillStyle = col;
    for (let i = 0; i < 26; i++) {
      x.globalAlpha = .5 + r() * .4; const a = r() * 256, b = r() * 256;
      x.beginPath();
      for (let j = 0; j <= 8; j++) { const t = j / 8 * Math.PI * 2, rad = (14 + r() * 26) * (k === 2 ? .6 : 1);
        const px = a + Math.cos(t) * rad, py = b + Math.sin(t) * rad * .7; j ? x.lineTo(px, py) : x.moveTo(px, py); }
      x.closePath(); x.fill();
    }
  });
  x.globalAlpha = 1;
  x.fillStyle = 'rgba(0,0,0,.10)';
  for (let i = 0; i < 256; i += 3) x.fillRect(0, i, 256, 1);
  grain(x, 256, 256, 1800, r, .14);
  return c;
}

/* ---------------- weapon skins ---------------- */

export function skinCanvas(id: string) {
  const [c, x] = makeCanvas(1024, 256); const r = rng(id.length * 77 + 3);
  if (id === 'redline') {
    x.fillStyle = '#15161a'; x.fillRect(0, 0, 1024, 256);
    const s = 16; // carbon fibre weave
    for (let j = 0; j < 256 / s; j++) for (let i = 0; i < 1024 / s; i++) {
      const even = (i + j) % 2 === 0;
      const g = even ? x.createLinearGradient(i * s, 0, i * s + s, 0) : x.createLinearGradient(0, j * s, 0, j * s + s);
      g.addColorStop(0, '#0c0d10'); g.addColorStop(.5, '#383c44'); g.addColorStop(1, '#0c0d10');
      x.fillStyle = g; x.fillRect(i * s, j * s, s, s);
    }
    x.fillStyle = '#c8102e'; x.fillRect(0, 168, 1024, 13);
    x.fillStyle = '#ff2e3f'; x.fillRect(0, 168, 1024, 4);
    x.fillStyle = '#7a0a1c'; x.fillRect(0, 190, 1024, 5);
    // slash decals
    x.fillStyle = '#d8122c';
    [[90,60],[140,60],[760,52],[812,52]].forEach(([a,b])=>{ x.beginPath(); x.moveTo(a,b+74); x.lineTo(a+26,b); x.lineTo(a+44,b); x.lineTo(a+18,b+74); x.closePath(); x.fill(); });
    x.fillStyle = 'rgba(235,238,242,.92)'; x.font = '900 44px "Arial Narrow", Arial'; x.textAlign = 'left';
    x.fillText('R E D L I N E', 330, 92);
    x.font = '700 20px Arial'; x.fillStyle = 'rgba(200,205,212,.7)';
    x.fillText('7.62×39   ·   CARBON SERIES   ·   047', 332, 128);
    x.fillStyle = '#c8102e'; x.fillRect(330, 142, 300, 4);
  } else if (id === 'howl') {
    const g = x.createLinearGradient(0, 0, 1024, 256);
    g.addColorStop(0, '#1a1210'); g.addColorStop(.5, '#3a1510'); g.addColorStop(1, '#140d0c');
    x.fillStyle = g; x.fillRect(0, 0, 1024, 256);
    for (let i = 0; i < 90; i++) { // ember streaks
      x.strokeStyle = `rgba(${200 + r() * 55 | 0},${60 + r() * 70 | 0},18,${.15 + r() * .5})`;
      x.lineWidth = 1 + r() * 3; const b = r() * 256;
      x.beginPath(); x.moveTo(r() * 700, b); x.quadraticCurveTo(600, b - 20 + r() * 40, 1024, b - 30 + r() * 40); x.stroke();
    }
    // snarling wolf, built from flame shards
    x.save(); x.translate(120, 18);
    const shard = (pts: number[][], col: string) => { x.fillStyle = col; x.beginPath(); pts.forEach(([a,b],i)=> i?x.lineTo(a,b):x.moveTo(a,b)); x.closePath(); x.fill(); };
    shard([[30,190],[70,60],[96,8],[118,66],[190,26],[168,84],[330,66],[470,104],[360,126],[470,150],[330,158],[380,208],[250,178],[170,222],[120,164]], '#8f1d0c');
    shard([[58,184],[92,74],[108,34],[126,80],[186,48],[170,96],[320,82],[430,110],[330,124],[420,146],[312,150],[344,192],[240,166],[176,200],[132,156]], '#d63d10');
    shard([[96,170],[118,92],[140,110],[196,86],[300,100],[384,118],[296,128],[360,144],[272,146],[300,176],[220,152],[176,182],[146,146]], '#ff7a1e');
    shard([[150,150],[186,112],[262,122],[322,130],[250,140],[290,156],[210,152]], '#ffc23d');
    shard([[196,96],[238,88],[226,108],[198,110]], '#120807');           // eye socket
    x.fillStyle = '#ffd23d'; x.beginPath(); x.ellipse(216, 98, 13, 6, -.2, 0, 7); x.fill();
    x.fillStyle = '#0c0505'; x.beginPath(); x.ellipse(218, 98, 4, 6, 0, 0, 7); x.fill();
    x.fillStyle = '#f4e9d8';                                            // fangs
    [[392,128,44],[356,134,34],[318,138,26],[404,158,-30],[364,156,-22]].forEach(([a,b,l])=>{
      x.beginPath(); x.moveTo(a-9,b); x.lineTo(a+9,b); x.lineTo(a, b+l); x.closePath(); x.fill(); });
    x.restore();
    x.fillStyle = 'rgba(255,180,90,.9)'; x.font = '900 34px "Arial Narrow", Arial';
    x.fillText('HOWL', 880, 70);
    x.font = '700 16px Arial'; x.fillStyle = 'rgba(255,200,160,.6)'; x.fillText('5.56 NATO', 882, 96);
  } else if (id === 'dragon') {
    const g = x.createLinearGradient(0, 0, 0, 256);
    g.addColorStop(0, '#c9b183'); g.addColorStop(.5, '#a98f5f'); g.addColorStop(1, '#8a7148');
    x.fillStyle = g; x.fillRect(0, 0, 1024, 256);
    stains(x, 1024, 256, 30, r, '90,70,40');
    // celtic knot border
    x.strokeStyle = '#4a3a20'; x.lineWidth = 5;
    [16, 228].forEach(y => {
      for (let i = 0; i < 1024; i += 32) {
        x.beginPath(); x.arc(i + 16, y + 12, 15, 0, 7); x.stroke();
        x.strokeStyle = '#6d562e'; x.beginPath(); x.arc(i + 16, y + 12, 8, 0, 7); x.stroke(); x.strokeStyle = '#4a3a20';
      }
      x.fillStyle = '#4a3a20'; x.fillRect(0, y - 6, 1024, 3); x.fillRect(0, y + 28, 1024, 3);
    });
    // the dragon: a long scaled body winding across the receiver
    const spine: [number, number][] = [];
    for (let i = 0; i <= 60; i++) { const t = i / 60; spine.push([70 + t * 760, 150 - Math.sin(t * 7.2) * 52 - t * 26]); }
    const bodyPath = (wd: number) => {
      x.beginPath();
      spine.forEach(([a,b],i)=>{ const w = wd * (0.35 + Math.sin(Math.min(1,i/60)*Math.PI) * .85); i ? x.lineTo(a, b - w) : x.moveTo(a, b - w); });
      [...spine].reverse().forEach(([a,b],i)=>{ const t = 1 - i/60; const w = wd * (0.35 + Math.sin(t*Math.PI) * .85); x.lineTo(a, b + w); });
      x.closePath();
    };
    x.save(); x.translate(0, 7); bodyPath(27); x.fillStyle = 'rgba(60,42,18,.55)'; x.fill(); x.restore();
    bodyPath(27); const dg = x.createLinearGradient(0, 40, 0, 210);
    dg.addColorStop(0, '#f08a1d'); dg.addColorStop(.5, '#d85d12'); dg.addColorStop(1, '#9c3a0e');
    x.fillStyle = dg; x.fill();
    x.save(); bodyPath(27); x.clip();
    for (let i = 0; i < 900; i++) { // scales
      const a = r() * 1024, b = 40 + r() * 180;
      x.strokeStyle = `rgba(90,36,6,${.3 + r() * .5})`; x.lineWidth = 2;
      x.beginPath(); x.arc(a, b, 9 + r() * 7, .2, Math.PI - .2); x.stroke();
      x.strokeStyle = 'rgba(255,196,90,.5)'; x.beginPath(); x.arc(a, b - 3, 8 + r() * 6, .4, Math.PI - .4); x.stroke();
    }
    x.restore();
    // dorsal spines
    x.fillStyle = '#5d2a10';
    spine.forEach(([a,b],i)=>{ if (i % 2) return; const w = 27 * (0.35 + Math.sin(i/60*Math.PI) * .85);
      x.beginPath(); x.moveTo(a - 9, b - w + 4); x.lineTo(a + 4, b - w - 26); x.lineTo(a + 12, b - w + 6); x.closePath(); x.fill(); });
    // legs with claws
    x.strokeStyle = '#c4520f'; x.lineCap = 'round';
    [[300,168,268,214],[330,170,360,216],[640,120,610,176],[672,118,706,170]].forEach(([a,b,cc,d])=>{
      x.lineWidth = 17; x.beginPath(); x.moveTo(a,b); x.quadraticCurveTo(a-8,(b+d)/2,cc,d); x.stroke();
      x.strokeStyle = '#f2e3c2'; x.lineWidth = 4.5;
      [-16,0,16].forEach(o=>{ x.beginPath(); x.moveTo(cc,d); x.quadraticCurveTo(cc+o,d+12,cc+o*1.4,d+24); x.stroke(); });
      x.strokeStyle = '#c4520f'; });
    // head
    x.save(); x.translate(828, 96); x.rotate(-.06);
    const poly = (pts:number[][], col:string)=>{ x.fillStyle=col; x.beginPath(); pts.forEach(([a,b],i)=>i?x.lineTo(a,b):x.moveTo(a,b)); x.closePath(); x.fill(); };
    poly([[-30,-22],[30,-34],[96,-16],[158,2],[104,14],[150,34],[70,40],[10,34],[-34,16]], '#d85d12');
    poly([[-6,-30],[-58,-88],[-20,-34],[16,-92],[30,-36],[78,-74],[66,-26]], '#f2e3c2');  // horns
    poly([[60,10],[150,4],[132,18],[74,20]], '#7a1f08');                                 // mouth
    x.fillStyle = '#fff3d8';
    for (let i = 0; i < 7; i++) { const a = 70 + i * 12; x.beginPath(); x.moveTo(a, 9); x.lineTo(a + 8, 9); x.lineTo(a + 4, 26); x.closePath(); x.fill(); }
    x.fillStyle = '#ffe9a8'; x.beginPath(); x.ellipse(46, -12, 14, 9, -.15, 0, 7); x.fill();
    x.fillStyle = '#200d04'; x.beginPath(); x.ellipse(49, -12, 4.5, 9, 0, 0, 7); x.fill();
    x.strokeStyle = '#5d2a10'; x.lineWidth = 6; x.beginPath(); x.moveTo(24,-24); x.lineTo(70,-16); x.stroke();
    // flame
    for (let i = 0; i < 26; i++) { x.strokeStyle = `rgba(255,${120+r()*110|0},30,${.35+r()*.6})`; x.lineWidth = 2+r()*5;
      x.beginPath(); x.moveTo(150, 14); x.quadraticCurveTo(190, 4+r()*30, 214+r()*30, -6+r()*54); x.stroke(); }
    x.restore();
    x.fillStyle = 'rgba(64,48,24,.85)'; x.font = '700 19px Georgia, serif';
    x.fillText('DRAGON  LORE', 60, 66);
  } else if (id === 'asiimov') {
    x.fillStyle = '#e9ebec'; x.fillRect(0, 0, 1024, 256);
    const poly = (pts:number[][], col:string)=>{ x.fillStyle=col; x.beginPath(); pts.forEach(([a,b],i)=>i?x.lineTo(a,b):x.moveTo(a,b)); x.closePath(); x.fill(); };
    poly([[0,0],[300,0],[220,90],[0,90]], '#17191c');
    poly([[0,256],[420,256],[340,176],[0,176]], '#17191c');
    poly([[700,0],[1024,0],[1024,110],[790,110]], '#f0680a');
    poly([[820,256],[1024,256],[1024,190],[900,190]], '#17191c');
    poly([[380,0],[560,0],[500,64],[330,64]], '#f0680a');
    poly([[470,256],[660,256],[720,196],[540,196]], '#f0680a');
    x.fillStyle = '#f0680a';
    for (let i = 0; i < 9; i++) x.fillRect(250 + i * 22, 112, 11, 34);   // vents
    x.fillStyle = '#17191c';
    for (let i = 0; i < 5; i++) { x.save(); x.translate(60 + i * 34, 120); x.rotate(-.5); x.fillRect(0, 0, 14, 52); x.restore(); }
    x.strokeStyle = 'rgba(20,22,25,.55)'; x.lineWidth = 3;                 // panel lines
    [220, 470, 720, 900].forEach(a => { x.beginPath(); x.moveTo(a, 0); x.lineTo(a - 40, 256); x.stroke(); });
    x.fillStyle = '#22262a';
    [[40,40],[980,40],[40,216],[980,216],[500,128],[740,60]].forEach(([a,b])=>{ x.beginPath(); x.arc(a,b,9,0,7); x.fill();
      x.strokeStyle='rgba(255,255,255,.7)'; x.lineWidth=3; x.beginPath(); x.moveTo(a-6,b); x.lineTo(a+6,b); x.stroke(); });
    x.fillStyle = '#17191c'; x.font = '900 52px "Arial Narrow", Arial';
    x.fillText('ASIIMOV', 560, 148);
    x.font = '700 19px Arial'; x.fillStyle = '#f0680a'; x.fillText('SCI-FI  SERIES  //  338 LAPUA', 562, 178);
    x.strokeStyle = '#17191c'; x.lineWidth = 4; x.beginPath(); x.moveTo(514,112); x.lineTo(540,156); x.lineTo(488,156); x.closePath(); x.stroke();
    x.fillStyle = '#17191c'; x.font = '900 30px Arial'; x.fillText('!', 509, 150);
  } else { // vanilla blued steel
    const g = x.createLinearGradient(0, 0, 0, 256);
    g.addColorStop(0, '#3a3f44'); g.addColorStop(.5, '#262a2e'); g.addColorStop(1, '#191c1f');
    x.fillStyle = g; x.fillRect(0, 0, 1024, 256);
    x.fillStyle = 'rgba(255,255,255,.06)';
    for (let i = 0; i < 40; i++) x.fillRect(i * 26, 30, 10, 60);
    x.fillStyle = 'rgba(210,215,220,.55)'; x.font = '700 22px Arial';
    x.fillText('CAL. 5.56   ·   No 0471', 380, 140);
  }
  scratches(x, 1024, 256, id === 'asiimov' ? 90 : 55, r, id === 'asiimov' ? 'rgba(60,60,64,.4)' : 'rgba(225,225,225,.30)');
  grain(x, 1024, 256, 2600, r, .10);
  return c;
}

const urlCache = new Map<string, string>();
export function skinDataUrl(id: string) {
  if (!urlCache.has(id)) urlCache.set(id, skinCanvas(id).toDataURL());
  return urlCache.get(id)!;
}

export function woodCanvas() {
  const [c, x] = makeCanvas(512, 128); const r = rng(55);
  const g = x.createLinearGradient(0, 0, 0, 128);
  g.addColorStop(0, '#8a5a33'); g.addColorStop(.5, '#6f4423'); g.addColorStop(1, '#553219');
  x.fillStyle = g; x.fillRect(0, 0, 512, 128);
  for (let i = 0; i < 70; i++) {
    x.strokeStyle = `rgba(${r() > .5 ? '40,22,8' : '190,130,76'},${.18 + r() * .35})`; x.lineWidth = .8 + r() * 2.4;
    const b = r() * 128; x.beginPath(); x.moveTo(0, b);
    x.bezierCurveTo(150, b + (r() - .5) * 14, 360, b + (r() - .5) * 14, 512, b + (r() - .5) * 8); x.stroke();
  }
  grain(x, 512, 128, 1200, r, .12);
  return c;
}
