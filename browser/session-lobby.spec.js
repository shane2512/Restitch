import { test, expect } from '@playwright/test';
import { createHash } from 'node:crypto';
import { Keypair, PublicKey } from '@solana/web3.js';

const program = new PublicKey('527WzSew41ubMfrxxpP8WdzVR6j7LJnjfHgMeF2M8vY');
const creator = Keypair.generate().publicKey, partner = Keypair.generate().publicKey;
const nonce = Buffer.alloc(16, 7);
const room = PublicKey.findProgramAddressSync([Buffer.from('room'), nonce], program)[0];
const data = Buffer.alloc(120);
createHash('sha256').update('account:Room').digest().copy(data, 0, 0, 8);
nonce.copy(data, 8); creator.toBuffer().copy(data, 24); partner.toBuffer().copy(data, 56);
data[88] = 1; data[89] = 1; data.writeInt16LE(6,90); data.writeInt16LE(-4,92); data.writeUInt16LE(330,94);

test('both isolated lobbies block start until Solflare authorizes', async ({ browser }) => {
  const desktop = await browser.newContext();
  const mobile = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
  try {
  for (const [context, account] of [[desktop, creator], [mobile, partner]]) {
  const page = await context.newPage();
  await page.addInitScript(address => {
    localStorage.setItem('restitch-wallet', 'solflare');
    const publicKey = { toBase58: () => address };
    window.solflare = { isSolflare: true, publicKey, connect: async () => ({ publicKey }), on: () => {} };
  }, account.toBase58());
  await page.route('https://api.devnet.solana.com/', async route => {
    const request = route.request().postDataJSON();
    if (request.method !== 'getAccountInfo') return route.fulfill({ json: { jsonrpc:'2.0', id:request.id, error:{code:-32601,message:'Unexpected RPC'} } });
    await route.fulfill({ json: { jsonrpc:'2.0', id:request.id, result:{context:{slot:1}, value:{data:[data.toString('base64'),'base64'], executable:false, lamports:1000000, owner:program.toBase58(), rentEpoch:0, space:data.length}} } });
  });
  await page.goto('/room/' + room.toBase58());
  if (context === mobile) expect(await page.evaluate(() => innerWidth)).toBe(390);
  await expect(page.getByRole('button', {name:'Authorize move session'})).toBeVisible();
  await page.getByRole('button', {name:'Start restoration'}).click();
  await expect(page.getByRole('status')).toContainText('Authorize your move session before starting');
  }
  } finally { await desktop.close(); await mobile.close(); }
});


test('a reloaded game offers a fresh session authorization', async ({ page }) => {
  await page.addInitScript(address => {
    localStorage.setItem('restitch-wallet', 'solflare');
    const publicKey = { toBase58: () => address };
    window.solflare = { isSolflare: true, publicKey, connect: async () => ({ publicKey }), on: () => {} };
  }, creator.toBase58());
  const live = Buffer.from(data); live[99] = 1;
  await page.route('https://devnet-us.magicblock.app/', async route => {
    const request = route.request().postDataJSON();
    if (request.method !== 'getAccountInfo') return route.fulfill({ json: { jsonrpc:'2.0', id:request.id, error:{code:-32601,message:'Unexpected RPC'} } });
    await route.fulfill({ json: { jsonrpc:'2.0', id:request.id, result:{context:{slot:1}, value:{data:[live.toString('base64'),'base64'], executable:false, lamports:1000000, owner:program.toBase58(), rentEpoch:0, space:live.length}} } });
  });
  await page.goto('/room/' + room.toBase58() + '/play');
  await expect(page.getByRole('button', {name:'Authorize or renew session'})).toBeVisible();
  await page.reload();
  await expect(page.getByRole('button', {name:'Authorize or renew session'})).toBeVisible();
});

