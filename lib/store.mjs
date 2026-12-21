import {createHash, randomBytes, timingSafeEqual} from 'node:crypto';
import {organisations, accounts, passwordName, DeskError} from './config.mjs';
import {query, transaction} from './db.mjs';
import {missedChanges} from './missed.mjs';

const digest = value => createHash('sha256').update(value).digest();
const utc = column => "to_char(" + column + " AT TIME ZONE 'UTC','YYYY-MM-DD HH24:MI:SS')";
const loginAttempts = 10;
export async function signIn(id,password) {
  const expected = Object.hasOwn(accounts,id) && process.env[passwordName(id)];
  if (expected) {
    await query("DELETE FROM failed_logins WHERE at<=now()-interval '5 minutes'");
    const [{n}] = await query('SELECT COUNT(*)::int AS n FROM failed_logins WHERE account=$1',[id]);
    if (n >= loginAttempts) throw new DeskError(429,'Too many failed attempts. Try again in five minutes.');
  }
  if (!expected || !timingSafeEqual(digest(expected),digest(password))) {
    if (expected) await query('INSERT INTO failed_logins(account) VALUES($1)',[id]);
    throw new DeskError(401,'Incorrect account or password.');
  }
  await query('DELETE FROM failed_logins WHERE account=$1',[id]);
  await query('DELETE FROM sessions WHERE expires<=now()');
  const token = randomBytes(32).toString('hex');
  await query("INSERT INTO sessions VALUES($1,$2,now()+interval '8 hours')",[digest(token).toString('hex'),id]);
  return token;
}
export async function session(token) {
  // Visitors without a cookie never reach the database, so health checks let a free database sleep.
  if (!token) return null;
  const [row] = await query('SELECT account FROM sessions WHERE token=$1 AND expires>now()',[digest(token).toString('hex')]);
  if (!row || !Object.hasOwn(accounts,row.account)) return null;
  const [project,role] = accounts[row.account];
  return {id:row.account,project,role};
}
export async function signOut(token) {
  await query('DELETE FROM sessions WHERE token=$1',[digest(token || '').toString('hex')]);
}
export function requireProject(user, project) {
  if (user.project !== project) throw new DeskError(404,'Project unavailable.');
}
export function requireRole(user, role) {
  if (user.role !== role) throw new DeskError(403,role + ' access required.');
}
export async function addVersion(user, content) {
  requireRole(user,'Designer');
  return transaction(user.project,async query => {
    const [version] = await query(`INSERT INTO versions(project,number,content,uploader)
      SELECT $1,COALESCE(MAX(number),0)+1,$2,$3 FROM versions WHERE project=$1 RETURNING number`,[user.project,content,user.id]);
    return version;
  });
}
// Changes saved before several departments were supported hold a single `department`.
const departmentsOf = details => details.departments ?? [details.department];
const fieldKey = field => field.trim().toLowerCase();
// The current value of a field is its approved change from the latest revised version.
async function currentValues(query,project) {
  const rows = await query(`SELECT c.id,c.details,p.revised FROM changes c JOIN comparisons p ON p.id=c.comparison
    JOIN decisions d ON d.change=c.id WHERE p.project=$1 AND d.status='approved' ORDER BY p.revised,c.id`,[project]);
  const current = new Map();
  for (const {id,details:{field,newValue},revised} of rows)
    current.set(fieldKey(field),{change:id,field,value:newValue,version:revised});
  return current;
}
// An approval may not replace a value already approved from the same or a later version.
function supersededBy(current,field,revised) {
  const latest = current.get(fieldKey(field));
  return latest && latest.version >= revised ? latest : null;
}
// Reserve the call before it is sent, so parallel and failed requests also count towards the limit.
export async function reserveAiCall(user,model) {
  return transaction(user.project,async query => {
    const [{n}] = await query("SELECT COUNT(*)::int AS n FROM ai_calls WHERE project=$1 AND started>now()-interval '24 hours'",[user.project]);
    if (n >= organisations[user.project].dailyComparisonLimit)
      throw new DeskError(429,'AI comparison limit reached for the last 24 hours. Versions saved. Retry later.');
    const [{id}] = await query('INSERT INTO ai_calls(project,account,model) VALUES($1,$2,$3) RETURNING id',[user.project,user.id,model]);
    return id;
  });
}
export async function finishAiCall(id,{model,outcome,milliseconds,input=null,output=null}) {
  console.log(JSON.stringify({event:'ai_call',id,model,outcome,milliseconds,input,output}));
  await query('UPDATE ai_calls SET model=$1,outcome=$2,milliseconds=$3,input_tokens=$4,output_tokens=$5 WHERE id=$6',
    [model,outcome,milliseconds,input,output,id]);
}
export async function decideChange(user, id, decision, comment) {
  requireRole(user,'Reviewer');
  const {minCommentLength} = organisations[user.project];
  if (!['approve','reject'].includes(decision) || comment.trim().length < minCommentLength || comment.length > 500)
    throw new DeskError(422,'Choose a decision and enter a comment (' + minCommentLength + '–500 characters).');
  if (!/^[0-9]{1,9}$/.test(id)) throw new DeskError(404,'Change unavailable.');
  return transaction(user.project,async query => {
    const [change] = await query(`SELECT c.details,p.revised,d.status FROM changes c JOIN comparisons p ON p.id=c.comparison
      LEFT JOIN decisions d ON d.change=c.id WHERE c.id=$1 AND p.project=$2`,[id,user.project]);
    if (!change) throw new DeskError(404,'Change unavailable.');
    if (change.status) throw new DeskError(409,'This change already has a decision.');
    const {field} = change.details, departments = departmentsOf(change.details);
    const status = decision === 'approve' ? 'approved' : 'rejected';
    const newer = status === 'approved' && supersededBy(await currentValues(query,user.project),field,change.revised);
    if (newer) throw new DeskError(409,'V' + newer.version + ' already set ' + newer.field + ' to ' + newer.value + '. Reject this superseded change.');
    await query('INSERT INTO decisions(change,status,comment,reviewer) VALUES($1,$2,$3,$4)',[id,status,comment.trim(),user.id]);
    if (status === 'approved') for (const department of departments) await query('INSERT INTO alerts VALUES($1,$2)',[id,department]);
    return {changeId:Number(id),status,alertedDepartments:status === 'approved' ? departments : []};
  });
}
export async function projectView(user) {
  const staff = ['Reviewer','Designer'].includes(user.role);
  const [versions,comparisons,rows,current] = await Promise.all([
    staff ? query('SELECT project,number,content,uploader,' + utc('uploaded') + ' AS uploaded FROM versions WHERE project=$1 ORDER BY number DESC',[user.project]) : [],
    staff ? query("SELECT previous,revised,state FROM comparisons WHERE project=$1 ORDER BY id",[user.project]) : [],
    query(`SELECT c.id,c.details,p.source,p.previous,p.revised,d.status,d.comment,d.reviewer,${utc('d.decided')} AS decided,a.department AS alert
      FROM changes c JOIN comparisons p ON p.id=c.comparison LEFT JOIN decisions d ON d.change=c.id
      LEFT JOIN alerts a ON a.change=c.id AND a.department=$1 WHERE p.project=$2 AND ($3 OR d.status='approved') ORDER BY c.id`,
      [user.role,user.project,staff]),
    currentValues(query,user.project)
  ]);
  const changes = rows.map(({details,...row})=>{
    const latest = current.get(fieldKey(details.field));
    return {...row,...details,departments:departmentsOf(details),isCurrent:latest?.change === row.id,
      superseded:row.status ? null : supersededBy(current,details.field,row.revised),currentValue:latest?.value ?? null};
  });
  const text = new Map(versions.map(v=>[v.number,v.content]));
  const pending = [], missed = [];
  for (const {previous,revised,state} of comparisons) {
    if (state === 'pending') { pending.push({previous,revised}); continue; }
    const reported = changes.filter(c=>c.previous === previous && c.revised === revised);
    for (const item of missedChanges(text.get(previous),text.get(revised),reported)) missed.push({previous,revised,...item});
  }
  return {name:organisations[user.project].project, versions, pending, missed, current:[...current.values()], changes};
}
