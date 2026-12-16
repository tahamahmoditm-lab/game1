import { useId } from 'react';
import type { Weapon } from '../game/data';
import { skinDataUrl } from '../game/textures';

/** Side profile of the gun with the real skin texture clipped into it, so what
 *  you see in the shop is the same paint that lands on the 3D model. */
export default function GunArt({ w, skin, className = '' }: { w: Weapon; skin?: string | null; className?: string }) {
  const raw = useId().replace(/[^a-zA-Z0-9]/g, '');
  const clip = `g${raw}`;
  const img = skinDataUrl(skin || 'vanilla');

  const shapes = () => {
    if (w.type === 'pistol') return (<>
      <rect x="118" y="34" width={150 * w.barrel + 40} height="17" rx="3" />
      <rect x="126" y="51" width="130" height="11" />
      <polygon points="132,62 168,62 178,112 142,116" />
      <rect x="140" y="112" width="42" height="8" />
      <polygon points="182,62 216,62 210,82 188,82" />
      <rect x="252" y="26" width="6" height="10" />
      <rect x="120" y="26" width="14" height="9" />
      {w.suppressor && <rect x={118 + 150 * w.barrel + 38} y="38" width="52" height="13" rx="6" />}
    </>);
    if (w.type === 'sniper') return (<>
      <polygon points="14,50 78,44 96,52 92,70 60,78 62,96 30,96 22,76 12,72" />
      <rect x="92" y="46" width="150" height="24" rx="3" />
      <polygon points="242,48 300,52 300,64 242,68" />
      <rect x="298" y="54" width="86" height="5" />
      <rect x="376" y="50" width="18" height="13" rx="2" />
      <polygon points="158,70 188,70 184,98 162,98" />
      <polygon points="112,70 132,70 138,102 120,104" />
      <polygon points="258,68 246,112 254,112 268,70" />
      <polygon points="282,68 296,112 304,110 290,68" />
      <rect x="140" y="20" width="92" height="13" rx="6" />
      <circle cx="236" cy="26" r="12" /><circle cx="138" cy="26" r="9" />
      <rect x="178" y="8" width="16" height="14" rx="2" />
      <rect x="154" y="32" width="7" height="16" /><rect x="212" y="32" width="7" height="16" />
    </>);
    const smg = w.type === 'smg', shot = w.type === 'shotgun';
    return (<>
      <polygon points="16,48 84,44 98,52 94,68 46,80 20,82 12,66" />
      <rect x="94" y="42" width="122" height="27" rx="3" />
      <rect x="214" y="46" width={smg ? 66 : 88} height="19" rx="3" />
      <rect x={smg ? 278 : 300} y="52" width={shot ? 92 : smg ? 44 : 72} height="5" />
      {shot && <rect x="214" y="70" width="150" height="6" />}
      {w.suppressor
        ? <rect x="352" y="46" width="48" height="16" rx="7" />
        : <rect x={shot ? 386 : smg ? 318 : 368} y="48" width="20" height="13" rx="2" />}
      <rect x="100" y="34" width="120" height="7" />
      {(smg || w.id.startsWith('m4')) && (<>
        <rect x="150" y="12" width="34" height="24" rx="3" />
        <rect x="162" y="34" width="10" height="8" />
      </>)}
      {!smg && !w.id.startsWith('m4') && <polygon points="312,52 322,52 320,26 314,26" />}
      {w.id === 'ak47' || w.id === 'galil'
        ? <polygon points="168,69 198,69 210,116 188,120 168,92" />
        : <polygon points="172,69 200,69 204,114 180,116" />}
      <polygon points="116,69 138,69 146,106 126,108" />
      <polygon points="146,69 170,69 166,86 150,86" />
      {smg && <rect x="252" y="65" width="13" height="34" rx="3" />}
    </>);
  };

  return (
    <svg viewBox="0 0 410 128" className={className} role="img" aria-label={w.name}>
      <defs><clipPath id={clip}>{shapes()}</clipPath></defs>
      <g fill="#14161a" opacity=".65" transform="translate(0 5)">{shapes()}</g>
      <image href={img} x="0" y="0" width="410" height="128" preserveAspectRatio="none" clipPath={`url(#${clip})`} />
      {!skin && w.wood && (
        <g clipPath={`url(#${clip})`}>
          <rect x="0" y="38" width="100" height="52" fill="#7a4e28" opacity=".92" />
          <rect x="212" y="42" width="92" height="30" fill="#7a4e28" opacity=".92" />
          {Array.from({ length: 9 }).map((_, i) => (
            <path key={i} d={`M0 ${42 + i * 6} q 60 ${i % 2 ? 7 : -7} 110 0 M210 ${44 + i * 4} q 50 5 96 0`}
              stroke="#4d2f14" strokeWidth="1.6" fill="none" opacity=".6" />
          ))}
        </g>
      )}
      <g clipPath={`url(#${clip})`}>
        <rect x="0" y="0" width="410" height="34" fill="white" opacity=".16" />
        <rect x="0" y="86" width="410" height="42" fill="black" opacity=".42" />
        {Array.from({ length: 12 }).map((_, i) => <rect key={i} x={104 + i * 10} y="34" width="4" height="8" fill="#0c0e10" opacity=".8" />)}
        <rect x="196" y="48" width="26" height="10" fill="#0c0e10" opacity=".75" />
      </g>
      <g fill="none" stroke="rgba(0,0,0,.55)" strokeWidth="1.4">{shapes()}</g>
    </svg>
  );
}
