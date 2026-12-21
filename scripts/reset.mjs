// Clears one organisation's briefs, decisions, alerts and AI usage so the demo can start again.
import {organisations} from '../lib/config.mjs';
import {closeDatabase, transaction} from '../lib/db.mjs';

const [id,confirm] = process.argv.slice(2);
if (!Object.hasOwn(organisations,id ?? '') || confirm !== '--yes') {
  console.error('This permanently deletes the organisation\'s saved work.\nUsage: npm run reset -- <' + Object.keys(organisations).join('|') + '> --yes');
  process.exit(1);
}
if (!process.env.DATABASE_URL) { console.error('Set DATABASE_URL first. To reset a local database, delete its folder in .local.'); process.exit(1); }
const removed = await transaction(id,async query => {
  const changes = 'SELECT c.id FROM changes c JOIN comparisons p ON p.id=c.comparison WHERE p.project=$1';
  await query(`DELETE FROM alerts WHERE change IN (${changes})`,[id]);
  await query(`DELETE FROM decisions WHERE change IN (${changes})`,[id]);
  await query(`DELETE FROM changes WHERE id IN (${changes})`,[id]);
  await query('DELETE FROM comparisons WHERE project=$1',[id]);
  await query('DELETE FROM ai_calls WHERE project=$1',[id]);
  return (await query('DELETE FROM versions WHERE project=$1 RETURNING number',[id])).length;
});
await closeDatabase();
console.log('Removed ' + removed + ' versions and their history for ' + id + '. A configured first version returns at the next server start.');
