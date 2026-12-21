import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {addVersion,database,projectView} from '../lib/store.mjs';
import {compareVersions} from '../lib/compare.mjs';

test('Simulated Gemini timeout keeps versions and pending comparison available for retry',async t=>{
  process.env.DESK_DB=':memory:';
  process.env.DESK_PROVIDER='gemini';
  process.env.GEMINI_API_KEY='test-only-placeholder';
  const user={id:'alpha-designer',role:'Designer',project:'alpha'};
  for (const n of [1,2]) addVersion(user,readFileSync('samples/alpha-v'+n+'.txt','utf8'));
  const transport = t.mock.method(globalThis,'fetch',async()=>{throw new DOMException('Simulated timeout','TimeoutError');});
  await assert.rejects(()=>compareVersions(user,1,2),{status:503});
  assert.equal(database().prepare('SELECT state FROM comparisons').get().state,'pending');
  assert.equal(projectView(user).versions.length,2);
  assert.equal(projectView(user).changes.length,0);
  const item = {field:'Entrance facade',oldValue:'limestone',newValue:'terracotta',
    oldEvidence:'Entrance facade: limestone.',newEvidence:'Entrance facade: terracotta.',
    department:'Marketing',action:'Update the project brochure.',certainty:'Inferred'};
  transport.mock.mockImplementation(async()=>Response.json({candidates:[{finishReason:'STOP',content:{parts:[{text:JSON.stringify([item])}]}}]}));
  await compareVersions(user,1,2);
  assert.equal(projectView(user).changes.length,1);
  assert.equal(database().prepare('SELECT state FROM comparisons').get().state,'complete');
});
