import { Connection, PublicKey } from '@solana/web3.js';

const base = new Connection('https://api.devnet.solana.com', 'confirmed');
const er = new Connection('https://devnet-us.magicblock.app', 'confirmed');
const sessionProgram = new PublicKey('KeyspM2ssCJbqUhQ4k7sveSiY4WjnYsrXkC8oDbwde5');
const expectedGenesis = 'EtWTRABZaYq6iMfeYKouRu166VU2xqa1wcaWoxPkrZBG';
if (await base.getGenesisHash() !== expectedGenesis) throw new Error('Unexpected base cluster');
const info = async (connection, address) => {
  const account = await connection.getAccountInfo(address);
  return account && { owner: account.owner.toBase58(), executable: account.executable, data: account.data.toString('base64') };
};
const [baseProgram, erProgram] = await Promise.all([info(base, sessionProgram), info(er, sessionProgram)]);
console.log('Session program executable:', { base: baseProgram?.executable ?? false, er: erProgram?.executable ?? false });
if (process.argv[2]) {
  const token = new PublicKey(process.argv[2]);
  const [baseToken, erToken] = await Promise.all([info(base, token), info(er, token)]);
  console.log('Session token state:', {
    baseOwnedBySessionProgram: baseToken?.owner === sessionProgram.toBase58(),
    erOwnedBySessionProgram: erToken?.owner === sessionProgram.toBase58(),
    identicalData: !!baseToken && !!erToken && baseToken.data === erToken.data,
  });
  if (!baseToken || !erToken || baseToken.owner !== sessionProgram.toBase58() || erToken.owner !== baseToken.owner || baseToken.data !== erToken.data) process.exitCode = 1;
}
