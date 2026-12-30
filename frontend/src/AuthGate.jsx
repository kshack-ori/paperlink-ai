import React, { useEffect, useRef, useState } from 'react';
import { ArrowRight, ArrowUpRight, BookOpen, Check, CheckCircle2, Eye, EyeOff, FileText, LoaderCircle, LockKeyhole, Mail, MessageSquare, Pause, Play, Sparkles, UserRound } from 'lucide-react';
import WorkspaceGate from './WorkspaceGate.jsx';
import { login, register, apiRequest } from './auth-api.js';
import './auth.css';

const modules = [
  { icon: MessageSquare, name: 'Discussion', detail: 'Connect with classmates', position: 'discussion' },
  { icon: FileText, name: 'Materials', detail: 'Knowledge, organized', position: 'materials' },
  { icon: Sparkles, name: 'PaperLink AI', detail: 'Answers with context', position: 'intelligence' },
];

function Mark({ small = false }) {
  return <span className={`aurora-mark ${small ? 'aurora-mark-small' : ''}`} aria-hidden="true"><svg width="32" height="32" viewBox="0 0 32 32" fill="none"><path d="M4.5 7.5H12.5C14.4 7.5 16 9 16 11V25C16 22.8 14.4 21.5 12.5 21.5H4.5V7.5Z" stroke="currentColor" strokeWidth="1.7" strokeLinejoin="round"/><path d="M16 11C16 9 17.6 7.5 19.5 7.5H27.5V21.5H19.5C17.6 21.5 16 22.8 16 25" stroke="currentColor" strokeWidth="1.7" strokeLinejoin="round"/><path d="M24 3L25.3 6.7L29 8L25.3 9.3L24 13L22.7 9.3L19 8L22.7 6.7L24 3Z" fill="#C7E6FF" stroke="#102139" strokeWidth=".7"/></svg></span>;
}

function Atmosphere() {
  return <div className="aurora-atmosphere" aria-hidden="true">
    <div className="aurora-grid"/><div className="aurora-glow aurora-glow-a"/><div className="aurora-glow aurora-glow-b"/>
    <svg className="aurora-orbit" viewBox="0 0 1440 920" preserveAspectRatio="xMidYMid slice" fill="none">
      <defs><linearGradient id="orbit-stroke" x1="0" y1="0" x2="1" y2="1"><stop stopColor="#77B9FF" stopOpacity=".05"/><stop offset=".45" stopColor="#77B9FF" stopOpacity=".48"/><stop offset="1" stopColor="#77B9FF" stopOpacity=".04"/></linearGradient><radialGradient id="orbit-star"><stop stopColor="#E1F2FF"/><stop offset=".22" stopColor="#9DCEFF" stopOpacity=".8"/><stop offset="1" stopColor="#6AAEFF" stopOpacity="0"/></radialGradient></defs>
      <g transform="rotate(-20 720 460)" stroke="url(#orbit-stroke)"><ellipse cx="720" cy="460" rx="575" ry="265"/><ellipse cx="720" cy="460" rx="615" ry="306" strokeDasharray="2 10"/><ellipse cx="720" cy="460" rx="520" ry="230" opacity=".5"/></g>
      <g transform="rotate(21 720 460)" stroke="url(#orbit-stroke)"><ellipse cx="720" cy="460" rx="582" ry="290" opacity=".7"/><ellipse cx="720" cy="460" rx="640" ry="325" strokeDasharray="1 11" opacity=".55"/></g>
      <g className="aurora-star"><circle cx="224" cy="461" r="19" fill="url(#orbit-star)"/><circle cx="224" cy="461" r="3" fill="#D5EDFF"/></g><g className="aurora-star aurora-star-two"><circle cx="1160" cy="254" r="21" fill="url(#orbit-star)"/><circle cx="1160" cy="254" r="3" fill="#D5EDFF"/></g><g className="aurora-star aurora-star-three"><circle cx="1119" cy="711" r="15" fill="url(#orbit-star)"/><circle cx="1119" cy="711" r="2.5" fill="#D5EDFF"/></g>
    </svg>
    <div className="aurora-vignette"/>
  </div>;
}

function Field({ label, icon: Icon, children, hint }) {
  return <div className="aurora-field"><label htmlFor={hint}>{label}</label><div className="aurora-input"><Icon size={18} aria-hidden="true"/>{children}</div></div>;
}

