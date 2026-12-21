import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {mkdtempSync, readFileSync, rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {parseEnv} from 'node:util';
import {once} from 'node:events';
import {setTimeout as delay} from 'node:timers/promises';
import {createServer} from 'node:net';
import {isolatedDatabase} from './database.mjs';

// Starts an isolated server in fixture mode with its own data directory.
export async function startDesk(t,env={}) {
  const dir = mkdtempSync(join(tmpdir(),'desk-test-'));
  const cleanup = [];
  const database = await isolatedDatabase(fn=>cleanup.push(fn));
  const probe = createServer();
  probe.listen(0,'127.0.0.1');
  await once(probe,'listening');
  const port = probe.address().port;
  await new Promise(resolve=>probe.close(resolve));
  const server = spawn(process.execPath,['scripts/start.mjs','--fixture'],{
    env:{...process.env,DESK_DIR:dir,PORT:String(port),TEST_DATABASE_URL:database,...env},stdio:['ignore','ignore','inherit']
  });
  const exited = once(server,'exit');
  t.after(async()=>{server.kill(); await exited; rmSync(dir,{recursive:true,force:true}); for (const fn of cleanup) await fn();});
  const base = 'http://127.0.0.1:' + port;
  for (let tries=0; tries<200; tries++) {
    if (server.exitCode !== null) throw new Error('Server exited before startup.');
    if (await fetch(base).then(r=>r.ok).catch(()=>false)) break;
    await delay(100);
  }
  const passwords = parseEnv(readFileSync(join(dir,'accounts.env'),'utf8'));
  async function post(path,body,cookie='') {
    const data = new FormData();
    for (const [k,v] of Object.entries(body)) data.set(k,v);
    return fetch(base+path,{method:'POST',body:data,headers:{cookie}});
  }
  async function login(account) {
    const result = await post('/api/login',{account,password:passwords[account.replaceAll('-','_').toUpperCase()+'_PASSWORD']});
    assert.equal(result.status,200);
    return result.headers.get('set-cookie').split(';')[0];
  }
  return {base,post,login,get:(path,cookie)=>fetch(base+path,{headers:{cookie}})};
}
