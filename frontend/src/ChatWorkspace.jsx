import { useState, useEffect, useRef } from 'react';
import { ArrowRight, CircleHelp, MessageCircle, MessageSquare, Search, Send, Sparkles, Upload, Pin, Reply, Pencil, Trash2, X, BookOpen } from 'lucide-react';
import { Avatar, IconButton, Empty } from './ui.jsx';
import { messageChannel, isOwnMessage } from './chat-store.js';
import './chat-workspace.css';

const emojis = ['👍','❤️','💡'];
export default function ChatWorkspace({subject, items, onSend, onUpload, onAsk, questionMode, onModeChange, onUpdate, onDelete, username, authorId}) {
  const [channel,setChannel] = useState(subject.id === 'general' ? 'social' : 'academic');
  const [draft,setDraft] = useState('');
  const [query,setQuery] = useState('');
  const [pinnedOnly,setPinnedOnly] = useState(false);
  const [reply,setReply] = useState(null);
  const [editing,setEditing] = useState(null);
  const bottom = useRef(null);
  const composer = useRef(null);
  const activeChannel = questionMode ? 'academic' : channel;
  const channelItems = items.filter(m => messageChannel(m) === activeChannel);
  const visible = channelItems.filter(m => (!pinnedOnly || m.pinned) && `${m.text} ${m.name}`.toLowerCase().includes(query.trim().toLowerCase()));
  useEffect(() => { if (questionMode) { setChannel('academic'); setQuery(''); setPinnedOnly(false); } }, [questionMode]);
  useEffect(() => { bottom.current?.scrollIntoView({block:'nearest'}); }, [channelItems.length, activeChannel]);
  function clearContext(){ setDraft(''); setEditing(null); setReply(null); }
  function switchChannel(next){ if(next===activeChannel) return; clearContext(); setQuery(''); setPinnedOnly(false); onModeChange(false); setChannel(next); }
  function submit(e){ e.preventDefault(); const text=draft.trim(); if(!text)return;
    if(editing){ const original=items.find(m=>m.id===editing); if(original && isOwnMessage(original,authorId,username)) onUpdate(editing,{text,edited:true}); }
    else onSend(subject.id,text,questionMode?'question':'chat',{channel:activeChannel,replyTo:reply?.id || null});
    clearContext(); onModeChange(false);
  }
  function startReply(m){setEditing(null);setDraft('');setReply(m);onModeChange(false);composer.current?.focus();}
  function startEdit(m){setReply(null);setEditing(m.id);setDraft(m.text);onModeChange(false);composer.current?.focus();}
  function react(m,emoji){const previous=Array.isArray(m.reactions)?m.reactions:[];onUpdate(m.id,{reactions:previous.includes(emoji)?previous.filter(x=>x!==emoji):[...previous,emoji]});}
  function remove(m){if(!window.confirm('Delete this message?'))return;onDelete(m.id);if(editing===m.id||reply?.id===m.id)clearContext();}
  return <div className="chat-body pl-chat-enhanced">
    <div className="pl-channel-bar" aria-label="Discussion channels">
      <button type="button" className={activeChannel==='academic'?'selected':''} aria-pressed={activeChannel==='academic'} onClick={()=>switchChannel('academic')}><BookOpen size={16}/> Academic <small>{items.filter(m=>messageChannel(m)==='academic').length}</small></button>
      <button type="button" className={activeChannel==='social'?'selected':''} aria-pressed={activeChannel==='social'} onClick={()=>switchChannel('social')}><MessageCircle size={16}/> Social <small>{items.filter(m=>messageChannel(m)==='social').length}</small></button>
    </div>
    <div className="pl-chat-filter"><div className="search-field"><Search size={16}/><input value={query} onChange={e=>setQuery(e.target.value)} aria-label="Search messages" placeholder="Search this channel…"/></div><button type="button" className={`button small ${pinnedOnly?'primary':'secondary'}`} aria-pressed={pinnedOnly} onClick={()=>setPinnedOnly(v=>!v)}><Pin size={15}/> Pinned</button></div>
    <div className="chat-scroll" aria-label={`${activeChannel} messages`}>
      <div className="chat-date"><span/>{activeChannel==='academic'?'Academic discussion':'Social conversation'}<span/></div>
      {!visible.length&&<Empty icon={MessageSquare} title={query||pinnedOnly?'No matching messages':'Start the conversation'} description={query||pinnedOnly?'Try another search or turn off the pinned filter.':activeChannel==='academic'?'Share an explanation or ask a study question.':'Catch up with your classmates here.'}/>}
      {visible.map(m=>{const original=items.find(x=>x.id===m.replyTo);const own=isOwnMessage(m,authorId,username);const reactions=Array.isArray(m.reactions)?m.reactions:[];return <article key={m.id} className={`message ${m.kind==='question'?'question-message':''}`}><Avatar name={m.name} size="medium"/><div className="message-content"><div className="message-meta"><strong>{m.name}</strong><span className="mono">{m.time}</span>{m.kind==='question'&&<span className="question-tag"><CircleHelp size={12}/> Study question</span>}{m.edited&&<small className="muted">edited</small>}{m.pinned&&<span className="pl-pin-label"><Pin size={12}/> Pinned</span>}</div>{m.replyTo&&<div className="pl-chat-quote">↳ {original?`${original.name}: ${original.text}`:'Original message deleted'}</div>}<p>{m.text}</p>{m.kind==='question'&&<button className="text-button" onClick={()=>onAsk(subject.id,m.text)}><Sparkles size={14}/> Find an answer <ArrowRight size={13}/></button>}
      <div className="pl-message-actions"><button type="button" onClick={()=>startReply(m)}><Reply size={13}/> Reply</button><button type="button" onClick={()=>onUpdate(m.id,{pinned:!m.pinned})} aria-pressed={!!m.pinned}><Pin size={13}/>{m.pinned?'Unpin':'Pin'}</button>{emojis.map(emoji=><button type="button" key={emoji} aria-label={`React ${emoji}`} aria-pressed={reactions.includes(emoji)} onClick={()=>react(m,emoji)}>{emoji}</button>)}{own&&<><button type="button" onClick={()=>startEdit(m)}><Pencil size={13}/> Edit</button><button type="button" onClick={()=>remove(m)}><Trash2 size={13}/> Delete</button></>}</div></div></article>;})}<div ref={bottom}/>
    </div>
    <form className="composer" onSubmit={submit}>
      {(reply||editing)&&<div className="pl-chat-context"><span>{editing?'Editing message':`Replying to ${reply.name}: ${reply.text}`}</span><button type="button" aria-label="Cancel edit or reply" onClick={clearContext}><X size={16}/></button></div>}
      <div className="composer-mode"><button type="button" className={!questionMode?'selected':''} onClick={()=>onModeChange(false)}><MessageCircle size={15}/> Conversation</button>{activeChannel==='academic'&&!editing&&<button type="button" className={questionMode?'selected':''} onClick={()=>onModeChange(true)}><CircleHelp size={15}/> Study question</button>}</div>
      <textarea ref={composer} value={draft} maxLength={4000} onChange={e=>setDraft(e.target.value)} aria-label={questionMode?'Your study question':'Your message'} placeholder={questionMode?'Ask a question about this subject…':`Message #${activeChannel}…`} rows={2} onKeyDown={e=>{if(e.key==='Enter'&&!e.shiftKey&&!e.nativeEvent.isComposing)submit(e);}}/>
      <div className="composer-foot"><IconButton icon={Upload} label="Upload a study material" onClick={()=>onUpload(subject.id)}/><span className="muted composer-hint">Shift + Enter for a new line</span><button className="button primary small" type="submit" disabled={!draft.trim()}>{editing?'Save edit':questionMode?'Post question':'Send'}<Send size={15}/></button></div>
    </form>
  </div>;
}
