import test from 'node:test';
import assert from 'node:assert/strict';
import {useSimulatedGemini,sample,proposal,reply} from './support/gemini.mjs';
import {addVersion,decideChange,projectView} from '../lib/store.mjs';
import {query} from '../lib/db.mjs';
import {compareVersions} from '../lib/compare.mjs';
import {missedChanges} from '../lib/missed.mjs';

await useSimulatedGemini();
const user = (role) => ({id:'alpha-' + role.toLowerCase(),role,project:'alpha'});
const alerts = async role => (await projectView(user(role))).changes.filter(c=>c.alert).map(c=>c.field);

test('One approval alerts every affected department once, and only those',async t=>{
  for (const n of [1,2]) await addVersion(user('Designer'),sample('alpha-v'+n));
  t.mock.method(globalThis,'fetch',async()=>reply([
    proposal('Clubhouse area','1,200 sqm','1,350 sqm',{departments:['Sales','Marketing','Sales']}),
    proposal('Entrance facade','limestone','terracotta')]));
  await compareVersions(user('Designer'),1,2);
  assert.deepEqual((await decideChange(user('Reviewer'),1,'approve','Confirmed.')).alertedDepartments,['Marketing','Sales']);
  await decideChange(user('Reviewer'),2,'approve','Confirmed.');
  assert.deepEqual(await alerts('Marketing'),['Clubhouse area','Entrance facade']);
  assert.deepEqual(await alerts('Sales'),['Clubhouse area']);
});
test('A change saved with a single department still works',async()=>{
  const {departments,...rest} = proposal('Sales gallery opening','15 March 2027','22 March 2027');
  await query('INSERT INTO changes(comparison,details) VALUES(1,$1)',[JSON.stringify({...rest,department:'Sales'})]);
  assert.deepEqual((await decideChange(user('Reviewer'),3,'approve','Confirmed.')).alertedDepartments,['Sales']);
});
test('Staff are warned about a difference the AI left out, and departments are not',async t=>{
  await addVersion(user('Designer'),sample('alpha-v3'));
  t.mock.method(globalThis,'fetch',async()=>reply([proposal('Entrance facade','terracotta','bronze')]));
  await compareVersions(user('Designer'),2,3);
  assert.deepEqual((await projectView(user('Reviewer'))).missed,
    [{previous:2,revised:3,field:'Clubhouse area',oldValue:'1,350 sqm',newValue:'1,900 sqm'}]);
  assert.deepEqual((await projectView(user('Marketing'))).missed,[]);
});
test('Added and removed fields are found, and renamed or reported ones are not repeated',()=>{
  const v1 = sample('alpha-v1'), v2 = sample('alpha-v2'), added = sample('alpha-new-field');
  assert.deepEqual(missedChanges(v2,added,[]),[{field:'Parking',oldValue:null,newValue:'200 spaces'}]);
  assert.deepEqual(missedChanges(added,v2,[]),[{field:'Parking',oldValue:'200 spaces',newValue:null}]);
  assert.deepEqual(missedChanges(v2,v2,[]),[]);
  const reported = [proposal('Facade material','limestone','terracotta'),proposal('Clubhouse area','1,200 sqm','1,350 sqm'),
    proposal('Sales gallery opening','15 March 2027','22 March 2027')];
  assert.deepEqual(missedChanges(v1,v2,reported),[]);
});
