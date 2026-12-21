import test from 'node:test';
import assert from 'node:assert/strict';
import {sample,proposal} from './support/gemini.mjs';
import {validateChanges} from '../lib/compare.mjs';

const v1 = sample('alpha-v1'), v2 = sample('alpha-v2');
test('An invented or altered change is refused',()=>{
  for (const invented of [
    proposal('Swimming pool','25 m','50 m'),
    proposal('Entrance facade','limestone','marble'),
    proposal('Entrance facade','limestone','terracotta',{departments:['Marketing','Finance']}),
    proposal('Entrance facade','limestone','terracotta',{departments:[]}),
    proposal('Entrance facade','limestone','terracotta',{certainty:'Certain'})
  ]) assert.throws(()=>validateChanges([invented],v1,v2),{status:422});
});
test('Firm values stay Inferred and the model can raise uncertainty',()=>{
  const facade = proposal('Entrance facade','limestone','terracotta');
  assert.equal(validateChanges([facade],v1,v2)[0].certainty,'Inferred');
  assert.equal(validateChanges([{...facade,certainty:'Uncertain'}],v1,v2)[0].certainty,'Uncertain');
});
test('Tentative wording is Uncertain even when the model reports Inferred',()=>{
  for (const value of ['29 March 2027 TBC','approx. 29 March 2027','29 March 2027 (provisional)']) {
    const revised = v2.replace('22 March 2027',value);
    assert.equal(validateChanges([proposal('Sales gallery opening','15 March 2027',value)],v1,revised)[0].certainty,'Uncertain',value);
  }
  // The month May is not tentative wording.
  const may = v2.replace('22 March 2027','22 May 2027');
  assert.equal(validateChanges([proposal('Sales gallery opening','15 March 2027','22 May 2027')],v1,may)[0].certainty,'Inferred');
});
