import { test } from 'node:test';
import assert from 'node:assert/strict';
import { PublicKey } from '@solana/web3.js';
import { er, send } from '../src/chain.js';

test('Solflare rollup action stops before requesting a wallet signature', async () => {
  let signRequests = 0;
  globalThis.window = {
    solflare: {
      isSolflare: true,
      publicKey: new PublicKey('11111111111111111111111111111111'),
      signTransaction() { signRequests++; },
    },
  };
  globalThis.localStorage = { getItem: () => 'solflare' };
  try {
    await assert.rejects(send(er, window.solflare.publicKey, []), /Solflare gameplay signing is currently unavailable/);
    assert.equal(signRequests, 0);
  } finally {
    delete globalThis.window;
    delete globalThis.localStorage;
  }
});
