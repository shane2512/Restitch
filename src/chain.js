import { Buffer } from 'buffer';
import { Connection, PublicKey, SystemProgram, Transaction, TransactionInstruction } from '@solana/web3.js';
import { DELEGATION_PROGRAM_ID } from '@magicblock-labs/ephemeral-rollups-sdk';

globalThis.Buffer ??= Buffer;

export const program = import.meta.env.VITE_PROGRAM_ID ? new PublicKey(import.meta.env.VITE_PROGRAM_ID) : null;
export const base = new Connection(import.meta.env.VITE_BASE_RPC || 'https://api.devnet.solana.com', 'confirmed');
export const er = new Connection(import.meta.env.VITE_ER_RPC || 'https://devnet-us.magicblock.app', 'confirmed');
export const phantom = () => window.phantom?.solana;
export const wallet = () => phantom()?.publicKey?.toBase58();
export const address = text => {
  try { return new PublicKey(text).toBase58() === text ? text : null; } catch { return null; }
};
export const inviteRoom = value => address(value.trim()) ||
  address(value.trim().match(/^https?:\/\/[^/?#]+\/room\/([1-9A-HJ-NP-Za-km-z]+)\/?(?:[?#].*)?$/)?.[1]);
export const pda = (...seeds) => PublicKey.findProgramAddressSync(seeds, program)[0];
export const key = value => typeof value === 'string' ? new PublicKey(value) : value;
export const writable = pubkey => ({ pubkey: key(pubkey), isSigner: false, isWritable: true });
export const readonly = pubkey => ({ ...writable(pubkey), isWritable: false });
export const signer = pubkey => ({ ...writable(pubkey), isSigner: true });
export const discriminator = async label =>
  Buffer.from(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(label))).subarray(0, 8);

export async function connect() {
  if (!phantom()) throw new Error('Open Restitch in Phantom using the link below, or install the desktop extension.');
  return (await phantom().connect()).publicKey;
}

export const mobileLink = () => `https://phantom.com/ul/v1/browse/${encodeURIComponent(location.href)}?ref=${encodeURIComponent(location.origin)}`;

export async function instruction(name, keys, data = Buffer.alloc(0)) {
  if (!program) throw new Error('Live play is unavailable until the devnet program is deployed.');
  return new TransactionInstruction({ programId: program, keys, data: Buffer.concat([await discriminator('global:' + name), data]) });
}

async function roomData(id, account) {
  if (!account) return null;
  if (!account.owner.equals(program) && !account.owner.equals(DELEGATION_PROGRAM_ID)) throw new Error('This address is not a Restitch room.');
  const d = Buffer.from(account.data);
  if (!d.subarray(0, 8).equals(await discriminator('account:Room'))) throw new Error('This address is not a Restitch room.');
  const player = offset => {
    const value = new PublicKey(d.subarray(offset, offset + 32));
    return value.equals(SystemProgram.programId) ? null : value.toBase58();
  };
  const nonce = d.subarray(8, 24);
  if (!pda(Buffer.from('room'), nonce).equals(key(id))) throw new Error('Invalid room address.');
  const holding = d[98] === 1;
  const offset = holding ? 107 : 99;
  return {
    id, nonce, players: [player(24), player(56)], ready: [!!d[88], !!d[89]],
    x: d.readInt16LE(90), y: d.readInt16LE(92), angle: d.readUInt16LE(94),
    moved: [!!d[96], !!d[97]], hold: holding ? Number(d.readBigInt64LE(99)) : null,
    stage: d[offset], revision: [d.readUInt32LE(offset + 1), d.readUInt32LE(offset + 5)],
    claimed: [!!d[offset + 9], !!d[offset + 10]], canonical: account.owner.equals(program),
  };
}

export async function readRoom(id, rpc = base) {
  if (!program) throw new Error('Live play is unavailable until the devnet program is deployed. Practice is open.');
  return roomData(id, await rpc.getAccountInfo(key(id)));
}

const pendingKey = payer => 'restitch-pending:' + payer.toBase58();

async function reconcile(payer) {
  const saved = localStorage.getItem(pendingKey(payer));
  if (!saved) return;
  const { endpoint, signature, lastValidBlockHeight } = JSON.parse(saved);
  const rpc = endpoint === er.rpcEndpoint ? er : base;
  const { value: [status] } = await rpc.getSignatureStatuses([signature], { searchTransactionHistory: true });
  if (status?.err || ['confirmed', 'finalized'].includes(status?.confirmationStatus) ||
      (!status && await rpc.getBlockHeight() > lastValidBlockHeight)) {
    localStorage.removeItem(pendingKey(payer));
    return;
  }
  throw new Error('A previous signature is awaiting confirmation. Refresh the room before retrying.');
}

export async function send(rpc, payer, instructions) {
  if (wallet() !== payer.toBase58()) throw new Error('Wallet changed. Reconnect with your room wallet.');
  await reconcile(payer);
  if (!await base.getBalance(payer)) throw new Error('This wallet needs devnet SOL. Use the Solana faucet below.');
  const latest = await rpc.getLatestBlockhash();
  const tx = new Transaction({ feePayer: payer, blockhash: latest.blockhash, lastValidBlockHeight: latest.lastValidBlockHeight }).add(...instructions);
  const signed = await phantom().signTransaction(tx);
  if (wallet() !== payer.toBase58()) throw new Error('Wallet changed before submission.');
  // Read the locally signed signature before submission so timeouts can be reconciled after a reload.
  const signature = signed.signatures[0].signature;
  const alphabet = '123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz';
  let value = BigInt('0x' + Buffer.from(signature).toString('hex'));
  let encoded = '';
  while (value) { encoded = alphabet[Number(value % 58n)] + encoded; value /= 58n; }
  for (const byte of signature) { if (byte) break; encoded = '1' + encoded; }
  localStorage.setItem(pendingKey(payer), JSON.stringify({ signature: encoded, endpoint: rpc.rpcEndpoint, lastValidBlockHeight: latest.lastValidBlockHeight }));
  await rpc.sendRawTransaction(signed.serialize());
  const confirmation = await rpc.confirmTransaction({ signature: encoded, ...latest }, 'confirmed');
  localStorage.removeItem(pendingKey(payer));
  if (confirmation.value.err) throw new Error('The transaction failed. Check the room status before retrying.');
  return encoded;
}

export async function createRoom() {
  const payer = await connect();
  const storageKey = 'restitch-create:' + payer.toBase58();
  const previous = localStorage.getItem(storageKey);
  const nonce = previous ? Buffer.from(previous, 'hex') : Buffer.from(crypto.getRandomValues(new Uint8Array(16)));
  const room = pda(Buffer.from('room'), nonce);
  if (!previous || !await readRoom(room.toBase58())) {
    localStorage.setItem(storageKey, nonce.toString('hex'));
    const ix = await instruction('create', [signer(payer), writable(room), readonly(SystemProgram.programId)], nonce);
    await send(base, payer, [ix]);
  }
  localStorage.removeItem(storageKey);
  return room.toBase58();
}

export async function lobbyAction(name, id) {
  const payer = await connect();
  await send(base, payer, [await instruction(name, [signer(payer), writable(id)])]);
}