test('aligned game requires a session before finalization', async ({ page }) => {
  await page.addInitScript(address => {
    localStorage.setItem('restitch-wallet', 'solflare');
    const publicKey = { toBase58: () => address };
    window.solflare = { isSolflare: true, publicKey, connect: async () => ({ publicKey }), on: () => {} };
  }, creator.toBase58());
  const aligned = Buffer.alloc(128); data.copy(aligned, 0, 0, 98);
  aligned.writeInt16LE(0, 90); aligned.writeInt16LE(0, 92); aligned.writeUInt16LE(0, 94);
  aligned[96] = 1; aligned[97] = 1; aligned[98] = 1; aligned.writeBigInt64LE(100n, 99); aligned[107] = 1;
  const clock = Buffer.alloc(40); clock.writeBigInt64LE(103n, 32);
  await page.route('https://devnet-us.magicblock.app/', async route => {
    const request = route.request().postDataJSON();
    if (request.method !== 'getAccountInfo') return route.fulfill({ json: {jsonrpc:'2.0', id:request.id, error:{code:-32601,message:'Unexpected RPC'}} });
    const isClock = request.params[0] === 'SysvarC1ock11111111111111111111111111111111';
    const value = isClock ? clock : aligned;
    await route.fulfill({json:{jsonrpc:'2.0',id:request.id,result:{context:{slot:1},value:{data:[value.toString('base64'),'base64'],executable:false,lamports:1000000,owner:program.toBase58(),rentEpoch:0,space:value.length}}}});
  });
  await page.goto('/room/' + room.toBase58() + '/play');
  await expect(page.getByRole('button', {name:'Confirm restoration'})).toBeVisible({timeout:10000});
  await page.getByRole('button', {name:'Confirm restoration'}).click();
  await expect(page.locator('#status')).toContainText('This tab has no session');
});

test('results requires a fresh session before settlement after a reload', async ({ page }) => {
  await page.addInitScript(address => {
    localStorage.setItem('restitch-wallet', 'solflare');
    const publicKey = { toBase58: () => address };
    window.solflare = { isSolflare: true, publicKey, connect: async () => ({ publicKey }), on: () => {} };
  }, creator.toBase58());
  const delegated = new PublicKey('DELeGGvXpWV2fqJUhqcF5ZSYMS4JTLjteaAMARRSaeSh');
  const baseData = Buffer.from(data); baseData[99] = 1;
  const erData = Buffer.from(data); erData[99] = 2;
  for (const [url, payload, owner] of [['https://api.devnet.solana.com/', baseData, delegated], ['https://devnet-us.magicblock.app/', erData, program]]) {
    await page.route(url, async route => {
      const request = route.request().postDataJSON();
      if (request.method !== 'getAccountInfo') return route.fulfill({json:{jsonrpc:'2.0',id:request.id,error:{code:-32601,message:'Unexpected RPC'}}});
      await route.fulfill({json:{jsonrpc:'2.0',id:request.id,result:{context:{slot:1},value:{data:[payload.toString('base64'),'base64'],executable:false,lamports:1000000,owner:owner.toBase58(),rentEpoch:0,space:payload.length}}}});
    });
  }
  await page.goto('/room/' + room.toBase58() + '/result');
  await expect(page.getByRole('heading', {name:'Restored · settlement pending'})).toBeVisible();
  await expect(page.getByRole('button', {name:'Authorize or renew session'})).toBeVisible();
  await expect(page.getByRole('button', {name:'Settle on Solana'})).toHaveCount(0);
});

test('lobby-to-game navigation preserves in-page memory', async ({ page }) => {
  await page.addInitScript(address => {
    localStorage.setItem('restitch-wallet', 'solflare');
    window.__sessionTestSentinel = 'still-in-memory';
    const publicKey = { toBase58: () => address };
    window.solflare = { isSolflare: true, publicKey, connect: async () => ({ publicKey }), on: () => {} };
  }, creator.toBase58());
  const delegation = new PublicKey('DELeGGvXpWV2fqJUhqcF5ZSYMS4JTLjteaAMARRSaeSh');
  const live = Buffer.from(data); live[99] = 1;
  let started = false;
  for (const url of ['https://api.devnet.solana.com/', 'https://devnet-us.magicblock.app/']) {
    await page.route(url, async route => {
      const request = route.request().postDataJSON();
      if (request.method !== 'getAccountInfo') return route.fulfill({json:{jsonrpc:'2.0',id:request.id,error:{code:-32601,message:'Unexpected RPC'}}});
      const isBase = url.includes('api.devnet');
      const payload = isBase && !started ? data : live;
      const owner = isBase && started ? delegation : program;
      await route.fulfill({json:{jsonrpc:'2.0',id:request.id,result:{context:{slot:1},value:{data:[payload.toString('base64'),'base64'],executable:false,lamports:1000000,owner:owner.toBase58(),rentEpoch:0,space:payload.length}}}});
    });
  }
  await page.goto('/room/' + room.toBase58());
  await expect(page.getByRole('heading', {name:'Room lobby'})).toBeVisible();
  started = true;
  await expect(page.getByRole('heading', {name:'Restore the seam'})).toBeVisible({timeout:10000});
  expect(await page.evaluate(() => window.__sessionTestSentinel)).toBe('still-in-memory');
  await expect(page).toHaveURL(/\/play$/);
});
