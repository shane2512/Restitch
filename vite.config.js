import { defineConfig, loadEnv } from 'vite';
import { artworks } from './src/artworks.js';
import { fileURLToPath } from 'node:url';

export default defineConfig(({ mode }) => {
  const { VITE_SITE_URL: site } = loadEnv(mode, process.cwd(), 'VITE_');
  const origin = site ? new URL(site).origin : null;
  const localDemo = mode === 'local-demo' && origin === 'http://localhost:4173';
  if (site && ((!site.startsWith('https://') && !localDemo) || ![origin, origin + '/'].includes(site))) {
    throw new Error('VITE_SITE_URL must be the public HTTPS origin, or http://localhost:4173 in local-demo mode.');
  }
  return {
    build: { rollupOptions: { input: { main: fileURLToPath(new URL('./index.html', import.meta.url)), proof: fileURLToPath(new URL('./session-proof.html', import.meta.url)) } } },
    plugins: [{
      name: 'restitch-metadata',
      generateBundle() {
        if (!origin) return;
        for (const { title, image, metadata } of artworks) this.emitFile({
          type: 'asset',
          fileName: metadata,
          source: JSON.stringify({
            name: title,
            symbol: 'STITCH',
            description: `An edition of ${title} restored by two Restitch players on Solana devnet.`,
            image: origin + image,
          }),
        });
      },
    }],
  };
});
