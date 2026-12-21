'use client';
// Shown when the page itself cannot load, for example while the database is unreachable.
export default function Unavailable() {
  return <section className="login"><h1>Workspace unavailable</h1><p>Saved briefs and decisions are safe. Wait a few seconds and retry.</p>
    <button onClick={()=>window.location.reload()}>Retry</button></section>;
}
