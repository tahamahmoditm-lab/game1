import { useEffect, useRef, useState, type CSSProperties, type Dispatch, type PointerEvent as RPE, type ReactNode, type SetStateAction } from 'react';
import {
  Bomb, ChevronDown, ChevronsUp, Cloud, Crosshair, Focus, Hand, Home, Mouse, Pause, Play,
  RefreshCw, Repeat2, RotateCw, Shield, ShoppingCart, Skull, X,
} from 'lucide-react';
import { Game, type Hud, type InputState } from '../game/engine';
import { MAPS, OPERATORS, WEAPONS, faNum, weaponById, type Config } from '../game/data';
import GunArt from './GunArt';

export interface Viewport { w: number; h: number; gw: number; gh: number; portrait: boolean; }

function TBtn({ onDown, onUp, onMove, style, className = '', active, children, label }: {
  onDown: () => void; onUp?: () => void; onMove?: (e: RPE) => void; style?: CSSProperties;
  className?: string; active?: boolean; children: ReactNode; label: string;
}) {
  const [down, setDown] = useState(false);
  const finish = () => { setDown(false); onUp?.(); };
  return (
    <button aria-label={label} style={style}
      className={`absolute z-30 flex touch-none flex-col items-center justify-center rounded-full border text-white backdrop-blur-[3px] transition-[background,transform] duration-75
        ${active ? 'border-orange-400/90 bg-orange-500/45' : 'border-white/30 bg-black/35'}
        ${down ? 'scale-90 bg-white/30' : ''} ${className}`}
      onPointerDown={e => { e.preventDefault(); e.stopPropagation(); e.currentTarget.setPointerCapture(e.pointerId); setDown(true); onDown(); }}
      onPointerMove={onMove}
      onPointerUp={finish} onPointerCancel={finish} onContextMenu={e => e.preventDefault()}>
      {children}
    </button>
  );
}

const BLOCKS: [number, number, number, number][] = [
  [-16, 0, 13, 17], [16, 0, 13, 17], [-15, -20, 12, 8], [15, -20, 12, 8],
  [-15, 19.5, 12, 8], [15, 19.5, 12, 8], [-6.1, -7, 6.8, 1.1], [6.1, -7, 6.8, 1.1],
];
function Minimap({ hud, team }: { hud: Hud; team: string }) {
  const W = 146, H = 118;
  const mx = (x: number) => (x + 38) / 76 * W, mz = (z: number) => (z + 32) / 64 * H;
  return (
    <svg width={W} height={H} className="block">
      <rect width={W} height={H} fill="rgba(10,14,16,.78)" />
      {Array.from({ length: 8 }).map((_, i) => <line key={`v${i}`} x1={i * 21} y1="0" x2={i * 21} y2={H} stroke="rgba(255,255,255,.05)" />)}
      {Array.from({ length: 6 }).map((_, i) => <line key={`h${i}`} x1="0" y1={i * 21} x2={W} y2={i * 21} stroke="rgba(255,255,255,.05)" />)}
      {BLOCKS.map(([x, z, w, d], i) => (
        <rect key={i} x={mx(x - w / 2)} y={mz(z - d / 2)} width={w / 76 * W} height={d / 64 * H}
          fill="#39424a" stroke="#59636d" strokeWidth="1" />
      ))}
      {[['A', 28], ['B', -28]].map(([l, x]) => (
        <g key={l as string}>
          <circle cx={mx(x as number)} cy={mz(-19)} r="9" fill="none" stroke="rgba(220,70,45,.85)" strokeWidth="1.4" />
          <text x={mx(x as number)} y={mz(-19) + 3.5} textAnchor="middle" fontSize="9" fontWeight="700" fill="#f0a08a">{l}</text>
        </g>
      ))}
      {hud.bombPos && <circle cx={mx(hud.bombPos.x)} cy={mz(hud.bombPos.z)} r="4.5" fill="#ff2a18" className="led" />}
      {hud.mates.filter(b => b.alive && b.seen).map((b, i) => (
        <circle key={i} cx={mx(b.x)} cy={mz(b.z)} r="3" fill={b.team === team ? '#6fd3ff' : '#ff5a3c'} stroke="#000" strokeWidth=".8" />
      ))}
      <g transform={`translate(${mx(hud.player.x)} ${mz(hud.player.z)}) rotate(${-hud.player.yaw * 180 / Math.PI})`}>
        <polygon points="0,-8 22,-30 -22,-30" fill="rgba(255,210,110,.16)" />
        <polygon points="0,-7 4.5,5 0,2.5 -4.5,5" fill="#ffd26b" stroke="#000" strokeWidth=".8" />
      </g>
      <rect width={W} height={H} fill="none" stroke="rgba(255,255,255,.25)" />
    </svg>
  );
}

