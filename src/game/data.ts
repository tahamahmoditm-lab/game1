export type WeaponType = 'rifle' | 'sniper' | 'pistol' | 'smg' | 'shotgun';
export type Team = 'T' | 'CT';
export type ModeId = 'competitive' | 'deathmatch' | 'arms' | 'practice';

export interface Weapon {
  id: string;
  name: string;
  fa: string;
  type: WeaponType;
  price: number;
  damage: number;
  rpm: number;
  mag: number;
  reserve: number;
  reload: number; // seconds
  recoil: number; // radians-ish kick
  spread: number; // radians
  auto: boolean;
  pellets: number;
  zoom: number; // fov multiplier when aiming
  moveSpeed: number;
  caliber: number; // 0..1 for sound / tracer weight
  barrel: number; // view-model length factor
  body: number; // hex base colour for vanilla build
  wood?: boolean;
  scope?: boolean;
  suppressor?: boolean;
  desc: string;
}

export const WEAPONS: Weapon[] = [
  { id:'ak47', name:'AK-47', fa:'تفنگ تهاجمی', type:'rifle', price:2700, damage:36, rpm:600, mag:30, reserve:90, reload:2.4, recoil:.021, spread:.010, auto:true, pellets:1, zoom:.82, moveSpeed:5.2, caliber:.9, barrel:1, body:0x2b2622, wood:true, desc:'آسیب بالا، لگد سنگین. هدشات با یک گلوله.' },
  { id:'m4a4', name:'M4A4', fa:'تفنگ تهاجمی', type:'rifle', price:2900, damage:30, rpm:666, mag:30, reserve:90, reload:2.2, recoil:.015, spread:.007, auto:true, pellets:1, zoom:.82, moveSpeed:5.3, caliber:.7, barrel:1, body:0x22262a, desc:'کنترل لگد راحت‌تر و دقت بیشتر از AK.' },
  { id:'m4a1', name:'M4A1-S', fa:'صداخفه‌کن‌دار', type:'rifle', price:2900, damage:31, rpm:600, mag:25, reserve:75, reload:2.1, recoil:.013, spread:.006, auto:true, pellets:1, zoom:.82, moveSpeed:5.3, caliber:.45, barrel:1.12, body:0x262a2c, suppressor:true, desc:'بی‌صدا، بدون ردیاب گلوله، بسیار دقیق.' },
  { id:'awp', name:'AWP', fa:'اسنایپر', type:'sniper', price:4750, damage:115, rpm:41, mag:5, reserve:30, reload:3.4, recoil:.07, spread:.0006, auto:false, pellets:1, zoom:.28, moveSpeed:4.4, caliber:1, barrel:1.45, body:0x2c3033, scope:true, desc:'یک شلیک، یک کشته. اسکوپ کامل با زوم زیاد.' },
  { id:'ssg08', name:'SSG 08', fa:'اسکات', type:'sniper', price:1700, damage:78, rpm:48, mag:10, reserve:90, reload:2.8, recoil:.045, spread:.0009, auto:false, pellets:1, zoom:.34, moveSpeed:5.6, caliber:.8, barrel:1.3, body:0x33383b, scope:true, desc:'سبک و سریع؛ برای هدشات و حرکت ساخته شده.' },
  { id:'deagle', name:'Desert Eagle', fa:'تپانچه سنگین', type:'pistol', price:700, damage:53, rpm:267, mag:7, reserve:35, reload:2.0, recoil:.038, spread:.004, auto:false, pellets:1, zoom:.88, moveSpeed:5.7, caliber:.95, barrel:.62, body:0x8a8f94, desc:'هفت گلوله‌ی مرگبار. هدشات در هر فاصله.' },
  { id:'glock', name:'Glock-18', fa:'تپانچه آغازین T', type:'pistol', price:200, damage:19, rpm:400, mag:20, reserve:120, reload:1.6, recoil:.011, spread:.008, auto:false, pellets:1, zoom:.9, moveSpeed:5.9, caliber:.35, barrel:.55, body:0x1e2124, desc:'خشاب بزرگ و حرکت سریع در راند تپانچه.' },
  { id:'usp', name:'USP-S', fa:'تپانچه آغازین CT', type:'pistol', price:200, damage:29, rpm:352, mag:12, reserve:24, reload:1.7, recoil:.012, spread:.0045, auto:false, pellets:1, zoom:.88, moveSpeed:5.9, caliber:.3, barrel:.72, body:0x23272a, suppressor:true, desc:'بی‌صدا و دقیق؛ هدشات تمیز در فاصله‌ی نزدیک.' },
  { id:'mp9', name:'MP9', fa:'مسلسل', type:'smg', price:1250, damage:22, rpm:857, mag:30, reserve:120, reload:1.9, recoil:.010, spread:.014, auto:true, pellets:1, zoom:.86, moveSpeed:5.8, caliber:.4, barrel:.74, body:0x252a2e, desc:'نرخ شلیک دیوانه‌وار برای درگیری نزدیک.' },
  { id:'mac10', name:'MAC-10', fa:'مسلسل', type:'smg', price:1050, damage:25, rpm:800, mag:30, reserve:100, reload:2.0, recoil:.013, spread:.017, auto:true, pellets:1, zoom:.86, moveSpeed:5.8, caliber:.45, barrel:.68, body:0x2a2c2c, desc:'پاداش کشتن بالا، پخش گلوله‌ی زیاد.' },
  { id:'p90', name:'P90', fa:'مسلسل', type:'smg', price:2350, damage:24, rpm:750, mag:50, reserve:100, reload:2.6, recoil:.009, spread:.013, auto:true, pellets:1, zoom:.86, moveSpeed:5.5, caliber:.4, barrel:.78, body:0x303438, desc:'پنجاه گلوله در خشاب؛ عملاً تمام نمی‌شود.' },
  { id:'nova', name:'Nova', fa:'شاتگان', type:'shotgun', price:1050, damage:13, rpm:68, mag:8, reserve:32, reload:2.6, recoil:.05, spread:.045, auto:false, pellets:8, zoom:.9, moveSpeed:5.4, caliber:1, barrel:1.05, body:0x3a3129, wood:true, desc:'هشت ساچمه در هر شلیک. در نزدیک بی‌رحم است.' },
  { id:'galil', name:'Galil AR', fa:'تفنگ تهاجمی', type:'rifle', price:1800, damage:29, rpm:666, mag:35, reserve:90, reload:2.3, recoil:.017, spread:.010, auto:true, pellets:1, zoom:.82, moveSpeed:5.2, caliber:.75, barrel:1.02, body:0x3b352a, wood:true, desc:'گزینه‌ی اقتصادی تیم T با خشاب ۳۵تایی.' },
  { id:'tec9', name:'Tec-9', fa:'تپانچه', type:'pistol', price:500, damage:27, rpm:500, mag:18, reserve:90, reload:1.8, recoil:.014, spread:.010, auto:false, pellets:1, zoom:.9, moveSpeed:5.9, caliber:.42, barrel:.66, body:0x222528, desc:'برای راش‌های اقتصادی و شلیک در حال حرکت.' },
];
export const weaponById = (id: string) => WEAPONS.find(w => w.id === id) || WEAPONS[0];

