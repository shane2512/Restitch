import { Buffer } from 'buffer';

globalThis.Buffer ??= Buffer;
window.addEventListener('pageshow', event => {
  if (event.persisted) location.reload();
});
void import('./app.js');
