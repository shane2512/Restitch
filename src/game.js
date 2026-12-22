import { showArt } from './artworks.js';
import { board, paint, step, previewPose, bindKeys, moveButtons, rotateButtons } from './puzzle.js';
import { sessionEnabled, sessionForRoom, authorizeForRoom, move as sessionMove, complete as sessionComplete } from './sessions.js';
import { connect, er, observeRoom, walletProvider, playAction, readErTime, readRoom, wallet } from './chain.js';

export function game(id, { page, perform, report, status, navigate }) {
  page.innerHTML = `<h1>Restore the seam</h1><p>Move together · Hold for two seconds</p><div class="workbench">${board}<section>
    <h2 id="role">Waiting for shared state</h2>
    <p id="partner"></p><p data-pose></p><p id="hold" role="status"></p>
    <progress id="hold-progress" aria-label="Alignment hold" max="3" value="0"></progress>
    <p id="draft"></p><div id="game-controls" class="controls"></div>
    <p class="fine">${sessionEnabled ? "Solflare uses a room-scoped session. If this tab loses it, authorize a new session; this costs 0.005 devnet SOL plus rent and fees." : "Use the arrow keys or the buttons, then sign the move in your wallet. Solflare gameplay signing is currently unsupported."}</p>
    <div class="actions"><button id="connect">Connect wallet</button><button id="recover-session" hidden>Authorize or renew session</button><button id="send" class="primary" hidden>Send move</button>
    <button id="finish" class="primary" hidden>Confirm restoration</button></div>
    ${status}<a href="/room/${id}">Back to lobby</a></section></div>`;
  let room, draft, time, previousSeat, active = true;
  let connected = false;
  const element = name => page.querySelector('#' + name);
  const seatOf = () => room?.players.indexOf(wallet()) ?? -1;
  function edit(action) {
    const seat = seatOf();
    if (!connected || !room || element('send').disabled || seat < 0 ||
        (seat === 1) !== ['cw', 'ccw'].includes(action)) return;
    draft = step(draft ?? room, action);
    render();
  }

  function render() {
    if (!active || !room) return;
    if (room.stage === 2) return navigate('/room/' + id + '/result');
    showArt(page, room.artwork);
    const seat = seatOf();
    if (seat !== previousSeat) {
      draft = null;
      previousSeat = seat;
      element('game-controls').innerHTML = seat === 0 ? moveButtons : seat === 1 ? rotateButtons : '';
      page.querySelectorAll('[data-step]').forEach(button => button.onclick = () => edit(button.dataset.step));
    }
    element('role').textContent = seat < 0 ? (wallet() ? 'This wallet has no seat' : 'Connect your room wallet') :
      (seat === 0 ? 'Your role · Move' : 'Your role · Rotate');
    element('partner').textContent = seat < 0 ? '' : room.moved[1 - seat] ? 'Partner move received.' : 'Waiting for your partner to move.';
    element('connect').hidden = !!wallet();
    element('recover-session').hidden = !(sessionEnabled && walletProvider()?.isSolflare && seat >= 0);
    paint(room);
    if (draft) {
      const preview = previewPose(room, draft, seat);
      page.querySelector('.fragment').style.transform =
        `translate(${preview.x * 1.35}%, ${preview.y * 1.35}%) rotate(${preview.angle}deg)`;
    }
    const ticks = room.hold === null || time == null ? 0 : Math.max(0, time - room.hold);
    element('hold-progress').value = Math.min(ticks, 3);
    element('hold').textContent = room.hold === null ? 'Hold inactive. Both players must move and align the seam.' :
      ticks >= 3 ? 'Hold verified. Confirm the restoration.' : 'Alignment accepted. Keep the seam in place.';
    const changed = draft && (seat === 0 ? draft.x !== room.x || draft.y !== room.y : draft.angle !== room.angle);
    const actionText = sessionEnabled && walletProvider()?.isSolflare ? 'Press Send move.' : 'Press Send move and approve in your wallet.';
    element('draft').textContent = changed ? (seat === 0 ? `Preview position ${draft.x}, ${draft.y}. ${actionText}` : `Preview angle ${draft.angle}°. ${actionText}`) : '';
    element('send').hidden = !changed || !connected;
    element('finish').hidden = seat < 0 || !connected || room.hold === null || ticks < 3;
  }

  const unbind = bindKeys(action => edit(seatOf() === 1 ? ({ left: 'ccw', right: 'cw' }[action] || action) : action),
    ['left', 'right', 'up', 'down']);
  element('connect').onclick = event => perform(event.currentTarget, 'Connecting…', async () => {
    await connect();
    render();
    report('Wallet connected.');
  });
  element('recover-session').onclick = event => perform(event.currentTarget, 'Approve a new devnet session in Solflare…', async () => {
    await authorizeForRoom(id, walletProvider());
    render();
    report('Session authorized. Wait for ER availability, then continue.');
  });
  element('send').onclick = event => perform(event.currentTarget, sessionEnabled && walletProvider()?.isSolflare ? 'Sending session move…' : 'Approve your move in your wallet…', async () => {
    if (sessionEnabled && walletProvider()?.isSolflare) {
      const session = sessionForRoom(id);
      if (!session) throw new Error('This tab has no session. Select Authorize or renew session.');
      await sessionMove(session, draft);
    } else await playAction(seatOf() === 0 ? 'translate' : 'rotate', room, draft);
    draft = null;
    render();
    report('Move confirmed.');
  });
  element('finish').onclick = event => perform(event.currentTarget, 'Confirming the hold…', async () => {
    if (sessionEnabled && walletProvider()?.isSolflare) {
      const session = sessionForRoom(id);
      if (!session) throw new Error('This tab has no session. Select Authorize or renew session.');
      await sessionComplete(session, 'finalize');
    } else await playAction('finalize', room);
    navigate('/room/' + id + '/result');
  });
  const provider = walletProvider();
  provider?.connect({ onlyIfTrusted: true }).then(render).catch(() => {});
  provider?.on('accountChanged', render);
  const stop = observeRoom(id, er, next => {
    if (!active) return;
    if (!next || next.stage === 0) {
      report('Waiting for the delegated room. Check the lobby if this persists.');
      void readRoom(id).then(baseRoom => {
        if (active && baseRoom?.stage === 2) navigate('/room/' + id + '/result');
      }).catch(() => {});
      return;
    }
    const recovered = !connected;
    connected = true;
    if (room?.revision[seatOf()] !== next.revision[seatOf()]) draft = null;
    room = next;
    render();
    if (recovered) report('Connected to shared room.');
  }, error => {
    if (!active) return;
    connected = false;
    render();
    report('Shared state unavailable. Reconnecting… ' + error.message);
  });
  const timer = setInterval(() => {
    if (room?.hold != null) void readErTime().then(now => { time = now; render(); }).catch(() => {});
  }, 1100);
  return () => { active = false; unbind(); stop(); clearInterval(timer); provider?.off?.('accountChanged', render); };
}
