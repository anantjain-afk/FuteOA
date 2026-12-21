import {cookies} from 'next/headers';
import {DeskError} from '../../../lib/config.mjs';
import {session, signIn, signOut, requireRole, requireProject, addVersion, decideChange, projectView} from '../../../lib/store.mjs';
import {compareVersions} from '../../../lib/compare.mjs';

const cookie = 'desk_session';
const maxBody = 100000;
// Count bytes while reading, because Content-Length can be absent or wrong.
async function readForm(request) {
  const chunks = [];
  let size = 0;
  for await (const chunk of request.body ?? []) {
    size += chunk.length;
    if (size > maxBody) throw new DeskError(413,'Use a TXT file under 64 KiB.');
    chunks.push(chunk);
  }
  try { return await new Response(Buffer.concat(chunks),{headers:{'Content-Type':request.headers.get('content-type') ?? ''}}).formData(); }
  catch { throw new DeskError(400,'Send the request as form data.'); }
}
function sameOrigin(request) {
  const origin = request.headers.get('origin');
  return !origin || (URL.canParse(origin) && new URL(origin).host === request.headers.get('host'));
}
async function handle(request,{params}) {
  try {
    const {path} = await params;
    const jar = await cookies();
    const token = jar.get(cookie)?.value;
    const user = await session(token);
    const [resource,id,action] = path;
    if (request.method === 'POST') {
      if (!sameOrigin(request)) throw new DeskError(403,'Request denied.');
      if (Number(request.headers.get('content-length')) > maxBody) throw new DeskError(413,'Use a TXT file under 64 KiB.');
      const data = await readForm(request);
      const value = k=>String(data.get(k) ?? '');
      if (resource === 'login') {
        const next = await signIn(value('account'),value('password'));
        jar.set(cookie,next,{httpOnly:true,sameSite:'strict',secure:(request.headers.get('x-forwarded-proto') ?? request.nextUrl.protocol).startsWith('https'),path:'/',maxAge:28800});
        return Response.json({message:'Signed in.'});
      }
      if (!user) throw new DeskError(401,'Sign in to continue.');
      if (resource === 'logout') {
        await signOut(token); jar.delete(cookie); return Response.json({message:'Signed out.'});
      }
      if (resource === 'changes' && action === 'decision') return Response.json(await decideChange(user,id,value('decision'),value('comment')));
      if (resource === 'projects') {
        requireProject(user,id);
        if (action === 'compare') return Response.json(await compareVersions(user,Number(value('previous')),Number(value('revised'))));
        if (action === 'versions') {
          requireRole(user,'Designer');
          const file = data.get('file');
          if (!(file instanceof File) || !file.name.toLowerCase().endsWith('.txt') || file.size > 65536)
            throw new DeskError(422,'Choose a UTF-8 TXT file up to 64 KiB.');
          let content;
          try { content = new TextDecoder('utf-8',{fatal:true}).decode(await file.arrayBuffer()); } catch {}
          if (!content?.trim() || content.includes('\0')) throw new DeskError(422,'Choose a non-empty UTF-8 TXT file.');
          return Response.json(await addVersion(user,content),{status:201});
        }
      }
    } else if (resource === 'projects' && path.length === 2) {
      if (!user) throw new DeskError(401,'Sign in to continue.');
      requireProject(user,id); return Response.json(await projectView(user));
    }
    throw new DeskError(404,'Unavailable.');
  } catch (error) {
    const expected = error instanceof DeskError;
    if (!expected) console.error('Unexpected request failure',error);
    return Response.json({error:expected ? error.message : 'Request incomplete. Refresh and retry.'},{status:expected ? error.status : 500});
  }
}
export const GET = handle;
export const POST = handle;
