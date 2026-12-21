import {mkdirSync, appendFileSync, readFileSync, existsSync} from 'node:fs';
import {join} from 'node:path';
import {randomBytes} from 'node:crypto';
import {parseEnv} from 'node:util';
import {accounts, passwordName} from '../lib/config.mjs';

const fixture = process.argv.includes('--fixture');
const dir = process.env.DESK_DIR || '.local';
mkdirSync(dir, {recursive:true, mode:0o700});
const credentials = join(dir, 'accounts.env');
// Accounts added to the configuration later still receive a password. Existing ones are untouched.
const known = {...(existsSync(credentials) ? parseEnv(readFileSync(credentials,'utf8')) : {}), ...process.env};
const missing = Object.keys(accounts).map(passwordName).filter(name => !known[name]);
if (missing.length) appendFileSync(credentials, missing.map(name => name + '=' + randomBytes(18).toString('base64url') + '\n').join(''), {mode:0o600});
if (existsSync(credentials)) process.loadEnvFile(credentials);
// Next.js reads .env later and keeps values that already exist, so fixture data never reaches the shared database.
if (fixture) process.env.DATABASE_URL = process.env.TEST_DATABASE_URL ?? '';
process.env.DESK_DB = join(dir, fixture ? 'fixture-db' : 'desk-db');
process.env.DESK_PROVIDER = fixture ? 'fixture' : 'gemini';
process.env.NEXT_TELEMETRY_DISABLED = '1';
process.argv = [process.execPath, 'next', 'start', '-H', process.env.HOST || '127.0.0.1', '-p', process.env.PORT || '3100'];
console.log('Comparison provider:', fixture ? 'TEST FIXTURE (offline)' : 'Gemini');
await import('next/dist/bin/next');
