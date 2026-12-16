import { useEffect, useState, type ReactNode } from 'react';
import {
  Check, ChevronLeft, CircleCheck, Crosshair, Database, Hand, Package, Play, RotateCw,
  Server, Settings2, Shield, Smartphone, Swords, Timer, TriangleAlert, WifiOff,
} from 'lucide-react';
import {
  DEFAULT_SETTINGS, DIFFICULTY, MAPS, MODES, OPERATORS, PROGRESS, SKINS, WEAPONS, faNum,
  weaponById, type Config, type ModeId, type Team,
} from './game/data';
import GameScreen, { type Viewport } from './components/GameScreen';
import GunArt from './components/GunArt';
import { skinDataUrl } from './game/textures';

const HERO = '/images/hero-dust.jpg';
const DEFAULTS: Config = {
  team: 'T', mode: 'competitive', mapId: 'dust2', difficulty: 1, weapon: 'ak47',
  skins: { ak47: 'redline', m4a4: 'howl', awp: 'dragon' },
  settings: DEFAULT_SETTINGS, operator: 'sara', playerName: 'شما',
};
function load(): Config {
  try {
    const raw = localStorage.getItem('strikeline2');
    if (!raw) return DEFAULTS;
    const p = JSON.parse(raw);
    return { ...DEFAULTS, ...p, settings: { ...DEFAULT_SETTINGS, ...p.settings }, skins: { ...p.skins } };
  } catch { return DEFAULTS; }
}

function useViewport(): Viewport {
  const [s, setS] = useState({ w: window.innerWidth, h: window.innerHeight });
  useEffect(() => {
    const fn = () => setS({ w: window.innerWidth, h: window.innerHeight });
    window.addEventListener('resize', fn);
    window.addEventListener('orientationchange', fn);
    const t = setInterval(fn, 900);   // mobile browsers animate their chrome away
    return () => { window.removeEventListener('resize', fn); window.removeEventListener('orientationchange', fn); clearInterval(t); };
  }, []);
  const portrait = s.h > s.w;
  return { ...s, portrait, gw: portrait ? s.h : s.w, gh: portrait ? s.w : s.h };
}

const Label = ({ children, en }: { children: ReactNode; en?: string }) => (
  <div className="mb-2 flex items-baseline gap-2">
    <span className="text-[13px] font-black">{children}</span>
    {en && <span className="num text-[10px] font-bold tracking-[.25em] text-zinc-500">{en}</span>}
    <i className="h-px flex-1 bg-white/10" />
  </div>
);
const Bar = ({ pct, className = 'bg-orange-500', h = 'h-2' }: { pct: number; className?: string; h?: string }) => (
  <div className={`${h} w-full overflow-hidden bg-white/10`}>
    <div className={`h-full ${className} transition-all duration-700`} style={{ width: `${Math.max(0, Math.min(100, pct))}%` }} />
  </div>
);

