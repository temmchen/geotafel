// Startet den Kopplungs-Server lokal (wrangler dev --local als Kindprozess) auf einem freien Port.
// Kein Konto, kein Netz: Speicher liegt in einem Wegwerf-Ordner.
import { spawn } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { createServer } from 'node:net';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const serverOrdner = join(dirname(fileURLToPath(import.meta.url)), '..', '..');

function freierPort() {
  return new Promise((ok, fehler) => {
    const s = createServer();
    s.listen(0, '127.0.0.1', () => {
      const { port } = s.address();
      s.close(() => ok(port));
    });
    s.on('error', fehler);
  });
}

/**
 * @param {Record<string,string>} vars  Umgebungsvariablen des Workers (überschreiben .dev.vars)
 */
export async function starteServer(vars = {}) {
  const port = await freierPort();
  const inspektor = await freierPort();
  const speicher = mkdtempSync(join(tmpdir(), 'geotafel-test-'));
  const alle = {
    EINLADUNG: 'test-einladung-nur-lokal',
    RP_ID: 'localhost',
    JURISDICTION: '', // lokal nicht umgesetzt
    ...vars,
  };
  const args = [
    'wrangler', 'dev', '--local', '--ip', '127.0.0.1', '--port', String(port),
    '--inspector-port', String(inspektor), '--persist-to', speicher,
    '--show-interactive-dev-session=false', '--log-level', process.env.TESTLOG || 'error',
  ];
  for (const [k, v] of Object.entries(alle)) args.push('--var', `${k}:${v}`);
  const kind = spawn('npx', args, {
    cwd: serverOrdner,
    detached: true,
    stdio: ['ignore', 'pipe', 'pipe'],
    env: { ...process.env, WRANGLER_SEND_METRICS: 'false', WRANGLER_HIDE_BANNER: 'true', CI: '1' },
  });
  let fehlerText = '';
  kind.stdout.on('data', (d) => { if (process.env.TESTLOG) process.stderr.write(d); });
  kind.stderr.on('data', (d) => { fehlerText += d; if (process.env.TESTLOG) process.stderr.write(d); });

  const basis = `http://127.0.0.1:${port}`;
  const start = Date.now();
  for (;;) {
    try {
      const r = await fetch(basis + '/api/status');
      if (r.ok) break;
    } catch { /* noch nicht bereit */ }
    if (Date.now() - start > 60_000) {
      beenden();
      throw new Error('Server startet nicht: ' + fehlerText.slice(0, 500));
    }
    await new Promise((r) => setTimeout(r, 250));
  }

  function beenden() {
    try { process.kill(-kind.pid, 'SIGTERM'); } catch { /* schon beendet */ }
    try { rmSync(speicher, { recursive: true, force: true }); } catch { /* egal */ }
  }
  process.on('exit', beenden);
  return { basis, ws: basis.replace('http', 'ws'), port, beenden };
}

let zaehler = 0;
/** Eine frische „Absender-IP“ je Test (lokal wird CF-Connecting-IP einfach durchgereicht). */
export function neueIp() {
  zaehler += 1;
  return `10.${process.pid % 250}.${Math.floor(zaehler / 250) % 250}.${zaehler % 250}`;
}
