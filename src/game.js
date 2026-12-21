import { board, paint, step, previewPose, bindKeys, moveButtons, rotateButtons } from './puzzle.js';
import { connect, er, observeRoom, walletProvider, playAction, readErTime, readRoom, wallet } from './chain.js';

export function game(id, { page, perform, report, status, navigate }) {
  page.innerHTML = `<h1>Restore the seam</h1><div class="workbench">${board}<section>
    <h2 id="role">Waiting for shared state</h2>
    <p id="partner"></p><p data-pose></p><p id="hold" role="status"></p>
    <progress id="hold-progress" aria-label="Alignment hold" max="3" value="0"></progress>
    <p id="draft"></p><div id="game-controls" class="controls"></div>
    <p>Use the arrow keys or the buttons, then sign the move in your wallet.</p>
    <div class="actions"><button id="connect">Connect wallet</button><button id="send" class="primary" hidden>Send move</button>
    <button id="finish" class="primary" hidden>Confirm restoration</button></div>
    ${status}<a href="/room/${id}">Back to lobby</a></section></div>`;
  let room, draft, time, previousSeat;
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
    if (!room) return;
    if (room.stage === 2) return navigate('/room/' + id + '/result');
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
    element('draft').textContent = changed ? (seat === 0 ? `Preview position ${draft.x}, ${draft.y}. Press Send move and approve in your wallet.` : `Preview angle ${draft.angle}°. Press Send move and approve in your wallet.`) : '';
    element('send').hidden = !changed || !connected;
    element('finish').hidden = seat < 0 || !connected || room.hold === null || ticks < 3;
  }

  bindKeys(action => edit(seatOf() === 1 ? ({ left: 'ccw', right: 'cw' }[action] || action) : action),
    ['left', 'right', 'up', 'down']);
  element('connect').onclick = event => perform(event.currentTarget, 'Connecting…', async () => {
    await connect();
    render();
    report('Wallet connected.');
  });
  element('send').onclick = event => perform(event.currentTarget, 'Approve your move in your wallet…', async () => {
    await playAction(seatOf() === 0 ? 'translate' : 'rotate', room, draft);
    draft = null;
    render();
    report('Move confirmed.');
  });
  element('finish').onclick = event => perform(event.currentTarget, 'Confirming the hold…', async () => {
    await playAction('finalize', room);
    navigate('/room/' + id + '/result');
  });
  walletProvider()?.connect({ onlyIfTrusted: true }).then(render).catch(() => {});
  walletProvider()?.on('accountChanged', render);
  const stop = observeRoom(id, er, next => {
    if (!next || next.stage === 0) {
      report('Waiting for the delegated room. Check the lobby if this persists.');
      void readRoom(id).then(baseRoom => {
        if (baseRoom?.stage === 2) navigate('/room/' + id + '/result');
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
    connected = false;
    render();
    report('Shared state unavailable. Reconnecting… ' + error.message);
  });
  const timer = setInterval(() => {
    if (room?.hold != null) void readErTime().then(now => { time = now; render(); }).catch(() => {});
  }, 1100);
  window.addEventListener('pagehide', () => { stop(); clearInterval(timer); }, { once: true });
}
