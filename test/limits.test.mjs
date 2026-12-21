import test from 'node:test';
import assert from 'node:assert/strict';
import {useSimulatedGemini,sample,proposal,reply} from './support/gemini.mjs';
import {addVersion,projectView,signIn} from '../lib/store.mjs';
import {query} from '../lib/db.mjs';
import {compareVersions} from '../lib/compare.mjs';
import {organisations} from '../lib/config.mjs';

await useSimulatedGemini();
const user = {id:'alpha-designer',role:'Designer',project:'alpha'};
const calls = () => query('SELECT model,outcome,input_tokens,output_tokens FROM ai_calls ORDER BY id');

test('The organisation limit stops AI calls, counts failures and keeps the pair pending',async t=>{
  organisations.alpha.dailyComparisonLimit = 2;
  for (const n of [1,2]) await addVersion(user,sample('alpha-v'+n));
  const transport = t.mock.method(globalThis,'fetch',async()=>{throw new DOMException('Simulated timeout','TimeoutError');});
  await assert.rejects(()=>compareVersions(user,1,2),{status:503});
  transport.mock.mockImplementation(async()=>new Response('',{status:500}));
  await assert.rejects(()=>compareVersions(user,1,2),{status:503});
  await assert.rejects(()=>compareVersions(user,1,2),{status:429});
  assert.equal(transport.mock.callCount(),2);
  assert.deepEqual((await calls()).map(c=>c.outcome),['timeout','http 500']);
  assert.equal((await projectView(user)).pending.length,1);

  await query("UPDATE ai_calls SET started=started-interval '24 hours'");
  transport.mock.mockImplementation(async()=>reply([proposal('Entrance facade','limestone','terracotta')],
    {promptTokenCount:300,candidatesTokenCount:80,thoughtsTokenCount:20}));
  assert.equal((await compareVersions(user,1,2)).count,1);
  assert.deepEqual((await calls()).at(-1),{model:'served-model',outcome:'ok',input_tokens:300,output_tokens:100});
});
test('Ten failed logins lock one account for five minutes',async()=>{
  process.env.ALPHA_REVIEWER_PASSWORD = 'test-reviewer';
  process.env.BETA_REVIEWER_PASSWORD = 'test-beta';
  for (let n=0; n<10; n++) await assert.rejects(()=>signIn('alpha-reviewer','wrong'),{status:401});
  await assert.rejects(()=>signIn('alpha-reviewer','test-reviewer'),{status:429});
  assert.ok(await signIn('beta-reviewer','test-beta'));
  await query("UPDATE failed_logins SET at=at-interval '5 minutes'");
  assert.ok(await signIn('alpha-reviewer','test-reviewer'));
});