export default function GameScreen({ cfg, setCfg, vp, onExit, onRestart }: {
  cfg: Config; setCfg: Dispatch<SetStateAction<Config>>; vp: Viewport;
  onExit: () => void; onRestart: () => void;
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const gameRef = useRef<Game | null>(null);
  const input = useRef<InputState>({ moveX: 0, moveY: 0, fire: false, aim: false, crouch: false, interact: false, walk: false });
  const initial = useRef(cfg);
  const [hud, setHud] = useState<Hud | null>(null);
  const [overlay, setOverlay] = useState<'none' | 'pause' | 'buy'>('none');
  const overlayRef = useRef(overlay); overlayRef.current = overlay;
  const hudRef = useRef<Hud | null>(null); hudRef.current = hud;
  const [looked, setLooked] = useState(false);
  const [joyOrigin, setJoyOrigin] = useState<{ x: number; y: number } | null>(null);
  const knobRef = useRef<HTMLDivElement>(null);
  const joy = useRef<{ id: number; ox: number; oy: number } | null>(null);
  const lookP = useRef<{ id: number; x: number; y: number; total: number } | null>(null);
  const fireP = useRef<{ x: number; y: number } | null>(null);
  const keys = useRef(new Set<string>());

  const s = cfg.settings.btnScale;
  /** Screen pixels -> game pixels. When the phone is upright the whole game is
   *  rotated 90°, so a drag has to be un-rotated before it turns the camera. */
  const toGame = (cx: number, cy: number) => vp.portrait ? { x: cy, y: vp.w - cx } : { x: cx, y: cy };

  useEffect(() => {
    const c = initial.current;
    const op = OPERATORS.find(o => o.id === c.operator) || OPERATORS[0];
    const game = new Game({
      canvas: canvasRef.current!, map: MAPS.find(m => m.id === c.mapId) || MAPS[0],
      mode: c.mode, team: c.team, difficulty: c.difficulty, settings: c.settings,
      skins: c.skins, startWeapon: c.weapon, input: input.current,
      playerName: c.playerName || 'شما', glove: op.glove, sleeve: op.sleeve, onHud: setHud,
    });
    gameRef.current = game;
    game.resize(vp.gw, vp.gh);
    game.unlockAudio();
    return () => { game.dispose(); gameRef.current = null; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  useEffect(() => { gameRef.current?.resize(vp.gw, vp.gh); }, [vp.gw, vp.gh]);
  useEffect(() => { gameRef.current?.setSettings(cfg.settings); }, [cfg.settings]);
  useEffect(() => {
    gameRef.current?.setPaused(overlay !== 'none');
    input.current.fire = false;
    if (overlay !== 'none' && document.pointerLockElement) document.exitPointerLock();
  }, [overlay]);

  // keyboard + pointer-lock mouse, so it's playable on a desktop too
  useEffect(() => {
    const applyKeys = () => {
      const k = keys.current;
      if (joy.current) return;
      input.current.moveX = (k.has('KeyD') ? 1 : 0) - (k.has('KeyA') ? 1 : 0);
      input.current.moveY = (k.has('KeyW') ? 1 : 0) - (k.has('KeyS') ? 1 : 0);
      input.current.walk = k.has('ShiftLeft') || k.has('ShiftRight');
    };
    const dn = (e: KeyboardEvent) => {
      if (e.code === 'Space') e.preventDefault();
      if (e.repeat) return;
      keys.current.add(e.code); applyKeys();
      const g = gameRef.current;
      if (e.code === 'Space') g?.jump();
      if (e.code === 'KeyR') g?.reload();
      if (e.code === 'KeyQ') g?.swap();
      if (e.code === 'KeyG') g?.throwNade('he');
      if (e.code === 'KeyH') g?.throwNade('smoke');
      if (e.code === 'KeyF') input.current.fire = true;
      if (e.code === 'KeyC') input.current.crouch = !input.current.crouch;
      if (e.code === 'KeyE') input.current.interact = true;
      if (e.code === 'KeyB') setOverlay(o => o === 'buy' ? 'none' : hudRef.current?.canBuy ? 'buy' : o);
      if (e.code === 'Escape' || e.code === 'KeyP') setOverlay(o => o === 'none' ? 'pause' : 'none');
      const arrows: Record<string, [number, number]> = { ArrowLeft: [-90, 0], ArrowRight: [90, 0], ArrowUp: [0, -55], ArrowDown: [0, 55] };
      if (arrows[e.code] && overlayRef.current === 'none') { g?.look(...arrows[e.code]); setLooked(true); }
    };
    const up = (e: KeyboardEvent) => {
      keys.current.delete(e.code); applyKeys();
      if (e.code === 'KeyF') input.current.fire = false;
      if (e.code === 'KeyE') input.current.interact = false;
    };
    const mm = (e: MouseEvent) => { if (document.pointerLockElement) { gameRef.current?.look(e.movementX, e.movementY); setLooked(true); } };
    const md = (e: MouseEvent) => { if (document.pointerLockElement) { if (e.button === 0) input.current.fire = true; if (e.button === 2) input.current.aim = !input.current.aim; } };
    const mu = (e: MouseEvent) => { if (e.button === 0 && document.pointerLockElement) input.current.fire = false; };
    window.addEventListener('keydown', dn); window.addEventListener('keyup', up);
    window.addEventListener('mousemove', mm); window.addEventListener('mousedown', md); window.addEventListener('mouseup', mu);
    return () => {
      window.removeEventListener('keydown', dn); window.removeEventListener('keyup', up);
      window.removeEventListener('mousemove', mm); window.removeEventListener('mousedown', md); window.removeEventListener('mouseup', mu);
    };
  }, []);

  const R = 58 * s;
  const joyDown = (e: RPE) => {
    if (joy.current) return;
    e.preventDefault(); e.currentTarget.setPointerCapture(e.pointerId);
    const p = toGame(e.clientX, e.clientY);
    const ox = Math.max(72, Math.min(vp.gw * .36, p.x)), oy = Math.max(110, Math.min(vp.gh - 72, p.y));
    joy.current = { id: e.pointerId, ox, oy }; setJoyOrigin({ x: ox, y: oy });
    joyMoveTo(e);
  };
  const joyMoveTo = (e: RPE) => {
    const j = joy.current; if (!j || e.pointerId !== j.id) return;
    const p = toGame(e.clientX, e.clientY);
    let dx = p.x - j.ox, dy = p.y - j.oy;
    const len = Math.hypot(dx, dy);
    if (len > R) { dx *= R / len; dy *= R / len; }
    if (knobRef.current) knobRef.current.style.transform = `translate(calc(-50% + ${dx}px), calc(-50% + ${dy}px))`;
    const dead = .07;
    input.current.moveX = Math.abs(dx / R) < dead ? 0 : dx / R;
    input.current.moveY = Math.abs(dy / R) < dead ? 0 : -dy / R;
  };
  const joyUp = (e: RPE) => {
    if (!joy.current || e.pointerId !== joy.current.id) return;
    joy.current = null; setJoyOrigin(null);
    input.current.moveX = 0; input.current.moveY = 0;
    if (knobRef.current) knobRef.current.style.transform = 'translate(-50%,-50%)';
  };

  if (!hud) return (
    <div className="absolute inset-0 grid place-items-center bg-[#0c0e10] text-white">
      <canvas key="gl" ref={canvasRef} className="absolute inset-0 h-full w-full opacity-0" />
      <div className="relative text-center" dir="rtl">
        <div className="num text-4xl font-bold tracking-[.25em]">STRIKELINE <span className="text-orange-500">2</span></div>
        <div className="mt-3 text-sm text-zinc-400">در حال ساختن نقشه و سربازها…</div>
        <div className="mx-auto mt-5 h-1 w-56 overflow-hidden bg-zinc-800"><div className="h-full w-1/3 bg-orange-500 [animation:sweep_1.1s_linear_infinite]" /></div>
      </div>
    </div>
  );

  const w = weaponById(hud.weapon);
  const mm = Math.floor(hud.timer / 60), ss = Math.floor(hud.timer % 60);
  const gap = 5 + hud.spread * 520;
  const origin = joyOrigin || { x: 108, y: vp.gh - 130 };
  const skinName = cfg.skins[hud.weapon];
  const ended = hud.phase === 'ended';

  return (
    <div dir="ltr" className="absolute inset-0 overflow-hidden bg-black text-white"
      onPointerDown={() => gameRef.current?.unlockAudio()} onContextMenu={e => e.preventDefault()}>
      <canvas key="gl" ref={canvasRef} className="absolute inset-0 h-full w-full" />

      {/* ---------- camera: drag anywhere that isn't a button ---------- */}
      <div className="absolute inset-0 z-10 touch-none"
        onPointerDown={e => {
          if (lookP.current) return;
          e.currentTarget.setPointerCapture(e.pointerId);
          lookP.current = { id: e.pointerId, x: e.clientX, y: e.clientY, total: 0 };
        }}
        onPointerMove={e => {
          const L = lookP.current; if (!L || e.pointerId !== L.id) return;
          const a = toGame(L.x, L.y), b = toGame(e.clientX, e.clientY);
          gameRef.current?.look(b.x - a.x, b.y - a.y);
          L.total += Math.abs(b.x - a.x) + Math.abs(b.y - a.y);
          if (L.total > 24) setLooked(true);
          L.x = e.clientX; L.y = e.clientY;
        }}
        onPointerUp={e => { if (lookP.current?.id === e.pointerId) lookP.current = null; }}
        onPointerCancel={() => { lookP.current = null; }} />
      <div className="absolute bottom-0 left-0 z-[11] h-[74%] w-[40%] touch-none"
        onPointerDown={joyDown} onPointerMove={joyMoveTo} onPointerUp={joyUp} onPointerCancel={joyUp} />

      {/* damage / low health */}
      {hud.think - hud.hurtAt < .7 && (
        <div key={hud.hurtAt} className="hurt-fade pointer-events-none absolute inset-0 z-[15]"
          style={{ boxShadow: 'inset 0 0 130px 45px rgba(190,10,5,.75)' }} />
      )}
      {hud.hp <= 30 && hud.alive && (
        <div className="pointer-events-none absolute inset-0 z-[15] animate-pulse" style={{ boxShadow: 'inset 0 0 140px 40px rgba(160,0,0,.55)' }} />
      )}
      {hud.think - hud.hurtAt < 1.1 && hud.alive && (
        <div className="pointer-events-none absolute left-1/2 top-1/2 z-[16] h-44 w-44 -translate-x-1/2 -translate-y-1/2"
          style={{ transform: `translate(-50%,-50%) rotate(${-hud.hurtDir}rad)` }}>
          <div className="absolute left-1/2 top-0 h-9 w-16 -translate-x-1/2 rounded-t-full border-t-4 border-red-500/90 bg-gradient-to-b from-red-500/35 to-transparent" />
        </div>
      )}

      {/* scope */}
      {hud.scoped && (
        <div className="pointer-events-none absolute inset-0 z-[18]"
          style={{ background: 'radial-gradient(circle at 50% 50%, transparent 0 33vmin, rgba(0,0,0,.55) 34.5vmin, #000 36vmin)' }}>
          <div className="absolute left-1/2 top-1/2 h-[68vmin] w-[68vmin] -translate-x-1/2 -translate-y-1/2 rounded-full shadow-[inset_0_0_60px_rgba(0,0,0,.8)]" />
          <div className="absolute left-0 right-0 top-1/2 h-px bg-black/85" />
          <div className="absolute bottom-0 left-1/2 top-0 w-px bg-black/85" />
          {[-4, -3, -2, -1, 1, 2, 3, 4].map(i => (
            <div key={i}>
              <div className="absolute top-1/2 h-2 w-px -translate-y-1/2 bg-black/85" style={{ left: `calc(50% + ${i * 6.5}vmin)` }} />
              <div className="absolute left-1/2 h-px w-2 -translate-x-1/2 bg-black/85" style={{ top: `calc(50% + ${i * 6.5}vmin)` }} />
            </div>
          ))}
        </div>
      )}

      {/* crosshair + hitmarker */}
      {hud.alive && !hud.scoped && (
        <div className="pointer-events-none absolute left-1/2 top-1/2 z-20">
          {([[0, -gap - 11, 2, 11], [0, gap, 2, 11], [-gap - 11, 0, 11, 2], [gap, 0, 11, 2]] as const).map(([x, y, ww, hh], i) => (
            <div key={i} className="absolute bg-[#4dff7a] shadow-[0_0_3px_rgba(0,0,0,.95)]"
              style={{ left: x - (ww === 2 ? 1 : 0), top: y - (hh === 2 ? 1 : 0), width: ww, height: hh }} />
          ))}
          <div className="absolute h-[3px] w-[3px] -translate-x-1/2 -translate-y-1/2 bg-[#4dff7a] shadow-[0_0_3px_#000]" />
        </div>
      )}
      {hud.think - hud.hitAt < .34 && (
        <div key={hud.hitAt} className={`hit-pop pointer-events-none absolute left-1/2 top-1/2 z-20 ${hud.hitAt === hud.killAt ? 'text-red-500' : 'text-white'}`}>
          {[-1, 1].map(a => [-1, 1].map(b => (
            <div key={`${a}${b}`} className="absolute h-[3px] w-4 bg-current shadow-[0_0_4px_#000]"
              style={{ left: a * 13 - 8, top: b * 13, transform: `rotate(${a * b * 45}deg)` }} />
          )))}
        </div>
      )}
      {hud.think - hud.killAt < 1.5 && hud.killAt > 0 && (
        <div key={`k${hud.killAt}`} dir="rtl" className="msg-pop pointer-events-none absolute left-1/2 top-[58%] z-20 -translate-x-1/2 text-center">
          <div className={`text-xl font-black drop-shadow-[0_2px_6px_#000] ${hud.killAt === hud.headAt ? 'text-red-400' : 'text-amber-300'}`}>
            {hud.killAt === hud.headAt ? 'هدشات' : 'حذف شد'}
          </div>
          <div className="num text-xs font-bold text-emerald-300 drop-shadow-[0_1px_4px_#000]">+$300</div>
        </div>
      )}

      {/* first-time finger hint */}
      {!looked && hud.alive && (
        <div dir="rtl" className="pointer-events-none absolute right-[16%] top-[30%] z-20 flex w-64 flex-col items-center gap-2 text-center">
          <div className="drag-hint grid h-16 w-16 place-items-center rounded-full border-2 border-white/70 bg-black/45 backdrop-blur-sm">
            <Hand className="h-8 w-8 text-amber-300" />
          </div>
          <div className="cut-sm bg-black/70 px-3.5 py-2 text-[13px] font-bold leading-5 backdrop-blur-sm">
            انگشتت رو روی صفحه بکش<br /><span className="font-medium text-zinc-300">دوربین همون‌جهت می‌چرخه</span>
          </div>
        </div>
      )}

      {/* ---------------- HUD ---------------- */}
      <div className="pointer-events-none absolute inset-0 z-20">
        <div className="absolute left-3 top-3">
          <Minimap hud={hud} team={cfg.team} />
          <div className="mt-1 flex items-center justify-between bg-black/55 px-2 py-0.5 text-[11px]">
            <span className="num font-bold tracking-widest text-zinc-300">{MAPS.find(m => m.id === cfg.mapId)?.name}</span>
            {cfg.settings.showFps && <span className={`num font-bold ${hud.fps >= 50 ? 'text-emerald-400' : hud.fps >= 30 ? 'text-amber-300' : 'text-red-400'}`}>{hud.fps} FPS</span>}
          </div>
          {hud.site && <div className="mt-1 bg-red-700/80 px-2 py-0.5 text-center text-[11px] font-black tracking-widest">BOMB SITE {hud.site}</div>}
        </div>

        <div className="absolute left-1/2 top-0 flex -translate-x-1/2 items-stretch drop-shadow-[0_3px_10px_rgba(0,0,0,.6)]">
          <div className="flex items-center gap-2.5 bg-gradient-to-r from-[#12263d]/95 to-[#1d3d60]/95 py-1.5 pl-4 pr-3 [clip-path:polygon(0_0,100%_0,100%_100%,14px_100%)]">
            <span className="num text-[11px] font-bold tracking-widest text-sky-300">CT</span>
            <span className="num text-3xl font-bold leading-none">{hud.scoreCT}</span>
            <span className="flex gap-1">{[0,1,2,3,4].map(i => <i key={i} className={`h-3.5 w-1.5 ${i < hud.aliveCT ? 'bg-sky-400' : 'bg-white/15'}`} />)}</span>
          </div>
          <div className="flex min-w-[92px] flex-col items-center justify-center bg-black/90 px-3 py-1">
            <span className={`num text-2xl font-bold leading-none ${hud.bomb === 'planted' ? 'led text-red-500' : hud.timer < 20 && cfg.mode === 'competitive' ? 'text-red-400' : ''}`}>
              {hud.bomb === 'planted' ? hud.bombT.toFixed(1) : `${mm}:${String(ss).padStart(2, '0')}`}
            </span>
            <span dir="rtl" className="text-[10px] leading-4 text-zinc-400">
              {hud.bomb === 'planted' ? `بمب در سایت ${hud.bombSite}` : cfg.mode === 'competitive' ? `راند ${faNum(hud.round)} از ۱۵` : `${faNum(hud.kills)} کشتن · ${faNum(hud.deaths)} مرگ`}
            </span>
          </div>
          <div className="flex items-center gap-2.5 bg-gradient-to-r from-[#5c4312]/95 to-[#3d2d0c]/95 py-1.5 pl-3 pr-4 [clip-path:polygon(0_0,100%_0,calc(100%-14px)_100%,0_100%)]">
            <span className="flex gap-1">{[0,1,2,3,4].map(i => <i key={i} className={`h-3.5 w-1.5 ${i < hud.aliveT ? 'bg-amber-400' : 'bg-white/15'}`} />)}</span>
            <span className="num text-3xl font-bold leading-none">{hud.scoreT}</span>
            <span className="num text-[11px] font-bold tracking-widest text-amber-300">T</span>
          </div>
        </div>

        {hud.canBuy && hud.buyIn < 900 && (
          <div dir="rtl" className="absolute left-1/2 top-[68px] -translate-x-1/2 bg-emerald-600/85 px-3 py-0.5 text-[11px] font-bold">
            زمان خرید: {faNum(Math.ceil(hud.buyIn))} ثانیه
          </div>
        )}

        <div className="absolute right-3 top-14 flex flex-col items-end gap-1">
          {hud.feed.map(f => (
            <div key={f.id} className={`feed-in flex items-center gap-2 px-2.5 py-1 text-[12px] backdrop-blur-sm ${f.mine ? 'border border-amber-400/60 bg-black/80' : 'bg-black/60'}`}>
              <span className={`font-bold ${f.aTeam === 'CT' ? 'text-sky-300' : 'text-amber-300'}`}>{f.a}</span>
              <span className="num flex items-center gap-1 bg-white/12 px-1.5 py-px text-[10px] font-bold tracking-wider">
                {f.w}{f.head && <Skull className="h-3 w-3 text-red-400" />}
              </span>
              <span className={f.aTeam === 'CT' ? 'text-amber-300' : 'text-sky-300'}>{f.b}</span>
            </div>
          ))}
        </div>

        {hud.message && !ended && (
          <div key={hud.message + hud.round} dir="rtl" className="msg-pop absolute left-1/2 top-[21%] -translate-x-1/2 text-center">
            <div className="text-[34px] font-black leading-tight tracking-tight drop-shadow-[0_3px_12px_#000]">{hud.message}</div>
            {hud.sub && <div className="mx-auto mt-1 w-max max-w-[80vw] bg-black/60 px-3 py-1 text-[13px] font-medium text-zinc-200 backdrop-blur-sm">{hud.sub}</div>}
          </div>
        )}

        {/* health */}
        <div className="absolute bottom-3 left-3 w-[190px]">
          <div className="flex items-end gap-3 drop-shadow-[0_2px_6px_#000]">
            <span className={`num text-[42px] font-bold leading-[.85] ${hud.hp <= 30 ? 'text-red-500' : ''}`}>{hud.hp}</span>
            <span className="flex items-center gap-1 pb-1 text-sky-200">
              <Shield className="h-5 w-5" /><span className="num text-2xl font-bold leading-none">{hud.armor}</span>
              {hud.helmet && <span className="num bg-sky-500/70 px-1 text-[9px] font-bold">HELMET</span>}
            </span>
            <span className="num ml-auto pb-1 text-lg font-bold text-emerald-400">${hud.money}</span>
          </div>
          <div className="mt-1.5 flex gap-[3px]">
            {Array.from({ length: 20 }).map((_, i) => (
              <i key={i} className={`h-2.5 flex-1 ${hud.hp > i * 5 ? (hud.hp <= 30 ? 'bg-red-500' : hud.hp <= 55 ? 'bg-amber-400' : 'bg-emerald-400') : 'bg-white/15'}`} />
            ))}
          </div>
        </div>

        {/* ammo */}
        <div className="absolute bottom-3 right-3 text-right drop-shadow-[0_2px_8px_#000]">
          <div className="flex items-baseline justify-end gap-2">
            <span className={`num text-[46px] font-bold leading-[.85] ${hud.ammo === 0 ? 'text-red-500' : hud.ammo <= 5 ? 'text-amber-300' : ''}`}>{hud.ammo}</span>
            <span className="num text-2xl font-semibold text-zinc-300">/ {hud.reserve}</span>
          </div>
          <div className="mt-0.5 flex items-center justify-end gap-1.5 text-[11px]">
            {hud.reloading && <span dir="rtl" className="animate-pulse bg-amber-500 px-1.5 font-black text-black">در حال خشاب‌گذاری</span>}
            <span className="num bg-white/15 px-1.5 font-bold tracking-widest">{w.auto ? 'AUTO' : 'SEMI'}</span>
            <span className="num font-bold tracking-wider">{w.name}{skinName ? <span className="text-amber-300"> | {skinName.toUpperCase()}</span> : ''}</span>
          </div>
        </div>

        {/* spectating / respawn */}
        {!hud.alive && !ended && (
          <div dir="rtl" className="absolute inset-x-0 bottom-[16%] text-center">
            <div className="mx-auto w-max bg-black/75 px-5 py-2.5 backdrop-blur-sm">
              {hud.spectating
                ? <span className="text-sm">تماشای <b className="text-amber-300">{hud.spectating}</b> — با کشیدن انگشت دوربین رو بچرخون</span>
                : <span className="text-sm font-bold">برمی‌گردی تا <b className="num text-amber-300">{Math.max(0, hud.respawnIn).toFixed(1)}</b> ثانیه‌ی دیگه</span>}
            </div>
          </div>
        )}
      </div>

      {/* ---------------- touch controls ---------------- */}
      {hud.alive && !ended && (<>
        <div className="pointer-events-none absolute z-20" style={{ left: origin.x, top: origin.y }}>
          <div className={`absolute -translate-x-1/2 -translate-y-1/2 rounded-full border-2 backdrop-blur-[2px] ${joyOrigin ? 'border-white/60 bg-black/25' : 'border-white/25 bg-black/20'}`}
            style={{ width: R * 2 + 34, height: R * 2 + 34 }}>
            {[0, 90, 180, 270].map(a => (
              <i key={a} className="absolute left-1/2 top-1/2 h-2 w-px bg-white/50"
                style={{ transform: `rotate(${a}deg) translateY(-${R + 10}px)` }} />
            ))}
          </div>
          <div ref={knobRef} className="absolute grid -translate-x-1/2 -translate-y-1/2 place-items-center rounded-full border border-white/60 bg-white/25 shadow-lg backdrop-blur-sm will-change-transform"
            style={{ width: 62 * s, height: 62 * s }}>
            <div className="h-6 w-6 rounded-full bg-white/45" />
          </div>
        </div>

        <TBtn label="شلیک" className="!border-red-400/70 !bg-red-600/35"
          style={{ right: 22, bottom: 66, width: 96 * s, height: 96 * s }}
          onDown={() => { input.current.fire = true; fireP.current = null; }}
          onUp={() => { input.current.fire = false; fireP.current = null; }}
          onMove={e => {
            // dragging while you hold fire keeps aiming, like a real mobile shooter
            if (!input.current.fire) return;
            if (fireP.current) {
              const a = toGame(fireP.current.x, fireP.current.y), b = toGame(e.clientX, e.clientY);
              gameRef.current?.look((b.x - a.x) * .9, (b.y - a.y) * .9);
            }
            fireP.current = { x: e.clientX, y: e.clientY };
          }}>
          <Crosshair style={{ width: 42 * s, height: 42 * s }} strokeWidth={1.6} />
        </TBtn>
        <TBtn label="نشانه‌گیری" active={hud.aiming} style={{ right: 136, bottom: 74, width: 64 * s, height: 64 * s }}
          onDown={() => { input.current.aim = !input.current.aim; }}>
          <Focus style={{ width: 28 * s, height: 28 * s }} />
        </TBtn>
        <TBtn label="پرش" style={{ right: 36, bottom: 180, width: 60 * s, height: 60 * s }} onDown={() => gameRef.current?.jump()}>
          <ChevronsUp style={{ width: 30 * s, height: 30 * s }} />
        </TBtn>
        <TBtn label="نشستن" active={hud.crouching} style={{ right: 112, bottom: 162, width: 56 * s, height: 56 * s }}
          onDown={() => { input.current.crouch = !input.current.crouch; }}>
          <ChevronDown style={{ width: 28 * s, height: 28 * s }} />
        </TBtn>
        <TBtn label="خشاب‌گذاری" style={{ right: 216, bottom: 68, width: 54 * s, height: 54 * s }} onDown={() => gameRef.current?.reload()}>
          <RotateCw style={{ width: 24 * s, height: 24 * s }} />
        </TBtn>
        <TBtn label="تعویض اسلحه" style={{ right: 216, bottom: 136, width: 50 * s, height: 50 * s }} onDown={() => gameRef.current?.swap()}>
          <Repeat2 style={{ width: 22 * s, height: 22 * s }} />
          <span className="num -mt-0.5 text-[8px] font-bold">{(hud.weapon === hud.primary ? weaponById(hud.secondary) : hud.primary ? weaponById(hud.primary) : w).name}</span>
        </TBtn>
        <TBtn label="نارنجک انفجاری" className={hud.he ? '' : 'opacity-35'} style={{ right: 286, bottom: 64, width: 50 * s, height: 50 * s }}
          onDown={() => gameRef.current?.throwNade('he')}>
          <Bomb style={{ width: 22 * s, height: 22 * s }} />
          <span className="num -mt-0.5 text-[10px] font-bold">{hud.he}</span>
        </TBtn>
        <TBtn label="دودزا" className={hud.smoke ? '' : 'opacity-35'} style={{ right: 286, bottom: 126, width: 50 * s, height: 50 * s }}
          onDown={() => gameRef.current?.throwNade('smoke')}>
          <Cloud style={{ width: 22 * s, height: 22 * s }} />
          <span className="num -mt-0.5 text-[10px] font-bold">{hud.smoke}</span>
        </TBtn>

        {hud.prompt && (
          <button dir="rtl"
            className="absolute bottom-[104px] left-1/2 z-30 w-60 -translate-x-1/2 touch-none overflow-hidden border-2 border-red-400/80 bg-black/70 backdrop-blur-sm"
            onPointerDown={e => { e.preventDefault(); e.currentTarget.setPointerCapture(e.pointerId); input.current.interact = true; }}
            onPointerUp={() => { input.current.interact = false; }}
            onPointerCancel={() => { input.current.interact = false; }}>
            <div className="absolute inset-y-0 right-0 bg-red-600/70 transition-[width] duration-100" style={{ width: `${hud.channel * 100}%` }} />
            <div className="relative flex items-center justify-center gap-2 py-3 text-[15px] font-black">
              <Bomb className="h-5 w-5" />
              {hud.prompt === 'plant' ? 'نگه دار تا بمب کاشته بشه' : 'نگه دار تا خنثی بشه'}
            </div>
          </button>
        )}
      </>)}

      <div className="absolute right-3 top-3 z-30 flex gap-1.5">
        <button onClick={() => setOverlay('buy')} disabled={!hud.canBuy}
          className={`cut-sm flex items-center gap-1.5 px-3 py-2 text-[12px] font-black backdrop-blur-sm transition ${hud.canBuy ? 'bg-emerald-600/90 hover:bg-emerald-500' : 'bg-black/45 text-zinc-500'}`}>
          <ShoppingCart className="h-4 w-4" /><span dir="rtl">خرید</span><span className="num">${hud.money}</span>
        </button>
        <button aria-label="ماوس" title="قفل ماوس" onClick={() => canvasRef.current?.requestPointerLock()}
          className="cut-sm hidden bg-black/55 p-2 backdrop-blur-sm hover:bg-black/80 lg:block"><Mouse className="h-4 w-4" /></button>
        <button aria-label="توقف" onClick={() => setOverlay('pause')}
          className="cut-sm bg-black/55 p-2 backdrop-blur-sm hover:bg-black/80"><Pause className="h-4 w-4" /></button>
      </div>

      {overlay === 'buy' && <BuyMenu hud={hud} cfg={cfg} close={() => setOverlay('none')} buy={id => gameRef.current?.buy(id) || false} />}
      {overlay === 'pause' && (
        <PauseMenu cfg={cfg} setCfg={setCfg} hud={hud} close={() => setOverlay('none')} onExit={onExit} onRestart={onRestart} />
      )}
      {ended && overlay === 'none' && (
        <div dir="rtl" className="absolute inset-0 z-40 grid place-items-center bg-black/72 backdrop-blur-[3px]">
          <div className="rise w-[min(620px,92%)] text-center">
            <div className="num text-[12px] font-bold tracking-[.4em] text-zinc-400">MATCH RESULT</div>
            <div className={`mt-1 text-6xl font-black ${hud.result === 'پیروزی' ? 'text-amber-300' : hud.result === 'شکست' ? 'text-red-400' : ''}`}>{hud.result}</div>
            <div className="mt-1 text-sm text-zinc-300">{hud.resultSub}</div>
            <div className="mt-5 flex items-center justify-center gap-6">
              <div><div className="num text-5xl font-bold text-sky-300">{hud.scoreCT}</div><div className="text-[11px] text-zinc-400">ضدتروریست</div></div>
              <div className="num text-2xl text-zinc-600">—</div>
              <div><div className="num text-5xl font-bold text-amber-300">{hud.scoreT}</div><div className="text-[11px] text-zinc-400">تروریست</div></div>
            </div>
            <div className="mt-5 grid grid-cols-4 gap-2">
              {[['کشتن', hud.kills], ['مرگ', hud.deaths], ['نسبت K/D', (hud.kills / Math.max(1, hud.deaths)).toFixed(2)],
                ['دقت شلیک', `%${hud.shots ? Math.round(hud.hits / hud.shots * 100) : 0}`]].map(([l, v]) => (
                <div key={l as string} className="cut-sm bg-white/8 py-2.5">
                  <div className="num text-2xl font-bold">{v}</div><div className="text-[11px] text-zinc-400">{l}</div>
                </div>
              ))}
            </div>
            <div className="mt-5 flex justify-center gap-2.5">
              <button onClick={onRestart} className="cut-sm flex items-center gap-2 bg-orange-600 px-7 py-3 font-black hover:bg-orange-500"><RefreshCw className="h-4.5 w-4.5" /> مسابقه‌ی دوباره</button>
              <button onClick={onExit} className="cut-sm flex items-center gap-2 bg-white/12 px-7 py-3 font-bold hover:bg-white/20"><Home className="h-4.5 w-4.5" /> منوی اصلی</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function BuyMenu({ hud, cfg, close, buy }: { hud: Hud; cfg: Config; close: () => void; buy: (id: string) => boolean }) {
  const groups: [string, string][] = [['rifle', 'تفنگ تهاجمی'], ['sniper', 'اسنایپر'], ['smg', 'مسلسل'], ['shotgun', 'شاتگان'], ['pistol', 'تپانچه']];
  const [cat, setCat] = useState('rifle');
  const gear = [
    { id: 'helmet', fa: 'جلیقه + کلاه‌خود', price: 1000, desc: 'هدشات رو هم می‌گیره', owned: hud.helmet && hud.armor >= 100 },
    { id: 'armor', fa: 'جلیقه ضدگلوله', price: 650, desc: '۱۰۰ واحد زره', owned: hud.armor >= 100 },
    { id: 'he', fa: 'نارنجک انفجاری', price: 300, desc: `داری: ${faNum(hud.he)}`, owned: hud.he >= 2 },
    { id: 'smoke', fa: 'نارنجک دودزا', price: 300, desc: `داری: ${faNum(hud.smoke)} · دید ربات‌ها رو می‌بنده`, owned: hud.smoke >= 2 },
    { id: 'kit', fa: 'کیت خنثی‌سازی', price: 400, desc: 'خنثی‌سازی در ۵ ثانیه', owned: hud.kit || cfg.team === 'T' },
  ];
  return (
    <div dir="rtl" className="absolute inset-0 z-40 flex flex-col bg-[#0b0d0f]/94 backdrop-blur-md">
      <div className="flex items-center gap-4 border-b border-white/10 px-5 py-3">
        <div>
          <div className="text-xl font-black leading-6">فروشگاه اسلحه</div>
          <div className="text-[11px] text-zinc-400">{hud.buyIn < 900 ? `${faNum(Math.ceil(hud.buyIn))} ثانیه از زمان خرید مونده` : 'در این حالت هر وقت بخوای می‌تونی بخری'} · بازی موقع خرید نگه داشته شده</div>
        </div>
        <div className="num mr-auto text-3xl font-bold text-emerald-400">${hud.money}</div>
        <button onClick={close} className="cut-sm flex items-center gap-1.5 bg-orange-600 px-5 py-2.5 font-black hover:bg-orange-500"><X className="h-4 w-4" /> برگرد به بازی</button>
      </div>
      <div className="flex min-h-0 flex-1">
        <div className="flex w-36 shrink-0 flex-col gap-1 border-l border-white/10 p-3">
          {groups.map(([id, fa]) => (
            <button key={id} onClick={() => setCat(id)}
              className={`cut-sm px-3 py-2.5 text-right text-[13px] font-bold transition ${cat === id ? 'bg-orange-600 text-white' : 'bg-white/6 text-zinc-300 hover:bg-white/12'}`}>{fa}</button>
          ))}
          <div className="mt-auto bg-white/5 p-2.5 text-[11px] leading-5 text-zinc-400">
            کشتن <b className="num text-emerald-400">$300</b><br />برد راند <b className="num text-emerald-400">$3250</b><br />باخت <b className="num text-emerald-400">$1900</b>
          </div>
        </div>
        <div className="thin-scroll grid flex-1 content-start gap-2.5 overflow-y-auto p-3.5 sm:grid-cols-2 xl:grid-cols-3">
          {WEAPONS.filter(x => x.type === cat).map(x => {
            const owned = hud.primary === x.id || hud.secondary === x.id;
            const afford = hud.money >= x.price;
            return (
              <button key={x.id} disabled={!afford} onClick={() => { if (buy(x.id)) close(); }}
                className={`cut group relative overflow-hidden border p-3 text-right transition ${owned ? 'border-amber-400/70 bg-amber-400/10' : afford ? 'border-white/12 bg-white/6 hover:border-orange-500/70 hover:bg-white/10' : 'border-white/5 bg-white/3 opacity-45'}`}>
                <div className="flex items-start justify-between">
                  <div>
                    <div className="num text-lg font-bold leading-5">{x.name}</div>
                    <div className="text-[11px] text-zinc-400">{x.fa}{cfg.skins[x.id] ? ` · اسکین ${cfg.skins[x.id]}` : ''}</div>
                  </div>
                  <div className={`num text-lg font-bold ${afford ? 'text-emerald-400' : 'text-red-400'}`}>${x.price}</div>
                </div>
                <GunArt w={x} skin={cfg.skins[x.id]} className="my-1 h-[74px] w-full" />
                <div className="num flex gap-3 text-[11px] text-zinc-400" dir="ltr">
                  <span>DMG <b className="text-zinc-100">{x.damage}{x.pellets > 1 ? `×${x.pellets}` : ''}</b></span>
                  <span>RPM <b className="text-zinc-100">{x.rpm}</b></span>
                  <span>MAG <b className="text-zinc-100">{x.mag}</b></span>
                  {owned && <span className="ml-auto font-bold text-amber-300">EQUIPPED</span>}
                </div>
              </button>
            );
          })}
        </div>
        <div className="thin-scroll flex w-56 shrink-0 flex-col gap-2 overflow-y-auto border-r border-white/10 p-3">
          <div className="text-[12px] font-black text-zinc-300">تجهیزات</div>
          {gear.map(g => (
            <button key={g.id} disabled={g.owned || hud.money < g.price} onClick={() => buy(g.id)}
              className={`cut-sm border p-2.5 text-right transition ${g.owned ? 'border-emerald-500/50 bg-emerald-500/10 opacity-70' : hud.money >= g.price ? 'border-white/12 bg-white/6 hover:border-orange-500/70' : 'border-white/5 opacity-40'}`}>
              <div className="flex items-center justify-between">
                <span className="text-[13px] font-bold">{g.fa}</span>
                <span className="num text-sm font-bold text-emerald-400">${g.price}</span>
              </div>
              <div className="mt-0.5 text-[11px] text-zinc-400">{g.owned ? 'داریش' : g.desc}</div>
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}

function PauseMenu({ cfg, setCfg, hud, close, onExit, onRestart }: {
  cfg: Config; setCfg: Dispatch<SetStateAction<Config>>; hud: Hud;
  close: () => void; onExit: () => void; onRestart: () => void;
}) {
  const set = (p: Partial<Config['settings']>) => setCfg(c => ({ ...c, settings: { ...c.settings, ...p } }));
  const sl: [string, number, number, number, (v: number) => void, string][] = [
    ['حساسیت چرخش دوربین', cfg.settings.sensitivity, .3, 2.4, v => set({ sensitivity: v }), cfg.settings.sensitivity.toFixed(2)],
    ['حساسیت اسکوپ', cfg.settings.scopeSens, .1, 1.2, v => set({ scopeSens: v }), cfg.settings.scopeSens.toFixed(2)],
    ['میدان دید (FOV)', cfg.settings.fov, 65, 100, v => set({ fov: v }), String(Math.round(cfg.settings.fov))],
    ['اندازه‌ی دکمه‌ها', cfg.settings.btnScale, .75, 1.3, v => set({ btnScale: v }), cfg.settings.btnScale.toFixed(2)],
    ['صدا', cfg.settings.volume, 0, 1, v => set({ volume: v }), `%${Math.round(cfg.settings.volume * 100)}`],
  ];
  return (
    <div dir="rtl" className="absolute inset-0 z-40 grid place-items-center bg-black/78 backdrop-blur-md">
      <div className="rise grid h-[min(94%,560px)] w-[min(880px,95%)] grid-cols-[1fr_300px] gap-0 overflow-hidden border border-white/12 bg-[#111418]">
        <div className="thin-scroll min-h-0 overflow-y-auto p-6">
          <div className="num text-[11px] font-bold tracking-[.35em] text-zinc-500">PAUSED</div>
          <h2 className="mb-4 text-3xl font-black">بازی نگه داشته شد</h2>
          {sl.map(([label, v, min, max, fn, show]) => (
            <label key={label} className="mb-3.5 block">
              <span className="mb-1.5 flex justify-between text-[13px]"><span className="font-bold text-zinc-200">{label}</span><b className="num text-orange-400">{show}</b></span>
              <input type="range" className="w-full" min={min} max={max} step={(max - min) / 100} value={v}
                onChange={e => fn(+e.target.value)} />
            </label>
          ))}
          <div className="mt-5 flex flex-wrap gap-2">
            <button onClick={close} className="cut-sm flex items-center gap-2 bg-orange-600 px-6 py-3 font-black hover:bg-orange-500"><Play className="h-4.5 w-4.5" /> ادامه بده</button>
            <button onClick={onRestart} className="cut-sm flex items-center gap-2 bg-white/10 px-5 py-3 font-bold hover:bg-white/18"><RefreshCw className="h-4.5 w-4.5" /> شروع دوباره</button>
            <button onClick={onExit} className="cut-sm flex items-center gap-2 bg-white/10 px-5 py-3 font-bold hover:bg-white/18"><Home className="h-4.5 w-4.5" /> منوی اصلی</button>
          </div>
          <div className="num mt-4 text-[12px] text-zinc-500" dir="ltr">
            {hud.kills} KILLS · {hud.deaths} DEATHS · {hud.shots ? Math.round(hud.hits / hud.shots * 100) : 0}% ACCURACY · {hud.fps} FPS
          </div>
        </div>
        <div className="hatch thin-scroll min-h-0 overflow-y-auto border-r border-white/10 bg-black/40 p-5 text-[12.5px] leading-6 text-zinc-300">
          <div className="mb-2 flex items-center gap-2 text-[14px] font-black text-white"><Hand className="h-4.5 w-4.5 text-amber-300" /> کنترل لمسی</div>
          <ul className="space-y-1.5">
            <li><b className="text-amber-300">دوربین:</b> انگشتت رو هر جای صفحه بکش؛ حتی موقع نگه‌داشتن شلیک هم می‌تونی بکشی و هدف رو دنبال کنی.</li>
            <li><b className="text-amber-300">حرکت:</b> جوی‌استیک سمت چپ؛ هرچی بیشتر بکشی سریع‌تر می‌دوی.</li>
            <li><b className="text-amber-300">سر خوردن:</b> تو سرعت بالا دکمه‌ی نشستن رو بزن.</li>
            <li><b className="text-amber-300">بمب:</b> تو سایت دکمه‌ی قرمز ظاهر می‌شه؛ نگهش دار.</li>
            <li>چند انگشت هم‌زمان کار می‌کنه.</li>
          </ul>
          <div className="mb-2 mt-5 flex items-center gap-2 text-[14px] font-black text-white"><Mouse className="h-4.5 w-4.5 text-amber-300" /> کیبورد و ماوس</div>
          <p className="num text-left text-[12px] leading-6" dir="ltr">
            WASD move · drag / arrows look<br />F fire · R reload · Q swap · B buy<br />SPACE jump · C crouch · SHIFT walk<br />G HE · H smoke · E plant/defuse
          </p>
        </div>
      </div>
    </div>
  );
}
