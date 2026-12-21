import {cookies} from 'next/headers';
import {DeskError} from '../../../lib/config.mjs';
import {session, signIn, signOut, requireRole, requireProject, addVersion, decideChange, projectView} from '../../../lib/store.mjs';
import {compareVersions} from '../../../lib/compare.mjs';

const cookie = 'desk_session';
async function handle(request,{params}) {
  try {
    const {path} = await params;
    const jar = await cookies();
    const token = jar.get(cookie)?.value;
    const user = session(token);
    const [resource,id,action] = path;
    if (request.method === 'POST') {
      const origin = request.headers.get('origin');
      if (origin && new URL(origin).host !== request.headers.get('host')) throw new DeskError(403,'Request denied.');
      if (Number(request.headers.get('content-length')) > 100000) throw new DeskError(413,'Use a TXT file under 64 KiB.');
      const data = await request.formData();
      const value = k=>String(data.get(k) ?? '');
      if (resource === 'login') {
        const next = signIn(value('account'),value('password'));
        jar.set(cookie,next,{httpOnly:true,sameSite:'strict',secure:request.nextUrl.protocol==='https:',path:'/',maxAge:28800});
        return Response.json({message:'Signed in.'});
      }
      if (!user) throw new DeskError(401,'Sign in to continue.');
      if (resource === 'logout') {
        signOut(token); jar.delete(cookie); return Response.json({message:'Signed out.'});
      }
      if (resource === 'changes' && action === 'decision') return Response.json(decideChange(user,id,value('decision'),value('comment')));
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
          return Response.json(addVersion(user,content),{status:201});
        }
      }
    } else if (resource === 'projects' && path.length === 2) {
      if (!user) throw new DeskError(401,'Sign in to continue.');
      requireProject(user,id); return Response.json(projectView(user));
    }
    throw new DeskError(404,'Unavailable.');
  } catch (error) {
    const expected = error instanceof DeskError;
    return Response.json({error:expected ? error.message : 'Request incomplete. Refresh and retry.'},{status:expected ? error.status : 500});
  }
}
export const GET = handle;
export const POST = handle;
