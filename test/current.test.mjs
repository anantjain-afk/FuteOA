import test from 'node:test';
import assert from 'node:assert/strict';
import {useSimulatedGemini,sample,proposal,reply} from './support/gemini.mjs';
import {addVersion,decideChange,projectView} from '../lib/store.mjs';
import {query} from '../lib/db.mjs';
import {compareVersions} from '../lib/compare.mjs';

await useSimulatedGemini();
const designer = {id:'alpha-designer',role:'Designer',project:'alpha'};
const reviewer = {id:'alpha-reviewer',role:'Reviewer',project:'alpha'};
const marketing = {id:'alpha-marketing',role:'Marketing',project:'alpha'};
const current = async()=>(await projectView(marketing)).current.map(c=>c.value);
const change = async id=>(await projectView(reviewer)).changes.find(c=>c.id===id);
const alerts = async()=>(await query('SELECT COUNT(*)::int AS n FROM alerts'))[0].n;

test('Only the newest approved version sets the current value',async t=>{
  for (const n of [1,2,3]) await addVersion(designer,sample('alpha-v'+n));
  const transport = t.mock.method(globalThis,'fetch');
  transport.mock.mockImplementation(async()=>reply([proposal('Entrance facade','limestone','terracotta'),proposal('Clubhouse area','1,200 sqm','1,350 sqm')]));
  await compareVersions(designer,1,2);
  // The model may vary the capitalisation of a field between comparisons.
  transport.mock.mockImplementation(async()=>reply([proposal('Clubhouse area','1,350 sqm','1,900 sqm',{field:'Clubhouse Area'})]));
  await compareVersions(designer,2,3);
  assert.deepEqual(await current(),[]);

  await decideChange(reviewer,3,'approve','Confirmed against V3.');
  assert.deepEqual(await current(),['1,900 sqm']);
  assert.equal((await change(2)).superseded.version,3);
  await assert.rejects(()=>decideChange(reviewer,2,'approve','Late approval.'),{status:409,message:/V3 already set/});
  assert.deepEqual(await current(),['1,900 sqm']);
  assert.equal(await alerts(),1);

  assert.equal((await decideChange(reviewer,2,'reject','Superseded by V3.')).status,'rejected');
  assert.equal((await decideChange(reviewer,1,'approve','Confirmed against V2.')).status,'approved');
  assert.deepEqual(await current(),['terracotta','1,900 sqm']);
});
test('Simultaneous uploads and approvals cannot race',async t=>{
  const numbers = await Promise.all([1,2,3].map(()=>addVersion(designer,sample('alpha-v2'))));
  assert.deepEqual(numbers.map(v=>v.number).sort(),[4,5,6]);
  t.mock.method(globalThis,'fetch',async()=>reply([proposal('Clubhouse area','1,900 sqm','1,350 sqm')]));
  await compareVersions(designer,3,4);
  const results = await Promise.allSettled([1,2,3,4].map(()=>decideChange(reviewer,4,'approve','Area reduced in V4.')));
  assert.equal(results.filter(r=>r.status==='fulfilled').length,1);
  assert.ok(results.filter(r=>r.status==='rejected').every(r=>r.reason.status===409));
  assert.equal(await alerts(),3);
  assert.deepEqual(await current(),['terracotta','1,350 sqm']);
  assert.equal((await change(3)).isCurrent,false);
});
test('A comparison that repeats a field stays pending',async t=>{
  t.mock.method(globalThis,'fetch',async()=>reply([proposal('Entrance facade','limestone','bronze'),proposal('Entrance facade','limestone','bronze')]));
  await assert.rejects(()=>compareVersions(designer,1,3),{status:422,message:/repeated a field/});
  assert.deepEqual((await projectView(designer)).pending,[{previous:1,revised:3}]);
});
test('Malformed version and change IDs are refused cleanly',async()=>{
  for (const id of ['abc','1; DROP TABLE changes','99999999999','']) await assert.rejects(()=>decideChange(reviewer,id,'approve','Checked.'),{status:404});
  for (const number of [NaN,1.5,1e12]) await assert.rejects(()=>compareVersions(designer,number,2),{status:422});
});
