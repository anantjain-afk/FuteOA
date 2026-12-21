import {mkdirSync, writeFileSync, existsSync} from 'node:fs';
import {join} from 'node:path';
import {randomBytes} from 'node:crypto';
import {accounts} from '../lib/config.mjs';

const fixture = process.argv.includes('--fixture');
const dir = process.env.DESK_DIR || '.local';
mkdirSync(dir, {recursive:true, mode:0o700});
const credentials = join(dir, 'accounts.env');
if (!existsSync(credentials)) {
  const lines = Object.keys(accounts).map(id => id.replaceAll('-', '_').toUpperCase() + '_PASSWORD=' + randomBytes(18).toString('base64url'));
  writeFileSync(credentials, lines.join('\n') + '\n', {mode:0o600, flag:'wx'});
}
process.loadEnvFile(credentials);
process.env.DESK_DB = join(dir, fixture ? 'fixture.sqlite' : 'desk.sqlite');
process.env.DESK_PROVIDER = fixture ? 'fixture' : 'gemini';
process.env.NEXT_TELEMETRY_DISABLED = '1';
process.argv = [process.execPath, 'next', 'start', '-H', '127.0.0.1', '-p', process.env.PORT || '3100'];
console.log('Comparison provider:', fixture ? 'TEST FIXTURE (offline)' : 'Gemini');
await import('next/dist/bin/next');
