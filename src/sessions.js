import { Buffer } from 'buffer';
import bs58 from 'bs58';
import { Keypair, PublicKey, SendTransactionError, SystemProgram, Transaction, TransactionInstruction } from '@solana/web3.js';
import { base, er, program, DEVNET_GENESIS, MAGIC_PROGRAM_ID, MAGIC_CONTEXT_ID, discriminator, instruction, key, pda, readRoom, readonly, signer, writable } from './chain.js';

const config = import.meta.env ?? globalThis.process?.env ?? {};
export const sessionEnabled = !!program && config.VITE_SESSION_PROGRAM_ID === program.toBase58();
let currentSession = null;
export const sessionForRoom = room => currentSession?.room.toBase58() === key(room).toBase58() ? currentSession : null;
export async function authorizeForRoom(room, provider) { currentSession = await authorize(room, provider); return currentSession; }
export const SESSION_PROGRAM = new PublicKey('KeyspM2ssCJbqUhQ4k7sveSiY4WjnYsrXkC8oDbwde5');
const TOP_UP = 5_000_000;
function assertProgram() {
  if (!program) throw new Error('Session gameplay needs a configured devnet program.');
}
export const tokenAddress = (authority, sessionSigner) => PublicKey.findProgramAddressSync(
  [Buffer.from('session_token_v2'), program.toBuffer(), key(sessionSigner).toBuffer(), key(authority).toBuffer()], SESSION_PROGRAM)[0];
export const scopeAddress = (room, sessionSigner) => {
  assertProgram();
  return pda(Buffer.from('move_session'), key(room).toBuffer(), key(sessionSigner).toBuffer());
};

export async function sessionInstructions(room, authority, sessionSigner, expiry) {
  assertProgram();
  const token = tokenAddress(authority, sessionSigner);
  const scope = scopeAddress(room, sessionSigner);
  const args = Buffer.alloc(20);
  args[0] = 1; args[1] = 1; // Some(true): fund the ephemeral signer on devnet.
  args[2] = 1; args.writeBigInt64LE(BigInt(expiry), 3);
  args[11] = 1; args.writeBigUInt64LE(BigInt(TOP_UP), 12);
  const create = new TransactionInstruction({ programId: SESSION_PROGRAM, keys: [writable(token), signer(sessionSigner), signer(authority), signer(authority), readonly(program), readonly(SystemProgram.programId)], data: Buffer.concat([await discriminator('global:create_session_v2'), args]) });
  const scopeIx = await instruction('authorize_move_session', [signer(authority), readonly(room), { ...readonly(sessionSigner), isSigner: true }, readonly(token), writable(scope), readonly(SystemProgram.programId)]);
  return { token, scope, instructions: [create, scopeIx] };
}

export async function sessionMoveInstruction(name, room, sessionSigner, token, scope, pose, revision) {
  if (!['translate', 'rotate'].includes(name)) throw new Error('Session keys can only move.');
  const data = Buffer.alloc(name === 'translate' ? 8 : 6);
  if (name === 'translate') { data.writeInt16LE(pose.x, 0); data.writeInt16LE(pose.y, 2); }
  else data.writeUInt16LE(pose.angle, 0);
  data.writeUInt32LE(revision, data.length - 4);
  return instruction('session_' + name, [{ ...readonly(sessionSigner), isSigner: true }, writable(room), readonly(token), readonly(scope)], data);
}

export async function authorize(roomId, provider) {
  assertProgram();
  if (!provider?.isSolflare) throw new Error('Open this game in Solflare.');
  if (await base.getGenesisHash() !== DEVNET_GENESIS) throw new Error('Wrong base network.');
  const connected = await provider.connect();
  const authority = connected?.publicKey || provider.publicKey;
  const room = await readRoom(roomId);
  if (!room || !room.players.includes(authority.toBase58()) || !((room.canonical && room.stage === 0) || (!room.canonical && room.stage === 1))) throw new Error('Connect a registered wallet for a lobby or delegated room.');
  const blocktime = await base.getBlockTime(await base.getSlot('finalized'));
  if (!blocktime) throw new Error('Unable to obtain authoritative devnet time.');
  const ephemeral = Keypair.generate();
  const built = await sessionInstructions(roomId, authority, ephemeral.publicKey, blocktime + 900);
  const latest = await base.getLatestBlockhash('confirmed');
  const tx = new Transaction({ feePayer: authority, blockhash: latest.blockhash, lastValidBlockHeight: latest.lastValidBlockHeight }).add(...built.instructions);
  tx.partialSign(ephemeral);
  const message = tx.serializeMessage();
  const signed = await provider.signTransaction(tx);
  if (!signed.serializeMessage().equals(message) || !signed.verifySignatures()) throw new Error('Wallet changed the transaction or signatures are invalid.');
  if (!provider.publicKey?.equals(authority)) throw new Error('Wallet changed during authorization.');
  const signature = await base.sendRawTransaction(signed.serialize());
  const confirmation = await base.confirmTransaction({ signature, ...latest }, 'confirmed');
  if (confirmation.value.err) throw new Error('Session authorization failed on devnet.');
  return { room: key(roomId), authority, ephemeral, token: built.token, scope: built.scope, signature };
}

export async function assertAvailable(session) {
  const addresses = [session.token, session.scope];
  const [onBase, onEr] = await Promise.all([base.getMultipleAccountsInfo(addresses), er.getMultipleAccountsInfo(addresses)]);
  for (let i = 0; i < addresses.length; i++) {
    if (!onBase[i] || !onEr[i] || !onBase[i].owner.equals(onEr[i].owner) || !onBase[i].data.equals(onEr[i].data)) throw new Error('Session authorization is not yet confirmed on the US ER. Wait and retry.');
  }
  if (!onBase[0].owner.equals(SESSION_PROGRAM) || !onBase[1].owner.equals(program)) throw new Error('Session authorization owner mismatch.');
}