export interface Skin { id:string; weapon:string; name:string; fa:string; rarity:string; color:string; }
export const SKINS: Skin[] = [
  { id:'redline', weapon:'ak47', name:'AK-47 | Redline', fa:'فیبر کربن مشکی با خط قرمز', rarity:'Classified', color:'#d92b2b' },
  { id:'howl', weapon:'m4a4', name:'M4A4 | Howl', fa:'گرگ شعله‌ور روی بدنه‌ی تیره', rarity:'Contraband', color:'#ff6a1a' },
  { id:'dragon', weapon:'awp', name:'AWP | Dragon Lore', fa:'اژدهای نارنجی روی زمینه‌ی سلتیک', rarity:'Covert', color:'#e8a33d' },
  { id:'asiimov', weapon:'awp', name:'AWP | Asiimov', fa:'پنل‌های سفید، نارنجی و مشکی', rarity:'Covert', color:'#f2f2f2' },
];

export interface MapDef {
  id:string; name:string; fa:string; note:string;
  sky:number; horizon:number; fog:number; sun:number; sunI:number;
  ground:string; ground2:string; wall:string; wall2:string; trim:string; crate:string; accent:string;
  hue:number; // css filter for thumbnail
  variant:number;
}
export const MAPS: MapDef[] = [
  { id:'dust2', name:'DUST II', fa:'داست ۲', note:'مید، درهای مید، سایت A و B', sky:0x7fb2d9, horizon:0xe8d3a8, fog:0xdfc79b, sun:0xffe3b3, sunI:2.6, ground:'#b99a6b', ground2:'#9a7c52', wall:'#c8a877', wall2:'#a8895c', trim:'#7d6440', crate:'#8a6b42', accent:'#c25e2e', hue:0, variant:0 },
  { id:'mirage', name:'MIRAGE', fa:'میراژ', note:'مید باز و کوچه‌های شنی روشن', sky:0x8fc3dd, horizon:0xf0dcb6, fog:0xe6d2ac, sun:0xffe9c4, sunI:2.7, ground:'#c2a678', ground2:'#a3855c', wall:'#d3b98c', wall2:'#b1946a', trim:'#4d7a78', crate:'#96754c', accent:'#2f7a76', hue:12, variant:1 },
  { id:'inferno', name:'INFERNO', fa:'اینفرنو', note:'کوچه‌های تنگ ایتالیایی و سفال', sky:0x93b7d6, horizon:0xf2cf9f, fog:0xe3c09a, sun:0xffd9a0, sunI:2.4, ground:'#a98a6d', ground2:'#8a6e55', wall:'#c99a72', wall2:'#a97a55', trim:'#8a4a30', crate:'#7d5c3a', accent:'#a34a28', hue:-14, variant:2 },
  { id:'nuke', name:'NUKE', fa:'نیوک', note:'محوطه‌ی صنعتی، بتن و فلز', sky:0x8aa5b8, horizon:0xc8d3d8, fog:0xb4c0c6, sun:0xfff1d8, sunI:2.2, ground:'#8d9296', ground2:'#6e7377', wall:'#a9b0b4', wall2:'#828b90', trim:'#d8a419', crate:'#6b7075', accent:'#d8a419', hue:150, variant:3 },
  { id:'cache', name:'CACHE', fa:'کش', note:'انبارهای سبز و محوطه‌ی صنعتی', sky:0x87aeb9, horizon:0xd6dcc4, fog:0xbcc4ac, sun:0xffe8bd, sunI:2.3, ground:'#969a86', ground2:'#767c68', wall:'#a9b09a', wall2:'#7f8c74', trim:'#4d6148', crate:'#77684a', accent:'#5a7a4a', hue:65, variant:4 },
  { id:'ancient', name:'ANCIENT', fa:'انشینت', note:'معابد سنگی میان جنگل', sky:0x7fa8b4, horizon:0xcfe0c0, fog:0xa9bf9e, sun:0xffedb8, sunI:2.3, ground:'#8a9070', ground2:'#69714f', wall:'#a9a58c', wall2:'#85816e', trim:'#4a5d3a', crate:'#6d5c3e', accent:'#3f6b46', hue:95, variant:5 },
];

