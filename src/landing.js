import '@fontsource/coiny/latin-400.css';
import '@fontsource/caveat/latin-600.css';
import '@fontsource-variable/geist/index.css';
import 'lenis/dist/lenis.css';
import './landing.css';
import { gsap } from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import Lenis from 'lenis';
import { gallery, preview, showArt } from './artworks.js';
import { artworkEnabled } from './chain.js';
import { intro, desk, clothesline, symbol, logo } from './desk.js';

gsap.registerPlugin(ScrollTrigger);

const steps = [
  ['Open a room','Create a room with a Solana devnet wallet. Send the invite link to a friend on another device.','Room invitation','Copy link','Link copied'],
  ['Choose your seats','Join with two different wallets. Check your role, ready up, and authorize your session before starting.','Room lobby','Position','Angle'],
  ['Move the piece','Player one slides the fragment with the arrows. Line up the edges, then send the position to your partner.','Move','←   ↑   ↓   →','Send move'],
  ['Find the angle','Player two turns the fragment in five-degree steps. Follow the contours across the seam, then send the angle.','Rotate','↶   330°   ↷','0°'],
  ['Hold for two','After both players send a move, keep the seam aligned for two seconds. Confirm the restoration before either player moves again.','Aligned','Hold steady','Restored'],
  ['Claim your editions','Settle the finished work on Solana devnet. Each player can claim one different edition with the wallet they played with.','Tideline','Edition 01 / 02','Edition 02 / 02']
];
const questions = [
  ['What is Restitch?', 'A two-player puzzle. One player moves a piece of the artwork and the other rotates it. Both players need to make a move.'],
  ['Can I practice on my own?', 'Yes. <a href="/practice">Try both controls</a> without a wallet. Practice does not award editions.'],
  ['How do I invite a friend?', 'Create a room, copy the link in the lobby and send it to your partner. They can open it on their own device.'],
  ['What do I need to play live?', 'Two separate wallets, one for each player, set to Solana devnet with test SOL. <a href="#help">See wallet and funding help.</a>'],
  ['Can I play on my phone?', 'Open the room link in the Solflare wallet browser on devnet. Stop if the wallet shows a network mismatch.'],
  ['What if I close the game?', 'Reopen your room link and reconnect the original wallet. A lost or expired session needs a new authorization.'],
  ['Why did the timer restart?', 'When a move takes the two halves out of alignment, you need to line them up again for two full seconds.'],
  ['What do we each get?', 'After settlement each wallet can claim its own transferable devnet edition of the restored artwork. Devnet assets have no promised value.']
];

function demo([title,copy,caption,first,last], index) {
  return `<section class="step" id="step-${index+1}">
    <div class="explain"><span aria-hidden="true">${index+1}</span><h2>${title}</h2><p>${copy}</p></div>
    <div class="demo" role="img" aria-label="Illustration of ${caption}">
      <div class="desktop">
        <div class="shelf"><b>${symbol} Restitch</b><span>Tideline</span><span>Solana devnet</span>
          ${index === 0 || index >= 3 ? '<div class="files"><b>Move</b><b>Rotate</b><b>Restore</b></div>' : ''}</div>
        <div class="window">
          <div class="chrome">● ● ●　 ${caption}</div>
          <div class="sample">
            <div class="mini-art"><img src="/tideline.jpg" alt="Tideline, the restored artwork"><i></i></div>
            <div class="tools"><strong>${caption}</strong><span>${first}</span><span>${last}</span></div>
          </div>
        </div>
        <svg class="pointer" viewBox="0 0 20 24" aria-hidden="true"><path d="M2 1L18 15H10L6 22Z" stroke="white" stroke-width="2"/></svg>
      </div>
    </div>
  </section>`;
}

function roomPanel(status,enabled) {
  return `<section class="sheet" id="play">
    <div><h2>Play together</h2>
      <p>Use two wallets on Solana devnet. Each player needs test SOL for fees and rent.</p>
      <p>${enabled?'Each Solflare session funds a temporary signer with 0.005 test SOL.':'Solflare gameplay is currently unavailable.'} On mobile, use your wallet’s browser.</p>
      <a href="#help">Wallet and funding help →</a>
      ${artworkEnabled ? preview : '<p><a href="/practice">Explore all 13 artworks in Practice →</a></p>'}
    </div>
    <div class="room-actions">
      ${artworkEnabled ? gallery() : ''}<div id="picker"></div><button type="button" id="connect-landing">Connect wallet</button><button class="primary" id="create">Create a room <span aria-hidden="true">↗</span></button>
      <form><label for="invite">Join by invite</label><div class="actions"><input id="invite" name="invite" placeholder="Room link or room address" required><button>Open lobby</button></div></form>
      ${status}<a href="/practice">Try controls without a wallet →</a>
    </div>
  </section>`;
}

