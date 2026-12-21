import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { randomBytes } from 'node:crypto';
import { setTimeout as delay } from 'node:timers/promises';
import { ComputeBudgetProgram, Keypair, Transaction, sendAndConfirmTransaction } from '@solana/web3.js';
import { createAssociatedTokenAccountIdempotentInstruction, createTransferCheckedInstruction, getMint } from '@solana/spl-token';
import { GetCommitmentSignature, MAGIC_PROGRAM_ID, MAGIC_CONTEXT_ID } from '@magicblock-labs/ephemeral-rollups-sdk';
import {
  base, er, program, DEVNET_GENESIS, pda, createInstructions, readRoom, lobbyInstruction,
  startInstruction, playInstruction, claimInstruction, settleInstruction, edition, associated,
  ownerBalance, readErTime,
} from '../src/chain.js';

if (process.argv.includes('--check-rpc')) {
  assert.equal(await base.getGenesisHash(), DEVNET_GENESIS);
  const [baseProgram, baseContext] = await base.getMultipleAccountsInfo([MAGIC_PROGRAM_ID, MAGIC_CONTEXT_ID]);
  const [erProgram, erContext] = await er.getMultipleAccountsInfo([MAGIC_PROGRAM_ID, MAGIC_CONTEXT_ID]);
  assert.deepEqual([baseProgram, baseContext], [null, null]);
  assert.equal(erProgram?.executable, true);
  assert.ok(erContext?.owner.equals(MAGIC_PROGRAM_ID));
  const first = await readErTime();
  await delay(2300);
  const second = await readErTime();
  assert.ok(first > 0 && second > first);
  console.log({ base: await base.getVersion(), er: await er.getVersion(), clock: [first, second] });
  process.exit(0);
}

assert.ok(process.argv.includes('--devnet-only'), 'Pass --devnet-only to spend test SOL on the proof.');
assert.ok(program, 'Set VITE_PROGRAM_ID to the deployed Restitch devnet program.');
assert.equal(await base.getGenesisHash(), DEVNET_GENESIS);
assert.equal(er.rpcEndpoint.replace(/\/$/, ''), 'https://devnet-us.magicblock.app');
assert.equal((await base.getAccountInfo(program))?.executable, true, 'Deploy the Restitch devnet program first.');
const names = ['RESTITCH_TEST_A', 'RESTITCH_TEST_B', 'RESTITCH_TEST_C'];
const [a, b, c] = await Promise.all(names.map(async name => {
  const path = process.env[name];
  assert.ok(path, `Set ${name} to a funded disposable devnet keypair file outside this repository.`);
  const kp = Keypair.fromSecretKey(Uint8Array.from(JSON.parse(await readFile(path, 'utf8'))));
  assert.ok(await base.getBalance(kp.publicKey), `Fund ${kp.publicKey} with devnet SOL.`);
  return kp;
}));
assert.equal(new Set([a, b, c].map(p => p.publicKey.toBase58())).size, 3);

async function submit(rpc, payer, instructions) {
  const tx = new Transaction().add(...instructions);
  return sendAndConfirmTransaction(rpc, tx, [payer], { commitment: 'confirmed' });
}
let sequence = 0;
async function action(rpc, payer, ix) {
  const budget = ComputeBudgetProgram.setComputeUnitLimit({ units: 260000 + sequence++ });
  return submit(rpc, payer, [budget, await ix]);
}
async function reject(label, promise, error) {
  await assert.rejects(promise, failure => {
    const evidence = [failure.message, ...(failure.logs || [])].join(' ');
    assert.match(evidence, error);
    return true;
  });
  console.log('Rejected', label);
}
async function until(label, fn) {
  for (let i = 0; i < 45; i++) {
    const v = await fn();
    if (v) return v;
    await delay(900);
  }
  throw new Error('Timed out: ' + label);
}
async function create(payer) {
  const nonce = randomBytes(16);
  const room = pda(Buffer.from('room'), nonce);
  const instructions = await createInstructions(room, payer.publicKey, nonce);
  const sig = await submit(base, payer, instructions);
  console.log('Created', room.toBase58(), sig);
  return room.toBase58();
}

