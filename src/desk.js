// One handwritten mark for the intro, header and sign-off.
const ink = 'M12 110 Q35 103 44 64 Q45 57 44 78 L41 116 Q46 53 81 66 Q94 69 92 82 M83 110 C114 109 153 63 130 59 C100 54 86 135 137 114 Q165 105 191 59 C176 78 216 100 194 115 Q178 124 163 113 Q199 125 229 95 C249 75 264 13 249 14 C231 14 215 136 254 115 Q271 107 285 72 C275 102 277 140 312 101 C342 70 356 13 339 15 C319 17 302 143 349 111 Q360 104 367 91 M413 74 C405 39 356 77 369 108 C380 134 426 102 442 62 C475 -12 432 1 425 115 C435 71 476 38 471 88 C465 139 493 106 527 83 M213 53 Q267 47 274 49 M289 40 L291 37 M308 54 L363 48';
export const logo = `<svg class="signature" viewBox="0 0 540 140" fill="none" aria-hidden="true">
  <g stroke="currentColor" stroke-width="18" stroke-linecap="round" stroke-linejoin="round">
    ${ink.split(/(?=M)/).map(d=>`<path d="${d}" pathLength="1"/>`).join('')}
  </g>
</svg>`;
export const symbol = `<svg viewBox="0 0 28 28" fill="none" stroke="currentColor" stroke-width="4" stroke-linecap="round" aria-hidden="true">
  <path d="M3 13C5 4 14 18 20 7C23 0 13 2 11 6 M25 15C23 24 14 10 8 21C5 28 15 26 17 22 M3 19L25 9"/>
</svg>`;

export const intro = `<div class="ink-intro" aria-hidden="true">
  <svg width="0" height="0"><filter id="emboss" x="-15%" y="-30%" width="130%" height="175%">
    <feGaussianBlur in="SourceAlpha" stdDeviation="2.3" result="soft"/>
    <feSpecularLighting in="soft" surfaceScale="5" specularConstant=".62" specularExponent="20" lighting-color="#fffef6" result="shine">
      <feDistantLight azimuth="225" elevation="56"/>
    </feSpecularLighting>
    <feComposite in="shine" in2="SourceAlpha" operator="in" result="top"/>
    <feComposite in="SourceGraphic" in2="top" operator="arithmetic" k2="1" k3="1"/>
  </filter></svg>${logo}
</div>`;

const colors = ['#847e75','#7d9772','#5352aa','#4772ad','#9c354a','#dab038','#388b69','#947343','#885975','#7958b0'];
const labels = ['Start a room','Invite a friend','Move','Rotate','Align','Hold','Settle','Claim','Practice','Wallet help'];
const links = ['#play','#invite','#step-3','#step-4','#step-5','#step-5','#step-6','#step-6','/practice','#help'];

export function clothesline() {
  const folders = colors.map((c,i)=>{
    const x=22+i*8;
    const y=33.76-.00274*(x-51)**2;
    return `<a href="${links[i]}" aria-label="${labels[i]}" style="--x:${x}%;--y:${y}vw;--color:${c};--sway:${(i%4-1)*2}deg">
      <span class="peg"></span><span class="pocket"><i></i><i></i><i></i></span><span class="tip">${labels[i]}</span>
    </a>`;
  }).join('');
  return `<div class="clothesline">
    <svg viewBox="0 0 1000 380" aria-hidden="true">
      <path d="M-10 263 Q510 413 1010 269" stroke="#986d44" stroke-width="2.3" fill="none"/>
      <path d="M-10 263 Q510 413 1010 269" stroke="#ebcc9b" stroke-dasharray="2 1.5" stroke-width="1.6" fill="none"/>
    </svg>${folders}
  </div>`;
}

// Each bend carries the eye from one demo to the opposite side of the desk.
const cord = 'M-8 48 C109 52 120 78 54 96 S-5 124 53 143 S98 165 50 185 S-7 209 51 230 S103 256 51 277 S-5 301 49 321 S102 347 54 370 S4 403 56 434';
export const studio = `<div class="props studio-desk" aria-hidden="true">
  <i class="object plant"></i><i class="object keyboard"></i>
  <i class="object coffee"></i><i class="object journal"></i>
</div>`;
export const desk = `<div class="props" aria-hidden="true">
  <i class="object plant"></i><i class="object keyboard"></i>
  <i class="paper note-left">Move<br>the piece.<svg viewBox="0 0 52 36"><path d="M10 1 Q10 24 41 30 M36 23 L43 30 35 34"/></svg></i>
  <i class="paper note-right">Turn<br>it gently.<svg viewBox="0 0 52 36"><path d="M40 2 Q42 21 13 29 M20 22 L12 29 22 33"/></svg></i>
  <i class="object journal"></i><i class="hand">☑ &nbsp; Invite a friend.<br>☑ &nbsp; Match the seam.<br>☑ &nbsp; Hold for two.</i>
  <i class="object plant near"></i><i class="object coffee"></i><i class="pen"></i>
  <i class="paper scrap"></i><i class="object tray"></i><i class="object books"></i>
  <i class="pen spare"></i><i class="laptop"></i><i class="paper memo"></i>
  <i class="clip"></i><i class="paper blue"></i><i class="paper yellow"></i>
  <i class="object books bottom"></i><i class="clip second"></i><i class="object journal right"></i>
  <i class="object tray lower"></i><i class="pen black"></i><i class="object keyboard lower"></i><i class="object coffee lower"></i>
</div>
<svg class="cord" viewBox="0 0 100 435" fill="none" aria-hidden="true">
  <defs><path id="thread" d="${cord}"/></defs>
  <use href="#thread" stroke="#967e60" stroke-opacity=".55" stroke-width="1.94"/>
  <use href="#thread" stroke="#eee3d0" stroke-width="1.74"/>
  <use href="#thread" stroke="#b6a58b" stroke-width="1.42"/>
  <use href="#thread" stroke="#d2c3ae" stroke-width="1.14"/>
  <use href="#thread" stroke="#fffaf0" stroke-width=".24" transform="translate(0 -.42)"/>
</svg>
<div class="pins" aria-hidden="true"><i><img src="/tideline.jpg" alt=""></i><i>${symbol}</i></div>`;
