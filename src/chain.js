import { Buffer } from 'buffer';
import { ComputeBudgetProgram, Connection, PublicKey, SendTransactionError, SYSVAR_RENT_PUBKEY, SystemProgram, Transaction, TransactionInstruction } from '@solana/web3.js';
import bs58 from 'bs58';
import { artworks } from './artworks.js';

// Protocol constants from MagicBlock's web3.js SDK 0.14.3, checked by the transaction tests.
const DELEGATION_PROGRAM_ID = new PublicKey('DELeGGvXpWV2fqJUhqcF5ZSYMS4JTLjteaAMARRSaeSh');
export const MAGIC_PROGRAM_ID = new PublicKey('Magic11111111111111111111111111111111111111');
export const MAGIC_CONTEXT_ID = new PublicKey('MagicContext1111111111111111111111111111111');
const TOKEN_PROGRAM_ID = new PublicKey('TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA');
const ASSOCIATED_TOKEN_PROGRAM_ID = new PublicKey('ATokenGPvbdGVxr1b2hvZbsiqW5xWH25efTNsLJA8knL');

const config = import.meta.env ?? globalThis.process?.env ?? {};
export const program = config.VITE_PROGRAM_ID ? new PublicKey(config.VITE_PROGRAM_ID) : null;
export const artworkEnabled = !!program && program.toBase58() === config.VITE_ARTWORK_PROGRAM_ID;
export const base = new Connection(config.VITE_BASE_RPC || 'https://api.devnet.solana.com', 'confirmed');
export const er = new Connection(config.VITE_ER_RPC || 'https://devnet-us.magicblock.app', 'confirmed');
export const DEVNET_GENESIS = 'EtWTRABZaYq6iMfeYKouRu166VU2xqa1wcaWoxPkrZBG';
export function walletProvider() {
  const selected = localStorage.getItem('restitch-wallet');
  if (selected === 'solflare') return window.solflare?.isSolflare ? window.solflare : null;
  if (selected === 'phantom') return window.phantom?.solana;
  return window.phantom?.solana || (window.solflare?.isSolflare ? window.solflare : null);
}
export const wallet = () => walletProvider()?.publicKey?.toBase58();
export const address = text => {
  try { return new PublicKey(text).toBase58() === text ? text : null; } catch { return null; }
};
export const inviteRoom = value => address(value.trim()) ||
  address(value.trim().match(/^https?:\/\/[^/?#]+\/room\/([1-9A-HJ-NP-Za-km-z]+)\/?(?:[?#].*)?$/)?.[1]);
export const pda = (...seeds) => PublicKey.findProgramAddressSync(seeds, program)[0];
export const key = value => typeof value === 'string' ? new PublicKey(value) : value;
const metadataProgram = new PublicKey('metaqbxxUerdq28cj1RbAWkYQm3ybzjb6a8bt518x1s');
export const edition = (id, slot) => pda(Buffer.from('edition'), key(id).toBuffer(), Buffer.from([slot]));
export const associated = (owner, mint) => PublicKey.findProgramAddressSync(
  [key(owner).toBuffer(), TOKEN_PROGRAM_ID.toBuffer(), mint.toBuffer()], ASSOCIATED_TOKEN_PROGRAM_ID,
)[0];
const metadata = mint => PublicKey.findProgramAddressSync(
  [Buffer.from('metadata'), metadataProgram.toBuffer(), mint.toBuffer()], metadataProgram,
)[0];
export const writable = pubkey => ({ pubkey: key(pubkey), isSigner: false, isWritable: true });
export const readonly = pubkey => ({ ...writable(pubkey), isWritable: false });
export const signer = pubkey => ({ ...writable(pubkey), isSigner: true });
export const discriminator = async label =>
  Buffer.from(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(label))).subarray(0, 8);

export async function connect() {
  const provider = walletProvider();
  if (!provider) throw new Error('Choose an installed wallet or open this page in its mobile browser using the links below.');
  const result = await provider.connect();
  return result?.publicKey || provider.publicKey;
}

export const solflareLink = () => `https://solflare.com/ul/v1/browse/${encodeURIComponent(location.href)}?ref=${encodeURIComponent(location.origin)}`;
export const mobileLink = () => `https://phantom.com/ul/browse/${encodeURIComponent(location.href)}?ref=${encodeURIComponent(location.origin)}`;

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
  // The optional artwork byte follows the maximum serialized Room, regardless of hold state.
  const artwork = d[120] ?? 0;
  if (!artworks[artwork]) throw new Error('Unknown room artwork. Update Restitch and reopen the invite.');
  const holding = d[98] === 1;
  const offset = holding ? 107 : 99;
  return {
    id, nonce, artwork, players: [player(24), player(56)], ready: [!!d[88], !!d[89]],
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
  if (rpc === er && walletProvider()?.isSolflare) {
    throw new Error('Solflare gameplay signing is currently unavailable. Your room is saved; use a verified compatible wallet with the same seat address.');
  }
  if (wallet() !== payer.toBase58()) throw new Error('Wallet changed. Reconnect with your room wallet.');
  await reconcile(payer);
  if (await base.getGenesisHash() !== DEVNET_GENESIS) throw new Error('Wrong network. Use Solana devnet.');
  if (!await base.getBalance(payer)) throw new Error('This wallet needs devnet SOL. Use the Solana faucet below.');
  const latest = await rpc.getLatestBlockhash();
  const tx = new Transaction({ feePayer: payer, blockhash: latest.blockhash, lastValidBlockHeight: latest.lastValidBlockHeight }).add(...instructions);
  const signed = await walletProvider().signTransaction(tx);
  if (wallet() !== payer.toBase58()) throw new Error('Wallet changed before submission.');
  // Read the locally signed signature before submission so timeouts can be reconciled after a reload.
  const encoded = bs58.encode(signed.signatures[0].signature);
  localStorage.setItem(pendingKey(payer), JSON.stringify({ signature: encoded, endpoint: rpc.rpcEndpoint, lastValidBlockHeight: latest.lastValidBlockHeight }));
  try {
    await rpc.sendRawTransaction(signed.serialize());
  } catch (error) {
    if (error instanceof SendTransactionError && error.logs?.some(line => line.includes('failed:'))) {
      localStorage.removeItem(pendingKey(payer));
      const detail = error.logs.map(line => line.match(/Error Message: (.+)/)?.[1]).find(Boolean);
      if (detail) throw new Error(detail);
      if (error.logs.some(line => /insufficient (lamports|funds)/i.test(line))) {
        throw new Error('Insufficient devnet SOL. Fund your wallet and retry.');
      }
    } else {
      throw new Error('Submission could not be verified. Refresh the room before retrying.');
    }
    throw new Error('The network rejected this transaction. Review the room and retry.');
  }
  const confirmation = await rpc.confirmTransaction({ signature: encoded, ...latest }, 'confirmed');
  localStorage.removeItem(pendingKey(payer));
  if (confirmation.value.err) throw new Error('The transaction failed. Check the room status before retrying.');
  return encoded;
}

export async function createRoom(artwork = 0) {
  if (artwork && !artworkEnabled) throw new Error('This program only awards Tideline. Choose Tideline or try Practice.');
  if (!program) throw new Error('Live play is awaiting its devnet deployment. You can try Practice now.');
  const payer = await connect();
  const storageKey = 'restitch-create:' + payer.toBase58();
  const previous = localStorage.getItem(storageKey);
  const nonce = previous ? Buffer.from(previous, 'hex') : Buffer.from(crypto.getRandomValues(new Uint8Array(16)));
  const room = pda(Buffer.from('room'), nonce);
  if (!previous || !await readRoom(room.toBase58())) {
    localStorage.setItem(storageKey, nonce.toString('hex'));
    await send(base, payer, await createInstructions(room, payer, nonce, artwork));
  }
  localStorage.removeItem(storageKey);
  return room.toBase58();
}

export async function createInstructions(room, payer, nonce, artwork = 0) {
  if (!Number.isInteger(artwork) || !artworks[artwork]) throw new Error('Choose a valid artwork.');
  const ix = await instruction(artwork ? 'create_artwork' : 'create',
    [signer(payer), writable(room), readonly(SystemProgram.programId)],
    artwork ? Buffer.concat([nonce, Buffer.from([artwork])]) : nonce);
  const provisions = await Promise.all([0, 1].map(slot => provisionInstruction(room, payer, slot)));
  return [ComputeBudgetProgram.setComputeUnitLimit({ units: 600000 }), ix, ...provisions];
}

export function provisionInstruction(room, payer, slot) {
  const mint = edition(room, slot);
  return instruction('provision', [signer(payer), writable(room), writable(mint),
    writable(associated(room, mint)), writable(metadata(mint)), readonly(TOKEN_PROGRAM_ID),
    readonly(ASSOCIATED_TOKEN_PROGRAM_ID), readonly(metadataProgram), readonly(SystemProgram.programId),
    readonly(SYSVAR_RENT_PUBKEY)], Buffer.from([slot]));
}

export function claimInstruction(id, payer, slot) {
  const mint = edition(id, slot);
  return instruction('claim', [signer(payer), writable(id), readonly(mint),
    writable(associated(id, mint)), writable(associated(payer, mint)), readonly(MAGIC_CONTEXT_ID),
    readonly(TOKEN_PROGRAM_ID), readonly(ASSOCIATED_TOKEN_PROGRAM_ID), readonly(SystemProgram.programId)], Buffer.from([slot]));
}

export async function settleRoom(id) {
  const payer = await connect();
  return send(er, payer, [await settleInstruction(id, payer)]);
}

export const settleInstruction = (id, payer) =>
  instruction('settle', [signer(payer), writable(id), readonly(MAGIC_PROGRAM_ID), writable(MAGIC_CONTEXT_ID)]);

export async function claimEdition(id) {
  const payer = await connect();
  const room = await readRoom(id);
  if (!room?.canonical || room.stage !== 2) throw new Error('Wait for confirmed Solana settlement.');
  const seat = room.players.indexOf(payer.toBase58());
  if (seat < 0 || room.claimed[seat]) throw new Error('This wallet has no available claim.');
  return send(base, payer, [await claimInstruction(id, payer, seat)]);
}

export async function ownerBalance(owner, mint) {
  const { value } = await base.getParsedTokenAccountsByOwner(key(owner), { mint });
  return value.reduce((total, entry) => total + BigInt(entry.account.data.parsed.info.tokenAmount.amount), 0n);
}

export async function startRoom(room) {
  const payer = await connect();
  await send(base, payer, [await startInstruction(room, payer)]);
}

export async function startInstruction(room, payer) {
  const id = key(room.id);
  const delegationAddress = (seed, owner) =>
    PublicKey.findProgramAddressSync([Buffer.from(seed), id.toBuffer()], owner)[0];
  const accounts = [
    signer(payer),
    writable(delegationAddress('buffer', program)),
    writable(delegationAddress('delegation', DELEGATION_PROGRAM_ID)),
    writable(delegationAddress('delegation-metadata', DELEGATION_PROGRAM_ID)),
    writable(id), readonly(program), readonly(DELEGATION_PROGRAM_ID), readonly(SystemProgram.programId),
  ];
  return instruction('start', accounts, room.nonce);
}

export function observeRoom(id, rpc, handle, fail) {
  let ticket = 0;
  let newestSlot = -1;
  const update = async (account, context) => {
    if (context.slot < newestSlot) return;
    newestSlot = context.slot;
    const current = ++ticket;
    try {
      const room = await roomData(id, account);
      if (current === ticket) handle(room);
    } catch (error) { fail(error); }
  };
  if (!program) {
    fail(new Error('Live play is awaiting its devnet deployment.'));
    return () => {};
  }
  const subscription = rpc.onAccountChange(key(id), update, 'confirmed');
  const timer = setInterval(refresh, 2000);
  function refresh() {
    const current = ticket;
    rpc.getAccountInfoAndContext(key(id)).then(({ value, context }) => {
      if (current === ticket) return update(value, context);
    }).catch(fail);
  }
  refresh();
  return () => {
    clearInterval(timer);
    void rpc.removeAccountChangeListener(subscription);
  };
}

export async function readErTime() {
  const clock = await er.getAccountInfo(key('SysvarC1ock11111111111111111111111111111111'));
  return clock ? Number(Buffer.from(clock.data).readBigInt64LE(32)) : null;
}

export async function playAction(name, room, pose) {
  const payer = await connect();
  const seat = room.players.indexOf(payer.toBase58());
  if (seat < 0) throw new Error('Connect a wallet with a seat in this room.');
  if ((await readRoom(room.id))?.canonical !== false) throw new Error('This room is not delegated. Refresh the lobby or results.');
  return send(er, payer, [await playInstruction(name, room.id, payer, pose, room.revision[seat])]);
}

export function playInstruction(name, id, payer, pose, revision) {
  const translate = name === 'translate';
  const data = Buffer.alloc(name === 'finalize' ? 0 : translate ? 8 : 6);
  if (name !== 'finalize') {
    if (translate) {
      data.writeInt16LE(pose.x, 0);
      data.writeInt16LE(pose.y, 2);
    } else data.writeUInt16LE(pose.angle, 0);
    data.writeUInt32LE(revision, data.length - 4);
  }
  return instruction(name, [signer(payer), writable(id), readonly(MAGIC_PROGRAM_ID)], data);
}

export const lobbyInstruction = (name, id, payer) =>
  instruction(name, [signer(payer), writable(id)]);

export async function lobbyAction(name, id) {
  const payer = await connect();
  await send(base, payer, [await lobbyInstruction(name, id, payer)]);
}