export const MODES: {id:ModeId; name:string; fa:string; desc:string}[] = [
  { id:'competitive', name:'COMPETITIVE', fa:'رقابتی ۵ به ۵', desc:'راند، اقتصاد، خرید و بمب C4' },
  { id:'deathmatch', name:'DEATHMATCH', fa:'دث‌مچ تیمی', desc:'ری‌اسپاون فوری و پول نامحدود' },
  { id:'arms', name:'ARMS RACE', fa:'مسابقه‌ی تسلیحات', desc:'هر کشتن، یک اسلحه‌ی جدید' },
  { id:'practice', name:'PRACTICE', fa:'تمرین', desc:'ربات‌ها شلیک نمی‌کنند' },
];

export const DIFFICULTY = [
  { id:0, fa:'آسان', name:'EASY' },
  { id:1, fa:'معمولی', name:'NORMAL' },
  { id:2, fa:'سخت', name:'HARD' },
  { id:3, fa:'حرفه‌ای', name:'EXPERT' },
];

export interface Settings {
  sensitivity:number; scopeSens:number; fov:number; volume:number;
  quality:'low'|'medium'|'high'|'ultra'; btnScale:number; invertY:boolean; showFps:boolean;
}
export const DEFAULT_SETTINGS: Settings = { sensitivity:1, scopeSens:.55, fov:78, volume:.85, quality:'high', btnScale:1, invertY:false, showFps:true };

