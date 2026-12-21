'use client';
import {useState} from 'react';
import {useRouter} from 'next/navigation';

export default function DeskForm({endpoint,children,label}) {
  const [busy,setBusy] = useState(false), [message,setMessage] = useState('');
  const router = useRouter();
  async function submit(event) {
    event.preventDefault();
    const form = event.currentTarget;
    setBusy(true); setMessage('');
    try {
      const response = await fetch(endpoint,{method:'POST',body:new FormData(form)});
      const result = await response.json();
      if (!response.ok) { setMessage(result.error); return; }
      setMessage(result.count !== undefined ? result.count + ' proposed changes · ' + result.source : 'Saved.');
      form.reset(); router.refresh();
    } catch { setMessage('Connection interrupted. Refresh before retrying.'); }
    finally { setBusy(false); }
  }
  return <form onSubmit={submit}>{children}<button disabled={busy}>{busy?'Working…':label}</button><span role="status">{message}</span></form>;
}
