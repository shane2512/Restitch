import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { Buffer } from 'buffer';
import { Keypair } from '@solana/web3.js';
const id = '527WzSew41ubMfrxxpP8WdzVR6j7LJnjfHgMeF2M8vY';
process.env.VITE_PROGRAM_ID = id;
process.env.VITE_SESSION_PROGRAM_ID = id;
const { base, program } = await import('../src/chain.js');
const { sessionsReady, scopeAddress, tokenAddress, SESSION_PROGRAM, sessionEnabled } = await import('../src/sessions.js');
const kp = () => Keypair.generate().publicKey;

test('start requires an unexpired, room-scoped token for each player', async () => {
  assert.equal(sessionEnabled, true);
  const room = { id: kp().toBase58(), players: [kp().toBase58(), kp().toBase58()] };
  const sessions = room.players.map((player, seat) => {
    const signer = kp(), data = Buffer.alloc(105), token = Buffer.alloc(144);
    const authority = new (program.constructor)(player);
    new (program.constructor)(room.id).toBuffer().copy(data, 8);
    authority.toBuffer().copy(data, 40); signer.toBuffer().copy(data, 72); data[104] = seat;
    createHash('sha256').update('account:SessionTokenV2').digest().subarray(0, 8).copy(token);
    authority.toBuffer().copy(token, 8); program.toBuffer().copy(token, 40); signer.toBuffer().copy(token, 72);
    token.writeBigInt64LE(1100n, 136);
    return { scope: { pubkey: scopeAddress(room.id, signer), account: { data } }, address: tokenAddress(authority, signer), token };
  });
  const old = [base.getProgramAccounts, base.getBlockTime, base.getSlot, base.getAccountInfo];
  base.getProgramAccounts = async () => sessions.map(s => s.scope);
  base.getBlockTime = async () => 1000;
  base.getSlot = async () => 1;
  base.getAccountInfo = async key => { const s = sessions.find(v => v.address.equals(key)); return s && { owner: SESSION_PROGRAM, data: s.token }; };
  try {
    assert.equal(await sessionsReady(room), true);
    sessions[1].token.writeBigInt64LE(1030n, 136);
    assert.equal(await sessionsReady(room), false);
    sessions[1].token.writeBigInt64LE(1100n, 136);
    sessions[1].scope.account.data[104] = 0;
    assert.equal(await sessionsReady(room), false);
  } finally { [base.getProgramAccounts, base.getBlockTime, base.getSlot, base.getAccountInfo] = old; }
});

test('session mode stays disabled unless explicitly matched to the program', async () => {
  process.env.VITE_SESSION_PROGRAM_ID = 'different';
  const disabled = await import('../src/sessions.js?disabled');
  assert.equal(disabled.sessionEnabled, false);
});

test('completion instructions retain room-scoped authorization and expected account order', async () => {
  const { sessionCompletionInstruction } = await import('../src/sessions.js');
  const { MAGIC_PROGRAM_ID, MAGIC_CONTEXT_ID } = await import('../src/chain.js');
  const session = { room: kp(), authority: kp(), ephemeral: Keypair.generate(), token: kp(), scope: kp() };
  const finalize = await sessionCompletionInstruction('finalize', session);
  const settle = await sessionCompletionInstruction('settle', session);
  assert.deepEqual(finalize.data, createHash('sha256').update('global:session_finalize').digest().subarray(0, 8));
  assert.deepEqual(settle.data, createHash('sha256').update('global:session_settle').digest().subarray(0, 8));
  assert.equal(finalize.keys.length, 4);
  assert.ok(finalize.keys[0].isSigner && finalize.keys[1].isWritable);
  assert.ok(finalize.keys[2].pubkey.equals(session.token) && finalize.keys[3].pubkey.equals(session.scope));
  assert.ok(settle.keys[4].pubkey.equals(MAGIC_PROGRAM_ID));
  assert.ok(settle.keys[5].pubkey.equals(MAGIC_CONTEXT_ID) && settle.keys[5].isWritable);
  assert.throws(() => sessionCompletionInstruction('claim', session), /Unknown/);
});

test('pending session actions are reconciled before retry', async () => {
  const { er } = await import('../src/chain.js');
  const { reconcileSession } = await import('../src/sessions.js');
  const session = { room: kp(), authority: kp() };
  const map = new Map();
  const oldStorage = globalThis.localStorage;
  const oldStatus = er.getSignatureStatuses, oldHeight = er.getBlockHeight;
  globalThis.localStorage = { getItem: k => map.get(k) ?? null, setItem: (k,v) => map.set(k,v), removeItem: k => map.delete(k) };
  const key = `restitch-session-pending:${session.room.toBase58()}:${session.authority.toBase58()}`;
  try {
    localStorage.setItem(key, JSON.stringify({signature:'pending', lastValidBlockHeight:100}));
    er.getSignatureStatuses = async () => ({value:[null]}); er.getBlockHeight = async () => 99;
    await assert.rejects(reconcileSession(session), /awaiting confirmation/);
    er.getSignatureStatuses = async () => ({value:[{confirmationStatus:'confirmed',err:null}]});
    assert.equal(await reconcileSession(session), key); assert.equal(localStorage.getItem(key), null);
    localStorage.setItem(key, JSON.stringify({signature:'expired', lastValidBlockHeight:100}));
    er.getSignatureStatuses = async () => ({value:[null]}); er.getBlockHeight = async () => 101;
    assert.equal(await reconcileSession(session), key); assert.equal(localStorage.getItem(key), null);
  } finally { er.getSignatureStatuses = oldStatus; er.getBlockHeight = oldHeight; if (oldStorage === undefined) delete globalThis.localStorage; else globalThis.localStorage = oldStorage; }
});
