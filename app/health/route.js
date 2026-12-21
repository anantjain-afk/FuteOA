import {query} from '../../lib/db.mjs';

// For diagnosing an outage. It wakes the database, so do not call it on a frequent schedule.
export const dynamic = 'force-dynamic';
export async function GET() {
  const headers = {'Cache-Control':'no-store'};
  try {
    await query('SELECT 1');
    return Response.json({status:'ok',database:'ok'},{headers});
  } catch (error) {
    console.error('Health check failed:',error.message);
    return Response.json({status:'error',database:'unavailable'},{status:503,headers});
  }
}
