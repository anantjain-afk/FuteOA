import {cookies} from 'next/headers';
import {organisations} from '../lib/config.mjs';
import {session} from '../lib/store.mjs';
import './style.css';

export const metadata = {title:'Project Change Desk'};
export default async function Layout({children}) {
  const user = await session((await cookies()).get('desk_session')?.value);
  const org = user && organisations[user.project];
  return <html lang="en"><body style={org ? {'--accent':org.accent} : undefined}>
    <header><div>{org ? org.name + ' · ' : ''}Project Change Desk</div></header><main>{children}</main></body></html>;
}
