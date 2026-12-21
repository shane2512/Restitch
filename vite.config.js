import { defineConfig, loadEnv } from 'vite';

export default defineConfig(({ mode }) => {
  const { VITE_SITE_URL: site } = loadEnv(mode, process.cwd(), 'VITE_');
  const origin = site ? new URL(site).origin : null;
  const localDemo = mode === 'local-demo' && origin === 'http://localhost:4173';
  if (site && ((!site.startsWith('https://') && !localDemo) || ![origin, origin + '/'].includes(site))) {
    throw new Error('VITE_SITE_URL must be the public HTTPS origin, or http://localhost:4173 in local-demo mode.');
  }
  return {
    plugins: [{
      name: 'restitch-metadata',
      generateBundle() {
        if (!origin) return;
        this.emitFile({
          type: 'asset',
          fileName: 'edition.json',
          source: JSON.stringify({
            name: 'Tideline',
            symbol: 'STITCH',
            description: 'An edition of Tideline restored by two Restitch players on Solana devnet.',
            image: origin + '/tideline.jpg',
          }),
        });
      },
    }],
  };
});
