import { test, expect } from '@playwright/test';
import { createHash } from 'node:crypto';
import { PublicKey } from '@solana/web3.js';

test('the same selected print appears at creation, in two lobbies, in play and on results', async ({browser, page}) => {
  const program = new PublicKey('527WzSew41ubMfrxxpP8WdzVR6j7LJnjfHgMeF2M8vY');
  const nonce = Buffer.alloc(16, 33);
  const room = PublicKey.findProgramAddressSync([Buffer.from('room'),nonce], program)[0];
  const data = Buffer.alloc(121);
  createHash('sha256').update('account:Room').digest().copy(data,0,0,8);
  nonce.copy(data,8);
  program.toBuffer().copy(data,24);
  room.toBuffer().copy(data,56);
  data[120]=5;
  const mobile=await browser.newPage({viewport:{width:390,height:844},isMobile:true,hasTouch:true});
  try {
    await page.goto('/');
    await page.locator('.choices a[href="#play"]').click();
    await page.getByRole('radio',{name:'Skywhale'}).check();
    await expect(page.locator('#play figcaption')).toHaveText('Skywhale');
    await expect(page.locator('#play figure img')).toHaveAttribute('src','/art/art5.webp');
    for (const client of [page,mobile]) {
      await client.routeWebSocket(/magicblock/, socket => socket.close());
      await client.route(/^https:\/\/(api.devnet.solana.com|devnet-us.magicblock.app)\//, route => {
        const {id}=route.request().postDataJSON();
        return route.fulfill({json:{jsonrpc:'2.0',id,result:{context:{slot:1},value:{
          data:[data.toString('base64'),'base64'],owner:program.toBase58(),executable:false,lamports:1000000,rentEpoch:0
        }}}});
      });
      await client.goto(new URL('/room/'+room.toBase58(), page.url()).href);
      await expect(client.locator('figcaption')).toHaveText('Skywhale');
    }
    data[99]=1;
    await page.goto('/room/'+room.toBase58()+'/play');
    await expect(page.locator('.fragment')).toHaveCSS('background-image',/art5.webp/);
    data[99]=2;
    await page.goto('/room/'+room.toBase58()+'/result');
    await expect(page.locator('figcaption')).toHaveText('Skywhale');
    await expect(page.locator('#results li')).toHaveCount(2);
  } finally {await mobile.close();}
});
