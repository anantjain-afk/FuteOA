import test from 'node:test';
import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {mkdtempSync, readFileSync, rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {parseEnv} from 'node:util';
import {once} from 'node:events';
import {setTimeout as delay} from 'node:timers/promises';
import {createServer} from 'node:net';

async function startDesk(t) {
  const dir = mkdtempSync(join(tmpdir(),'desk-test-'));
  const probe = createServer();
  probe.listen(0,'127.0.0.1');
  await once(probe,'listening');
  const port = probe.address().port;
  await new Promise(resolve=>probe.close(resolve));
  const server = spawn(process.execPath,['scripts/start.mjs','--fixture'],{
    env:{...process.env,DESK_DIR:dir,PORT:String(port)},stdio:['ignore','ignore','inherit']
  });
  const exited = once(server,'exit');
  t.after(async()=>{server.kill(); await exited; rmSync(dir,{recursive:true,force:true});});
  const base = 'http://127.0.0.1:' + port;
  for (let tries=0; tries<100; tries++) {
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
  return {post,login,get:(path,cookie)=>fetch(base+path,{headers:{cookie}})};
}
test('Direct requests enforce project membership and reviewer role',async t=>{
  const app = await startDesk(t);
  const beta = await app.login('beta-reviewer');
  assert.equal((await app.get('/api/projects/alpha',beta)).status,404);
  const designer = await app.login('alpha-designer');
  assert.equal((await app.post('/api/changes/1/decision',{decision:'approve',comment:'Reviewed'},designer)).status,403);
});
test('Cedar Heights uploads → fixture comparison → review → Marketing alert',async t=>{
  const {post,login,get} = await startDesk(t);
  const designer = await login('alpha-designer');
  const marketing = await login('alpha-marketing');
  const reviewer = await login('alpha-reviewer');
  const upload = file => post('/api/projects/alpha/versions',{file},designer);
  assert.equal((await upload(new File([''],'empty.txt'))).status,422);
  for (const n of [1,2]) {
    const name = 'alpha-v'+n+'.txt';
    const original = readFileSync('samples/'+name,'utf8');
    const res = await upload(new File([original],name));
    assert.equal(res.status,201);
    assert.deepEqual(await res.json(),{number:n});
    const history = await (await get('/api/projects/alpha',designer)).json();
    assert.equal(history.versions[0].content,original);
  }
  const compare = () => post('/api/projects/alpha/compare',{previous:'1',revised:'2'},designer);
  const summary = await (await compare()).json();
  assert.deepEqual(summary,{source:'Test fixture',count:3});
  await compare();
  const view = async cookie=>(await (await get('/api/projects/alpha',cookie)).json());
  const {changes} = await view(reviewer);
  assert.deepEqual(changes.map(c=>c.newValue),['terracotta','1,350 sqm','22 March 2027']);
  assert.equal((await view(marketing)).changes.length,0);
  const decide = (c,decision,comment)=>post('/api/changes/'+c.id+'/decision',{decision,comment},reviewer);
  const approved = await (await decide(changes[0],'approve','Confirmed terracotta in Cedar Heights V2.')).json();
  assert.deepEqual(approved,{changeId:1,status:'approved',alertedDepartments:['Marketing']});
  assert.equal((await decide(changes[0],'approve','Reviewed')).status,409);
  assert.equal((await decide(changes[1],'reject','Review the impact.')).status,200);
  const feed = await view(marketing);
  assert.equal(feed.changes.length,1);
  assert.equal(feed.changes[0].alert,'Marketing');
  const html = (await (await get('/',marketing)).text()).replaceAll('<!-- -->','');
  for (const expected of ['Marketing alerts','Approved changes','Update the project brochure.','terracotta','Test fixture']) assert.ok(html.includes(expected),'Rendered feed missing '+expected);
  console.log(JSON.stringify(summary));
  console.log(JSON.stringify(approved));
});
