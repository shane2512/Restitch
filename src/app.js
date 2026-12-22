import './design.css';
import { logo, studio } from './desk.js';
import { preview, gallery, showArt } from './artworks.js';
import { story } from './landing.js';
import { game } from './game.js';
import { sessionEnabled, sessionForRoom, authorizeForRoom, sessionsReady } from './sessions.js';
import { results } from './results.js';
import { board, paint, initialPose, step, bindKeys, moveButtons, rotateButtons } from './puzzle.js';
import { address, inviteRoom, createRoom, lobbyAction, readRoom, wallet, connect, program, walletProvider, mobileLink, solflareLink, startRoom } from './chain.js';

const root = document.querySelector('#app');
root.innerHTML = `${studio}<header><a class="wordmark" href="/" aria-label="Restitch home">${logo}</a><label>Wallet <select id="wallet-choice"><option value="phantom">Phantom</option><option value="solflare">${sessionEnabled ? "Solflare" : "Solflare (gameplay unsupported)"}</option></select></label><a class="pill cream" href="/practice"><b>♥</b> Practice</a><a class="live-link pill cream" href="/#play">Play together ↗</a></header>
  <main id="page"></main><footer id="help"><span>Solana devnet · test SOL only</span>
  <a href="https://faucet.solana.com/">Get devnet SOL</a><a href="https://phantom.com/download">Get Phantom</a>
  <a href="${mobileLink()}">Open in Phantom</a><a href="${solflareLink()}">Open in Solflare</a></footer>`;
const choice = document.querySelector('#wallet-choice');
const savedWallet = localStorage.getItem('restitch-wallet');
choice.value = savedWallet || (window.solflare?.isSolflare && !window.phantom?.solana ? 'solflare' : 'phantom');
choice.addEventListener('change', () => {
  localStorage.setItem('restitch-wallet', choice.value);
  location.reload();
});
const page = document.querySelector('#page');
const status = '<p id="status" role="status"></p>';
let busy = false;

function report(message) {
  page.querySelector('#status').textContent = message;
}
async function perform(button, text, action) {
  if (busy) return;
  busy = true;
  button.disabled = true;
  report(text);
  try { await action(); }
  catch (error) {
    const message = error.code === 4001 ? 'Signature declined. Try again when ready.' : error.message;
    report(message);
  } finally {
    busy = false;
    if (button.isConnected) button.disabled = false;
  }
}
const on = (selector, handler) => page.querySelector(selector)?.addEventListener('click', handler);
let dispose = () => {};
const navigate = path => {
  if (!sessionEnabled) return location.assign(path);
  history.pushState({}, '', path);
  renderRoute();
};

function landing() {
  const cleanup = story(page, status, sessionEnabled);
  on('#connect-landing', event => perform(event.currentTarget, 'Connecting…', async () => {
    const key = await connect();
    report('Wallet connected. ' + key.toBase58());
  }));
  on('#create', event => perform(event.currentTarget, 'Waiting for room creation…', async () => {
    navigate('/room/' + await createRoom(Number(page.querySelector('[name=artwork]:checked')?.value ?? 0)));
  }));
  page.querySelector('form').addEventListener('submit', event => {
    event.preventDefault();
    const id = inviteRoom(new FormData(event.currentTarget).get('invite'));
    if (id) navigate('/room/' + id);
    else report('Enter a complete Restitch invite or Solana room address.');
  });
  return cleanup;
}

function practice() {
  page.innerHTML = `<h1>Practice</h1><p>Solo play · No wallet or editions</p>
    <div class="workbench"><div class="portfolio">${board}${gallery()}</div><section><h2>Match the seam</h2>
    <p>Slide the right half with the arrow keys. Turn it with [ and ] or tap the controls below.</p>
    <p data-pose role="status"></p><div class="controls">${moveButtons}</div><div class="controls">${rotateButtons}</div>
    <div class="actions"><button id="reset">Reset</button><a class="button primary" href="/#play">Back to live play ↗</a></div></section></div>`;
  let pose = initialPose;
  page.querySelector('.gallery').onchange = e => {
    showArt(page, Number(e.target.value));
    pose = initialPose;
    paint(pose);
  };
  page.querySelector('.gallery').addEventListener('click', e => {
    if (!e.detail || !e.target.matches('input')) return;
    const board = page.querySelector('.board');
    board.focus({preventScroll:true});
    if (board.getBoundingClientRect().top < 0) board.closest('figure').scrollIntoView({block:'start'});
  });
  const update = action => { pose = step(pose, action); paint(pose); };
  page.querySelectorAll('[data-step]').forEach(button => button.onclick = () => update(button.dataset.step));
  on('#reset', () => { pose = initialPose; paint(pose); });
  const unbind = bindKeys(update, ['left', 'right', 'up', 'down']);
  paint(pose);
  return unbind;
}