export default function AuthGate() {
  const [mode, setMode] = useState('login');
  const [session, setSession] = useState(null);
  const [restoring, setRestoring] = useState(true);
  const [username, setUsername] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [show, setShow] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [motion, setMotion] = useState(() => typeof window !== 'undefined' && !window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  const cardRef = useRef(null);
  const creating = mode === 'register';
  useEffect(() => {
  let alive = true;

  async function restoreSession() {
    try {
      const saved = sessionStorage.getItem(
        'paperlink_session'
      );

      if (!saved) return;

      const stored = JSON.parse(saved);

      if (!stored.token) {
        throw new Error('Invalid session');
      }

      const user = await apiRequest('/me', {
        token: stored.token
      });

      if (alive) {
        setSession({
          token: stored.token,
          user,
          demo: false
        });
      }
    } catch {
      if (alive) {
        sessionStorage.removeItem('paperlink_session');
      }
    } finally {
      if (alive) {
        setRestoring(false);
      }
    }
  }

  restoreSession();

  return () => {
    alive = false;
  };
}, []);
  useEffect(() => {
    const query = window.matchMedia('(prefers-reduced-motion: reduce)');
    const onChange = e => { if (e.matches) setMotion(false); };
    query.addEventListener('change', onChange);
    return () => query.removeEventListener('change', onChange);
  }, []);
  function switchMode(next) {
    if (next === mode) return;
    setMode(next); setPassword(''); setConfirm(''); setShow(false); setError(''); setNotice('');
  }
  function clearCredentials() { setPassword(''); setConfirm(''); setShow(false); setError(''); setNotice(''); }
  function logout() {
  sessionStorage.removeItem('paperlink_session');
  clearCredentials();
  setSession(null);
  setMode('login');
}
  async function submit(event) {
    event.preventDefault();
    if (busy) return;
    setError(''); setNotice('');
    if (creating && (!username.trim() || password !== confirm)) { setError(!username.trim() ? 'Enter a username.' : 'Passwords do not match.'); return; }
    setBusy(true);
    try {
      if (creating) {
        await register({ username: username.trim(), email: email.trim(), password });
        switchMode('login'); setNotice('Account created. Sign in to enter your workspace.');
      } else {
        const result = await login({ email: email.trim(), password });
        sessionStorage.setItem(
  'paperlink_session',
  JSON.stringify({ token: result.token })
);

clearCredentials();
setSession({ ...result, demo: false });
      }
    } catch (err) { setError(err.message || 'Something went wrong. Please try again.'); }
    finally { setBusy(false); }
  }
  function enterDemo() { clearCredentials(); setSession({ demo: true, user: { id: 'demo', username: 'Sai Abhinav' } }); }
  function spotlight(e) {
    if (!motion || e.pointerType === 'touch' || !cardRef.current) return;
    const rect = cardRef.current.getBoundingClientRect();
    cardRef.current.style.setProperty('--spot-x', `${e.clientX - rect.left}px`);
    cardRef.current.style.setProperty('--spot-y', `${e.clientY - rect.top}px`);
  }
  if (restoring) {
  return (
    <main
      className="aurora-auth"
      style={{
        display: 'grid',
        placeItems: 'center',
        minHeight: '100vh'
      }}
    >
      <div style={{ textAlign: 'center' }}>
        <LoaderCircle
          size={36}
          className="aurora-spinner"
        />
        <h2>PaperLink AI</h2>
        <p>Restoring your session...</p>
      </div>
    </main>
  );
}
  if (session) return <WorkspaceGate key={session.demo ? 'demo' : `user-${session.user.id}`} session={session} onLogout={logout}/>;
  return <main className={`aurora-auth ${motion ? '' : 'aurora-still'}`}>
    <Atmosphere/>
    <header className="aurora-top"><div className="aurora-wordmark"><Mark small/><span>paperlink<span className="aurora-ai">.ai</span></span></div><div className="aurora-top-right"><span className="aurora-edition">CAMPUS / STUDENT ACCESS</span><button type="button" className="aurora-motion" onClick={() => setMotion(m => !m)} aria-pressed={!motion} aria-label={motion ? 'Pause background animation' : 'Enable background animation'}>{motion ? <Pause size={14}/> : <Play size={14}/>}<span>{motion ? 'Pause motion' : 'Enable motion'}</span></button></div></header>
    <div className="aurora-stage">
      <div className="aurora-context" aria-hidden="true"><div className="aurora-context-label"><span/> THE KNOWLEDGE NETWORK</div><p>One classroom.<br/><strong>Infinite connections.</strong></p><span className="aurora-context-sub">Every conversation brings you closer to understanding.</span></div>
      {modules.map(({icon: Icon,name,detail,position}) => <div key={position} className={`aurora-satellite aurora-${position}`} aria-hidden="true"><div className="aurora-satellite-icon"><Icon size={19}/></div><div><strong>{name}</strong><small>{detail}</small></div><span className="aurora-satellite-dot"/></div>)}
      <section className="aurora-card" aria-labelledby="aurora-title" ref={cardRef} onPointerMove={spotlight}>
        <div className="aurora-card-glint" aria-hidden="true"/>
        <div className="aurora-card-intro"><div className="aurora-emblem"><span className="aurora-emblem-ring"/><Mark/><span className="aurora-emblem-spark"/></div><div className="aurora-kicker"><span className="aurora-tiny-dot"/> YOUR CLASSROOM, CONNECTED</div><h1 id="aurora-title">{creating ? 'Find your people.' : 'Welcome back.'}</h1><p>{creating ? 'Create your account and start learning together.' : 'Pick up where the conversation left off.'}</p></div>
        <div className={`aurora-tabs ${creating ? 'aurora-register' : ''}`} role="group" aria-label="Authentication mode"><span className="aurora-tab-indicator" aria-hidden="true"/><button type="button" aria-pressed={!creating} disabled={busy} onClick={() => switchMode('login')}>Sign in</button><button type="button" aria-pressed={creating} disabled={busy} onClick={() => switchMode('register')}>Create account</button></div>
        <form className="aurora-form" onSubmit={submit} aria-busy={busy}>
          <div className="aurora-fields" key={mode}>
            {creating && <Field label="Username" icon={UserRound} hint="aurora-username"><input id="aurora-username" name="username" required autoComplete="username" maxLength={100} placeholder="Your username" value={username} disabled={busy} onChange={e => setUsername(e.target.value)}/></Field>}
            <Field label="Email address" icon={Mail} hint="aurora-email"><input id="aurora-email" name="email" type="email" required autoComplete="email" placeholder="you@example.com" value={email} disabled={busy} onChange={e => setEmail(e.target.value)}/></Field>
            <Field label="Password" icon={LockKeyhole} hint="aurora-password"><input id="aurora-password" name="password" type={show ? 'text' : 'password'} required autoComplete={creating ? 'new-password' : 'current-password'} placeholder="Enter your password" value={password} disabled={busy} onChange={e => setPassword(e.target.value)}/><button type="button" className="aurora-eye" aria-label={show ? 'Hide password' : 'Show password'} onClick={() => setShow(v => !v)}>{show ? <EyeOff size={18}/> : <Eye size={18}/>}</button></Field>
            {creating && <Field label="Confirm password" icon={LockKeyhole} hint="aurora-confirm"><input id="aurora-confirm" name="confirm" type={show ? 'text' : 'password'} required autoComplete="new-password" placeholder="Repeat your password" value={confirm} disabled={busy} onChange={e => setConfirm(e.target.value)}/>{confirm && password === confirm && <Check size={17} className="aurora-match" aria-label="Passwords match"/>}</Field>}
          </div>
          {error && <div className="aurora-feedback aurora-error" role="alert">{error}</div>}
          {notice && <div className="aurora-feedback" role="status"><CheckCircle2 size={17}/><span>{notice}</span></div>}
          <button className="aurora-submit" type="submit" disabled={busy}>{busy ? <><LoaderCircle size={18} className="aurora-spinner"/> Connecting…</> : <><span>{creating ? 'Create your account' : 'Enter workspace'}</span><ArrowRight size={19}/></>}</button>
        </form>
        <div className="aurora-divider"><span/> JUST EXPLORING? <span/></div>
        <button type="button" className="aurora-demo" disabled={busy} onClick={enterDemo}>Explore the demo <ArrowUpRight size={16}/></button>
        <p className="aurora-demo-note">No account required. Demo data stays on this device.</p>
      </section>
      <div className="aurora-index" aria-hidden="true"><span>01</span><i/><span>03</span><p>LEARN / TOGETHER</p></div>
    </div>
    <footer className="aurora-bottom"><span>DESIGNED FOR CURIOUS MINDS.</span><span className="aurora-footer-center"><BookOpen size={14}/> WEB WORKS / 2026</span><span>01 — CONNECT</span></footer>
  </main>;
}
