/**
 * `pnpm dev:tunnel`: the Vite dev server plus a Cloudflare quick tunnel, so the game can be opened
 * on a phone (or sent to someone) without being on the same network. Needs `cloudflared` on PATH;
 * no Cloudflare account is required for quick tunnels.
 */
import { spawn } from 'node:child_process';
import { createServer } from 'vite';

const TUNNEL_URL = /https:\/\/[a-z0-9-]+\.trycloudflare\.com/;

const server = await createServer({
  server: {
    host: true,
    // Vite rejects unknown Host headers; quick tunnels get a random *.trycloudflare.com name.
    allowedHosts: ['.trycloudflare.com'],
  },
});
await server.listen();
server.printUrls();

const address = server.httpServer?.address();
if (!address || typeof address === 'string') throw new Error('Vite did not report a port');
const base = server.config.base;

const tunnel = spawn(
  'cloudflared',
  ['tunnel', '--no-autoupdate', '--url', `http://localhost:${address.port}`],
  { stdio: ['ignore', 'pipe', 'pipe'] },
);

let announced = false;
const scan = (chunk: Buffer): void => {
  if (announced) return;
  const match = TUNNEL_URL.exec(chunk.toString());
  if (!match) return;
  announced = true;
  console.log(`\n  \x1b[1m\x1b[32m➜  Tunelis:\x1b[0m \x1b[36m${match[0]}${base}\x1b[0m`);
  console.log('     (atidaryk telefone; pirmas įkėlimas gali užtrukti kelias sekundes)\n');
};
tunnel.stdout.on('data', scan);
tunnel.stderr.on('data', scan);

tunnel.on('error', (err: NodeJS.ErrnoException) => {
  console.error(
    err.code === 'ENOENT'
      ? '\n  cloudflared nerastas. Įdiek: https://developers.cloudflare.com/cloudflare-one/connections/connect-networks/downloads/\n  Vietiniame tinkle veikia ir be jo – žr. „Network“ adresą aukščiau.\n'
      : `\n  cloudflared klaida: ${err.message}\n`,
  );
});
tunnel.on('exit', (code) => {
  if (!stopping)
    console.error(`\n  cloudflared baigė darbą (kodas ${code ?? '?'}); Vite vis dar veikia.\n`);
});

let stopping = false;
const stop = (): void => {
  if (stopping) return;
  stopping = true;
  tunnel.kill();
  void server.close().then(() => process.exit(0));
};
process.on('SIGINT', stop);
process.on('SIGTERM', stop);
