import './design.css';
import { game } from './game.js';
import { results } from './results.js';
import { board, paint, initialPose, step, bindKeys, moveButtons, rotateButtons } from './puzzle.js';
import { address, inviteRoom, createRoom, lobbyAction, readRoom, wallet, connect, program, walletProvider, mobileLink, solflareLink, startRoom } from './chain.js';

const root = document.querySelector('#app');
root.innerHTML = `<header><a class="wordmark" href="/">Restitch</a><label>Wallet <select id="wallet-choice"><option value="phantom">Phantom</option><option value="solflare">Solflare</option></select></label><a href="/practice">Practice</a></header>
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
const preview = '<figure><img src="/tideline.jpg" width="1000" height="800" alt=""><figcaption>Tideline</figcaption></figure>';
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
const navigate = path => location.assign(path);

function landing() {
  page.innerHTML = `<section class="hero"><div><h1>Restore one artwork together</h1>
    <p>One person moves the fragment. The other turns it. Bring the seam together and hold it for two seconds.</p>
    <div class="actions"><button id="create" class="primary">Create a room</button><a class="button" href="/practice">Try controls</a></div>
    <p>Live play uses Phantom or Solflare on Solana devnet. Each player needs a separate wallet and test SOL for fees.
    On mobile, open the invite in your wallet’s built-in browser. <a href="#help">Wallet and funding help</a></p>
    <form><label for="invite">Join by invite</label><div class="actions"><input id="invite" name="invite" placeholder="Room link or room address" required><button>Open lobby</button></div></form>
    ${status}</div>${preview}</section>
    <section class="guide"><h2>How it works</h2><ol><li>Create a room and send its invite to a friend.</li>
    <li>Each player readies up and uses one control.</li><li>After settlement, each wallet can claim its own devnet edition.</li></ol>
    <ul class="roles"><li><strong>Move</strong><br>Slide the fragment into place.</li><li><strong>Rotate</strong><br>Turn the fragment to match the seam.</li></ul></section>`;
  on('#create', event => perform(event.currentTarget, 'Waiting for room creation…', async () => {
    navigate('/room/' + await createRoom());
  }));
  page.querySelector('form').addEventListener('submit', event => {
    event.preventDefault();
    const id = inviteRoom(new FormData(event.currentTarget).get('invite'));
    if (id) navigate('/room/' + id);
    else report('Enter a complete Restitch invite or Solana room address.');
  });
}

function practice() {
  page.innerHTML = `<h1>Practice</h1><p>Practice only. Both controls work here without a wallet. Editions are available in live rooms.</p>
    <div class="workbench">${board}<section><h2>Match the seam</h2><p>Use the arrow keys to move and [ or ] to rotate, or tap the controls.</p>
    <p data-pose role="status"></p><div class="controls">${moveButtons}</div><div class="controls">${rotateButtons}</div>
    <div class="actions"><button id="reset">Reset</button><a href="/">Back to live play</a></div></section></div>`;
  let pose = initialPose;
  const update = action => { pose = step(pose, action); paint(pose); };
  page.querySelectorAll('[data-step]').forEach(button => button.onclick = () => update(button.dataset.step));
  on('#reset', () => { pose = initialPose; paint(pose); });
  bindKeys(update, ['left', 'right', 'up', 'down']);
  paint(pose);
}

async function lobby(id) {
  page.innerHTML = `<h1>Room lobby</h1><p>Invite a friend, connect two different devnet wallets and ready up.</p>
    <p>Room <code>${id}</code></p><button id="copy">Copy invite</button>${status}<div id="room"></div>`;
  on('#copy', event => perform(event.currentTarget, 'Copying…', async () => {
    await navigator.clipboard.writeText(location.href);
    report('Invite copied.');
  }));
  let rendered = '', reconnecting = false;
  async function refresh() {
    try {
      const room = await readRoom(id);
      if (reconnecting && !busy) report('Connection restored.');
      reconnecting = false;
      const currentWallet = wallet();
      const fingerprint = JSON.stringify([room, currentWallet]);
      if (fingerprint === rendered) return;
      rendered = fingerprint;
      const seat = room?.players.indexOf(currentWallet);
      const panel = page.querySelector('#room');
      if (!room) {
        panel.innerHTML = '<p>Room not found. Check the invite or <a href="/">create a room</a>.</p>';
        return;
      }
      if (room.stage === 2) return navigate('/room/' + id + '/result');
      if (room.stage === 1 && seat >= 0) return navigate('/room/' + id + '/play');
      panel.innerHTML = `<p>Wallet: ${currentWallet || 'Disconnected'} · Devnet</p><ul class="roles">
        ${room.players.map((player, i) => `<li><strong>${i ? 'Rotate' : 'Move'}</strong><br>${player || 'Open seat'}<br>${room.ready[i] ? 'Ready' : 'Waiting'}</li>`).join('')}
        </ul>${!currentWallet ? '<button id="connect" class="primary">Connect wallet</button>' :
        seat < 0 ? (room.players[1] ? '<p>This room is full. <a href="/">Create another room</a>.</p>' : '<button id="join" class="primary">Join as Rotate</button>') :
        room.ready.every(Boolean) ? '<button id="start" class="primary">Start restoration</button>' :
        room.ready[seat] ? '<p>Ready. Waiting for both seats to start.</p>' : '<button id="ready" class="primary">Ready</button>'}`;
      on('#connect', event => perform(event.currentTarget, 'Connecting…', async () => { await connect(); report('Wallet connected.'); await refresh(); }));
      on('#start', event => perform(event.currentTarget, 'Delegating the room…', async () => {
        await startRoom(room);
        await refresh();
      }));
      for (const action of ['join', 'ready']) on('#' + action, event => perform(event.currentTarget, 'Waiting for confirmation…', async () => {
        await lobbyAction(action, id);
        report('Confirmed.');
        await refresh();
      }));
    } catch (error) {
      reconnecting = true;
      if (!busy) report(error.message);
    }
  }
  walletProvider()?.connect({ onlyIfTrusted: true }).then(refresh).catch(() => {});
  walletProvider()?.on('accountChanged', refresh);
  await refresh();
  setInterval(() => { if (!busy && program) void refresh(); }, 1800);
}

const route = location.pathname.match(/^\/room\/([^/]+)(?:\/(play|result))?\/?$/);
if (location.pathname === '/') landing();
else if (location.pathname === '/practice') practice();
else if (route && address(route[1]) && !route[2]) void lobby(route[1]);
else if (route && address(route[1]) && route[2] === 'play') game(route[1], { page, perform, report, status, navigate });
else if (route && address(route[1]) && route[2] === 'result') results(route[1], { page, perform, report, status, preview, navigate });
else page.innerHTML = '<h1>Page unavailable</h1><p><a href="/">Back to Restitch</a></p>';
