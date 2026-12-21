import {after} from 'node:test';
import {readFileSync} from 'node:fs';
import {closeDatabase} from '../../lib/db.mjs';
import {isolatedDatabase} from './database.mjs';

// Point the process at a fresh database and a placeholder key. No external call is made.
export async function useSimulatedGemini() {
  delete process.env.DESK_DB;
  const cleanup = [];
  process.env.DATABASE_URL = await isolatedDatabase(fn=>cleanup.push(fn));
  after(async()=>{await closeDatabase(); for (const fn of cleanup) await fn();});
  process.env.DESK_PROVIDER = 'gemini';
  process.env.GEMINI_API_KEY = 'test-only-placeholder';
}
export const sample = name => readFileSync('samples/' + name + '.txt','utf8');
export const proposal = (field,oldValue,newValue,extra={}) => ({field,oldValue,newValue,
  oldEvidence:field + ': ' + oldValue,newEvidence:field + ': ' + newValue,departments:['Marketing'],action:'Update the project brochure.',certainty:'Inferred',...extra});
export const reply = (items,usage) => Response.json({modelVersion:'served-model',usageMetadata:usage,
  candidates:[{finishReason:'STOP',content:{parts:[{text:JSON.stringify(items)}]}}]});
