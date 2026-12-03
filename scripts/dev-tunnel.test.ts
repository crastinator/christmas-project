import { spawn } from 'node:child_process';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { constants, tmpdir } from 'node:os';
import { delimiter, join } from 'node:path';
import { expect, test, vi } from 'vitest';

test.skipIf(process.platform === 'win32')(
  'announces a split tunnel URL and waits for cloudflared to exit on SIGTERM',
  async () => {
    const dir = await mkdtemp(join(tmpdir(), 'dev-tunnel-'));
    const childPid = join(dir, 'child-pid');
    const stopped = join(dir, 'stopped');
    await writeFile(
      join(dir, 'cloudflared'),
      String.raw`#!/usr/bin/env node
const { writeFileSync } = require('node:fs');
writeFileSync(process.env.TUNNEL_TEST_PID, String(process.pid));
process.on('SIGTERM', () => setTimeout(() => {
  writeFileSync(process.env.TUNNEL_TEST_STOPPED, 'stopped');
  process.exit(0);
}, 200));
process.stdout.write('https://split-tunnel.try');
setTimeout(() => process.stderr.write('https://other.try'), 100);
setTimeout(() => process.stdout.write('cloudflare.com\n'), 200);
setInterval(() => {}, 1000);
`,
      { mode: 0o755 },
    );

    const runner = spawn(process.execPath, ['scripts/dev-tunnel.ts'], {
      env: {
        ...process.env,
        PATH: `${dir}${delimiter}${process.env.PATH ?? ''}`,
        TUNNEL_TEST_PID: childPid,
        TUNNEL_TEST_STOPPED: stopped,
      },
      stdio: ['ignore', 'pipe', 'pipe'],
    });
    let output = '';
    runner.stdout.setEncoding('utf8').on('data', (chunk: string) => (output += chunk));
    runner.stderr.setEncoding('utf8').on('data', (chunk: string) => (output += chunk));
    try {
      await vi.waitFor(
        () => {
          expect(output).toContain('https://split-tunnel.trycloudflare.com/');
          expect(output).toContain('Adresas viešas');
        },
        { timeout: 5000 },
      );
      runner.kill('SIGTERM');
      await vi.waitFor(
        () => {
          expect(runner.exitCode).toBe(128 + constants.signals.SIGTERM);
        },
        { timeout: 3000 },
      );
      await expect(readFile(stopped, 'utf8')).resolves.toBe('stopped');
    } finally {
      runner.kill('SIGKILL');
      const pid = await readFile(childPid, 'utf8').catch(() => undefined);
      if (pid) {
        try {
          process.kill(Number(pid), 'SIGKILL');
        } catch {
          // The tunnel normally exits before cleanup.
        }
      }
      await rm(dir, { recursive: true, force: true });
    }
  },
  10_000,
);
