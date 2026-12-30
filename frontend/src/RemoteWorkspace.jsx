import { useState, useEffect, useRef } from 'react';
import { ArrowLeft, Send, RefreshCw, LogOut, Copy, Hash, Menu, X, FileText, Sparkles, SlidersHorizontal, CircleHelp, Lock } from 'lucide-react';
import { Logo, Avatar, IconButton } from './ui.jsx';
import { getMessages, sendMessage } from './workspace-api.js';
export default function RemoteWorkspace({workspace,session,onBack,onLogout}) {
  const [messages,setMessages]=useState([]),[draft,setDraft]=useState(''),[error,setError]=useState(''),[sendError,setSendError]=useState(''),[busy,setBusy]=useState(false),[status,setStatus]=useState('Connecting…'),[copied,setCopied]=useState(false);
  const refreshRef=useRef(null), sending=useRef(false);
  const [mobile,setMobile]=useState(false); const [copyError,setCopyError]=useState(false);
  const scroll=useRef(null); const nearBottom=useRef(true);
  useEffect(()=>{if(nearBottom.current&&scroll.current)scroll.current.scrollTop=scroll.current.scrollHeight;},[messages]);
  useEffect(()=>{
    let alive=true, running=false;
    async function refresh(){if(!alive||running)return;running=true;try{const rows=await getMessages(workspace.remoteId,session.token);if(alive){setMessages(rows);setError('');setStatus('Synced · refreshes every 3 seconds');}}catch(e){if(alive){setError(e.message);setStatus('Sync unavailable');setMessages([]);}}finally{running=false;}}
    refreshRef.current=refresh;refresh();const timer=setInterval(refresh,3000);
    return()=>{alive=false;clearInterval(timer);refreshRef.current=null;};
  },[workspace.remoteId,session.token]);
  async function submit(e){e.preventDefault();if(sending.current||!draft.trim())return;sending.current=true;setBusy(true);setSendError('');try{await sendMessage(workspace.remoteId,draft,session.token);setDraft('');await refreshRef.current?.();}catch(e){setSendError(e.message);}finally{sending.current=false;setBusy(false);}}
  function sender(m){return String(m.sender_id)===String(session.user.id)?session.user.username:`Member #${m.sender_id}`;}
  function time(value){const d=new Date(value);return Number.isNaN(d.getTime())?String(value??''):d.toLocaleString();}
  return <div className="app-shell">
    <button className={`mobile-scrim ${mobile?'visible':''}`} aria-label="Close navigation" onClick={()=>setMobile(false)}/>
    <aside className={`sidebar ${mobile?'mobile-open':''}`} aria-label="Workspace navigation">
      <div className="sidebar-brand"><Logo/><IconButton icon={X} label="Close navigation" className="mobile-close" onClick={()=>setMobile(false)}/></div>
      <button className="workspace-switch pl-workspace-switch" onClick={onBack}><div className="workspace-avatar">{workspace.name[0]?.toUpperCase()}</div><div className="pl-workspace-switch-text"><strong>{workspace.name}</strong><small>Switch workspace</small></div><ArrowLeft size={15}/></button>
      <div className="side-scroll"><div className="nav-group"><span className="side-label">WORKSPACE</span><button className="nav-item active" onClick={()=>setMobile(false)} aria-current="page"><Hash size={17}/><span>General chat</span></button>
      {[[CircleHelp,'Study questions'],[FileText,'Materials'],[SlidersHorizontal,'Workspace settings'],[Sparkles,'Ask AI']].map(([Icon,label])=><button key={label} className="nav-item" disabled title="Awaiting backend integration" style={{opacity:.55}}><Icon size={17}/><span>{label}</span><Lock size={12}/></button>)}</div>
      <div className="nav-group"><span className="side-label">SUBJECTS</span><p className="muted" style={{padding:'8px 11px',fontSize:12}}>Subject channels awaiting API integration.</p></div></div>
      <div className="sidebar-bottom"><div className="demo-status"><span className="status-dot" style={{background:error?'#f87171':undefined}}/><span>{status}</span></div><div className="profile"><Avatar name={session.user.username} size="medium"/><div className="auth-profile-name"><strong>{session.user.username}</strong><small>Server account</small></div></div><button className="auth-logout" onClick={onLogout}><LogOut size={16}/> Sign out</button></div>
    </aside>
    <div className="app-main"><header className="topbar"><div className="breadcrumbs"><IconButton icon={Menu} label="Open navigation" className="mobile-menu" onClick={()=>setMobile(true)}/><span className="crumb-root">Workspace</span><span className="crumb-current">General chat</span></div><button className="button secondary small" onClick={()=>refreshRef.current?.()}><RefreshCw size={15}/> Refresh</button></header>
    <main className="main-content workspace-view" style={{display:'flex',flexDirection:'column',padding:'clamp(12px, 2vw, 26px)',gap:14}}>
      <div className="page-intro"><div><div className="eyebrow">COMMON / SERVER WORKSPACE</div><h1>General chat<span className="accent-text">.</span></h1><p>{workspace.name} · Shared conversation</p></div></div>
      <section className="panel" style={{padding:12,flexShrink:0}}><div style={{display:'flex',alignItems:'center',gap:10,flexWrap:'wrap'}}><span className="muted">Invitation code</span><code style={{overflowWrap:'anywhere'}}>{workspace.code}</code><button className="button secondary small" onClick={async()=>{try{await navigator.clipboard.writeText(workspace.code);setCopied(true);setCopyError(false);}catch{setCopied(false);setCopyError(true);}}}><Copy size={15}/>{copied?'Copied':'Copy'}</button>{copyError&&<span role="status">Copy the code manually.</span>}</div></section>
      <section className="panel chat-container" style={{flex:1,minHeight:0}}><div style={{display:'flex',alignItems:'center',gap:8,padding:'14px 20px',borderBottom:'1px solid var(--border)'}}><Hash size={17}/><strong>Discussion</strong><span className="muted" style={{marginLeft:'auto',fontSize:12}}>Server messages</span></div>
      {error&&<p role="alert" style={{padding:12,color:'#fca5a5'}}>{error}</p>}
      <div ref={scroll} onScroll={e=>{const el=e.currentTarget;nearBottom.current=el.scrollHeight-el.scrollTop-el.clientHeight<80;}} className="chat-scroll" aria-label="Server messages">{!messages.length&&!error&&<p className="muted">{status==='Connecting…'?'Loading messages…':'No messages yet. Start the conversation.'}</p>}{messages.map(m=><article className="message" key={m.id}><Avatar name={sender(m)} size="medium"/><div className="message-content"><div className="message-meta"><strong>{sender(m)}</strong><span className="mono">{time(m.created_at)}</span></div><p>{m.content}</p></div></article>)}</div>
      <form className="composer" onSubmit={submit}><textarea value={draft} onChange={e=>setDraft(e.target.value)} maxLength={4000} rows={2} aria-label="Your message" placeholder="Message this workspace…" disabled={busy}/>{sendError&&<p role="alert" style={{color:'#fca5a5'}}>{sendError}</p>}<div className="composer-foot"><span className="muted">Signed in as {session.user.username}</span><button className="button primary" disabled={busy||!draft.trim()} type="submit">{busy?'Sending…':'Send'}<Send size={15}/></button></div></form></section>
    </main></div></div>;
}
