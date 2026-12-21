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
  `);
  const seed = db.prepare('INSERT OR IGNORE INTO versions(project,number,content,uploader) VALUES(?,?,?,?)');
  for (const [id,org] of Object.entries(organisations)) if (org.firstVersion) seed.run(id,1,readFileSync(org.firstVersion,'utf8'),'seed');
  connection = db;
  return connection;
}
const digest = value => createHash('sha256').update(value).digest();
export function signIn(id,password) {
  const expected = Object.hasOwn(accounts,id) && process.env[passwordName(id)];
  if (!expected || !timingSafeEqual(digest(expected),digest(password))) throw new DeskError(401,'Incorrect account or password.');
  const token = randomBytes(32).toString('hex');
  database().prepare('INSERT INTO sessions VALUES(?,?,?)').run(digest(token).toString('hex'), id, Date.now()+8*3600000);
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
export function decideChange(user, id, decision, comment) {
  requireRole(user,'Reviewer');
  const {minCommentLength} = organisations[user.project];
  if (!['approve','reject'].includes(decision) || comment.trim().length < minCommentLength || comment.length > 500)
    throw new DeskError(422,'Choose a decision and enter a comment (' + minCommentLength + '–500 characters).');
  return transaction(db => {
    const change = db.prepare('SELECT c.details FROM changes c JOIN comparisons p ON p.id=c.comparison WHERE c.id=? AND p.project=?').get(id,user.project);
    if (!change) throw new DeskError(404,'Change unavailable.');
    const status = decision === 'approve' ? 'approved' : 'rejected';
    const saved = db.prepare('INSERT OR IGNORE INTO decisions(change,status,comment,reviewer) VALUES(?,?,?,?)').run(id,status,comment.trim(),user.id);
    if (!saved.changes) throw new DeskError(409,'This change already has a decision.');
    const department = JSON.parse(change.details).department;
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
  return {name:organisations[user.project].project, versions, pending, changes:rows.map(({details,...row})=>({...row,...JSON.parse(details)}))};
}
