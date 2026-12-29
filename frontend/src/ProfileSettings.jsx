import { useState } from 'react';
import { Camera, Check, GraduationCap, ImagePlus, Settings, ShieldCheck, UserRound, X } from 'lucide-react';
import { Dialog } from './ui.jsx';
import { isAvatar } from './profile-store.js';
import './profile.css';

export function ProfileAvatar({profile,large=false}) {
  const name=profile?.displayName||'Student';
  const initials=name.split(/\s+/).slice(0,2).map(n=>n[0]?.toUpperCase()).join('')||'S';
  return <span className={`pl-profile-avatar ${large?'large':''}`} aria-hidden="true">{profile?.avatar?<img src={profile.avatar} alt=""/>:initials}</span>;
}
export default function ProfileSettings({profile,session,onSave,onClose}) {
  const [draft,setDraft]=useState(profile), [tab,setTab]=useState('profile'), [error,setError]=useState(''), [busy,setBusy]=useState(false);
  const change=(key,value)=>setDraft(p=>({...p,[key]:value}));
  async function chooseImage(e) {
    const file=e.target.files?.[0]; if(!file)return; setError('');
    if(!['image/jpeg','image/png','image/webp'].includes(file.type)||file.size>300*1024){setError('Choose a PNG, JPG or WebP image under 300 KB.');return;}
    setBusy(true);
    try { const value=await new Promise((resolve,reject)=>{const r=new FileReader();r.onload=()=>resolve(r.result);r.onerror=reject;r.readAsDataURL(file);}); if(!isAvatar(value))throw Error(); change('avatar',value); }
    catch {setError('Could not read the profile image.');} finally{setBusy(false);}
  }
  function submit(e){e.preventDefault();setError('');try{onSave(draft);}catch(err){setError(err.message||'Unable to save settings on this device.');}}
  return <Dialog title="Your space, your way." description="Personalize how PaperLink feels on this device." className="pl-profile-dialog" onClose={onClose}>
    <div className="pl-profile-cover"><ProfileAvatar profile={draft} large/><div><span className="pl-profile-kicker">STUDENT IDENTITY</span><h3>{draft.displayName||'Student'}</h3><p>{session.demo?'Demo account':`Signed in as ${session.user.username}`}</p></div><ShieldCheck size={21}/></div>
    <div className="pl-profile-tabs" role="group" aria-label="Settings sections"><button type="button" aria-pressed={tab==='profile'} onClick={()=>setTab('profile')}><UserRound size={16}/> Profile</button><button type="button" aria-pressed={tab==='preferences'} onClick={()=>setTab('preferences')}><Settings size={16}/> Preferences</button></div>
    <form className="form pl-profile-form" onSubmit={submit}>
    {tab==='profile'?<><div className="pl-photo-row"><label className="button secondary pl-photo-label"><ImagePlus size={16}/> Change photo<input type="file" accept="image/png,image/jpeg,image/webp" onChange={chooseImage} aria-label="Choose profile photo" disabled={busy}/></label>{draft.avatar&&<button type="button" className="button secondary" onClick={()=>change('avatar','')}><X size={14}/> Remove</button>}<small>JPG, PNG, WebP · 300 KB max</small></div><label>Display name<input required maxLength={60} value={draft.displayName} onChange={e=>change('displayName',e.target.value)}/></label><div className="pl-profile-section"><GraduationCap size={17}/> Academic details <span>Optional</span></div><label>College or institution<input maxLength={100} placeholder="Your college" value={draft.institution} onChange={e=>change('institution',e.target.value)}/></label><div className="pl-profile-fields"><label>Course<input maxLength={80} placeholder="B.E. CSE" value={draft.course} onChange={e=>change('course',e.target.value)}/></label><label>Semester<input maxLength={30} placeholder="Semester 2" value={draft.semester} onChange={e=>change('semester',e.target.value)}/></label></div><label>About you<textarea rows={2} maxLength={180} placeholder="What are you learning?" value={draft.bio} onChange={e=>change('bio',e.target.value)}/></label></>:<div className="pl-profile-preferences"><label className="pl-pref-row"><span><strong>Reduce motion</strong><small>Turn off decorative animations in the workspace hub and dashboard. System reduced-motion preferences still apply.</small></span><input type="checkbox" checked={draft.reduceMotion} onChange={e=>change('reduceMotion',e.target.checked)}/></label><label className="pl-pref-row"><span><strong>Open AI panel by default</strong><small>Show the assistant when opening a subject on a wide screen. You can always toggle it manually.</small></span><input type="checkbox" checked={draft.defaultAI} onChange={e=>change('defaultAI',e.target.checked)}/></label><div className="pl-profile-info"><ShieldCheck size={19}/><p>Login email, password and server account details are not editable here. These preferences only affect this browser.</p></div></div>}
    {error&&<p className="error" role="alert">{error}</p>}
    <div className="pl-profile-info"><Camera size={17}/><p>Profile details and photos stay on this device. Changes do not update your backend account or older messages.</p></div>
    <div className="form-actions"><button className="button secondary" type="button" onClick={onClose}>Cancel</button><button className="button primary" type="submit" disabled={busy||!draft.displayName.trim()}><Check size={16}/> Save settings</button></div></form>
  </Dialog>;
}
