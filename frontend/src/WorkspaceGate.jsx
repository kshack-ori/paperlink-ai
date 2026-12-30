import { useState, useRef, useEffect } from 'react';
import { ArrowRight, ArrowUpRight, BookOpen, Check, Copy, Hash, Layers3, LogOut, Plus, Users, X } from 'lucide-react';
import App from './App.jsx';
import RemoteWorkspace from './RemoteWorkspace.jsx';
import {
  createRemote,
  joinRemote,
  listRemoteSpaces
} from './workspace-api.js';
import ProfileSettings, { ProfileAvatar } from './ProfileSettings.jsx';
import { readProfile, saveProfile } from './profile-store.js';
import { editWorkspace, rotateWorkspaceCode, removeWorkspace } from './admin-store.js';
import { workspaceDataPrefix, createWorkspace, findWorkspace, normalizeCode, readWorkspaces, saveWorkspaces, workspaceStorageKey } from './workspace-store.js';
import './workspace.css';

export default function WorkspaceGate({session, onLogout}) {
  const key = workspaceStorageKey(session);
  const remoteKey=key+'-server-cache';
  const [spaces, setSpaces] = useState(() =>
  session.demo ? readWorkspaces(localStorage, key) : []
);

const [loadingSpaces, setLoadingSpaces] = useState(!session.demo);
const [spacesError, setSpacesError] = useState('');
const [reloadSpaces, setReloadSpaces] = useState(0);
  const [busy,setBusy]=useState(false);
  const submitting=useRef(false);
  const [active,setActive] = useState(null);
  useEffect(() => {
  if (session.demo || active) return;

  let alive = true;

  async function loadSpaces() {
    setLoadingSpaces(true);
    setSpacesError('');

    try {
      const rows = await listRemoteSpaces(session.token);

      if (!alive) return;

      setSpaces(rows);

      try {
        localStorage.setItem(
          remoteKey,
          JSON.stringify(rows)
        );
      } catch {
        // Server listing remains available without cache.
      }

    } catch (e) {
      if (alive) {
        setSpacesError(
          e.message || 'Unable to load workspaces.'
        );
      }
    } finally {
      if (alive) setLoadingSpaces(false);
    }
  }

  loadSpaces();

  return () => {
    alive = false;
  };
}, [
  session.demo,
  session.token,
  remoteKey,
  active,
  reloadSpaces
]);
  const [profile,setProfile] = useState(() => readProfile(localStorage,session));
  const [settingsOpen,setSettingsOpen] = useState(false);
  const [notice,setNotice] = useState('');
  const noticeTimer = useRef(null);
  useEffect(() => () => clearTimeout(noticeTimer.current), []);
  function updateProfile(draft) { const next=saveProfile(localStorage,session,draft);setProfile(next);setSettingsOpen(false);setNotice('Profile settings saved on this device');clearTimeout(noticeTimer.current);noticeTimer.current=setTimeout(()=>setNotice(''),3000); }
  const [mode,setMode] = useState(null);
  const [name,setName] = useState('');
  const [description,setDescription] = useState('');
  const [code,setCode] = useState('');
  const [error,setError] = useState('');
  const [copied,setCopied] = useState('');
  const dialog = useRef(null);
  const copyTimer = useRef(null);
  useEffect(() => () => clearTimeout(copyTimer.current), []);
  useEffect(() => { if (mode && !dialog.current?.open) dialog.current?.showModal(); if (!mode && dialog.current?.open) dialog.current?.close(); },[mode]);
  function open(next) { setError(''); setName(''); setDescription(''); setCode(''); setMode(next); }
  async function submit(event) {
    event.preventDefault(); setError('');
    if(submitting.current)return;
    if(!session.demo){
      if(mode==='create'&&!name.trim()||mode==='join'&&!code.trim()){setError('Enter a valid name or code.');return;}
      submitting.current=true;setBusy(true);
      try{
        const w=mode==='join'?await joinRemote(code,session.token):await createRemote(name,session.token);
        const next=[...spaces.filter(x=>x.id!==w.id),w];
        try{localStorage.setItem(remoteKey,JSON.stringify(next.filter(x=>x.remote)));}catch{setNotice('Workspace connected, but this browser could not save the shortcut.');}
        setSpaces(next);setMode(null);setActive(w);
      }catch(e){setError(e.message);}finally{submitting.current=false;setBusy(false);}return;
    }
    if (mode === 'join') {
      const found = findWorkspace(spaces,code);
      if (!found) { setError('No matching workspace on this device for this account. Live invitations require the backend.'); return; }
      setMode(null); setActive(found); return;
    }
    try {
      const next = createWorkspace(spaces,name,description);
      const updated = [...spaces,next];
      saveWorkspaces(localStorage,key,updated);
      setSpaces(updated); setMode(null);
    } catch (e) { setError(e.message || 'Could not save workspace on this device.'); }
  }
  async function copyCode(w) {
    clearTimeout(copyTimer.current);
    try { await navigator.clipboard.writeText(w.code); setCopied(w.id); copyTimer.current=setTimeout(() => setCopied(''),2000); }
    catch { setCopied('failed-'+w.id); copyTimer.current=setTimeout(() => setCopied(''),3500); }
  }
  function updateWorkspace(next) {
    saveWorkspaces(localStorage,key,next.filter(w=>!w.remote));
    setSpaces(next);
    setActive(current=>next.find(w=>w.id===current?.id)||null);
  }
  function deleteWorkspace(confirmation) {
    const next=removeWorkspace(spaces,active.id,confirmation);
    const prefix=workspaceDataPrefix(session,active);
    saveWorkspaces(localStorage,key,next.filter(w=>!w.remote));
    for(const suffix of ['subjects','messages','materials']) localStorage.removeItem(prefix+suffix);
    setSpaces(next);setActive(null);
  }
  const settings = settingsOpen && <ProfileSettings profile={profile} session={session} onSave={updateProfile} onClose={()=>setSettingsOpen(false)}/>;
  const feedback = notice && <div className="pl-settings-notice" role="status">{notice}</div>;
  if (active?.remote) return <RemoteWorkspace key={active.id} workspace={active} session={session} onBack={()=>setActive(null)} onLogout={onLogout}/>;
  if (active) return <div className={`pl-profile-scope ${profile.reduceMotion?'reduce-motion':''}`}><App key={active.id} user={session.user} profile={profile} onProfile={()=>setSettingsOpen(true)} demo={session.demo} workspace={active} onEditWorkspace={(name,description)=>updateWorkspace(editWorkspace(spaces,active.id,name,description))} onRotateWorkspace={()=>updateWorkspace(rotateWorkspaceCode(spaces,active.id))} onRemoveWorkspace={deleteWorkspace} onSwitchWorkspace={() => setActive(null)} onLogout={onLogout}/>{settings}{feedback}</div>;
  return <div className={`pl-profile-scope ${profile.reduceMotion?'reduce-motion':''}`}><main className="pl-hub">
    <div className="pl-hub-atmosphere" aria-hidden="true"><div/><div/></div>
    <header className="pl-hub-nav"><div className="pl-hub-brand"><span><BookOpen size={22}/></span>paperlink<span className="pl-hub-accent">.ai</span></div><div className="pl-hub-account"><button className="pl-hub-quiet" onClick={()=>setSettingsOpen(true)} aria-label="Open profile and settings"><ProfileAvatar profile={profile}/><span className="pl-hub-profile-label">Profile</span></button><button className="pl-hub-quiet" onClick={onLogout}><LogOut size={16}/> {session.demo ? 'Exit demo' : 'Sign out'}</button></div></header>
    <div className="pl-hub-inner">
      <section className="pl-hub-intro"><div className="pl-hub-kicker"><span/> 01 / YOUR LEARNING NETWORK</div><h1>Find your<br/><em>learning space.</em></h1><p>Welcome, {profile.displayName}. Bring classmates, conversations and notes into one focused classroom.</p><div className="pl-hub-local">
  <span/>
  {session.demo
    ? 'LOCAL DEMO - No live sync'
    : loadingSpaces
      ? 'SERVER WORKSPACES - Connecting...'
      : spacesError
        ? 'SERVER WORKSPACES - Sync unavailable'
        : 'SERVER WORKSPACES - Connected'}
</div>
</section>
      <section className="pl-hub-actions" aria-label="Workspace actions">
        <button className="pl-hub-action pl-hub-create" onClick={() => open('create')}><span className="pl-hub-action-icon"><Plus size={26}/></span><span className="pl-hub-action-num">01 / CREATE</span><strong>Start something<br/>together.</strong><span className="pl-hub-action-desc">Create a classroom for your course, team or study group.</span><span className="pl-hub-action-link">Create workspace <ArrowRight size={18}/></span></button>
        <button className="pl-hub-action pl-hub-join" onClick={() => open('join')}><span className="pl-hub-action-icon"><Users size={26}/></span><span className="pl-hub-action-num">02 / CONNECT</span><strong>Already have<br/>a code?</strong><span className="pl-hub-action-desc">{session.demo?'Open a saved workspace using its local invitation code.':'Join a server workspace using its invitation code.'}</span><span className="pl-hub-action-link">Join workspace <ArrowRight size={18}/></span></button>
      </section>
      <section className="pl-hub-spaces" aria-labelledby="pl-hub-spaces-title"><div className="pl-hub-section-head"><div><div className="pl-hub-kicker">03 / YOUR SPACES</div><h2 id="pl-hub-spaces-title">Pick up where you left off.</h2></div><span className="pl-hub-count">{String(spaces.length).padStart(2,'0')} SPACES</span></div><div className="pl-hub-list">
        {!session.demo && loadingSpaces && (
  <p role="status">
    Loading your workspaces...
  </p>
)}

{!session.demo && spacesError && (
  <div role="alert">
    <p className="pl-hub-error">
      {spacesError}
    </p>
    <button
      className="pl-hub-quiet"
      onClick={() => setReloadSpaces(n => n + 1)}
    >
      Retry connection
    </button>
  </div>
)}

{!loadingSpaces && !spacesError && !spaces.length && (
  <p>
    No workspaces yet. Create one or join
    using an invitation code.
  </p>
)}{spaces.map(w => <article className="pl-hub-space" key={w.id}><button className="pl-hub-space-open" onClick={() => setActive(w)}><span className="pl-hub-space-icon">{w.sample ? <Layers3 size={22}/> : <Hash size={22}/>}</span><span className="pl-hub-space-text"><strong>{w.name}</strong><small>{w.description}</small></span><ArrowUpRight size={18}/></button><div className="pl-hub-code"><span>{w.sample ? 'SAMPLE SPACE' : w.remote?'SERVER CODE':'LOCAL CODE'}</span><button title="Copy invitation code" onClick={() => copyCode(w)} aria-label={`Copy code for ${w.name}`}><code>{w.code}</code>{copied===w.id?<Check size={15}/>:<Copy size={15}/>}</button>{copied===w.id && <small role="status">Copied</small>}{copied==='failed-'+w.id && <small role="status">Select the code manually</small>}</div></article>)}</div></section>
      <footer className="pl-hub-footer">PAPERLINK AI / WEB WORKS 2026 <span>{session.demo?'Workspace codes work only in this browser.':'Server codes are shareable. Saved workspace shortcuts are local to this browser.'}</span></footer>
    </div>
    <dialog ref={dialog} className="pl-hub-dialog" onCancel={e=>{if(busy)e.preventDefault();else setMode(null);}} onClick={e => { if(!busy&&e.target===dialog.current) setMode(null); }}><form onSubmit={submit}><div className="pl-hub-dialog-head"><span className="pl-hub-action-icon">{mode==='join'?<Users size={24}/>:<Plus size={24}/>}</span><button type="button" className="pl-hub-quiet" aria-label="Close dialog" disabled={busy} onClick={() => setMode(null)}><X size={20}/></button></div><h2>{mode==='join'?'Join a workspace':'Create a workspace'}</h2><p>{mode==='join'?(session.demo?'Use a code from one of your saved local spaces.':'Enter the exact code shared by a classmate.'):'Give your new classroom a name. You can add subjects once you enter.'}</p>{mode==='join'?<label>Workspace code<input autoFocus required maxLength={64} placeholder="Invitation code" value={code} onChange={e=>setCode(session.demo?normalizeCode(e.target.value):e.target.value)}/></label>:<><label>Workspace name<input autoFocus required maxLength={64} placeholder="e.g. CSE Semester 2" value={name} onChange={e=>setName(e.target.value)}/></label>{session.demo&&<label>Description (optional)<textarea maxLength={120} rows={2} placeholder="What is this classroom for?" value={description} onChange={e=>setDescription(e.target.value)}/></label>}</>}{error&&<p className="pl-hub-error" role="alert">{error}</p>}<button type="submit" disabled={busy} className="pl-hub-primary">{busy?'Connecting…':mode==='join'?'Open workspace':'Create workspace'} <ArrowRight size={18}/></button><small>{session.demo?'Local demo only. No remote invitation is sent.':'Uses the live backend. Description and subject management are pending.'}</small></form></dialog>
  </main>{settings}{feedback}</div>;
}
