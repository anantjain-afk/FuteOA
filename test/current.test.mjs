import test from 'node:test';
import assert from 'node:assert/strict';
import {useSimulatedGemini,sample,proposal,reply} from './support/gemini.mjs';
import {addVersion,database,decideChange,projectView} from '../lib/store.mjs';
import {compareVersions} from '../lib/compare.mjs';

useSimulatedGemini();
const designer = {id:'alpha-designer',role:'Designer',project:'alpha'};
const reviewer = {id:'alpha-reviewer',role:'Reviewer',project:'alpha'};
const marketing = {id:'alpha-marketing',role:'Marketing',project:'alpha'};
const area = () => projectView(marketing).current.find(c=>c.field==='Clubhouse area')?.value;

test('Only the newest approved version sets the current value',async t=>{
  for (const n of [1,2,3]) addVersion(designer,sample('alpha-v'+n));
  const transport = t.mock.method(globalThis,'fetch');
  transport.mock.mockImplementation(async()=>reply([proposal('Entrance facade','limestone','terracotta'),proposal('Clubhouse area','1,200 sqm','1,350 sqm')]));
  await compareVersions(designer,1,2);
  // The model may vary the capitalisation of a field between comparisons.
  transport.mock.mockImplementation(async()=>reply([proposal('Clubhouse area','1,350 sqm','1,900 sqm',{field:'Clubhouse Area'})]));
  await compareVersions(designer,2,3);
  assert.deepEqual(projectView(marketing).current,[]);

  decideChange(reviewer,3,'approve','Confirmed against V3.');
  assert.equal(projectView(marketing).current[0].value,'1,900 sqm');
  assert.equal(projectView(reviewer).changes.find(c=>c.id===2).superseded.version,3);
  assert.throws(()=>decideChange(reviewer,2,'approve','Late approval.'),{status:409,message:/V3 already set/});
  assert.equal(projectView(marketing).current[0].value,'1,900 sqm');
  assert.equal(database().prepare('SELECT COUNT(*) AS n FROM alerts').get().n,1);

  assert.equal(decideChange(reviewer,2,'reject','Superseded by V3.').status,'rejected');
  assert.equal(decideChange(reviewer,1,'approve','Confirmed against V2.').status,'approved');
  assert.deepEqual(projectView(marketing).current.map(c=>c.value),['terracotta','1,900 sqm']);
});
test('A newer approval replaces an older current value',async t=>{
  addVersion(designer,sample('alpha-v2'));
  t.mock.method(globalThis,'fetch',async()=>reply([proposal('Clubhouse area','1,900 sqm','1,350 sqm')]));
  await compareVersions(designer,3,4);
  decideChange(reviewer,4,'approve','Area reduced in V4.');
  assert.equal(area(),'1,350 sqm');
  assert.equal(projectView(reviewer).changes.find(c=>c.id===3).isCurrent,false);
});
test('A comparison that repeats a field stays pending',async t=>{
  t.mock.method(globalThis,'fetch',async()=>reply([proposal('Entrance facade','limestone','bronze'),proposal('Entrance facade','limestone','bronze')]));
  await assert.rejects(()=>compareVersions(designer,1,3),{status:422,message:/repeated a field/});
  assert.deepEqual(projectView(designer).pending.map(p=>({...p})),[{previous:1,revised:3}]);
});
