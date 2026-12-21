import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {startDesk} from './support/desk.mjs';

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
test('Oversized, malformed and cross-site requests get clear refusals',async t=>{
  const {base,login} = await startDesk(t);
  const cookie = await login('alpha-designer');
  const url = base+'/api/projects/alpha/versions';
  // A stream has no Content-Length, so only counting the bytes can stop it.
  const body = new ReadableStream({pull(c){c.enqueue(new Uint8Array(20000));}});
  const oversized = await fetch(url,{method:'POST',body,duplex:'half',headers:{cookie,'content-type':'multipart/form-data; boundary=x'}})
    .then(r=>r.status,()=>'connection closed');
  assert.ok([413,'connection closed'].includes(oversized),String(oversized));
  assert.equal((await fetch(url,{method:'POST',body:'not a form',headers:{cookie}})).status,400);
  for (const origin of ['null','https://example.com'])
    assert.equal((await fetch(url,{method:'POST',body:new FormData(),headers:{cookie,origin}})).status,403);
  assert.equal((await fetch(base+'/api/projects/alpha',{headers:{cookie}})).status,200);
});