export default function App() {
  const vp = useViewport();
  const [cfg, setCfg] = useState<Config>(load);
  const [screen, setScreen] = useState<'home' | 'armory' | 'progress' | 'settings' | 'game'>('home');
  const [match, setMatch] = useState(0);
  useEffect(() => { try { localStorage.setItem('strikeline2', JSON.stringify(cfg)); } catch { /* private mode */ } }, [cfg]);

  const map = MAPS.find(m => m.id === cfg.mapId) || MAPS[0];
  const op = OPERATORS.find(o => o.id === cfg.operator) || OPERATORS[0];

  const goLandscape = () => {
    try {
      const p = document.documentElement.requestFullscreen?.({ navigationUI: 'hide' } as FullscreenOptions);
      p?.then(() => (window.screen as any)?.orientation?.lock?.('landscape')).catch(() => {});
    } catch { /* iOS and iframes refuse; the CSS rotation below covers it */ }
  };
  const play = () => { goLandscape(); setMatch(m => m + 1); setScreen('game'); };

  return (
    <div dir="rtl" className="fixed left-0 top-0 overflow-hidden bg-[#0c0e10] text-white"
      style={vp.portrait
        // Upright phone: the entire game is rotated 90°, so it is horizontal
        // even when the browser won't let us lock the orientation.
        ? { width: vp.gw, height: vp.gh, transformOrigin: 'top left', transform: 'rotate(90deg) translateY(-100%)' }
        : { width: vp.gw, height: vp.gh }}>
      {screen === 'game' ? (
        <GameScreen key={match} cfg={cfg} setCfg={setCfg} vp={vp}
          onExit={() => setScreen('home')} onRestart={() => setMatch(m => m + 1)} />
      ) : (
        <div className="relative flex h-full flex-col">
          {screen === 'home' && (<>
            <img src={HERO} alt="" className="absolute inset-0 h-full w-full object-cover" />
            <div className="absolute inset-0 bg-gradient-to-l from-black/88 via-black/45 to-black/20" />
            <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-transparent to-black/55" />
          </>)}
          {screen !== 'home' && <div className="hatch absolute inset-0 bg-[#0c0e10]" />}
          <div className="grain pointer-events-none absolute inset-0" />

          <header className="relative z-10 flex h-[52px] shrink-0 items-center gap-4 border-b border-white/10 bg-black/60 px-4 backdrop-blur-md">
            <button onClick={() => setScreen('home')} className="flex items-center gap-2.5">
              <span className="cut-sm grid h-9 w-9 place-items-center bg-orange-600"><Crosshair className="h-5.5 w-5.5" strokeWidth={2.2} /></span>
              <span className="text-right leading-none">
                <span className="num block text-[19px] font-bold tracking-[.14em]">STRIKELINE <b className="text-orange-500">2</b></span>
                <span className="block text-[10px] text-zinc-400">شوتر سه‌بعدی موبایل · نسخه‌ی اول قابل بازی</span>
              </span>
            </button>
            <nav className="mr-3 flex items-center gap-1">
              {([['home', 'بازی', Swords], ['armory', 'اسلحه و اسکین', Package], ['progress', 'تایم‌لاین ساخت', Timer], ['settings', 'تنظیمات', Settings2]] as const)
                .map(([id, fa, Icon]) => (
                  <button key={id} onClick={() => setScreen(id)}
                    className={`cut-sm relative flex items-center gap-1.5 px-3.5 py-2 text-[13px] font-bold transition ${screen === id ? 'bg-white/14 text-white' : 'text-zinc-400 hover:bg-white/8 hover:text-white'}`}>
                    <Icon className="h-4 w-4" />{fa}
                    {id === 'progress' && <span className="num bg-orange-600 px-1.5 text-[11px] font-bold text-white">{PROGRESS.overall}%</span>}
                    {screen === id && <i className="absolute inset-x-2 -bottom-[7px] h-[3px] bg-orange-500" />}
                  </button>
                ))}
            </nav>
            <div className="mr-auto flex items-center gap-2.5">
              <span className="flex items-center gap-1.5 border border-emerald-500/40 bg-emerald-500/12 px-2.5 py-1.5 text-[11px] font-bold text-emerald-300">
                <Smartphone className="h-3.5 w-3.5 rotate-90" /> افقی
              </span>
              <span className="hidden items-center gap-1.5 border border-white/12 bg-white/6 px-2.5 py-1.5 text-[11px] font-bold text-zinc-300 md:flex">
                <WifiOff className="h-3.5 w-3.5" /> آفلاین
              </span>
              <span className="flex items-center gap-2">
                <span className="text-left leading-none">
                  <span className="block text-[12px] font-black">{cfg.playerName}</span>
                  <span className="num block text-[9px] tracking-[.2em] text-zinc-500">{op.name}</span>
                </span>
                <span className="cut-sm grid h-9 w-9 place-items-center text-[15px] font-black text-black" style={{ background: op.color }}>
                  {(cfg.playerName || 'ش')[0]}
                </span>
              </span>
            </div>
          </header>

          <main className="relative z-10 min-h-0 flex-1">
            {screen === 'home' && <Home cfg={cfg} setCfg={setCfg} map={map} play={play} go={setScreen} />}
            {screen === 'armory' && <Armory cfg={cfg} setCfg={setCfg} play={play} />}
            {screen === 'progress' && <Progress play={play} />}
            {screen === 'settings' && <Settings cfg={cfg} setCfg={setCfg} goLandscape={goLandscape} />}
          </main>
        </div>
      )}
    </div>
  );
}

/* ================================ HOME ================================ */