const start = `<nav class="desk-nav" aria-label="Main">
  <a class="brand" aria-label="Restitch home" href="#top">${logo}${symbol}</a>
  <div class="pages"><a href="#step-1">How to play</a><a href="#invite">Join</a><a href="#faq">FAQ</a><a href="#help">Wallet help ↗</a></div>
  <a class="pill cream" href="/practice"><b>♥</b> Try controls</a>
  <a class="pill dark" href="#play">${symbol} Play together <span>↗</span></a>
</nav>
<section class="desk-hero">
  <h1>Move. Turn. Match.</h1>
  <p>Restore one artwork together. One of you moves the piece, <br>the other turns it. Hold the seam for two seconds.</p>
  <div class="choices"><a href="#play">${symbol} Create a room</a><a href="#invite"><i></i> Join by invite</a></div>
  <a class="network" href="#help">Two players　 ·　 Solana devnet</a>
</section>`;

const end = `<section class="sheet" id="faq">
  <div><h2>Questions,<br>answered</h2><p>Want to try the puzzle first?<br><a href="/practice">Open Practice</a></p></div>
  <div>${questions.map(([q,a])=>`<details><summary>${q}</summary><p>${a}</p></details>`).join('')}</div>
</section>
<div class="signoff">
  <div><a class="end-logo" href="#top" aria-label="Restitch home">${symbol}${logo}</a>
    <p>Restore a print with a friend.<br>Two players, one shared artwork.</p>
    <a class="pill cream" href="#play">Play together <b>→</b></a>
  </div>
  <div class="directory">
    <div><strong>Game</strong><a href="#play">Create a room</a><a href="#invite">Join by invite</a><a href="/practice">Practice</a></div>
    <div><strong>Guide</strong><a href="#step-1">How to play</a><a href="#step-3">Move</a><a href="#step-4">Rotate</a></div>
    <div><strong>Help</strong><a href="#faq">FAQ</a><a href="#step-6">Editions</a><a href="#top">Back to top ↑</a></div>
    <div id="wallet-links"></div>
  </div>
  <a class="end-type" href="#top" aria-label="Back to Restitch">${logo}</a>
</div>`;