export async function move(session, pose) {
  assertProgram();
  if (!window.solflare?.publicKey?.equals(session.authority)) throw new Error('Reconnect the wallet that authorized this session.');
  await assertAvailable(session);
  const room = await readRoom(session.room.toBase58(), er);
  const seat = room?.players.indexOf(session.authority.toBase58()) ?? -1;
  if (room?.stage !== 1 || seat < 0) throw new Error('The room is not live or this wallet has no seat.');
  const name = seat === 0 ? 'translate' : 'rotate';
  const ix = await sessionMoveInstruction(name, session.room, session.ephemeral.publicKey, session.token, session.scope, pose, room.revision[seat]);
  return sendSession(session, ix);
}

export async function reconcileSession(session) {
  const storageKey = `restitch-session-pending:${session.room.toBase58()}:${session.authority.toBase58()}`;
  const saved = localStorage.getItem(storageKey);
  if (!saved) return storageKey;
  const pending = JSON.parse(saved);
  const { value: [status] } = await er.getSignatureStatuses([pending.signature], { searchTransactionHistory: true });
  if (status?.err || ['confirmed', 'finalized'].includes(status?.confirmationStatus) ||
      (!status && await er.getBlockHeight() > pending.lastValidBlockHeight)) {
    localStorage.removeItem(storageKey);
    return storageKey;
  }
  throw new Error('A prior session action is awaiting confirmation. Refresh the room before retrying.');
}

async function sendSession(session, ix) {
  const storageKey = await reconcileSession(session);
  const latest = await er.getLatestBlockhash('confirmed');
  const tx = new Transaction({ feePayer: session.ephemeral.publicKey, blockhash: latest.blockhash, lastValidBlockHeight: latest.lastValidBlockHeight }).add(ix);
  tx.sign(session.ephemeral);
  const signature = bs58.encode(tx.signature);
  localStorage.setItem(storageKey, JSON.stringify({ signature, lastValidBlockHeight: latest.lastValidBlockHeight }));
  try {
    await er.sendRawTransaction(tx.serialize());
    const confirmation = await er.confirmTransaction({ signature, ...latest }, 'confirmed');
    localStorage.removeItem(storageKey);
    if (confirmation.value.err) throw new Error('ER rejected the session action.');
    return signature;
  } catch (error) {
    if (error instanceof SendTransactionError && error.logs?.some(line => line.includes('failed:'))) {
      localStorage.removeItem(storageKey);
      const detail = error.logs.map(line => line.match(/Error Message: (.+)/)?.[1]).find(Boolean);
      throw new Error(detail || 'The ER rejected this session action.');
    }
    if (!localStorage.getItem(storageKey)) throw error;
    throw new Error('Session submission could not be verified. Refresh the room before retrying.');
  }
}

export function sessionCompletionInstruction(name, session) {
  if (!['finalize', 'settle'].includes(name)) throw new Error('Unknown session completion action.');
  const accounts = [signer(session.ephemeral.publicKey), writable(session.room), readonly(session.token), readonly(session.scope)];
  if (name === 'settle') accounts.push(readonly(MAGIC_PROGRAM_ID), writable(MAGIC_CONTEXT_ID));
  return instruction('session_' + name, accounts);
}

export async function complete(session, name) {
  assertProgram();
  if (!window.solflare?.publicKey?.equals(session.authority)) throw new Error('Reconnect the wallet that authorized this session.');
  await assertAvailable(session);
  const room = await readRoom(session.room.toBase58(), er);
  const seat = room?.players.indexOf(session.authority.toBase58()) ?? -1;
  if (seat < 0 || room.stage !== (name === 'finalize' ? 1 : 2)) throw new Error('This action is unavailable at the current room stage.');
  return sendSession(session, await sessionCompletionInstruction(name, session));
}

export async function sessionsReady(room) {
  assertProgram();
  const scopes = await base.getProgramAccounts(program, { filters: [{ dataSize: 105 }, { memcmp: { offset: 8, bytes: key(room.id).toBase58() } }] });
  const blocktime = await base.getBlockTime(await base.getSlot('finalized'));
  if (!blocktime) throw new Error('Unable to check session expiry on devnet.');
  for (let seat = 0; seat < 2; seat++) {
    let ready = false;
    for (const { pubkey, account } of scopes) {
      const d = account.data;
      if (d[104] !== seat || new PublicKey(d.subarray(40, 72)).toBase58() !== room.players[seat]) continue;
      const signerKey = new PublicKey(d.subarray(72, 104));
      if (!scopeAddress(room.id, signerKey).equals(pubkey)) continue;
      const authority = new PublicKey(room.players[seat]);
      const token = await base.getAccountInfo(tokenAddress(authority, signerKey));
      if (!token || !token.owner.equals(SESSION_PROGRAM) || token.data.length !== 144) continue;
      const expectedDisc = await discriminator('account:SessionTokenV2');
      const t = token.data;
      if (t.subarray(0, 8).equals(expectedDisc) && new PublicKey(t.subarray(8, 40)).equals(authority) &&
          new PublicKey(t.subarray(40, 72)).equals(program) && new PublicKey(t.subarray(72, 104)).equals(signerKey) &&
          Number(t.readBigInt64LE(136)) > blocktime + 30) { ready = true; break; }
    }
    if (!ready) return false;
  }
  return true;
}