function lobby(id) {
  page.innerHTML = `<h1>Room lobby</h1><p>Two players · Solana devnet</p>
    <div class="workbench">${preview}<section><h2>Invite a friend</h2>
    <p>Share this link. Connect two different devnet wallets and ready up.</p>
    <div class="invite-strip"><code>${id}</code><button id="copy">Copy invite</button></div>
    ${status}<div id="room"></div></section></div>`;
  on('#copy', event => perform(event.currentTarget, 'Copying…', async () => {
    await navigator.clipboard.writeText(location.href);
    report('Invite copied.');
  }));
  let rendered = '', reconnecting = false, timer, active = true;
  async function refresh() {
    if (!active) return;
    try {
      const room = await readRoom(id);
      if (!active) return;
      if (reconnecting && !busy) report('Connection restored.');
      reconnecting = false;
      const currentWallet = wallet();
      const localSession = sessionForRoom(id);
      const fingerprint = JSON.stringify([room, currentWallet, localSession?.authority.toBase58()]);
      if (fingerprint === rendered) return;
      rendered = fingerprint;
      const seat = room?.players.indexOf(currentWallet);
      const panel = page.querySelector('#room');
      if (!room) {
        panel.innerHTML = '<p>Room not found. Check the invite or <a href="/">create a room</a>.</p>';
        return;
      }
      showArt(page, room.artwork);
      if (room.stage === 2) return navigate('/room/' + id + '/result');
      if (room.stage === 1 && seat >= 0) return navigate('/room/' + id + '/play');
      panel.innerHTML = `<p class="wallet-state">Wallet · ${currentWallet || 'Disconnected'}</p><ul class="roles">
        ${room.players.map((player, i) => `<li><strong>${i ? 'Rotate' : 'Move'}</strong><br>${player || 'Open seat'}<br>${room.ready[i] ? 'Ready' : 'Waiting'}</li>`).join('')}
        </ul>${!currentWallet ? '<button id="connect" class="primary">Connect wallet</button>' :
        seat < 0 ? (room.players[1] ? '<p>This room is full. <a href="/">Create another room</a>.</p>' : '<button id="join" class="primary">Join as Rotate</button>') :
        room.ready.every(Boolean) ? '<button id="start" class="primary">Start restoration</button>' :
        room.ready[seat] ? '<p>Ready. Waiting for both seats to start.</p>' : '<button id="ready" class="primary">Ready</button>'}
        ${sessionEnabled && walletProvider()?.isSolflare && seat >= 0 ? (localSession?.authority.toBase58() === currentWallet ? '<p>Move session authorized. Keep this tab open.</p>' : '<button id="authorize-session">Authorize move session</button><p>Authorize before starting. Sessions expire after 15 minutes. If a tab reloads, authorize a new session. Each authorization funds a temporary signer with 0.005 devnet SOL, plus rent and fees.</p>') : ''}`;
      on('#connect', event => perform(event.currentTarget, 'Connecting…', async () => { await connect(); report('Wallet connected.'); await refresh(); }));
      on('#authorize-session', event => perform(event.currentTarget, 'Approve the devnet session in Solflare…', async () => {
        await authorizeForRoom(id, walletProvider()); rendered = ''; report('Move session authorized. Keep this tab open.'); await refresh();
      }));
      on('#start', event => perform(event.currentTarget, 'Delegating the room…', async () => {
        if (sessionEnabled && walletProvider()?.isSolflare) {
          if (sessionForRoom(id)?.authority.toBase58() !== wallet()) throw new Error('Authorize your move session before starting.');
          if (!await sessionsReady(room)) throw new Error('Both players must authorize unexpired move sessions before starting.');
        }
        await startRoom(room);
        await refresh();
      }));
      for (const action of ['join', 'ready']) on('#' + action, event => perform(event.currentTarget, 'Waiting for confirmation…', async () => {
        await lobbyAction(action, id);
        report('Confirmed.');
        await refresh();
      }));
    } catch (error) {
      if (!active) return;
      reconnecting = true;
      if (!busy) report(error.message);
    }
  }
  const provider = walletProvider();
  provider?.connect({ onlyIfTrusted: true }).then(refresh).catch(() => {});
  provider?.on('accountChanged', refresh);
  void refresh();
  timer = setInterval(() => { if (!busy && program) void refresh(); }, 1800);
  return () => { active = false; clearInterval(timer); provider?.off?.('accountChanged', refresh); };
}

function renderRoute() {
  dispose();
  dispose = () => {};
  document.body.classList.toggle('studio', location.pathname !== '/');
  const route = location.pathname.match(/^\/room\/([^/]+)(?:\/(play|result))?\/?$/);
  if (location.pathname === '/') dispose = landing();
  else if (location.pathname === '/practice') dispose = practice();
  else if (route && address(route[1]) && !route[2]) dispose = lobby(route[1]);
  else if (route && address(route[1]) && route[2] === 'play') dispose = game(route[1], { page, perform, report, status, navigate });
  else if (route && address(route[1]) && route[2] === 'result') dispose = results(route[1], { page, perform, report, status, preview, navigate });
  else page.innerHTML = '<h1>Page unavailable</h1><p><a href="/">Back to Restitch</a></p>';
}
window.addEventListener('popstate', renderRoute);
renderRoute();
