import {readFileSync} from 'node:fs';

export class DeskError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}
const roles = ['Designer','Reviewer','Marketing','Sales'];
const idPattern = /^[a-z0-9]+(-[a-z0-9]+)*$/;

// A bad entry stops the server at startup, so one organisation is never served with another's settings.
export function parseOrganisations(source) {
  const organisations = JSON.parse(source), accounts = {};
  const check = (ok,id,problem) => { if (!ok) throw new Error('Organisation "' + id + '": ' + problem); };
  for (const [id,org] of Object.entries(organisations)) {
    check(idPattern.test(id),id,'use lowercase letters, numbers and hyphens for the ID.');
    for (const key of ['name','project']) check(typeof org[key] === 'string' && org[key].trim(),id,key + ' is required.');
    check(/^#[0-9a-f]{6}$/i.test(org.accent),id,'accent must be a colour such as #193e40.');
    check(Number.isInteger(org.minCommentLength) && org.minCommentLength >= 1 && org.minCommentLength <= 500,id,'minCommentLength must be 1 to 500.');
    check(Number.isInteger(org.dailyComparisonLimit) && org.dailyComparisonLimit >= 0,id,'dailyComparisonLimit must be a whole number.');
    check(org.accounts && Object.keys(org.accounts).length,id,'add at least one account.');
    for (const [account,role] of Object.entries(org.accounts)) {
      check(idPattern.test(account),id,'invalid account ID "' + account + '".');
      check(roles.includes(role),id,'unknown role "' + role + '".');
      check(!Object.hasOwn(accounts,account),id,'account "' + account + '" already belongs to another organisation.');
      accounts[account] = [id,role];
    }
  }
  return {organisations,accounts};
}
export const passwordName = account => account.replaceAll('-','_').toUpperCase() + '_PASSWORD';
export const {organisations,accounts} = parseOrganisations(readFileSync(process.env.DESK_CONFIG || 'config/organisations.json','utf8'));
