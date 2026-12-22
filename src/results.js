import { showArt } from './artworks.js';
import { sessionEnabled, sessionForRoom, authorizeForRoom, complete as sessionComplete } from './sessions.js';
import {
  artworkEnabled, base, claimEdition, connect, createRoom, edition, er, ownerBalance, walletProvider, readRoom, settleRoom, wallet,
} from './chain.js';

const explorer = (kind, value) => `https://explorer.solana.com/${kind}/${value}?cluster=devnet`;

export function results(id, { page, perform, report, status, preview, navigate }) {
  page.innerHTML = `<h1>Restoration results</h1><p>Two editions · Solana devnet</p><div class="workbench">${preview}<section>
    <h2 id="stage">Checking Solana</h2><p>Restored → Settling → Ready</p>
    <p><a href="${explorer('address', id)}">Room on Solana Explorer</a></p>
    <div id="results"></div>${status}<div class="actions"><a href="/room/${id}/play">Back to game</a>
    <button id="again">Play again</button></div></section></div>`;
  let artwork = 0;
  page.querySelector('#again').onclick = event =>
    perform(event.currentTarget, 'Waiting for a new room…', async () => navigate('/room/' + await createRoom(artworkEnabled ? artwork : 0)));
  const panel = page.querySelector('#results');
  const stage = page.querySelector('#stage');
  let rendered, refreshing = false, reconnecting = false, active = true;
  async function refresh() {
    if (refreshing || !active) return;
    refreshing = true;
    try {
      const canonical = await readRoom(id, base);
      const ready = canonical?.canonical && canonical.stage === 2;
      const live = ready || canonical?.canonical || !canonical ? null : await readRoom(id, er);
      const complete = ready || live?.stage === 2;
      const seat = canonical?.players.indexOf(wallet()) ?? -1;
      const balances = ready ? await Promise.all(canonical.players.map(async (owner, slot) =>
        canonical.claimed[slot] ? await ownerBalance(owner, edition(id, slot)) : null)) : [];
      if (!active) return;
      if (reconnecting) report('Connection restored.');
      reconnecting = false;
      const name = ready ? 'Ready on Solana' : complete ? 'Restored · settlement pending' :
        canonical?.canonical && canonical.stage === 0 ? 'Room is still in the lobby' : 'Restoration incomplete';
      stage.textContent = name;
      const savedSession = sessionForRoom(id);
      const localSession = savedSession?.authority.toBase58() === wallet() ? savedSession : null;
      const usesSession = sessionEnabled && walletProvider()?.isSolflare;
      const fingerprint = JSON.stringify([canonical, name, wallet(), balances.map(String), localSession?.authority.toBase58()]);
      if (fingerprint === rendered) return;
      rendered = fingerprint;
      if (!canonical) {
        panel.textContent = 'Room not found. Check the original invite.';
        return;
      }
      artwork = canonical.artwork;
      showArt(page, artwork);
      panel.innerHTML = `${ready ? `<ul class="roles">${canonical.players.map((owner, slot) => {
        const mint = edition(id, slot).toBase58();
        return `<li><strong>#0${slot + 1}/02</strong><br>
          ${canonical.claimed[slot] ? (balances[slot] === 1n ? 'Claimed · ownership verified' : 'Claimed · seat wallet balance is zero') : 'Available to its seat'}<br>
          <a href="${explorer('address', mint)}">Mint</a> · <a href="${explorer('address', owner)}">Seat wallet</a></li>`;
      }).join('')}</ul>` : ''}
      ${!wallet() && complete ? '<button id="connect-result">Connect wallet</button>' : ''}
      ${complete && wallet() && seat < 0 ? '<p>Use a wallet registered to this room to act.</p>' : ''}
      ${complete && !ready && seat >= 0 && usesSession ? '<button id="recover-result">Authorize or renew session</button><p>Authorization creates a new 15-minute session and costs 0.005 devnet SOL plus rent and fees.</p>' : ''}
      ${complete && !ready && seat >= 0 && (!usesSession || localSession) ? '<button id="settle" class="primary">Settle on Solana</button>' : ''}
      ${ready && seat >= 0 && !canonical.claimed[seat] ? '<button id="claim" class="primary">Claim my edition</button>' : ''}
      <p id="receipt"></p>`;
      const receipt = localStorage.getItem('restitch-claim:' + id + ':' + wallet());
      if (/^[1-9A-HJ-NP-Za-km-z]{64,88}$/.test(receipt ?? '')) {
        const link = document.createElement('a');
        link.href = explorer('tx', receipt);
        link.textContent = 'Claim transaction';
        panel.querySelector('#receipt').append(link);
      }
      panel.querySelector('#connect-result')?.addEventListener('click', event =>
        perform(event.currentTarget, 'Connecting…', async () => { await connect(); report('Wallet connected.'); await refresh(); }));
      panel.querySelector('#recover-result')?.addEventListener('click', event =>
        perform(event.currentTarget, 'Approve a new session in Solflare…', async () => {
          await authorizeForRoom(id, walletProvider()); rendered = null; report('Session authorized. Wait for ER availability, then settle.'); await refresh();
        }));
      panel.querySelector('#settle')?.addEventListener('click', event =>
        perform(event.currentTarget, usesSession ? 'Submitting session settlement…' : 'Approve settlement in your wallet…', async () => {
          if (usesSession) await sessionComplete(localSession, 'settle');
          else await settleRoom(id);
          report('Settlement requested. Waiting for Solana to confirm ownership of the room.');
          await refresh();
        }));
      panel.querySelector('#claim')?.addEventListener('click', event =>
        perform(event.currentTarget, 'Approve your claim in your wallet…', async () => {
          const payer = wallet();
          const signature = await claimEdition(id);
          localStorage.setItem('restitch-claim:' + id + ':' + payer, signature);
          report('Claim confirmed. Checking ownership.');
          await refresh();
        }));
    } catch (error) {
      if (!active) return;
      reconnecting = true;
      rendered = null;
      panel.replaceChildren();
      stage.textContent = 'Chain state unavailable';
      report(error.message + ' This page will retry.');
    } finally { refreshing = false; }
  }
  const provider = walletProvider();
  provider?.connect({ onlyIfTrusted: true }).then(refresh).catch(() => {});
  provider?.on('accountChanged', refresh);
  void refresh();
  const timer = setInterval(refresh, 2400);
  return () => { active = false; clearInterval(timer); provider?.off?.('accountChanged', refresh); };
}
