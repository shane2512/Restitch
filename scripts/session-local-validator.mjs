import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { mkdtemp, writeFile } from 'node:fs/promises';
import { spawn } from 'node:child_process';
import { createServer } from 'node:net';
import { setTimeout as delay } from 'node:timers/promises';
import { Connection, Keypair, LAMPORTS_PER_SOL, PublicKey, SystemProgram, Transaction, sendAndConfirmTransaction } from '@solana/web3.js';

const metadataElf = process.env.RESTITCH_TEST_METADATA_ELF;
const validator = process.env.RESTITCH_TEST_VALIDATOR;
const elf = process.env.RESTITCH_TEST_ELF;
const tempRoot = process.env.RESTITCH_TEST_TMP;
assert.ok(validator && elf && tempRoot, 'Set RESTITCH_TEST_VALIDATOR, RESTITCH_TEST_ELF and RESTITCH_TEST_TMP.');
process.env.VITE_PROGRAM_ID = process.env.RESTITCH_TEST_PROGRAM_ID || '6LeuwacNZGE3EKxWwKJ6dCCDX2TnaCVY3Z2ag2Wccqfv';
process.env.VITE_SESSION_PROGRAM_ID = process.env.VITE_PROGRAM_ID;
const { createInstructions, readRoom, instruction, signer, readonly, writable, program, MAGIC_PROGRAM_ID, MAGIC_CONTEXT_ID } = await import('../src/chain.js');
const { tokenAddress, scopeAddress, SESSION_PROGRAM, sessionCompletionInstruction } = await import('../src/sessions.js');
const authority = Keypair.generate(), temporary = Keypair.generate(), expired = Keypair.generate(), outsider = Keypair.generate();
const otherPlayer = Keypair.generate().publicKey;
const delegated = new PublicKey('DELeGGvXpWV2fqJUhqcF5ZSYMS4JTLjteaAMARRSaeSh');
const discriminator = name => createHash('sha256').update('account:' + name).digest().subarray(0, 8);
const roomKey = nonce => PublicKey.findProgramAddressSync([Buffer.from('room'), nonce], program)[0];
const nonceA = Buffer.alloc(16, 11), nonceB = Buffer.alloc(16, 12), nonceC = Buffer.alloc(16, 13), nonceD = Buffer.alloc(16, 14);
const completedRoom = roomKey(nonceA), recoveryRoom = roomKey(nonceB), earlyRoom = roomKey(nonceC), wrongOwnerRoom = roomKey(nonceD), wrongPdaRoom = Keypair.generate().publicKey;
const scope = (room, who) => scopeAddress(room, who.publicKey);
const token = who => tokenAddress(authority.publicKey, who.publicKey);
function roomData(nonce, hold) {
  const data = Buffer.alloc(120); discriminator('Room').copy(data); nonce.copy(data, 8);
  authority.publicKey.toBuffer().copy(data,24); otherPlayer.toBuffer().copy(data,56);
  data[88]=1; data[89]=1; data[96]=1; data[97]=1;
  data.writeInt16LE(0,90); data.writeInt16LE(0,92); data.writeUInt16LE(0,94);
  if (hold) { data[98]=1; data.writeBigInt64LE(100n,99); data[107]=1; data[118]=1; data[119]=1; }
  else { data[98]=0; data[99]=1; data[110]=1; data[111]=1; }
  return data;
}
function scopeData(room, who) {
  const data=Buffer.alloc(105); discriminator('MoveSession').copy(data); room.toBuffer().copy(data,8);
  authority.publicKey.toBuffer().copy(data,40); who.publicKey.toBuffer().copy(data,72); data[104]=0; return data;
}
function tokenData(who, until) {
  const data=Buffer.alloc(144); discriminator('SessionTokenV2').copy(data); authority.publicKey.toBuffer().copy(data,8);
  program.toBuffer().copy(data,40); who.publicKey.toBuffer().copy(data,72); authority.publicKey.toBuffer().copy(data,104);
  data.writeBigInt64LE(BigInt(until),136); return data;
}
const dir = await mkdtemp(tempRoot + '/restitch-session-validator-');
const fixtures = [];
async function fixture(address, owner, data) {
  const path = `${dir}/account-${fixtures.length}.json`;
  await writeFile(path, JSON.stringify({pubkey:address.toBase58(),account:{lamports:1000000000,data:[data.toString('base64'),'base64'],owner:owner.toBase58(),executable:false,rentEpoch:0,space:data.length}}));
  fixtures.push('--account',address.toBase58(),path);
}
const now = Math.floor(Date.now()/1000);
await fixture(completedRoom,program,roomData(nonceA,true));
await fixture(recoveryRoom,delegated,roomData(nonceB,false));
await fixture(earlyRoom,program,roomData(nonceC,false));
await fixture(wrongOwnerRoom,SystemProgram.programId,roomData(nonceD,false));
await fixture(wrongPdaRoom,delegated,roomData(nonceB,false));
await fixture(scope(completedRoom,temporary),program,scopeData(completedRoom,temporary));
await fixture(scope(earlyRoom,temporary),program,scopeData(earlyRoom,temporary));
await fixture(scope(completedRoom,expired),program,scopeData(completedRoom,expired));
await fixture(token(temporary),SESSION_PROGRAM,tokenData(temporary,now+1800));
await fixture(token(expired),SESSION_PROGRAM,tokenData(expired,now-60));
await fixture(MAGIC_CONTEXT_ID,SystemProgram.programId,Buffer.alloc(0));
const port = 18899;
for (const candidate of [port, port + 1, 18990, 18995]) {
  const server = createServer();
  await new Promise((resolve, reject) => { server.once('error', reject); server.listen(candidate, '127.0.0.1', resolve); });
  await new Promise((resolve, reject) => server.close(error => error ? reject(error) : resolve()));
}
const connection = new Connection(`http://127.0.0.1:${port}`, 'confirmed');
const args=['--ledger',`${dir}/ledger`,'--rpc-port',String(port),'--faucet-port','18990','--gossip-port','18995','--dynamic-port-range','19000-19500','--bind-address','127.0.0.1','--mint',authority.publicKey.toBase58(),'--bpf-program',program.toBase58(),elf,'--bpf-program',MAGIC_PROGRAM_ID.toBase58(),elf,...fixtures,'--quiet'];
if (metadataElf) args.push('--bpf-program', 'metaqbxxUerdq28cj1RbAWkYQm3ybzjb6a8bt518x1s', metadataElf);
const child=spawn(validator,args,{stdio:'ignore'});
let ready=false;
try {
  for(let i=0;i<80;i++){if(child.exitCode!==null) throw Error(`Local validator exited ${child.exitCode}`);try{await connection.getVersion();ready=true;break}catch{await delay(500)}}
  assert.ok(ready,'Local validator did not start; check ports and disk space.');
  const loaded = await connection.getAccountInfo(completedRoom);
  assert.ok(loaded?.owner.equals(program) && loaded.data.equals(roomData(nonceA, true)), 'Unexpected local validator or fixture.');
  async function fund(who){const signature=await connection.requestAirdrop(who.publicKey,LAMPORTS_PER_SOL);const latest=await connection.getLatestBlockhash();await connection.confirmTransaction({signature,...latest},'confirmed');}
  await fund(temporary); await fund(expired); await fund(outsider);
  async function send(ix, signers) { return sendAndConfirmTransaction(connection,new Transaction().add(await ix),signers,{commitment:'confirmed'}); }
  async function rejected(label,fn,code){try{await fn();throw Error(`${label} unexpectedly succeeded`)}catch(error){const logs=error.logs || await error.getLogs?.(connection) || [];const details=[error.message,...logs].join(' ');assert.match(details,code,`${label}: ${error.message}`);console.log(`PASS ${label}`)}}
  assert.equal((await readRoom(completedRoom.toBase58(),connection)).artwork,0);
  const newNonce = Buffer.alloc(16, 27), newRoom = roomKey(newNonce);
  const [,choose] = await createInstructions(newRoom,authority.publicKey,newNonce,12);
  const invalid = await instruction('create_artwork', choose.keys, Buffer.concat([newNonce,Buffer.of(255)]));
  await rejected('out-of-range artwork',()=>send(invalid,[authority]),/Bounds/);
  await send(choose,[authority]);
  assert.equal((await readRoom(newRoom.toBase58(),connection)).artwork,12);
  await send(instruction('ready',[signer(authority.publicKey),writable(newRoom)]),[authority]);
  assert.equal((await readRoom(newRoom.toBase58(),connection)).artwork,12);
  console.log('PASS selected artwork and legacy room decoding');
  if (metadataElf) {
    const nonce = Buffer.alloc(16, 28), room = roomKey(nonce);
    const actions = await createInstructions(room, authority.publicKey, nonce, 5);
    const tx = new Transaction().add(...actions);
    await sendAndConfirmTransaction(connection, tx, [authority], {commitment:'confirmed'});
    for (const [slot, ix] of actions.slice(2).entries()) {
      const metadata = await connection.getAccountInfo(ix.keys[4].pubkey);
      assert.ok(metadata.owner.equals(ix.keys[7].pubkey));
      assert.ok(metadata.data.includes(Buffer.from(`Skywhale #0${slot+1}/02`)));
      assert.ok(metadata.data.includes(Buffer.from(`/edition-5.json#${room}/${slot+1}`)));
      const mint = (await connection.getParsedAccountInfo(ix.keys[2].pubkey)).value.data.parsed.info;
      assert.equal(mint.supply, '1');
      assert.equal(mint.mintAuthority, null);
    }
    console.log('PASS Skywhale room and two fixed-supply mints with distinct Metaplex names and URIs');
  }
  const session = (room, who) => ({room,authority:authority.publicKey,ephemeral:who,token:token(who),scope:scope(room,who)});
  await rejected('premature finalize',()=>send(sessionCompletionInstruction('finalize',session(earlyRoom,temporary)),[temporary]),/Hold|0x1779/);
  await rejected('expired token',()=>send(sessionCompletionInstruction('finalize',session(completedRoom,expired)),[expired]),/InvalidSession|0x177d/);
  const forged = {...session(completedRoom,temporary),ephemeral:outsider};
  await rejected('wrong signer',()=>send(sessionCompletionInstruction('finalize',forged),[outsider]),/ConstraintSeeds|0x7d6/);
  await rejected('premature settlement',()=>send(sessionCompletionInstruction('settle',session(earlyRoom,temporary)),[temporary]),/Unsettled|0x177b/);
  async function recoveryInstruction(room, who) {
    return instruction('authorize_move_session',[signer(who.publicKey),readonly(room),{...readonly(temporary.publicKey),isSigner:true},readonly(token(temporary)),writable(scope(room,temporary)),readonly(SystemProgram.programId)]);
  }
  await rejected('third-wallet recovery',()=>send(recoveryInstruction(recoveryRoom,outsider),[outsider,temporary]),/WrongWallet|0x1773/);
  await rejected('wrong room owner recovery',()=>send(recoveryInstruction(wrongOwnerRoom,authority),[authority,temporary]),/WrongStage|0x1770/);
  await rejected('wrong room PDA recovery',()=>send(recoveryInstruction(wrongPdaRoom,authority),[authority,temporary]),/InvalidSession|0x177d/);
  const recoveredScope=scope(recoveryRoom,temporary);
  await send(recoveryInstruction(recoveryRoom,authority),[authority,temporary]);
  const recovered=await connection.getAccountInfo(recoveredScope);assert.ok(recovered?.owner.equals(program));assert.equal(recovered.data[104],0);console.log('PASS delegated room session reauthorization');
  await send(sessionCompletionInstruction('finalize',session(completedRoom,temporary)),[temporary]);
  const final=await connection.getAccountInfo(completedRoom);assert.equal(final.data[107],2);console.log('PASS authorized finalization after hold');
  await rejected('repeat finalization',()=>send(sessionCompletionInstruction('finalize',session(completedRoom,temporary)),[temporary]),/WrongStage|0x1770/);
  console.log('Local validator only: successful MagicBlock settlement and live wallet behavior are not tested.');
} finally { connection._rpcWebSocket.close(); child.kill('SIGTERM'); }
