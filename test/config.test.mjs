import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {parseOrganisations} from '../lib/config.mjs';

const valid = () => JSON.parse(readFileSync('config/organisations.json','utf8'));
const parse = config => parseOrganisations(JSON.stringify(config));

test('Supplied configuration keeps Alpha and Beta accounts separate',()=>{
  const {accounts} = parse(valid());
  assert.deepEqual(accounts['alpha-reviewer'],['alpha','Reviewer']);
  assert.deepEqual(accounts['beta-reviewer'],['beta','Reviewer']);
});
test('Unsafe organisation settings are refused at startup',()=>{
  const cases = [
    [c=>{c.beta.accounts['alpha-designer']='Designer';},/already belongs/],
    [c=>{c.beta.accounts['beta-admin']='Admin';},/unknown role/],
    [c=>{c.beta.accent='red;}';},/accent/],
    [c=>{c.beta.minCommentLength=0;},/minCommentLength/],
    [c=>{delete c.beta.project;},/project is required/]
  ];
  for (const [change,expected] of cases) {
    const config = valid();
    change(config);
    assert.throws(()=>parse(config),expected);
  }
});
