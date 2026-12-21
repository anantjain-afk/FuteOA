// For uptime checks and keep-awake jobs. It never touches the database, so a free database can still sleep.
export const dynamic = 'force-dynamic';
export const GET = () => Response.json({status:'ok'},{headers:{'Cache-Control':'no-store'}});
