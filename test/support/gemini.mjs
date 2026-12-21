import {readFileSync} from 'node:fs';

// Point the process at a fresh in-memory database and a placeholder key. No external call is made.
export function useSimulatedGemini() {
  process.env.DESK_DB = ':memory:';
  process.env.DESK_PROVIDER = 'gemini';
  process.env.GEMINI_API_KEY = 'test-only-placeholder';
}
export const sample = name => readFileSync('samples/' + name + '.txt','utf8');
export const proposal = (field,oldValue,newValue,extra={}) => ({field,oldValue,newValue,
  oldEvidence:field + ': ' + oldValue,newEvidence:field + ': ' + newValue,department:'Marketing',action:'Update the project brochure.',certainty:'Inferred',...extra});
export const reply = (items,usage) => Response.json({usageMetadata:usage,
  candidates:[{finishReason:'STOP',content:{parts:[{text:JSON.stringify(items)}]}}]});
