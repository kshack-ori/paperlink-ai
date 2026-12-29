import { useState, useRef, useEffect } from 'react';
import { ArrowRight, ArrowUpRight, BookOpen, Check, Copy, Hash, Layers3, LogOut, Plus, Users, X } from 'lucide-react';
import App from './App.jsx';
import ProfileSettings, { ProfileAvatar } from './ProfileSettings.jsx';
import { readProfile, saveProfile } from './profile-store.js';
import { editWorkspace, rotateWorkspaceCode, removeWorkspace } from './admin-store.js';
import { workspaceDataPrefix, createWorkspace, findWorkspace, normalizeCode, readWorkspaces, saveWorkspaces, workspaceStorageKey } from './workspace-store.js';
import './workspace.css';

export default function WorkspaceGate({session, onLogout}) {
  const key = workspaceStorageKey(session);
  const [spaces,setSpaces] = useState(() => readWorkspaces(localStorage,key));
  const [active,setActive] = useState(null);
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
  function submit(event) {
    event.preventDefault(); setError('');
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
    saveWorkspaces(localStorage,key,next);
    setSpaces(next);
    setActive(current=>next.find(w=>w.id===current?.id)||null);
  }
  function deleteWorkspace(confirmation) {
    const next=removeWorkspace(spaces,active.id,confirmation);
    const prefix=workspaceDataPrefix(session,active);
    saveWorkspaces(localStorage,key,next);
    for(const suffix of ['subjects','messages','materials']) localStorage.removeItem(prefix+suffix);
    setSpaces(next);setActive(null);
  }
  const settings = settingsOpen && <ProfileSettings profile={profile} session={session} onSave={updateProfile} onClose={()=>setSettingsOpen(false)}/>;
  const feedback = notice && <div className="pl-settings-notice" role="status">{notice}</div>;
  if (active) return <div className={`pl-profile-scope ${profile.reduceMotion?'reduce-motion':''}`}><App key={active.id} user={session.user} profile={profile} onProfile={()=>setSettingsOpen(true)} demo={session.demo} workspace={active} onEditWorkspace={(name,description)=>updateWorkspace(editWorkspace(spaces,active.id,name,description))} onRotateWorkspace={()=>updateWorkspace(rotateWorkspaceCode(spaces,active.id))} onRemoveWorkspace={deleteWorkspace} onSwitchWorkspace={() => setActive(null)} onLogout={onLogout}/>{settings}{feedback}</div>;
  return <div className={`pl-profile-scope ${profile.reduceMotion?'reduce-motion':''}`}><main className="pl-hub">
    <div className="pl-hub-atmosphere" aria-hidden="true"><div/><div/></div>
    <header className="pl-hub-nav"><div className="pl-hub-brand"><span><BookOpen size={22}/></span>paperlink<span className="pl-hub-accent">.ai</span></div><div className="pl-hub-account"><button className="pl-hub-quiet" onClick={()=>setSettingsOpen(true)} aria-label="Open profile and settings"><ProfileAvatar profile={profile}/><span className="pl-hub-profile-label">Profile</span></button><button className="pl-hub-quiet" onClick={onLogout}><LogOut size={16}/> {session.demo ? 'Exit demo' : 'Sign out'}</button></div></header>
    <div className="pl-hub-inner">
      <section className="pl-hub-intro"><div className="pl-hub-kicker"><span/> 01 / YOUR LEARNING NETWORK</div><h1>Find your<br/><em>learning space.</em></h1><p>Welcome, {profile.displayName}. Bring classmates, conversations and notes into one focused classroom.</p><div className="pl-hub-local"><span/> LOCAL WORKSPACE MODE · No live sync yet</div></section>
      <section className="pl-hub-actions" aria-label="Workspace actions">
        <button className="pl-hub-action pl-hub-create" onClick={() => open('create')}><span className="pl-hub-action-icon"><Plus size={26}/></span><span className="pl-hub-action-num">01 / CREATE</span><strong>Start something<br/>together.</strong><span className="pl-hub-action-desc">Create a classroom for your course, team or study group.</span><span className="pl-hub-action-link">Create workspace <ArrowRight size={18}/></span></button>
        <button className="pl-hub-action pl-hub-join" onClick={() => open('join')}><span className="pl-hub-action-icon"><Users size={26}/></span><span className="pl-hub-action-num">02 / CONNECT</span><strong>Already have<br/>a code?</strong><span className="pl-hub-action-desc">Open a saved workspace using its local invitation code.</span><span className="pl-hub-action-link">Join workspace <ArrowRight size={18}/></span></button>
      </section>
      <section className="pl-hub-spaces" aria-labelledby="pl-hub-spaces-title"><div className="pl-hub-section-head"><div><div className="pl-hub-kicker">03 / YOUR SPACES</div><h2 id="pl-hub-spaces-title">Pick up where you left off.</h2></div><span className="pl-hub-count">{String(spaces.length).padStart(2,'0')} SPACES</span></div><div className="pl-hub-list">{spaces.map(w => <article className="pl-hub-space" key={w.id}><button className="pl-hub-space-open" onClick={() => setActive(w)}><span className="pl-hub-space-icon">{w.sample ? <Layers3 size={22}/> : <Hash size={22}/>}</span><span className="pl-hub-space-text"><strong>{w.name}</strong><small>{w.description}</small></span><ArrowUpRight size={18}/></button><div className="pl-hub-code"><span>{w.sample ? 'SAMPLE SPACE' : 'LOCAL CODE'}</span><button title="Copy local invitation code" onClick={() => copyCode(w)} aria-label={`Copy code for ${w.name}`}><code>{w.code}</code>{copied===w.id?<Check size={15}/>:<Copy size={15}/>}</button>{copied===w.id && <small role="status">Copied</small>}{copied==='failed-'+w.id && <small role="status">Select the code manually</small>}</div></article>)}</div></section>
      <footer className="pl-hub-footer">PAPERLINK AI / WEB WORKS 2026 <span>Workspace codes work only in this browser, for this account.</span></footer>
    </div>
    <dialog ref={dialog} className="pl-hub-dialog" onCancel={() => setMode(null)} onClick={e => { if(e.target===dialog.current) setMode(null); }}><form onSubmit={submit}><div className="pl-hub-dialog-head"><span className="pl-hub-action-icon">{mode==='join'?<Users size={24}/>:<Plus size={24}/>}</span><button type="button" className="pl-hub-quiet" aria-label="Close dialog" onClick={() => setMode(null)}><X size={20}/></button></div><h2>{mode==='join'?'Join a workspace':'Create a workspace'}</h2><p>{mode==='join'?'Use a code from one of your saved local spaces.':'Give your new classroom a name. You can add subjects once you enter.'}</p>{mode==='join'?<label>Workspace code<input autoFocus required maxLength={12} placeholder="CAMPUS01" value={code} onChange={e=>setCode(normalizeCode(e.target.value))}/></label>:<><label>Workspace name<input autoFocus required maxLength={64} placeholder="e.g. CSE Semester 2" value={name} onChange={e=>setName(e.target.value)}/></label><label>Description (optional)<textarea maxLength={120} rows={2} placeholder="What is this classroom for?" value={description} onChange={e=>setDescription(e.target.value)}/></label></>}{error&&<p className="pl-hub-error" role="alert">{error}</p>}<button type="submit" className="pl-hub-primary">{mode==='join'?'Open workspace':'Create workspace'} <ArrowRight size={18}/></button><small>Local demo only. No remote invitation is sent.</small></form></dialog>
  </main>{settings}{feedback}</div>;
}