export const PROGRESS = {
  overall: 52,
  stage1: 92,
  phases: [
    { n:'مرحله ۱', title:'نسخه‌ی اولیه‌ی قابل بازی', en:'PLAYABLE CORE', pct:92, status:'در همین نسخه', items:[
      ['موتور سه‌بعدی Three.js / WebGL', 100], ['حالت افقی اجباری + چرخش دوربین با انگشت', 100],
      ['جوی‌استیک، شلیک، پرش، نشستن و چندلمسی', 95], ['۱۴ اسلحه‌ی قابل استفاده و ۴ اسکین', 90],
      ['ربات‌های ۵ به ۵ و نقشه‌ی داست', 85], ['منو، فروشگاه و HUD فارسی', 90]] },
    { n:'مرحله ۲', title:'تکمیل محتوا', en:'CONTENT', pct:46, status:'در حال انجام', items:[
      ['۶ نقشه با پالت و چیدمان متفاوت', 45], ['بمب C4، نارنجک و اقتصاد راندها', 70],
      ['مدل شخصیت و انیمیشن‌ها', 35], ['باقی اسلحه‌ها تا فهرست کامل کانتر', 40],
      ['صدای سه‌بعدی و موسیقی', 50], ['مدل‌های با جزئیات بالا به‌جای مدل رویه‌ای', 20]] },
    { n:'مرحله ۳', title:'آنلاین واقعی', en:'MULTIPLAYER', pct:8, status:'نیازمند سرور', items:[
      ['طراحی پروتکل WebSocket', 25], ['سرور Node.js و هاستینگ', 0],
      ['اتاق خصوصی و چت', 0], ['حساب کاربری، رنک و جدول رتبه‌بندی', 0]] },
    { n:'مرحله ۴', title:'بهینه‌سازی و انتشار', en:'POLISH & RELEASE', pct:35, status:'پس از محتوا', items:[
      ['تنظیمات گرافیک Low تا Ultra', 80], ['تست روی گوشی‌های میان‌رده', 30],
      ['خروجی APK اندروید', 0], ['رفع باگ و بالانس', 35]] },
  ] as {n:string;title:string;en:string;pct:number;status:string;items:[string,number][]}[],
};

export const faNum = (n:number|string) => String(n).replace(/[0-9]/g, d => '۰۱۲۳۴۵۶۷۸۹'[+d]);

export interface Operator { id:string; name:string; fa:string; desc:string; glove:number; sleeve:number; color:string; }
export const OPERATORS: Operator[] = [
  { id:'sara', name:'SARA', fa:'سارا — تک‌تیرانداز', desc:'آستین سرمه‌ای و دستکش مشکی', glove:0x22262e, sleeve:0x35465c, color:'#5b9bd5' },
  { id:'arash', name:'ARASH', fa:'آرش — هجومی', desc:'لباس شنی و دستکش قهوه‌ای', glove:0x3a2d20, sleeve:0x7a6a4c, color:'#e0a53a' },
  { id:'niloofar', name:'NILOOFAR', fa:'نیلوفر — پشتیبانی', desc:'سبز زیتونی با تجهیزات تیره', glove:0x252a22, sleeve:0x4d5a42, color:'#7fae6b' },
  { id:'mehrad', name:'MEHRAD', fa:'مهراد — فرمانده', desc:'مشکی عملیاتی', glove:0x17191c, sleeve:0x26292e, color:'#c8ccd2' },
];

export interface Config {
  team: Team; mode: ModeId; mapId: string; difficulty: number;
  weapon: string; skins: Record<string,string>; settings: Settings;
  operator: string; playerName: string;
}
