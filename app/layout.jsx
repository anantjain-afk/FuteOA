import {cookies} from 'next/headers';
import {organisations} from '../lib/config.mjs';
import {session} from '../lib/store.mjs';
import DeskForm from './form';
import './style.css';

export const metadata = {title:'Project Change Desk'};
export default async function Layout({children}) {
  const user = await session((await cookies()).get('desk_session')?.value);
  const org = user && organisations[user.project];
  return <html lang="en"><body style={org ? {'--accent':org.accent} : undefined}>
    <header><div className="brand">{org ? org.name + ' · ' : ''}Project Change Desk</div>
      {user && <div className="who"><span>{user.id}</span><DeskForm endpoint="/api/logout" label="Sign out" busyLabel="Signing out…"/></div>}</header>
    <main>{children}</main></body></html>;
}
