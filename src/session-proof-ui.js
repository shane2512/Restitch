import { address, base, connect, createRoom, er, lobbyAction, program, readRoom, startRoom, wallet } from './chain.js';
import { assertAvailable, authorize, move, PROOF_PROGRAM } from './session-proof-chain.js';
import './design.css';
import './landing.css';
import '@fontsource/coiny/latin-400.css';
import '@fontsource-variable/geist/index.css';
import { logo, studio } from './desk.js';

localStorage.setItem('restitch-wallet', 'solflare');
const page = document.querySelector('#proof');
document.body.classList.add('studio');
page.insertAdjacentHTML('beforebegin', `${studio}<header><a class="wordmark" aria-label="Restitch home" href="/">${logo}</a><a href="/practice">Practice</a></header>`);
page.innerHTML = `<h1>Restitch devnet session proof</h1><section>
<p>Solflare only. This uses a separate test program and room. Authorizing a session funds a temporary signer with 0.005 devnet SOL, plus devnet transaction fees and account rent. Session access expires after 15 minutes. The temporary signer exists only while this page remains open.</p>
<p>Stop if Solflare reports a network warning. Both players must authorize while the room is in the lobby, before either starts it.</p>
<p>Proof program: ${PROOF_PROGRAM.toBase58()}</p><label>Room address <input id="room" autocomplete="off"></label>
<div><button id="connect">Connect Solflare</button> <button id="create">Create proof room</button> <button id="join">Join</button> <button id="ready">Ready</button></div>
<div><button id="authorize">Authorize session</button> <button id="start">Start room</button> <button id="check">Check ER session</button></div>
<label>Seat 1 X <input id="x" type="number" value="5" min="-24" max="24"></label>
<label>Seat 1 Y <input id="y" type="number" value="-4" min="-24" max="24"></label>
<label>Seat 2 angle <input id="angle" type="number" value="315" min="0" max="359"></label>
<button id="move">Send session move</button><p id="status" role="status"></p><pre id="state"></pre><p><a id="share"></a></p></section>`;
const el = id => page.querySelector('#' + id);
let session;
const param = new URLSearchParams(location.search).get('room');
if (param && address(param)) el('room').value = param;
function roomId() { const id = address(el('room').value.trim()); if (!id) throw new Error('Enter a valid room address.'); return id; }
function provider() { const p = window.solflare; if (!p?.isSolflare) throw new Error('Open this page in Solflare’s browser.'); return p; }
async function display() {
  if (!address(el('room').value.trim())) return;
  const id = roomId();
  const [l1, rollup] = await Promise.all([readRoom(id, base), readRoom(id, er)]);
  el('state').textContent = JSON.stringify({ connectedWallet: wallet() || null, base: l1, er: rollup, sessionInMemory: !!session }, null, 2);
  const url = new URL(location.href); url.searchParams.set('room', id);
  el('share').href = url.href; el('share').textContent = 'Share proof-room link';
}
async function action(fn) {
  try { if (!program?.equals(PROOF_PROGRAM)) throw new Error('Proof program is not configured.'); el('status').textContent = 'Working…'; await fn(); await display(); }
  catch (error) { el('status').textContent = error?.message || String(error); }
}
el('connect').onclick = () => action(async () => { provider(); await connect(); el('status').textContent = 'Solflare connected.'; });
el('create').onclick = () => action(async () => { provider(); el('room').value = await createRoom(); el('status').textContent = 'Proof room created.'; });
el('join').onclick = () => action(async () => { provider(); await lobbyAction('join', roomId()); el('status').textContent = 'Joined.'; });
el('ready').onclick = () => action(async () => { provider(); await lobbyAction('ready', roomId()); el('status').textContent = 'Ready.'; });
el('authorize').onclick = () => action(async () => { session = await authorize(roomId(), provider()); el('status').textContent = `Session authorized on devnet: ${session.signature}. Check ER availability before moving.`; });
el('start').onclick = () => action(async () => { provider(); const room = await readRoom(roomId()); await startRoom(room); el('status').textContent = 'Delegation submitted.'; });
el('check').onclick = () => action(async () => { if (!session || session.room.toBase58() !== roomId()) throw new Error('Authorize this room in the current page first.'); await assertAvailable(session); el('status').textContent = 'Authorization accounts match on base and the US ER.'; });
el('move').onclick = () => action(async () => { if (!session || session.room.toBase58() !== roomId()) throw new Error('Authorize this room in the current page first.'); const pose = { x: Number(el('x').value), y: Number(el('y').value), angle: Number(el('angle').value) }; if (!Number.isInteger(pose.x) || !Number.isInteger(pose.y) || !Number.isInteger(pose.angle)) throw new Error('Use whole numbers.'); const signature = await move(session, pose); el('status').textContent = `ER move confirmed: ${signature}`; });
setInterval(() => { void display().catch(() => {}); }, 3000);
void display().catch(() => {});
