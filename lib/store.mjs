import {DatabaseSync} from 'node:sqlite';
import {createHash, randomBytes, timingSafeEqual} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {organisations, accounts, passwordName, DeskError} from './config.mjs';

let connection;
export function database() {
  if (connection) return connection;
  const db = new DatabaseSync(process.env.DESK_DB);
  db.exec(`
    PRAGMA journal_mode=WAL;
    PRAGMA foreign_keys=ON;
    CREATE TABLE IF NOT EXISTS sessions(token TEXT PRIMARY KEY, account TEXT NOT NULL, expires INTEGER NOT NULL);
    CREATE TABLE IF NOT EXISTS versions(project TEXT, number INTEGER, content TEXT NOT NULL, uploader TEXT NOT NULL,
      uploaded TEXT DEFAULT CURRENT_TIMESTAMP, PRIMARY KEY(project,number));
    CREATE TABLE IF NOT EXISTS comparisons(id INTEGER PRIMARY KEY, project TEXT NOT NULL, previous INTEGER NOT NULL,
      revised INTEGER NOT NULL, state TEXT DEFAULT 'pending', source TEXT NOT NULL, UNIQUE(project,previous,revised),
      FOREIGN KEY(project,previous) REFERENCES versions(project,number), FOREIGN KEY(project,revised) REFERENCES versions(project,number));
    CREATE TABLE IF NOT EXISTS changes(id INTEGER PRIMARY KEY, comparison INTEGER REFERENCES comparisons(id), details TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS decisions(change INTEGER PRIMARY KEY REFERENCES changes(id), status TEXT NOT NULL,
      comment TEXT NOT NULL, reviewer TEXT NOT NULL, decided TEXT DEFAULT CURRENT_TIMESTAMP);
    CREATE TABLE IF NOT EXISTS alerts(change INTEGER REFERENCES decisions(change), department TEXT, PRIMARY KEY(change,department));
    CREATE TABLE IF NOT EXISTS failed_logins(account TEXT NOT NULL, at INTEGER NOT NULL);
    CREATE TABLE IF NOT EXISTS ai_calls(id INTEGER PRIMARY KEY, project TEXT NOT NULL, account TEXT NOT NULL, started INTEGER NOT NULL,
      model TEXT NOT NULL, outcome TEXT DEFAULT 'started', milliseconds INTEGER, input_tokens INTEGER, output_tokens INTEGER);
  `);
  const seed = db.prepare('INSERT OR IGNORE INTO versions(project,number,content,uploader) VALUES(?,?,?,?)');
  for (const [id,org] of Object.entries(organisations)) if (org.firstVersion) seed.run(id,1,readFileSync(org.firstVersion,'utf8'),'seed');
  connection = db;
  return connection;
}
const digest = value => createHash('sha256').update(value).digest();
const loginAttempts = 10, loginWindow = 5*60000;
export function signIn(id,password) {
  const expected = Object.hasOwn(accounts,id) && process.env[passwordName(id)];
  const db = database(), now = Date.now();
  if (expected) {
    db.prepare('DELETE FROM failed_logins WHERE at<=?').run(now-loginWindow);
    if (db.prepare('SELECT COUNT(*) AS n FROM failed_logins WHERE account=?').get(id).n >= loginAttempts)
      throw new DeskError(429,'Too many failed attempts. Try again in five minutes.');
  }
  if (!expected || !timingSafeEqual(digest(expected),digest(password))) {
    if (expected) db.prepare('INSERT INTO failed_logins VALUES(?,?)').run(id,now);
    throw new DeskError(401,'Incorrect account or password.');
  }
  db.prepare('DELETE FROM failed_logins WHERE account=?').run(id);
  db.prepare('DELETE FROM sessions WHERE expires<=?').run(now);
  const token = randomBytes(32).toString('hex');
  db.prepare('INSERT INTO sessions VALUES(?,?,?)').run(digest(token).toString('hex'), id, Date.now()+8*3600000);
  return token;
}
export function session(token) {
  const row = database().prepare('SELECT account FROM sessions WHERE token=? AND expires>?').get(digest(token || '').toString('hex'),Date.now());
  if (!row || !Object.hasOwn(accounts,row.account)) return null;
  const [project,role] = accounts[row.account];
  return {id:row.account,project,role};
}
export function signOut(token) {
  database().prepare('DELETE FROM sessions WHERE token=?').run(digest(token || '').toString('hex'));
}
export function requireProject(user, project) {
  if (user.project !== project) throw new DeskError(404,'Project unavailable.');
}
export function requireRole(user, role) {
  if (user.role !== role) throw new DeskError(403,role + ' access required.');
}
export function addVersion(user, content) {
  requireRole(user,'Designer');
  return transaction(db => {
    const {number} = db.prepare('SELECT COALESCE(MAX(number),0)+1 AS number FROM versions WHERE project=?').get(user.project);
    db.prepare('INSERT INTO versions(project,number,content,uploader) VALUES(?,?,?,?)').run(user.project,number,content,user.id);
    return {number};
  });
}
export function transaction(fn) {
  const db = database();
  db.exec('BEGIN IMMEDIATE');
  try { const result = fn(db); db.exec('COMMIT'); return result; }
  catch(error) { db.exec('ROLLBACK'); throw error; }
}
const fieldKey = field => field.trim().toLowerCase();
// The current value of a field is its approved change from the latest revised version.
function currentValues(db,project) {
  const rows = db.prepare(`SELECT c.id,c.details,p.revised FROM changes c JOIN comparisons p ON p.id=c.comparison
    JOIN decisions d ON d.change=c.id WHERE p.project=? AND d.status='approved' ORDER BY p.revised,c.id`).all(project);
  const current = new Map();
  for (const {id,details,revised} of rows) {
    const {field,newValue} = JSON.parse(details);
    current.set(fieldKey(field),{change:id,field,value:newValue,version:revised});
  }
  return current;
}
// An approval may not replace a value already approved from the same or a later version.
function supersededBy(current,field,revised) {
  const latest = current.get(fieldKey(field));
  return latest && latest.version >= revised ? latest : null;
}
// Reserve the call before it is sent, so parallel and failed requests also count towards the limit.
export function reserveAiCall(user,model) {
  return transaction(db => {
    const {n} = db.prepare('SELECT COUNT(*) AS n FROM ai_calls WHERE project=? AND started>?').get(user.project,Date.now()-86400000);
    if (n >= organisations[user.project].dailyComparisonLimit)
      throw new DeskError(429,'AI comparison limit reached for the last 24 hours. Versions saved. Retry later.');
    return Number(db.prepare('INSERT INTO ai_calls(project,account,started,model) VALUES(?,?,?,?)').run(user.project,user.id,Date.now(),model).lastInsertRowid);
  });
}
export function finishAiCall(id,{outcome,milliseconds,input=null,output=null}) {
  database().prepare('UPDATE ai_calls SET outcome=?,milliseconds=?,input_tokens=?,output_tokens=? WHERE id=?').run(outcome,milliseconds,input,output,id);
  console.log(JSON.stringify({event:'ai_call',id,outcome,milliseconds,input,output}));
}
export function decideChange(user, id, decision, comment) {
  requireRole(user,'Reviewer');
  const {minCommentLength} = organisations[user.project];
  if (!['approve','reject'].includes(decision) || comment.trim().length < minCommentLength || comment.length > 500)
    throw new DeskError(422,'Choose a decision and enter a comment (' + minCommentLength + '–500 characters).');
  return transaction(db => {
    const change = db.prepare('SELECT c.details,p.revised FROM changes c JOIN comparisons p ON p.id=c.comparison WHERE c.id=? AND p.project=?').get(id,user.project);
    if (!change) throw new DeskError(404,'Change unavailable.');
    const status = decision === 'approve' ? 'approved' : 'rejected';
    const details = JSON.parse(change.details);
    const decided = db.prepare('SELECT 1 FROM decisions WHERE change=?').get(id);
    const newer = status === 'approved' && !decided && supersededBy(currentValues(db,user.project),details.field,change.revised);
    if (newer) throw new DeskError(409,'V' + newer.version + ' already set ' + newer.field + ' to ' + newer.value + '. Reject this superseded change.');
    const saved = db.prepare('INSERT OR IGNORE INTO decisions(change,status,comment,reviewer) VALUES(?,?,?,?)').run(id,status,comment.trim(),user.id);
    if (!saved.changes) throw new DeskError(409,'This change already has a decision.');
    const {department} = details;
    if (status === 'approved') db.prepare('INSERT INTO alerts VALUES(?,?)').run(id,department);
    return {changeId:Number(id),status,alertedDepartments:status === 'approved' ? [department] : []};
  });
}
export function projectView(user) {
  const db = database();
  const staff = ['Reviewer','Designer'].includes(user.role);
  const versions = staff ? db.prepare('SELECT * FROM versions WHERE project=? ORDER BY number DESC').all(user.project) : [];
  const rows = db.prepare(`SELECT c.id,c.details,p.source,p.previous,p.revised,d.status,d.comment,d.reviewer,d.decided,a.department AS alert
    FROM changes c JOIN comparisons p ON p.id=c.comparison LEFT JOIN decisions d ON d.change=c.id
    LEFT JOIN alerts a ON a.change=c.id AND a.department=? WHERE p.project=? AND (?=1 OR d.status='approved') ORDER BY c.id`)
    .all(user.role,user.project,Number(staff));
  const pending = staff ? db.prepare("SELECT previous,revised FROM comparisons WHERE project=? AND state='pending'").all(user.project) : [];
  const current = currentValues(db,user.project);
  const changes = rows.map(({details,...row})=>{
    const item = {certainty:'Inferred',...row,...JSON.parse(details)};
    const latest = current.get(fieldKey(item.field));
    return {...item,isCurrent:latest?.change === item.id,
      superseded:item.status ? null : supersededBy(current,item.field,item.revised),currentValue:latest?.value ?? null};
  });
  return {name:organisations[user.project].project, versions, pending, current:[...current.values()], changes};
}
