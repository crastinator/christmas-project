/**
 * `pnpm dev:tunnel`: the Vite dev server plus a Cloudflare quick tunnel, so the game can be opened
 * on a phone (or sent to someone) without being on the same network. Needs `cloudflared` on PATH;
 * no Cloudflare account is required for quick tunnels.
 */
import { spawn, type ChildProcess } from 'node:child_process';
import { createServer } from 'vite';

const TUNNEL_URL = /https:\/\/[a-z0-9-]+\.trycloudflare\.com/;
const URL_LOOKBEHIND = 256;
const TUNNEL_STOP_GRACE_MS = 1000;
let tunnel: ChildProcess | null = null;
let stopping = false;

const server = await createServer({
  plugins: [
    {
      name: 'dev-tunnel',
      closeServer({ reason }) {
        // Vite handles SIGTERM itself and exits as soon as this hook resolves.
        const child = tunnel;
        if (reason === 'restart' || child?.pid === undefined) return;
        stopping = true;
        if (child.exitCode !== null || child.signalCode !== null) return;

        return new Promise<void>((resolve) => {
          const forceStop = setTimeout(() => child.kill('SIGKILL'), TUNNEL_STOP_GRACE_MS);
          child.once('exit', () => {
            clearTimeout(forceStop);
            resolve();
          });
          child.kill();
        });
      },
    },
  ],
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

const child = spawn(
  'cloudflared',
  ['tunnel', '--no-autoupdate', '--url', `http://localhost:${address.port}`],
  { stdio: ['ignore', 'pipe', 'pipe'] },
);
tunnel = child;
process.once('exit', () => child.kill('SIGKILL'));

let announced = false;
const scanStream = (): ((chunk: Buffer) => void) => {
  let tail = '';
  return (chunk) => {
    if (announced) return;
    const output = tail + chunk.toString();
    tail = output.slice(-URL_LOOKBEHIND);
    const match = TUNNEL_URL.exec(output);
    if (!match) return;
    announced = true;
    console.log(`\n  \x1b[1m\x1b[32m➜  Tunelis:\x1b[0m \x1b[36m${match[0]}${base}\x1b[0m`);
    console.log('     (atidaryk telefone; pirmas įkėlimas gali užtrukti kelias sekundes)');
    console.log('     Adresas viešas – nesidalyk juo plačiai.\n');
  };
};
child.stdout.on('data', scanStream());
child.stderr.on('data', scanStream());

child.on('error', (err: NodeJS.ErrnoException) => {
  console.error(
    err.code === 'ENOENT'
      ? '\n  cloudflared nerastas. Įdiek: https://developers.cloudflare.com/cloudflare-one/connections/connect-networks/downloads/\n  Vietiniame tinkle veikia ir be jo – žr. „Network“ adresą aukščiau.\n'
      : `\n  cloudflared klaida: ${err.message}\n`,
  );
});
child.on('exit', (code) => {
  if (!stopping)
    console.error(`\n  cloudflared baigė darbą (kodas ${code ?? '?'}); Vite vis dar veikia.\n`);
});

process.on('SIGINT', () => {
  void server.close().then(() => process.exit(0));
});
