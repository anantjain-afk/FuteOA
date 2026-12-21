import {cookies} from 'next/headers';
import {organisations} from '../lib/config.mjs';
import {session,projectView} from '../lib/store.mjs';
import DeskForm from './form';

export const dynamic = 'force-dynamic';
export default async function Desk() {
  const user = await session((await cookies()).get('desk_session')?.value);
  const provider = process.env.DESK_PROVIDER === 'fixture' ? 'Test fixture · offline' : 'Gemini';
  if (!user) return <section className="login"><p className="meta">Project workspace</p><h1>Sign in</h1>
    <DeskForm endpoint="/api/login" label="Open workspace"><label>Account<input name="account" required autoComplete="username" autoCapitalize="none" placeholder="alpha-designer"/></label>
    <label>Password<input name="password" type="password" required autoComplete="current-password"/></label></DeskForm>
    <p className="meta">Comparison provider · {provider}</p></section>;

  const {name,versions,pending,missed,current,changes} = await projectView(user);
  const project = '/api/projects/' + user.project;
  const {name:client,minCommentLength} = organisations[user.project];
  const waiting = changes.filter(c=>!c.status), decided = changes.filter(c=>c.status);
  const department = ['Marketing','Sales'].includes(user.role);
  return <><div className="top"><div><p className="meta">{client} / {user.role}</p><h1>{name}</h1></div>
    <DeskForm endpoint="/api/logout" label="Sign out"/></div><p className="provider">Comparison provider · {provider}</p>
    {!department && <section><h2>Brief versions</h2>{versions.map(v=><details key={v.number}><summary>Version {v.number} · {v.uploader} · {v.uploaded} UTC</summary><p>{v.content}</p></details>)}
      {user.role === 'Designer' && <DeskForm endpoint={project+'/versions'} label="Save version"><label>Revised project brief<input type="file" accept=".txt" name="file" required/></label></DeskForm>}
      {pending.map(pair=><div className="notice" key={pair.revised+'-'+pair.previous}>Comparison incomplete for V{pair.previous} → V{pair.revised}. Both versions are saved.
        {user.role === 'Designer' && <DeskForm endpoint={project+'/compare'} label="Retry comparison"><input type="hidden" name="previous" value={pair.previous}/><input type="hidden" name="revised" value={pair.revised}/></DeskForm>}</div>)}
      {user.role === 'Designer' && versions.length >= 2 && <DeskForm endpoint={project+'/compare'} label="Compare versions">
        {['previous','revised'].map((key,i)=><label key={key}>{i?'Revised':'Previous'}<select key={versions.length} name={key} defaultValue={versions[i?0:1].number}>{versions.map(v=><option key={v.number} value={v.number}>V{v.number}</option>)}</select></label>)}
      </DeskForm>}
    </section>}
    {department && <section><h2>{user.role} alerts</h2>{changes.some(c=>c.alert)?changes.filter(c=>c.alert).map(c=><p key={c.id}><strong>{c.field}</strong> · {c.action} <span className={c.certainty==='Uncertain'?'uncertain':'meta'}>({c.certainty.toLowerCase()} impact)</span></p>):<p>No department alerts.</p>}</section>}
    <section><h2>Current approved values</h2>{current.length?<><dl>{current.map(c=><div key={c.change}><dt>{c.field}</dt><dd>{c.value} <span className="meta">from V{c.version}</span></dd></div>)}</dl>
      <p className="meta">Fields not listed have no approved change since Version 1.</p></>:<p>No approved changes yet. Version 1 remains the baseline.</p>}</section>
    {!department && <section><h2>Pending review ({waiting.length})</h2>
      {missed.map(m=><p className="notice" key={m.previous+'-'+m.revised+'-'+m.field}><strong>Not reported by AI · V{m.previous} → V{m.revised}</strong><br/>
        {m.field}: {m.oldValue === null ? 'added as ' + m.newValue : m.newValue === null ? 'removed, was ' + m.oldValue : m.oldValue + ' → ' + m.newValue}. Check both briefs. This difference is not published.</p>)}
      {waiting.length ? waiting.map(c=><Change key={c.id} c={c}>{user.role==='Reviewer' && <DeskForm endpoint={'/api/changes/'+c.id+'/decision'}
        actions={[...(c.superseded?[]:[{name:'decision',value:'approve',label:'Approve'}]),{name:'decision',value:'reject',label:'Reject',quiet:true}]}>
        <label>Reviewer comment<input name="comment" minLength={minCommentLength} maxLength={500} required/></label></DeskForm>}</Change>)
        : <p>Nothing is waiting for a decision.</p>}</section>}
    <section><h2>{department?'Approved changes':'Decision history'}</h2>
      {decided.length ? decided.map(c=><Change key={c.id} c={c}/>) : <p>{department?'No approved changes yet.':'No decisions yet.'}</p>}</section></>;
}
function Change({c,children}) {
  return <article><p className="meta"><span className={'status '+(c.status ?? 'pending')}>{c.status ?? 'pending review'}</span>{c.isCurrent?' · current value':''} · {c.source} · V{c.previous} → V{c.revised}</p><h3>{c.field}</h3>
    <p className="delta">{c.oldValue} → {c.newValue}</p><div className="evidence"><p>Previous brief<br/><q>{c.oldEvidence}</q></p><p>Revised brief<br/><q>{c.newEvidence}</q></p></div>
    <p><strong className={c.certainty==='Uncertain'?'uncertain':undefined}>{c.certainty} impact · {c.departments.join(' and ')}</strong><br/>{c.action}</p>
    {c.certainty==='Uncertain' && <p className="meta">Check with Design before acting on this change.</p>}
    {c.superseded && <p className="notice">Superseded. V{c.superseded.version} already set this to {c.superseded.value}, so this change can only be rejected.</p>}
    {!c.status && !c.superseded && c.currentValue && c.currentValue!==c.oldValue && <p className="notice">The current approved value is {c.currentValue}, not {c.oldValue}.</p>}
    {c.status && <p>Decision by {c.reviewer} · {c.decided} UTC<br/>{c.comment}</p>}
    {children}</article>;
}
