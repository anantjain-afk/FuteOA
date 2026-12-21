import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync, readFileSync, rmSync, writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {startDesk} from './support/desk.mjs';

test('A third organisation is onboarded by configuration alone and stays isolated',async t=>{
  const dir = mkdtempSync(join(tmpdir(),'desk-config-'));
  t.after(()=>rmSync(dir,{recursive:true,force:true}));
  const config = JSON.parse(readFileSync('config/organisations.json','utf8'));
  config.gamma = {name:'Gamma',project:'Test Orchard',accent:'#40306b',minCommentLength:10,dailyComparisonLimit:5,
    accounts:{'gamma-designer':'Designer','gamma-reviewer':'Reviewer'}};
  const path = join(dir,'organisations.json');
  writeFileSync(path,JSON.stringify(config));

  const {post,login,get} = await startDesk(t,{DESK_CONFIG:path});
  const designer = await login('gamma-designer'), reviewer = await login('gamma-reviewer');
  const html = (await (await get('/',designer)).text()).replaceAll('<!-- -->','');
  for (const expected of ['Gamma · Project Change Desk','Test Orchard','#40306b']) assert.ok(html.includes(expected),'Missing '+expected);

  for (const n of [1,2]) {
    const file = new File([readFileSync('samples/alpha-v'+n+'.txt')],'brief.txt');
    assert.equal((await post('/api/projects/gamma/versions',{file},designer)).status,201);
  }
  assert.equal((await post('/api/projects/gamma/compare',{previous:'1',revised:'2'},designer)).status,200);
  const decide = (comment,cookie) => post('/api/changes/1/decision',{decision:'approve',comment},cookie);
  assert.equal((await decide('Confirmed by another client.',await login('alpha-reviewer'))).status,404);
  assert.equal((await decide('Short',reviewer)).status,422);
  assert.equal((await decide('Confirmed against V2.',reviewer)).status,200);
  assert.equal((await get('/api/projects/alpha',reviewer)).status,404);
});
