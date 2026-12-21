import {randomBytes} from 'node:crypto';

// With TEST_DATABASE_URL set, each caller gets its own schema on that server, removed afterwards.
// Otherwise returns an empty string and the app uses its in-process PostgreSQL.
export async function isolatedDatabase(after) {
  const server = process.env.TEST_DATABASE_URL;
  if (!server) return '';
  const {default:pg} = await import('pg');
  const schema = 'test_' + randomBytes(6).toString('hex');
  const run = async sql => {
    const client = new pg.Client({connectionString:server});
    await client.connect();
    try { await client.query(sql); } finally { await client.end(); }
  };
  await run('CREATE SCHEMA ' + schema);
  after(()=>run('DROP SCHEMA ' + schema + ' CASCADE'));
  const url = new URL(server);
  url.searchParams.set('options','-c search_path=' + schema);
  return url.href;
}