function Home({ cfg, setCfg, map, play, go }: any) {
  const w = weaponById(cfg.weapon);
  return (
    <div className="flex h-full gap-3 p-3">
      <aside className="flex w-[378px] max-w-[45%] shrink-0 flex-col border border-white/12 bg-[#101317]/92 backdrop-blur-md">
        <div className="thin-scroll min-h-0 flex-1 overflow-y-auto p-4">
          <Label en="GAME MODE">حالت مسابقه</Label>
          <div className="grid grid-cols-2 gap-1.5">
            {MODES.map(m => (
              <button key={m.id} onClick={() => setCfg((c: Config) => ({ ...c, mode: m.id as ModeId }))}
                className={`cut-sm border p-2.5 text-right transition ${cfg.mode === m.id ? 'border-orange-500 bg-orange-600/18' : 'border-white/10 bg-white/5 hover:bg-white/10'}`}>
                <div className="num text-[9px] font-bold tracking-[.18em] text-zinc-500">{m.name}</div>
                <div className="text-[14px] font-black leading-5">{m.fa}</div>
                <div className="text-[10.5px] leading-4 text-zinc-400">{m.desc}</div>
              </button>
            ))}
          </div>

          <div className="mt-4"><Label en="TEAM">تیم تو</Label></div>
          <div className="grid grid-cols-2 gap-1.5">
            {([['T', 'تروریست', 'بمب C4 رو می‌کاری', '#e0a53a'], ['CT', 'ضدتروریست', 'از سایت‌ها دفاع می‌کنی', '#5b9bd5']] as const).map(([id, fa, d, col]) => (
              <button key={id} onClick={() => setCfg((c: Config) => ({ ...c, team: id as Team }))}
                className={`cut-sm relative overflow-hidden border p-2.5 text-right transition ${cfg.team === id ? 'bg-white/12' : 'border-white/10 bg-white/5 hover:bg-white/10'}`}
                style={cfg.team === id ? { borderColor: col } : undefined}>
                <i className="absolute inset-y-0 right-0 w-1.5" style={{ background: col }} />
                <div className="num text-[10px] font-bold tracking-[.2em]" style={{ color: col }}>{id}</div>
                <div className="text-[14px] font-black leading-5">{fa}</div>
                <div className="text-[10.5px] text-zinc-400">{d}</div>
              </button>
            ))}
          </div>

          <div className="mt-4"><Label en="BOTS">سختی ربات‌ها</Label></div>
          <div className="grid grid-cols-4 gap-1">
            {DIFFICULTY.map(d => (
              <button key={d.id} onClick={() => setCfg((c: Config) => ({ ...c, difficulty: d.id }))}
                className={`cut-sm py-2 text-[12px] font-bold transition ${cfg.difficulty === d.id ? 'bg-orange-600' : 'bg-white/7 text-zinc-300 hover:bg-white/14'}`}>{d.fa}</button>
            ))}
          </div>

          <div className="mt-4"><Label en="OPERATOR">شخصیت</Label></div>
          <div className="grid grid-cols-4 gap-1.5">
            {OPERATORS.map(o => (
              <button key={o.id} title={o.desc} onClick={() => setCfg((c: Config) => ({ ...c, operator: o.id }))}
                className={`cut-sm border p-1.5 text-center transition ${cfg.operator === o.id ? 'border-orange-500 bg-white/12' : 'border-white/10 bg-white/5 hover:bg-white/10'}`}>
                <span className="mx-auto block h-8 w-8 [clip-path:polygon(25%_0,100%_0,100%_75%,75%_100%,0_100%,0_25%)]" style={{ background: `linear-gradient(140deg, ${o.color}, #1a1d21 78%)` }} />
                <span className="mt-1 block text-[10.5px] font-bold leading-3">{o.fa.split(' — ')[0]}</span>
              </button>
            ))}
          </div>

          <div className="mt-4"><Label en="LOADOUT">اسلحه‌ی شروع</Label></div>
          <button onClick={() => go('armory')} className="cut-sm group flex w-full items-center gap-3 border border-white/10 bg-white/5 p-2.5 text-right hover:border-orange-500/60 hover:bg-white/10">
            <GunArt w={w} skin={cfg.skins[w.id]} className="h-[52px] w-[168px] shrink-0" />
            <span className="min-w-0">
              <span className="num block truncate text-[15px] font-bold">{w.name}{cfg.skins[w.id] && <b className="text-amber-300"> | {cfg.skins[w.id]}</b>}</span>
              <span className="block text-[11px] text-zinc-400">۱۴ اسلحه و ۴ اسکین — برای عوض کردن بزن</span>
            </span>
            <ChevronLeft className="mr-auto h-5 w-5 shrink-0 text-zinc-500 group-hover:text-orange-400" />
          </button>
        </div>

        <div className="shrink-0 border-t border-white/10 p-3">
          <button onClick={play}
            className="cut group relative flex h-[62px] w-full items-center justify-center gap-3 overflow-hidden bg-orange-600 text-[20px] font-black tracking-tight transition hover:bg-orange-500 active:scale-[.99]">
            <i className="absolute inset-y-0 w-16 bg-white/25 [animation:sweep_2.6s_ease-in-out_infinite]" />
            <Play className="relative h-7 w-7 fill-white" />
            <span className="relative">شروع مسابقه</span>
            <span className="num relative border-r border-white/35 pr-3 text-[12px] font-bold tracking-widest text-orange-100">
              {map.name} · 5v5
            </span>
          </button>
          <div className="mt-1.5 text-center text-[10.5px] text-zinc-500">بدون اینترنت و بدون ثبت‌نام اجرا می‌شه · تنظیماتت خودکار ذخیره شده</div>
        </div>
      </aside>

      <section className="thin-scroll flex min-w-0 flex-1 flex-col gap-3 overflow-y-auto pl-1">
        <div className="cut-sm flex items-center gap-3 border border-emerald-400/35 bg-[#0a1a12]/88 px-3.5 py-2.5 backdrop-blur-md">
          <CircleCheck className="h-6 w-6 shrink-0 text-emerald-400" />
          <p className="text-[13px] leading-5">
            <b>درستش کردم — این بار خودِ بازی تفنگیه.</b>{' '}
            <span className="text-zinc-300">بازی همیشه افقیه و دوربین با کشیدن انگشت روی صفحه می‌چرخه؛ افق و منظره در کار نیست.</span>
          </p>
          <span className="mr-auto hidden shrink-0 items-center gap-1.5 text-[11px] font-bold text-amber-300 xl:flex">
            <Hand className="drag-hint h-4.5 w-4.5" /> بکش تا بچرخه
          </span>
        </div>

        <div className="flex items-end justify-between gap-4 px-1 pt-1">
          <div>
            <div className="num text-[11px] font-bold tracking-[.4em] text-orange-400">SELECTED MAP</div>
            <h1 className="num text-[56px] font-bold leading-[.9] tracking-[.02em] drop-shadow-[0_4px_18px_rgba(0,0,0,.8)]">{map.name}</h1>
            <div className="mt-1 text-[13px] font-medium text-zinc-200 drop-shadow-[0_2px_8px_#000]">{map.fa} · {map.note} · سایت A و B روی نقشه مشخصه</div>
          </div>
          <div className="num hidden gap-5 pb-1 text-center lg:flex" dir="ltr">
            {[['14', 'WEAPONS'], ['4', 'SKINS'], ['9', 'BOTS'], ['6', 'MAPS']].map(([n, l]) => (
              <div key={l}><div className="text-3xl font-bold leading-none drop-shadow-[0_2px_8px_#000]">{n}</div>
                <div className="text-[9px] font-bold tracking-[.22em] text-zinc-400">{l}</div></div>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-3 gap-2">
          {MAPS.map(m => (
            <button key={m.id} onClick={() => setCfg((c: Config) => ({ ...c, mapId: m.id }))}
              className={`cut-sm group relative h-[96px] overflow-hidden border text-right transition ${cfg.mapId === m.id ? 'border-orange-500' : 'border-white/15 hover:border-white/45'}`}>
              <img src={HERO} alt="" className={`absolute inset-0 h-full w-full object-cover transition duration-500 group-hover:scale-110 ${cfg.mapId === m.id ? '' : 'saturate-[.75]'}`}
                style={{ filter: `hue-rotate(${m.hue}deg) brightness(${cfg.mapId === m.id ? 1.02 : .72})` }} />
              <i className="absolute inset-0 bg-gradient-to-t from-black/92 via-black/15 to-transparent" />
              {cfg.mapId === m.id && <span className="absolute left-2 top-2 grid h-5 w-5 place-items-center bg-orange-600"><Check className="h-3.5 w-3.5" strokeWidth={3} /></span>}
              <span className="absolute inset-x-0 bottom-0 p-2.5">
                <span className="num block text-[17px] font-bold leading-4 tracking-wider">{m.name}</span>
                <span className="block truncate text-[10.5px] text-zinc-300">{m.note}</span>
              </span>
            </button>
          ))}
        </div>

        <button onClick={() => go('progress')} className="cut-sm group mt-auto border border-white/12 bg-[#101317]/92 p-3.5 text-right backdrop-blur-md hover:border-orange-500/60">
          <div className="flex flex-wrap items-center gap-x-5 gap-y-2">
            <div className="flex items-baseline gap-2">
              <span className="num text-[38px] font-bold leading-none text-orange-400">{PROGRESS.overall}%</span>
              <span className="text-[12px] leading-4 text-zinc-300">از کل پروژه<br />ساخته شده</span>
            </div>
            <div className="min-w-[180px] flex-1">
              <Bar pct={PROGRESS.overall} h="h-2.5" />
              <div className="mt-1.5 flex flex-wrap gap-x-4 gap-y-1 text-[11px] text-zinc-400">
                {PROGRESS.phases.map(p => (
                  <span key={p.n}>{p.n} <b className={`num ${p.pct > 80 ? 'text-emerald-400' : p.pct > 30 ? 'text-amber-300' : 'text-red-400'}`}>{p.pct}%</b></span>
                ))}
              </div>
            </div>
            <span className="flex items-center gap-1 text-[12px] font-black text-orange-300">تایم‌لاین کامل <ChevronLeft className="h-4 w-4 transition group-hover:-translate-x-1" /></span>
          </div>
        </button>
      </section>
    </div>
  );
}

/* ================================ ARMORY ================================ */

function Armory({ cfg, setCfg, play }: any) {
  const [cat, setCat] = useState('all');
  const cats = [['all', 'همه'], ['rifle', 'تفنگ تهاجمی'], ['sniper', 'اسنایپر'], ['smg', 'مسلسل'], ['shotgun', 'شاتگان'], ['pistol', 'تپانچه']];
  const equipSkin = (weapon: string, skin: string | null) => setCfg((c: Config) => {
    const skins = { ...c.skins };
    if (skin) skins[weapon] = skin; else delete skins[weapon];
    return { ...c, skins, weapon };
  });
  return (
    <div className="thin-scroll h-full overflow-y-auto p-5">
      <div className="flex flex-wrap items-end gap-4">
        <div>
          <div className="num text-[11px] font-bold tracking-[.35em] text-orange-400">ARMORY</div>
          <h1 className="text-3xl font-black">اسلحه‌ها و اسکین‌ها</h1>
          <p className="mt-1 text-[12.5px] text-zinc-400">اسکین واقعاً روی مدل سه‌بعدی تو دستت می‌شینه. طرح‌ها الهام‌گرفته از نمونه‌های معروفن و از نو کشیده شدن، نه فایل اصلی بازی.</p>
        </div>
        <button onClick={play} className="cut-sm mr-auto flex items-center gap-2 bg-orange-600 px-6 py-3 font-black hover:bg-orange-500">
          <Play className="h-5 w-5 fill-white" /> با همین اسلحه بازی کن
        </button>
      </div>

      <div className="mt-5 grid grid-cols-2 gap-3 xl:grid-cols-4">
        {SKINS.map(sk => {
          const w = weaponById(sk.weapon), on = cfg.skins[sk.weapon] === sk.id;
          return (
            <div key={sk.id} className={`cut overflow-hidden border bg-[#14171b] transition ${on ? 'border-amber-400/80' : 'border-white/10 hover:border-white/30'}`}>
              <div className="relative h-[132px] overflow-hidden" style={{ background: `radial-gradient(120% 140% at 70% 10%, ${sk.color}33, #14171b 62%)` }}>
                <img src={skinDataUrl(sk.id)} alt="" className="absolute inset-x-0 bottom-0 h-9 w-full object-cover opacity-70" />
                <GunArt w={w} skin={sk.id} className="absolute inset-0 h-full w-full p-2 drop-shadow-[0_14px_18px_rgba(0,0,0,.65)]" />
                <span className="num absolute left-2.5 top-2.5 px-1.5 py-px text-[9px] font-bold tracking-[.18em] text-black" style={{ background: sk.color }}>{sk.rarity.toUpperCase()}</span>
                {on && <span className="absolute right-2.5 top-2.5 flex items-center gap-1 bg-amber-400 px-1.5 py-px text-[10px] font-black text-black"><Check className="h-3 w-3" strokeWidth={3.5} /> روی اسلحه‌ست</span>}
              </div>
              <div className="p-3">
                <div className="num text-[16px] font-bold leading-5">{sk.name}</div>
                <div className="text-[11.5px] text-zinc-400">{sk.fa}</div>
                <button onClick={() => equipSkin(sk.weapon, on ? null : sk.id)}
                  className={`cut-sm mt-2.5 w-full py-2 text-[12.5px] font-black transition ${on ? 'bg-white/10 text-zinc-200 hover:bg-white/16' : 'bg-orange-600 hover:bg-orange-500'}`}>
                  {on ? 'برداشتن اسکین' : 'نصب روی اسلحه'}
                </button>
              </div>
            </div>
          );
        })}
      </div>

      <div className="mt-7 flex flex-wrap items-center gap-2">
        <h2 className="text-xl font-black">همه‌ی اسلحه‌ها</h2>
        <span className="text-[11.5px] text-zinc-500">برای انتخاب اسلحه‌ی شروع روش بزن · تو فروشگاهِ داخل بازی هم همه‌شون هستن</span>
        <div className="mr-auto flex gap-1">
          {cats.map(([id, fa]) => (
            <button key={id} onClick={() => setCat(id)}
              className={`cut-sm px-3 py-1.5 text-[12px] font-bold transition ${cat === id ? 'bg-orange-600' : 'bg-white/7 text-zinc-300 hover:bg-white/14'}`}>{fa}</button>
          ))}
        </div>
      </div>
      <div className="mt-3 grid grid-cols-2 gap-2.5 pb-4 lg:grid-cols-3 2xl:grid-cols-4">
        {WEAPONS.filter(w => cat === 'all' || w.type === cat).map(w => {
          const on = cfg.weapon === w.id;
          const stats: [string, number][] = [
            ['آسیب', Math.min(100, w.damage * (w.pellets > 1 ? 2.4 : 1) / 1.15)],
            ['سرعت شلیک', w.rpm / 9], ['کنترل لگد', Math.max(8, 100 - w.recoil * 1250)], ['دقت', Math.max(10, 100 - w.spread * 1500)],
          ];
          return (
            <button key={w.id} onClick={() => setCfg((c: Config) => ({ ...c, weapon: w.id }))}
              className={`cut border bg-[#14171b] p-3.5 text-right transition ${on ? 'border-orange-500 bg-orange-600/10' : 'border-white/10 hover:border-white/32'}`}>
              <div className="flex items-start justify-between gap-2">
                <div>
                  <div className="num text-[19px] font-bold leading-5">{w.name}</div>
                  <div className="text-[11px] text-zinc-500">{w.fa}{cfg.skins[w.id] ? ` · ${cfg.skins[w.id]}` : ''}</div>
                </div>
                <span className="num text-[15px] font-bold text-emerald-400">${w.price}</span>
              </div>
              <GunArt w={w} skin={cfg.skins[w.id]} className="my-1.5 h-[86px] w-full" />
              <p className="min-h-[34px] text-[11.5px] leading-[17px] text-zinc-400">{w.desc}</p>
              <div className="mt-1 space-y-1">
                {stats.map(([l, v]) => (
                  <div key={l} className="flex items-center gap-2 text-[10px] text-zinc-500">
                    <span className="w-16 shrink-0">{l}</span><Bar pct={v} h="h-1.5" className={on ? 'bg-orange-500' : 'bg-zinc-400'} />
                  </div>
                ))}
              </div>
              <div className="num mt-2.5 flex gap-3 border-t border-white/8 pt-2 text-[11px] text-zinc-500" dir="ltr">
                <span>MAG <b className="text-zinc-100">{w.mag}</b></span>
                <span>RPM <b className="text-zinc-100">{w.rpm}</b></span>
                <span>{w.auto ? 'AUTO' : 'SEMI'}</span>
                {on && <span className="ml-auto font-bold text-orange-400">STARTING GUN</span>}
              </div>
            </button>
          );
        })}
      </div>
    </div>
  );
}

/* ================================ TIMELINE ================================ */

function Progress({ play }: any) {
  const circ = 2 * Math.PI * 54;
  return (
    <div className="thin-scroll h-full overflow-y-auto p-5">
      <div className="flex flex-wrap items-center gap-6">
        <div className="relative h-[132px] w-[132px] shrink-0">
          <svg viewBox="0 0 132 132" className="h-full w-full -rotate-90">
            <circle cx="66" cy="66" r="54" fill="none" stroke="rgba(255,255,255,.09)" strokeWidth="11" />
            <circle cx="66" cy="66" r="54" fill="none" stroke="#f0680a" strokeWidth="11" strokeLinecap="butt"
              strokeDasharray={`${circ * PROGRESS.overall / 100} ${circ}`} />
            <circle cx="66" cy="66" r="40" fill="none" stroke="rgba(255,255,255,.07)" strokeWidth="5" />
            <circle cx="66" cy="66" r="40" fill="none" stroke="#34d399" strokeWidth="5"
              strokeDasharray={`${2 * Math.PI * 40 * PROGRESS.stage1 / 100} ${2 * Math.PI * 40}`} />
          </svg>
          <div className="absolute inset-0 grid place-items-center text-center">
            <div><div className="num text-[34px] font-bold leading-none">{PROGRESS.overall}%</div>
              <div className="text-[10px] text-zinc-500">کل پروژه</div></div>
          </div>
        </div>
        <div className="min-w-[280px] flex-1">
          <div className="num text-[11px] font-bold tracking-[.35em] text-orange-400">DEVELOPMENT TIMELINE</div>
          <h1 className="text-3xl font-black leading-tight">چقدرش ساخته شده؟ {faNum(PROGRESS.overall)} درصدِ کلِ فهرستی که دادی</h1>
          <p className="mt-1.5 max-w-[760px] text-[13px] leading-6 text-zinc-400">
            مرحله‌ی اول — یعنی خودِ بازی قابل بازی — <b className="text-emerald-400">{faNum(PROGRESS.stage1)}٪</b> آماده‌ست و همین الان می‌تونی افقی روی گوشی
            با ربات‌ها بازی کنی. اون چیزی که درصد کل رو پایین نگه داشته، آنلاین واقعیه که به سرور نیاز داره و مدل‌های آماده‌ی باکیفیت.
            عددها رو دست بالا نگرفتم؛ هر موردی که زیر ۱۰۰٪ نوشته، واقعاً ناتمامه.
          </p>
          <div className="mt-3 flex flex-wrap gap-1.5">
            {['دوربین انگشتی', 'حالت افقی', '۱۴ اسلحه', '۴ اسکین', '۶ نقشه', 'ربات ۵ به ۵', 'بمب C4', 'خرید و اقتصاد', 'صدای ساخته‌شده', 'آفلاین']
              .map(t => <span key={t} className="flex items-center gap-1 border border-emerald-500/35 bg-emerald-500/10 px-2 py-1 text-[11px] font-bold text-emerald-300"><Check className="h-3 w-3" strokeWidth={3} />{t}</span>)}
          </div>
        </div>
        <button onClick={play} className="cut-sm flex shrink-0 items-center gap-2 bg-orange-600 px-6 py-3.5 font-black hover:bg-orange-500">
          <Play className="h-5 w-5 fill-white" /> همین الان تستش کن
        </button>
      </div>

      {/* the line itself */}
      <div className="relative mt-8">
        <div className="absolute inset-x-4 top-[13px] h-[3px] bg-white/10" />
        <div className="absolute right-4 top-[13px] h-[3px] bg-gradient-to-l from-emerald-400 via-orange-500 to-orange-500/20"
          style={{ width: `calc(${PROGRESS.overall}% - 16px)` }} />
        <div className="relative grid grid-cols-2 gap-3 xl:grid-cols-4">
          {PROGRESS.phases.map((p, i) => (
            <div key={p.n} className="rise" style={{ animationDelay: `${i * 90}ms` }}>
              <div className={`mx-auto grid h-7 w-7 place-items-center rounded-full border-[3px] bg-[#0c0e10] ${p.pct > 80 ? 'border-emerald-400 text-emerald-400' : p.pct > 30 ? 'border-orange-500 text-orange-400' : 'border-zinc-600 text-zinc-500'}`}>
                {p.pct > 80 ? <Check className="h-4 w-4" strokeWidth={3.5} /> : <span className="num text-[12px] font-bold">{i + 1}</span>}
              </div>
              <div className={`cut mt-3 border bg-[#14171b] p-4 ${p.pct > 80 ? 'border-emerald-500/35' : 'border-white/10'}`}>
                <div className="flex items-baseline justify-between gap-2">
                  <span className="text-[11px] font-black text-zinc-500">{p.n}</span>
                  <span className={`num text-[30px] font-bold leading-none ${p.pct > 80 ? 'text-emerald-400' : p.pct > 30 ? 'text-orange-400' : 'text-zinc-500'}`}>{p.pct}%</span>
                </div>
                <div className="mt-1 text-[16px] font-black leading-6">{p.title}</div>
                <div className="num text-[9px] font-bold tracking-[.22em] text-zinc-600">{p.en}</div>
                <div className="my-2.5"><Bar pct={p.pct} className={p.pct > 80 ? 'bg-emerald-400' : p.pct > 30 ? 'bg-orange-500' : 'bg-zinc-600'} /></div>
                <span className={`inline-block px-2 py-0.5 text-[10.5px] font-black ${p.pct > 80 ? 'bg-emerald-500/18 text-emerald-300' : p.pct > 30 ? 'bg-orange-500/18 text-orange-300' : 'bg-red-500/15 text-red-300'}`}>{p.status}</span>
                <ul className="mt-3 space-y-2">
                  {p.items.map(([label, pct]) => (
                    <li key={label}>
                      <div className="flex items-baseline justify-between gap-2 text-[11.5px] leading-4">
                        <span className={pct === 100 ? 'text-zinc-200' : pct === 0 ? 'text-zinc-600' : 'text-zinc-400'}>{label}</span>
                        <b className={`num shrink-0 text-[11px] ${pct === 100 ? 'text-emerald-400' : pct === 0 ? 'text-red-400' : 'text-zinc-400'}`}>{pct}%</b>
                      </div>
                      <div className="mt-1"><Bar pct={pct} h="h-1" className={pct === 100 ? 'bg-emerald-400' : pct === 0 ? 'bg-transparent' : 'bg-orange-500/80'} /></div>
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          ))}
        </div>
      </div>

      <div className="mt-5 grid gap-3 pb-4 lg:grid-cols-3">
        {[
          { Icon: Server, title: 'آنلاین به سرور نیاز داره', col: 'text-red-400', border: 'border-red-500/35',
            body: 'این نسخه یه فایل استاتیکیه، پس آنلاین واقعی توش ممکن نیست و شبیه‌سازی‌ش هم نکردم. برای آنلاین باید سرور Node.js با WebSocket روی یه هاست خارجی اجرا بشه — اون‌وقت اتاق خصوصی، چت و رنک معنا پیدا می‌کنن. این تنها وابستگی بیرونی پروژه‌ست.' },
          { Icon: Database, title: 'مدل‌ها و بافت‌ها الان رویه‌ای‌ان', col: 'text-amber-300', border: 'border-amber-500/30',
            body: 'سرباز، اسلحه، اسکین، درهای مید و حتی صدای شلیک با کد ساخته می‌شن تا بازی سبک و آفلاین بمونه. رسیدن به ظاهر CS2 برای گوشی به مدل و بافت آماده‌ی چندصد مگابایتی نیاز داره؛ برای همین بخش گرافیک رو ۲۰٪ حساب کردم، نه بیشتر.' },
          { Icon: Smartphone, title: 'روی گوشی چطور اجراش کنی', col: 'text-emerald-400', border: 'border-emerald-500/30',
            body: 'بازی رو باز کن و «شروع مسابقه» رو بزن؛ تمام‌صفحه و افقی می‌شه. اگه مرورگر اجازه‌ی قفل جهت نده، کل صفحه خودش ۹۰ درجه می‌چرخه تا باز هم افقی ببینیش. تبدیل به APK مرحله‌ی آخره و هنوز انجام نشده.' },
        ].map(({ Icon, title, body, col, border }) => (
          <div key={title} className={`cut border bg-[#14171b] p-4 ${border}`}>
            <Icon className={`h-6 w-6 ${col}`} />
            <div className="mt-2 text-[15px] font-black">{title}</div>
            <p className="mt-1 text-[12px] leading-6 text-zinc-400">{body}</p>
          </div>
        ))}
      </div>
      <div className="flex items-center gap-2 pb-4 text-[11.5px] text-zinc-500">
        <TriangleAlert className="h-4 w-4 shrink-0 text-amber-400" />
        فایل ZIP و خروجی APK رو نمی‌تونم از همین محیط تحویل بدم؛ چیزی که این‌جاست خودِ بازیِ اجراشدنی تو مرورگر موبایله و عددهای بالا وضعیت همون نسخه‌ست.
      </div>
    </div>
  );
}

/* ================================ SETTINGS ================================ */

function Settings({ cfg, setCfg, goLandscape }: any) {
  const set = (p: Partial<Config['settings']>) => setCfg((c: Config) => ({ ...c, settings: { ...c.settings, ...p } }));
  const slider = (label: string, v: number, min: number, max: number, fn: (n: number) => void, show: string, hint?: string) => (
    <label className="mb-4 block">
      <span className="mb-1.5 flex justify-between text-[13px]"><span className="font-bold">{label}</span><b className="num text-orange-400">{show}</b></span>
      <input type="range" className="w-full" min={min} max={max} step={(max - min) / 120} value={v} onChange={e => fn(+e.target.value)} />
      {hint && <span className="mt-1 block text-[10.5px] text-zinc-500">{hint}</span>}
    </label>
  );
  const toggle = (label: string, on: boolean, fn: () => void) => (
    <button onClick={fn} className="flex w-full items-center justify-between border border-white/10 bg-white/5 px-3 py-2.5 text-[13px] font-bold hover:bg-white/10">
      {label}
      <span className={`relative h-5 w-10 shrink-0 transition ${on ? 'bg-orange-600' : 'bg-zinc-700'}`}>
        <i className={`absolute top-0.5 h-4 w-4 bg-white transition-all ${on ? 'right-[22px]' : 'right-0.5'}`} />
      </span>
    </button>
  );
  const quality = [
    ['low', 'LOW', 'بدون سایه، رزولوشن کمتر', 'گوشی‌های ضعیف'], ['medium', 'MEDIUM', 'سایه سبک ۱۰۲۴', 'میان‌رده'],
    ['high', 'HIGH', 'سایه نرم ۱۵۳۶ و غبار هوا', 'پیشنهادی'], ['ultra', 'ULTRA', 'سایه ۲۰۴۸، رزولوشن کامل', 'پرچم‌دار'],
  ] as const;

  return (
    <div className="thin-scroll h-full overflow-y-auto p-5">
      <div className="num text-[11px] font-bold tracking-[.35em] text-orange-400">SETTINGS</div>
      <h1 className="text-3xl font-black">تنظیمات</h1>
      <div className="mt-5 grid gap-4 pb-4 lg:grid-cols-3">
        <section className="cut border border-white/10 bg-[#14171b] p-4">
          <Label en="TOUCH">کنترل لمسی و دوربین</Label>
          {/* diagram: where the thumbs go */}
          <div dir="ltr" className="relative mb-4 aspect-[16/8] overflow-hidden rounded-xl border-2 border-zinc-700 bg-gradient-to-br from-[#3a3428] via-[#1c1a16] to-black">
            <div className="absolute bottom-[12%] left-[6%] grid h-16 w-16 place-items-center rounded-full border-2 border-white/45 bg-black/35">
              <div className="h-7 w-7 rounded-full bg-white/40" />
            </div>
            <span className="absolute bottom-[3%] left-[7%] text-[9px] font-bold text-zinc-300">حرکت</span>
            <div className="absolute inset-y-[14%] left-[30%] right-[24%] grid place-items-center rounded-lg border border-dashed border-amber-400/70 bg-amber-400/10">
              <div className="text-center">
                <Hand className="drag-hint mx-auto h-6 w-6 text-amber-300" />
                <div className="mt-1 px-2 text-[10px] font-black leading-3 text-amber-200">انگشت رو بکش<br />دوربین می‌چرخه</div>
              </div>
            </div>
            <div className="absolute bottom-[16%] right-[5%] grid h-14 w-14 place-items-center rounded-full border-2 border-red-400/80 bg-red-600/35">
              <Crosshair className="h-6 w-6" />
            </div>
            <span className="absolute bottom-[3%] right-[7%] text-[9px] font-bold text-zinc-300">شلیک</span>
            <div className="absolute right-[8%] top-[10%] flex gap-1.5">
              {[0, 1, 2].map(i => <i key={i} className="h-7 w-7 rounded-full border border-white/35 bg-black/35" />)}
            </div>
          </div>
          {slider('حساسیت چرخش دوربین', cfg.settings.sensitivity, .3, 2.4, v => set({ sensitivity: v }), cfg.settings.sensitivity.toFixed(2),
            'موقع نگه‌داشتن دکمه‌ی شلیک هم می‌تونی همون انگشت رو بکشی و هدف رو دنبال کنی.')}
          {slider('حساسیت اسکوپ', cfg.settings.scopeSens, .1, 1.2, v => set({ scopeSens: v }), cfg.settings.scopeSens.toFixed(2))}
          {slider('اندازه‌ی دکمه‌ها', cfg.settings.btnScale, .75, 1.3, v => set({ btnScale: v }), cfg.settings.btnScale.toFixed(2))}
          {toggle('معکوس کردن محور عمودی', cfg.settings.invertY, () => set({ invertY: !cfg.settings.invertY }))}
        </section>

        <section className="cut border border-white/10 bg-[#14171b] p-4">
          <Label en="GRAPHICS">گرافیک</Label>
          <div className="grid grid-cols-2 gap-1.5">
            {quality.map(([id, en, d, who]) => (
              <button key={id} onClick={() => set({ quality: id })}
                className={`cut-sm border p-3 text-right transition ${cfg.settings.quality === id ? 'border-orange-500 bg-orange-600/15' : 'border-white/10 bg-white/5 hover:bg-white/10'}`}>
                <div className="num text-[16px] font-bold tracking-widest">{en}</div>
                <div className="text-[11px] leading-4 text-zinc-400">{d}</div>
                <div className="mt-1 text-[10px] font-bold text-zinc-500">{who}</div>
              </button>
            ))}
          </div>
          <p className="mb-4 mt-2 text-[11px] text-zinc-500">کیفیت از مسابقه‌ی بعدی اعمال می‌شه. اگه گوشی داغ کرد یا فریم افت کرد، یک پله بیارش پایین.</p>
          {slider('میدان دید (FOV)', cfg.settings.fov, 65, 100, v => set({ fov: v }), String(Math.round(cfg.settings.fov)))}
          {toggle('نمایش FPS', cfg.settings.showFps, () => set({ showFps: !cfg.settings.showFps }))}
          <button onClick={goLandscape} className="cut-sm mt-3 flex w-full items-center justify-center gap-2 bg-white/10 py-3 text-[13px] font-black hover:bg-white/16">
            <RotateCw className="h-4.5 w-4.5" /> تمام‌صفحه و قفل حالت افقی
          </button>
        </section>

        <section className="cut border border-white/10 bg-[#14171b] p-4">
          <Label en="PROFILE & AUDIO">بازیکن و صدا</Label>
          <label className="mb-4 block">
            <span className="mb-1.5 block text-[13px] font-bold">اسم تو تو جدول کشتار</span>
            <input value={cfg.playerName} maxLength={14}
              onChange={e => setCfg((c: Config) => ({ ...c, playerName: e.target.value }))}
              className="w-full select-text border border-white/14 bg-black/50 px-3 py-2.5 text-[14px] font-bold outline-none focus:border-orange-500" />
          </label>
          {slider('صدای بازی', cfg.settings.volume, 0, 1, v => set({ volume: v }), `%${Math.round(cfg.settings.volume * 100)}`,
            'صداها با کد ساخته می‌شن؛ شلیک دشمن از سمت خودش شنیده می‌شه و با فاصله خفه‌تر.')}
          <div className="mb-2 text-[13px] font-bold">شخصیت</div>
          <div className="space-y-1.5">
            {OPERATORS.map(o => (
              <button key={o.id} onClick={() => setCfg((c: Config) => ({ ...c, operator: o.id }))}
                className={`cut-sm flex w-full items-center gap-3 border p-2.5 text-right transition ${cfg.operator === o.id ? 'border-orange-500 bg-white/10' : 'border-white/10 bg-white/5 hover:bg-white/10'}`}>
                <span className="h-9 w-9 shrink-0 [clip-path:polygon(25%_0,100%_0,100%_75%,75%_100%,0_100%,0_25%)]" style={{ background: `linear-gradient(140deg, ${o.color}, #1a1d21 78%)` }} />
                <span><span className="block text-[13px] font-black leading-4">{o.fa}</span>
                  <span className="block text-[11px] text-zinc-500">{o.desc}</span></span>
              </button>
            ))}
          </div>
          <button onClick={() => setCfg(DEFAULTS)}
            className="mt-4 flex w-full items-center justify-center gap-2 border border-red-500/35 py-2.5 text-[12.5px] font-bold text-red-300 hover:bg-red-500/12">
            <Shield className="h-4 w-4" /> پاک کردن ذخیره و برگشت به پیش‌فرض
          </button>
        </section>
      </div>
    </div>
  );
}
