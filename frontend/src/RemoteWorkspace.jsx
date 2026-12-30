import { useState, useEffect, useRef } from 'react';
import { ArrowLeft, Send, RefreshCw, LogOut, Copy, MessageCircle } from 'lucide-react';
import { getMessages, sendMessage } from './workspace-api.js';
export default function RemoteWorkspace({workspace,session,onBack,onLogout}) {
  const [messages,setMessages]=useState([]),[draft,setDraft]=useState(''),[error,setError]=useState(''),[sendError,setSendError]=useState(''),[busy,setBusy]=useState(false),[status,setStatus]=useState('Connecting…'),[copied,setCopied]=useState(false);
  const refreshRef=useRef(null), sending=useRef(false);
  useEffect(()=>{
    let alive=true, running=false;
    async function refresh(){if(!alive||running)return;running=true;try{const rows=await getMessages(workspace.remoteId,session.token);if(alive){setMessages(rows);setError('');setStatus('Synced · refreshes every 3 seconds');}}catch(e){if(alive){setError(e.message);setStatus('Sync unavailable');setMessages([]);}}finally{running=false;}}
    refreshRef.current=refresh;refresh();const timer=setInterval(refresh,3000);
    return()=>{alive=false;clearInterval(timer);refreshRef.current=null;};
  },[workspace.remoteId,session.token]);
  async function submit(e){e.preventDefault();if(sending.current||!draft.trim())return;sending.current=true;setBusy(true);setSendError('');try{await sendMessage(workspace.remoteId,draft,session.token);setDraft('');await refreshRef.current?.();}catch(e){setSendError(e.message);}finally{sending.current=false;setBusy(false);}}
  return <main className="pl-hub" style={{minHeight:'100vh'}}><div className="pl-hub-inner" style={{maxWidth:920,margin:'auto',padding:'32px 20px'}}>
    <header className="pl-hub-nav" style={{position:'static',padding:0,display:'flex',justifyContent:'space-between'}}><button className="button secondary" onClick={onBack}><ArrowLeft size={16}/> Workspaces</button><button className="button secondary" onClick={onLogout}><LogOut size={16}/> Sign out</button></header>
    <div className="page-intro"><div><div className="eyebrow">SERVER WORKSPACE / GENERAL CHAT</div><h1>{workspace.name}</h1><p>{status}</p></div></div>
    <section className="panel" style={{padding:16,marginBottom:16}}><p>Invitation code: <code>{workspace.code}</code> <button className="button secondary small" onClick={async()=>{try{await navigator.clipboard.writeText(workspace.code);setCopied(true);}catch{setCopied(false);}}}><Copy size={15}/>{copied?'Copied':'Copy'}</button></p><p className="muted">Share this code with another registered student. Subject channels, academic/social separation, materials and administration are not connected to this server yet.</p></section>
    <section className="panel" style={{padding:16}}><div style={{display:'flex',justifyContent:'space-between',alignItems:'center'}}><h2><MessageCircle size={18}/> General conversation</h2><button className="button secondary small" onClick={()=>refreshRef.current?.()}><RefreshCw size={15}/> Refresh</button></div>
    {error&&<p role="alert" className="error">{error}</p>}
    <div className="chat-scroll" style={{minHeight:220,maxHeight:'45vh',overflowY:'auto'}} aria-label="Server messages">{!messages.length&&!error&&<p className="muted">No messages loaded yet.</p>}{messages.map(m=><article className="message" key={m.id}><div className="message-content"><div className="message-meta"><strong>{String(m.sender_id)===String(session.user.id)?session.user.username:`Member #${m.sender_id}`}</strong><span>{m.created_at}</span></div><p style={{whiteSpace:'pre-wrap',overflowWrap:'anywhere'}}>{m.content}</p></div></article>)}</div>
    <form className="composer" onSubmit={submit}><textarea value={draft} onChange={e=>setDraft(e.target.value)} maxLength={4000} rows={2} aria-label="Your message" placeholder="Message this workspace…" disabled={busy}/>{sendError&&<p className="error" role="alert">{sendError}</p>}<div className="composer-foot"><span className="muted">Signed in as {session.user.username}</span><button className="button primary" disabled={busy||!draft.trim()} type="submit">{busy?'Sending…':'Send'}<Send size={15}/></button></div></form></section>
  </div></main>;
}
