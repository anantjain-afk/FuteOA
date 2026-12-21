import {cookies} from 'next/headers';
import {organisations} from '../lib/config.mjs';
import {session,projectView} from '../lib/store.mjs';
import DeskForm from './form';

export const dynamic = 'force-dynamic';
export default async function Desk() {
  const user = session((await cookies()).get('desk_session')?.value);
  const provider = process.env.DESK_PROVIDER === 'fixture' ? 'Test fixture · offline' : 'Gemini';
  if (!user) return <section className="login"><p className="meta">Project workspace</p><h1>Sign in</h1>
    <DeskForm endpoint="/api/login" label="Open workspace"><label>Account<input name="account" required autoComplete="username" autoCapitalize="none" placeholder="alpha-designer"/></label>
    <label>Password<input name="password" type="password" required autoComplete="current-password"/></label></DeskForm>
    <p className="meta">Comparison provider · {provider}</p></section>;

  const {name,versions,pending,current,changes} = projectView(user);
  const project = '/api/projects/' + user.project;
  const department = ['Marketing','Sales'].includes(user.role);
  return <><div className="top"><div><p className="meta">{organisations[user.project].name} / {user.role}</p><h1>{name}</h1></div>
    <DeskForm endpoint="/api/logout" label="Sign out"/></div><p className="provider">Comparison provider · {provider}</p>
    {!department && <section><h2>Brief versions</h2>{versions.map(v=><details key={v.number}><summary>Version {v.number} · {v.uploader} · {v.uploaded} UTC</summary><p>{v.content}</p></details>)}
      {user.role === 'Designer' && <DeskForm endpoint={project+'/versions'} label="Save version"><label>Revised project brief<input type="file" accept=".txt" name="file" required/></label></DeskForm>}
      {pending.map(pair=><p key={pair.revised+'-'+pair.previous}>Comparison pending for V{pair.previous} → V{pair.revised}. Select this pair to retry.</p>)}
      {user.role === 'Designer' && versions.length >= 2 && <DeskForm endpoint={project+'/compare'} label="Compare versions">
        {['previous','revised'].map((key,i)=><label key={key}>{i?'Revised':'Previous'}<select key={versions.length} name={key} defaultValue={versions[i?0:1].number}>{versions.map(v=><option key={v.number} value={v.number}>V{v.number}</option>)}</select></label>)}
      </DeskForm>}
    </section>}
    {department && <section><h2>{user.role} alerts</h2>{changes.some(c=>c.alert)?changes.filter(c=>c.alert).map(c=><p key={c.id}><strong>{c.field}</strong> · {c.action} <span className={c.certainty==='Uncertain'?'uncertain':'meta'}>({c.certainty.toLowerCase()} impact)</span></p>):<p>No department alerts.</p>}</section>}
    <section><h2>Current approved values</h2>{current.length?<><dl>{current.map(c=><div key={c.change}><dt>{c.field}</dt><dd>{c.value} <span className="meta">from V{c.version}</span></dd></div>)}</dl>
      <p className="meta">Fields not listed have no approved change since Version 1.</p></>:<p>No approved changes yet. Version 1 remains the baseline.</p>}</section>
    <section><h2>{department?'Approved changes':'Change review'}</h2>{!changes.length && <p>{department?'No approved changes yet.':'No proposed changes yet.'}</p>}
      {changes.map(c=><article key={c.id}><p className="meta">{c.status || 'pending review'}{c.isCurrent?' · current value':''} · {c.source} · V{c.previous} → V{c.revised}</p><h3>{c.field}</h3>
        <p className="delta">{c.oldValue} → {c.newValue}</p><div className="evidence"><p>Previous brief<br/><q>{c.oldEvidence}</q></p><p>Revised brief<br/><q>{c.newEvidence}</q></p></div>
        <p><strong className={c.certainty==='Uncertain'?'uncertain':undefined}>{c.certainty} impact · {c.department}</strong><br/>{c.action}</p>
        {c.certainty==='Uncertain' && <p className="meta">Check with Design before acting on this change.</p>}
        {c.superseded && <p className="notice">Superseded. V{c.superseded.version} already set this to {c.superseded.value}, so this change can only be rejected.</p>}
        {!c.status && !c.superseded && c.currentValue && c.currentValue!==c.oldValue && <p className="notice">The current approved value is {c.currentValue}, not {c.oldValue}.</p>}
        {c.status && <p>Decision by {c.reviewer} · {c.decided} UTC<br/>{c.comment}</p>}
        {!c.status && user.role==='Reviewer' && <DeskForm endpoint={'/api/changes/'+c.id+'/decision'} label="Save decision"><label>Decision<select name="decision">{!c.superseded && <option value="approve">Approve</option>}<option value="reject">Reject</option></select></label>
          <label>Reviewer comment<input name="comment" minLength={organisations[user.project].minCommentLength} maxLength={500} required/></label></DeskForm>}
      </article>)}</section></>;
}
