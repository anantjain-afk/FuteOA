import {readFileSync} from 'node:fs';
import {organisations} from './config.mjs';

// DATABASE_URL selects a PostgreSQL server. Without it, PGlite runs PostgreSQL inside this process for local use and tests.
async function connect() {
  if (process.env.DATABASE_URL) {
    const {default:pg} = await import('pg');
    const pool = new pg.Pool({connectionString:process.env.DATABASE_URL,max:5,connectionTimeoutMillis:15000,idleTimeoutMillis:10000});
    // The host may close idle connections. The pool opens a new one for the next query.
    pool.on('error',error=>console.error('Idle database connection closed:',error.message));
    return {
      query:async(sql,params)=>(await pool.query(sql,params)).rows,
      close:()=>pool.end(),
      async transaction(fn) {
        const client = await pool.connect();
        let broken;
        try {
          await client.query('BEGIN');
          const result = await fn(async(sql,params)=>(await client.query(sql,params)).rows);
          await client.query('COMMIT');
          return result;
        } catch (error) {
          await client.query('ROLLBACK').catch(problem=>{broken = problem;});
          throw error;
        } finally { client.release(broken); }
      }
    };
  }
  const {PGlite} = await import('@electric-sql/pglite');
  const db = await PGlite.create(process.env.DESK_DB || undefined);
  return {
    query:async(sql,params)=>(await db.query(sql,params)).rows,
    close:()=>db.close(),
    transaction:fn=>db.transaction(tx=>fn(async(sql,params)=>params ? (await tx.query(sql,params)).rows : (await tx.exec(sql)).at(-1)?.rows ?? []))
  };
}
async function open() {
  const db = await connect();
  try {
    await db.transaction(async query => {
      await query("SELECT pg_advisory_xact_lock(hashtext('schema'))");
      await query(readFileSync('db/schema.sql','utf8'));
      for (const [id,org] of Object.entries(organisations)) if (org.firstVersion)
        await query("INSERT INTO versions(project,number,content,uploader) VALUES($1,1,$2,'seed') ON CONFLICT DO NOTHING",[id,readFileSync(org.firstVersion,'utf8')]);
    });
    return db;
  } catch (error) { await db.close().catch(()=>{}); throw error; }
}
// Next.js loads this module once per route bundle, so the connection is shared through globalThis.
// A failed connection is forgotten so the next request tries again.
function database() {
  return globalThis.deskDatabase ??= open().catch(error=>{globalThis.deskDatabase = undefined; throw error;});
}
export async function closeDatabase() {
  const db = await globalThis.deskDatabase;
  globalThis.deskDatabase = undefined;
  await db?.close();
}
export async function query(sql,params) {
  return (await database()).query(sql,params);
}
// Runs one organisation's writes one at a time, so version numbers, limits and approvals cannot race.
export async function transaction(project,fn) {
  return (await database()).transaction(async query => {
    await query('SELECT pg_advisory_xact_lock(hashtext($1))',['organisation:' + project]);
    return fn(query);
  });
}
