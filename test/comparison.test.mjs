import test from 'node:test';
import assert from 'node:assert/strict';
import {useSimulatedGemini,sample,proposal,reply} from './support/gemini.mjs';
import {addVersion,projectView} from '../lib/store.mjs';
import {query} from '../lib/db.mjs';
import {compareVersions} from '../lib/compare.mjs';

test('Simulated Gemini timeout keeps versions and pending comparison available for retry',async t=>{
  await useSimulatedGemini();
  const user={id:'alpha-designer',role:'Designer',project:'alpha'};
  const state = async()=>(await query('SELECT state FROM comparisons'))[0].state;
  for (const n of [1,2]) await addVersion(user,sample('alpha-v'+n));
  const transport = t.mock.method(globalThis,'fetch',async()=>{throw new DOMException('Simulated timeout','TimeoutError');});
  await assert.rejects(()=>compareVersions(user,1,2),{status:503});
  assert.equal(await state(),'pending');
  assert.equal((await projectView(user)).versions.length,2);
  assert.equal((await projectView(user)).changes.length,0);
  transport.mock.mockImplementation(async()=>reply([proposal('Entrance facade','limestone','terracotta')]));
  await compareVersions(user,1,2);
  assert.equal((await projectView(user)).changes.length,1);
  assert.equal(await state(),'complete');
});
