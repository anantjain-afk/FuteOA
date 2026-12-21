'use client';
import {useState} from 'react';
import {useRouter} from 'next/navigation';

// `actions` renders several submit buttons that send different values for one field, such as Approve and Reject.
export default function DeskForm({endpoint,children,label,actions,busyLabel='Working…'}) {
  const [busy,setBusy] = useState(false), [message,setMessage] = useState(''), [failed,setFailed] = useState(false);
  const router = useRouter();
  async function submit(event) {
    event.preventDefault();
    const form = event.currentTarget;
    const body = new FormData(form,event.nativeEvent.submitter);
    const show = (text,error) => { setMessage(text); setFailed(error); };
    setBusy(true); show('',false);
    try {
      const response = await fetch(endpoint,{method:'POST',body});
      const result = await response.json();
      if (response.ok) {
        show(result.count !== undefined ? result.count + ' proposed changes · ' + result.source : 'Saved.',false);
        form.reset();
      } else show(result.error,true);
      // Refresh after a failure too, so a comparison left pending shows its retry button.
      router.refresh();
    } catch { show('Connection interrupted. Refresh before retrying.',true); }
    finally { setBusy(false); }
  }
  return <form onSubmit={submit}>{children}
    {actions ? actions.map(a=><button key={a.value} name={a.name} value={a.value} className={a.quiet?'quiet':undefined} disabled={busy}>{busy?busyLabel:a.label}</button>)
      : <button disabled={busy}>{busy?busyLabel:label}</button>}
    <span role="status" className={failed?'error':undefined}>{message}</span></form>;
}