const id = await create(a);
const independent = await create(b);
assert.notEqual(id, independent);
const lobby = (name, payer) => action(base, payer, lobbyInstruction(name, id, payer.publicKey));
const claim = (payer, slot) => action(base, payer, claimInstruction(id, payer.publicKey, slot));
await reject('duplicate seat', lobby('join', a), /AlreadyJoined|0x1771/);
await lobby('join', b);
await reject('third wallet in full room', lobby('join', c), /Full|0x1772/);
await reject('early claim', claim(a, 0), /Unsettled|0x177b/);
await lobby('ready', a);
await lobby('ready', b);
for (const [name, payer] of [['join', a], ['ready', a], ['ready', b]]) {
  await action(base, payer, lobbyInstruction(name, independent, payer.publicKey));
}
await action(base, b, startInstruction(await readRoom(independent), b.publicKey));
await until('second delegated ER state', async () => (await readRoom(independent, er))?.stage === 1);
await action(er, b, playInstruction('translate', independent, b.publicKey, { x: 2, y: 2 }, 0));
const start = await action(base, a, startInstruction(await readRoom(id), a.publicKey));
console.log('Delegated', start);
await until('delegated ER state', async () => (await readRoom(id, er))?.stage === 1);
const move = (name, payer, pose, revision) =>
  action(er, payer, playInstruction(name, id, payer.publicKey, pose, revision));
await reject('third wallet move', move('translate', c, { x: 0, y: 0 }, 0), /WrongWallet|0x1773/);
await reject('wrong role move', move('rotate', a, { angle: 0 }, 0), /WrongRole|0x1775/);
await reject('premature settlement', action(er, a, settleInstruction(id, a.publicKey)), /Unsettled|0x177b/);
await move('translate', a, { x: 0, y: 0 }, 0);
await reject('solo finalize', move('finalize', a), /Hold|0x1779/);
await move('rotate', b, { angle: 0 }, 0);
assert.notEqual((await readRoom(id, er)).hold, null);
await move('translate', a, { x: 3, y: 0 }, 1);
assert.equal((await readRoom(id, er)).hold, null);
await reject('interrupted hold', move('finalize', b), /Hold|0x1779/);
const alignedSig = await move('translate', a, { x: 0, y: 0 }, 2);
const restoredState = await readRoom(id, er);
assert.deepEqual(restoredState.revision, [3, 1]);
await until('authoritative hold', async () => (await readErTime()) - restoredState.hold >= 3);
const finalize = await move('finalize', a);
console.log('Alignment and finalization', alignedSig, finalize, restoredState.hold);
assert.equal((await readRoom(id, er)).stage, 2);
assert.equal((await readRoom(id)).canonical, false);
const commit = await action(er, a, settleInstruction(id, a.publicKey));
console.log('ER settlement request', commit);
const settled = await until('confirmed base owner and completion', async () => {
  const room = await readRoom(id);
  return room?.canonical && room.stage === 2 && room;
});
assert.deepEqual(settled.players, [a.publicKey.toBase58(), b.publicKey.toBase58()]);
try {
  const baseCommit = await GetCommitmentSignature(commit, er);
  assert.match(baseCommit, /^[1-9A-HJ-NP-Za-km-z]{64,88}$/);
  console.log('Base settlement', baseCommit);
} catch (error) {
  if (error.message !== 'ScheduledCommitSent signature not found') throw error;
  console.log('Settlement signature unavailable; confirmed canonical room', id);
}
await reject('wrong wallet claim', claim(c, 0), /WrongWallet|0x1773/);
const [one, duplicate] = await Promise.allSettled([claim(a, 0), claim(a, 0)]);
assert.equal([one, duplicate].filter(result => result.status === 'fulfilled').length, 1);
const second = await claim(b, 1);
console.log('Claims', one.value ?? duplicate.value, second);
await reject('repeat claim', claim(a, 0), /AlreadyClaimed|0x177c/);
const mints = [edition(id, 0), edition(id, 1)];
assert.ok(!mints[0].equals(mints[1]));
for (const [slot, payer] of [a, b].entries()) {
  const mint = await getMint(base, mints[slot]);
  assert.deepEqual([mint.supply, mint.decimals, mint.freezeAuthority, mint.mintAuthority], [1n, 0, null, null]);
  assert.equal(await ownerBalance(payer.publicKey, mints[slot]), 1n);
  console.log('Ownership', payer.publicKey.toBase58(), mints[slot].toBase58());
}
const mint = mints[0];
const destination = associated(c.publicKey, mint);
const transfer = await submit(base, a, [
  createAssociatedTokenAccountIdempotentInstruction(a.publicKey, destination, c.publicKey, mint),
  createTransferCheckedInstruction(associated(a.publicKey, mint), mint, destination, a.publicKey, 1n, 0),
]);
assert.equal(await ownerBalance(c.publicKey, mint), 1n);
assert.equal(await ownerBalance(a.publicKey, mint), 0n);
const other = await readRoom(independent, er);
assert.deepEqual(other.players, [b.publicKey.toBase58(), a.publicKey.toBase58()]);
assert.equal(other.stage, 1);
assert.deepEqual([other.x, other.y, ...other.revision], [2, 2, 1, 0]);
assert.deepEqual(other.claimed, [false, false]);
console.log('Transferred', transfer, 'independent room', independent);
