import test from 'node:test';
import assert from 'node:assert/strict';
import {startDesk} from './support/desk.mjs';

test('Ping and health answer without signing in',async t=>{
  const {get} = await startDesk(t);
  for (const [path,body] of [['/ping',{status:'ok'}],['/health',{status:'ok',database:'ok'}]]) {
    const response = await get(path);
    assert.equal(response.status,200);
    assert.deepEqual(await response.json(),body);
  }
});
test('An unreachable database fails health but not ping',async t=>{
  const {get} = await startDesk(t,{TEST_DATABASE_URL:'postgresql://nobody:secret@127.0.0.1:1/none'});
  assert.equal((await get('/ping')).status,200);
  const response = await get('/health');
  assert.equal(response.status,503);
  assert.deepEqual(await response.json(),{status:'error',database:'unavailable'});
});