export function story(page, status, enabled) {
  const header = document.querySelector('#app > header');
  const picker = header.querySelector('label');
  const help = document.querySelector('#help');
  const find = selector => page.querySelector(selector);
  document.body.classList.add('story');
  page.innerHTML = `${intro}<div id="top">${desk}${start}${clothesline()}
    <div class="walkthrough">${steps.map(demo).join('')}</div>
    ${roomPanel(status,enabled)}${end}</div>`;
  find('#picker').append(picker);
  if (artworkEnabled) find('.gallery').onchange = e => showArt(find('#play'), Number(e.target.value));
  find('#wallet-links').append(help);

  if (location.hash === '#play') find('#play').scrollIntoView();
  const nav = find('.desk-nav');
  const splash = find('.ink-intro');
  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const lenis = reduced ? null : new Lenis({ lerp:.085, wheelMultiplier:.95 });
  const tick = t => lenis.raf(t*1000);
  const listeners = new AbortController();
  const {signal} = listeners;
  let entrance;
  const skip = () => {
    if (!splash.isConnected) return;
    entrance?.progress(1);
    splash.remove();
  };
  for (const type of ['keydown','wheel','touchstart','pointerdown']) {
    window.addEventListener(type,skip,{once:true,passive:true,signal});
  }
  page.addEventListener('click',e=>{
    const link=e.target.closest('a[href^="#"]');
    if (!link || e.ctrlKey || e.metaKey || e.shiftKey || e.altKey) return;
    const dest=document.querySelector(link.hash);
    if (!dest) return;
    e.preventDefault();
    const target = link.hash==='#invite' ? find('#play') : dest;
    if (lenis) lenis.scrollTo(target,{offset:-nav.offsetHeight-24,duration:1.15});
    else target.scrollIntoView();
    if (!dest.matches('input')) dest.tabIndex=-1;
    dest.focus({preventScroll:true});
  },{signal});

  const ctx=gsap.context(()=>{
    ScrollTrigger.create({start:()=>innerWidth*.074,end:'max',onEnter:()=>nav.classList.add('compact'),onLeaveBack:()=>nav.classList.remove('compact')});
    if (reduced) { skip(); return; }
    lenis.on('scroll',ScrollTrigger.update);
    gsap.ticker.add(tick);
    if (scrollY || location.hash) skip();
    else {
      const [r,esti,ch,crossT,dot,crossLast]=splash.querySelectorAll('.signature path');
      entrance=gsap.timeline({onComplete:()=>splash.remove(),
        defaults:{visibility:'visible',strokeDashoffset:0,ease:'none'}})
        .to(r,{duration:.55},.15)
        .to(esti,{duration:1.94})
        .to(crossT,{duration:.15},1.95)
        .to(dot,{duration:.07},2.18)
        .to(crossLast,{duration:.15},2.51)
        .to(ch,{duration:1.06})
        .fromTo(splash,{backdropFilter:'blur(8px)'},{opacity:0,backdropFilter:'blur(0px)',duration:.73,ease:'power2.inOut',immediateRender:false},4);
    }
    for (const [i,step] of [...page.querySelectorAll('.step')].entries()) {
      const q=gsap.utils.selector(step);
      const tl=gsap.timeline({paused:true,repeat:-1,repeatDelay:.75,defaults:{ease:'power3.inOut'}});
      if(i===0) tl.from(q('.desktop'),{scale:.8,duration:1.15},.6);
      tl.fromTo(q('.pointer'),{xPercent:0,yPercent:0},{xPercent:-540,yPercent:-1180,duration:1});
      if(i!==1) tl.from(q('.shelf'),{yPercent:-110,duration:.56},'-=.28');
      if(i!==1 && i!==2) tl.from(q('.window'),{scale:.84,opacity:0,y:15,duration:.55},'-=.1');
      tl.to(q('.pointer'),{xPercent:i===0?-50:100,yPercent:i===0?-470:110,duration:.85});
      if(i===0 || i===1) tl.from(q('.tools span:last-child'),{opacity:0,y:5,duration:.4});
      if(i===2) tl.from(q('.mini-art i'),{xPercent:18,yPercent:-13,duration:1.45,ease:'steps(6)'});
      if(i===3) tl.from(q('.mini-art i'),{rotation:-30,duration:1.45,ease:'steps(6)'})
        .from(q('.tools span:last-child'),{opacity:0,duration:.25},'-=.2');
      if(i===4) tl.from(q('.tools span:last-child'),{scaleX:0,transformOrigin:'left',ease:'none',duration:2});
      if(i===5) tl.from(q('.tools span'),{y:8,opacity:0,duration:.5,stagger:.3});
      tl.to(q('.pointer'),{xPercent:-190,yPercent:250,duration:.62},'+=1.4');
      if(i!==1 && i!==2) tl.to(q('.window'),{scale:.95,opacity:0,duration:.38},'<');
      if(i!==1 && i!==3) tl.to(q('.shelf'),{yPercent:-110,duration:.44});
      if(i===0) tl.to(q('.desktop'),{scale:.8,duration:.7});
      ScrollTrigger.create({trigger:step,start:'top bottom',end:'bottom top',
        onToggle:self=>self.isActive?tl.play():tl.pause()});
    }
    gsap.to('.pins i',{yPercent:-18,stagger:.09,ease:'none',scrollTrigger:{trigger:'.pins',scrub:.85}});
    gsap.from('.end-type',{yPercent:18,ease:'none',scrollTrigger:{trigger:'.signoff',start:'top bottom',end:'bottom bottom',scrub:.65}});
    document.fonts.ready.then(()=>{if(nav.isConnected) ScrollTrigger.refresh();});
  },page);

  return ()=>{
    listeners.abort();
    gsap.ticker.remove(tick);
    ctx.revert();
    lenis?.destroy();
    header.insertBefore(picker,header.lastElementChild);
    page.after(help);
    document.body.classList.remove('story');
    window.scrollTo(0,0);
  };
}
