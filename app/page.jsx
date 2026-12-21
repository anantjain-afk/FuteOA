import {cookies} from 'next/headers';
import {organisations} from '../lib/config.mjs';
import {session,projectView} from '../lib/store.mjs';
import DeskForm from './form';

export const dynamic = 'force-dynamic';
export default async function Desk() {
  const user = await session((await cookies()).get('desk_session')?.value);
  const provider = process.env.DESK_PROVIDER === 'fixture' ? 'Test fixture · offline' : 'Gemini';
  if (!user) return <section className="login"><h1>Sign in</h1>
    <p>Review project brief changes before they reach Marketing and Sales.</p>
    <DeskForm endpoint="/api/login" label="Open workspace" busyLabel="Signing in…"><label>Account<input name="account" required autoComplete="username" autoCapitalize="none" spellCheck={false} placeholder="alpha-designer"/></label>
    <label>Password<input name="password" type="password" required autoComplete="current-password"/></label></DeskForm>
    <p className="meta">Comparison provider · {provider}</p></section>;

  const view = await projectView(user);
  const {name,versions,current,changes} = view;
  const {name:client,minCommentLength} = organisations[user.project];
  const waiting = changes.filter(c=>!c.status), decided = changes.filter(c=>c.status);
  const alerts = changes.filter(c=>c.alert);

  const currentValues = <section key="current"><h2>Current approved values</h2>
    {current.length ? <><dl>{current.map(c=><div key={c.change}><dt>{c.field}</dt><dd>{c.value} <span className="meta">from V{c.version}</span></dd></div>)}</dl>
      <p className="meta">Fields not listed have no approved change since Version 1.</p></>
      : <p className="empty">No approved changes yet. Version 1 remains the baseline.</p>}</section>;
  const review = <section key="review"><h2>Pending review <span className="count">{waiting.length}</span></h2>
    {view.missed.map(m=><p className="notice" key={m.previous+'-'+m.revised+'-'+m.field}><strong>Not reported by AI · V{m.previous} → V{m.revised}</strong><br/>
      {m.field}: {m.oldValue === null ? 'added as ' + m.newValue : m.newValue === null ? 'removed, was ' + m.oldValue : m.oldValue + ' → ' + m.newValue}. Check both briefs. This difference is not published.</p>)}
    {waiting.length ? waiting.map(c=><Change key={c.id} c={c}>{user.role === 'Reviewer' && <Decision c={c} minLength={minCommentLength}/>}</Change>)
      : <p className="empty">Nothing is waiting for a decision.</p>}</section>;
  const history = <section key="history"><h2>Decision history</h2>
    {decided.length ? decided.map(c=><Change key={c.id} c={c}/>) : <p className="empty">No decisions yet.</p>}</section>;
  const briefs = <Briefs key="briefs" user={user} versions={versions} pending={view.pending}/>;

  // Each role sees its own next task first.
  const screens = {
    Designer:[briefs,review,currentValues,history],
    Reviewer:[review,currentValues,history,briefs]
  };
  return <><div className="top"><p className="meta">{client} / {user.role}</p><h1>{name}</h1></div>
    {screens[user.role] ?? <>
      <section><h2>{user.role} alerts <span className="count">{alerts.length}</span></h2>
        {alerts.length ? <ul className="alerts">{alerts.map(c=><li key={c.id}><strong>{c.field}</strong> is now {c.newValue}<br/>{c.action} <span className={c.certainty === 'Uncertain' ? 'uncertain' : 'meta'}>({c.certainty.toLowerCase()} impact)</span></li>)}</ul>
          : <p className="empty">No department alerts.</p>}</section>
      {currentValues}
      <section><h2>Approved changes</h2>{decided.length ? decided.map(c=><Change key={c.id} c={c}/>) : <p className="empty">No approved changes yet.</p>}</section></>}
    <p className="meta">Comparison provider · {provider}</p></>;
}
function Briefs({user,versions,pending}) {
  const designer = user.role === 'Designer', project = '/api/projects/' + user.project;
  const brief = v => <details key={v.number}><summary>Version {v.number} · {v.uploader} · {when(v.uploaded)}</summary><p className="brief">{v.content}</p></details>;
  return <section><h2>Brief versions</h2>
    {designer && <><DeskForm endpoint={project+'/versions'} label="Save version" busyLabel="Saving…"><label className="grow">Upload a project brief (TXT, up to 64 KiB)<input type="file" accept=".txt" name="file" required/></label></DeskForm>
      {versions.length < 2 && <p className="empty">{versions.length ? 'Upload a revised brief to compare it with Version 1.' : 'Upload the first brief to begin.'}</p>}</>}
    {designer && versions.length >= 2 && <DeskForm endpoint={project+'/compare'} label="Compare versions" busyLabel="Comparing, about 10 seconds…">
      {['previous','revised'].map((key,i)=><label key={key}>{i ? 'Revised' : 'Previous'}<select key={versions.length} name={key} defaultValue={versions[i?0:1].number}>{versions.map(v=><option key={v.number} value={v.number}>V{v.number}</option>)}</select></label>)}
    </DeskForm>}
    {pending.map(pair=><div className="notice" key={pair.revised+'-'+pair.previous}>Comparison incomplete for V{pair.previous} → V{pair.revised}. Both versions are saved.
      {designer && <DeskForm endpoint={project+'/compare'} label="Retry comparison" busyLabel="Comparing, about 10 seconds…"><input type="hidden" name="previous" value={pair.previous}/><input type="hidden" name="revised" value={pair.revised}/></DeskForm>}</div>)}
    {versions.slice(0,3).map(brief)}
    {versions.length > 3 && <details><summary>Show {versions.length-3} earlier</summary>{versions.slice(3).map(brief)}</details>}
  </section>;
}
function Decision({c,minLength}) {
  return <DeskForm endpoint={'/api/changes/'+c.id+'/decision'} busyLabel="Saving…"
    actions={[...(c.superseded ? [] : [{name:'decision',value:'approve',label:'Approve'}]),{name:'decision',value:'reject',label:'Reject',quiet:true}]}>
    <label className="grow">Reviewer comment{minLength > 1 ? ' (at least ' + minLength + ' characters)' : ' (required)'}<input name="comment" minLength={minLength} maxLength={500} required/></label></DeskForm>;
}
function Change({c,children}) {
  return <article><p className="meta"><span className={'status '+(c.status ?? 'pending')}>{c.status ?? 'pending'}</span>{c.isCurrent ? 'Current value · ' : ''}V{c.previous} → V{c.revised} · {c.source}</p>
    <h3>{c.field}</h3><p className="delta"><del>{c.oldValue}</del> → <ins>{c.newValue}</ins></p>
    <div className="evidence"><Quote title={'Version ' + c.previous + ' says'} text={c.oldEvidence} value={c.oldValue}/><Quote title={'Version ' + c.revised + ' says'} text={c.newEvidence} value={c.newValue}/></div>
    <p><strong className={c.certainty === 'Uncertain' ? 'uncertain' : undefined}>{c.certainty} impact · {c.departments.join(' and ')}</strong><br/>{c.action}</p>
    {c.certainty === 'Uncertain' && <p className="meta">Check with Design before acting on this change.</p>}
    {c.superseded && <p className="notice">Superseded. V{c.superseded.version} already set this to {c.superseded.value}, so this change can only be rejected.</p>}
    {!c.status && !c.superseded && c.currentValue && c.currentValue !== c.oldValue && <p className="notice">The current approved value is {c.currentValue}, not {c.oldValue}.</p>}
    {c.status && <p className="decision">“{c.comment}”<br/><span className="meta">{c.reviewer} · {when(c.decided)}</span></p>}
    {children}</article>;
}
// Marks the changed value inside its evidence so a reviewer can check it at a glance.
function Quote({title,text,value}) {
  const at = text.indexOf(value);
  return <p><span className="meta">{title}</span><br/><q>{at < 0 ? text : <>{text.slice(0,at)}<mark>{value}</mark>{text.slice(at+value.length)}</>}</q></p>;
}
// "2026-12-21 08:02:51" from the database is always UTC.
function when(utc) {
  return new Date(utc.replace(' ','T') + 'Z').toLocaleString('en-GB',{day:'numeric',month:'short',year:'numeric',hour:'2-digit',minute:'2-digit',timeZone:'UTC'}) + ' UTC';
}
