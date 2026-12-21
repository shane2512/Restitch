import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Keypair, Transaction } from '@solana/web3.js';
import {
  ASSOCIATED_TOKEN_PROGRAM_ID, DELEGATION_PROGRAM_ID, MAGIC_CONTEXT_ID, MAGIC_PROGRAM_ID, TOKEN_PROGRAM_ID,
  delegationRecordPdaFromDelegatedAccount, delegationMetadataPdaFromDelegatedAccount,
  delegateBufferPdaFromDelegatedAccountAndOwnerProgram,
} from '@magicblock-labs/ephemeral-rollups-sdk';

process.env.VITE_PROGRAM_ID = '6LeuwacNZGE3EKxWwKJ6dCCDX2TnaCVY3Z2ag2Wccqfv';
const { createInstructions, pda, edition, claimInstruction, startInstruction, settleInstruction, program } =
  await import('../src/chain.js');

test('room and both editions fit in one ordinary wallet transaction', async () => {
  const payer = Keypair.generate().publicKey;
  const nonce = Buffer.alloc(16, 23);
  const room = pda(Buffer.from('room'), nonce);
  const instructions = await createInstructions(room, payer, nonce);
  assert.equal(instructions.length, 4);
  assert.ok(instructions[2].keys[2].pubkey.equals(edition(room, 0)));
  assert.ok(instructions[3].keys[2].pubkey.equals(edition(room, 1)));
  assert.ok(!edition(room, 0).equals(edition(room, 1)));
  const tx = new Transaction({ feePayer: payer, recentBlockhash: Keypair.generate().publicKey.toBase58() });
  tx.add(...instructions);
  assert.ok(tx.serialize({ requireAllSignatures: false }).length <= 1232);
  assert.equal(tx.compileMessage().header.numRequiredSignatures, 1);
});

test('start and claim put the room, mint and network guard in the program account order', async () => {
  const payer = Keypair.generate().publicKey;
  const nonce = Buffer.alloc(16, 41);
  const room = pda(Buffer.from('room'), nonce);
  const start = await startInstruction({ nonce, id: room }, payer);
  assert.ok(start.keys[1].pubkey.equals(delegateBufferPdaFromDelegatedAccountAndOwnerProgram(room, program)));
  assert.ok(start.keys[2].pubkey.equals(delegationRecordPdaFromDelegatedAccount(room)));
  assert.ok(start.keys[3].pubkey.equals(delegationMetadataPdaFromDelegatedAccount(room)));
  assert.ok(start.keys[4].pubkey.equals(room));
  assert.ok(start.keys[6].pubkey.equals(DELEGATION_PROGRAM_ID));
  assert.deepEqual(start.data.subarray(8), nonce);
  const claim = await claimInstruction(room, payer, 1);
  assert.ok(claim.keys[2].pubkey.equals(edition(room, 1)));
  assert.ok(claim.keys[5].pubkey.equals(MAGIC_CONTEXT_ID));
  assert.ok(claim.keys[6].pubkey.equals(TOKEN_PROGRAM_ID));
  assert.ok(claim.keys[7].pubkey.equals(ASSOCIATED_TOKEN_PROGRAM_ID));
  assert.ok((await settleInstruction(room, payer)).keys[2].pubkey.equals(MAGIC_PROGRAM_ID));
});
