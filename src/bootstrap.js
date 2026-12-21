import { Buffer } from 'buffer';

globalThis.Buffer ??= Buffer;
void import('./app.js');
