import RemoteAI from './RemoteAI.jsx';
import RemoteMaterials from './RemoteMaterials.jsx';
import { useState, useEffect, useRef } from 'react';
import {
  ArrowLeft, Send, RefreshCw, LogOut, Copy,
  Hash, Menu, X, FileText, Sparkles,
  SlidersHorizontal, CircleHelp, Lock,
  Plus, Pencil, Trash2, MessageCircle,
  GraduationCap, BookOpen
} from 'lucide-react';

import { Logo, Avatar, IconButton } from './ui.jsx';

import {
  getChannels,
  createChannel,
  renameChannel,
  deleteChannel,
  getMessages,
  sendMessage,
  askWorkspaceAI,
  classifyMessage
} from './workspace-api.js';

export default function RemoteWorkspace({
  workspace,
  session,
  onBack,
  onLogout
}) {
  const [channels, setChannels] = useState([]);
  const [activeId, setActiveId] = useState(null);
  const [category, setCategory] = useState('social');
  const [routingMode, setRoutingMode] = useState('auto');
  const [classifying, setClassifying] = useState(false);
  const [routingNotice, setRoutingNotice] = useState('');
  const [messages, setMessages] = useState([]);
  const [draft, setDraft] = useState('');
  const [error, setError] = useState('');
  const [channelError, setChannelError] = useState('');
  const [sendError, setSendError] = useState('');
  const [busy, setBusy] = useState(false);
  const [channelBusy, setChannelBusy] = useState(false);
  const [status, setStatus] = useState('Connecting...');
  const [copied, setCopied] = useState(false);
  const [mobile, setMobile] = useState(false);
  const [copyError, setCopyError] = useState(false);
  const [manage, setManage] = useState(false);
  const [channelName, setChannelName] = useState('');
  const [aiOpen, setAiOpen] = useState(false);
  const [materialsOpen, setMaterialsOpen] = useState(false);
  const refreshRef = useRef(null);
  const sending = useRef(false);
  const scroll = useRef(null);
  const nearBottom = useRef(true);
  const viewRef = useRef(null);

  const workspaceId = workspace.remoteId;
  const token = session.token;

  const activeChannel = channels.find(
    c => c.id === activeId
  );

  const generalChannel = channels.find(
    c => c.name.toLowerCase() === 'general'
  );

  const subjectChannels = channels.filter(
    c => c.name.toLowerCase() !== 'general'
  );

  const viewKey = `${workspaceId}:${activeId}:${category}`;
  viewRef.current = viewKey;

  // LOAD CHANNELS

  useEffect(() => {
    let alive = true;

    setChannels([]);
    setActiveId(null);
    setMessages([]);
    setDraft('');
    setChannelError('');

    async function load() {
      try {
        const rows = await getChannels(workspaceId, token);

        if (!alive) return;

        setChannels(rows);

        const general = rows.find(
          c => c.name.toLowerCase() === 'general'
        );

        setActiveId(general?.id ?? rows[0]?.id ?? null);
      } catch (e) {
        if (alive) setChannelError(e.message);
      }
    }

    load();

    return () => {
      alive = false;
    };
  }, [workspaceId, token]);

  // MESSAGE SYNCHRONIZATION

  useEffect(() => {
    setMessages([]);
    setError('');
    setSendError('');
    setStatus('Connecting...');
    nearBottom.current = true;

    if (activeId == null) return;

    let alive = true;
    let running = false;

    async function refresh() {
      if (!alive || running) return;

      running = true;

      try {
        const rows = await getMessages(
          workspaceId,
          token,
          undefined,
          {
            channelId: activeId,
            category
          }
        );

        if (alive) {
          setMessages(rows);
          setError('');
          setStatus('Synced · refreshes every 3 seconds');
        }
      } catch (e) {
        if (alive) {
          setError(e.message);
          setStatus('Sync unavailable');
        }
      } finally {
        running = false;
      }
    }

    refreshRef.current = refresh;
    refresh();

    const timer = setInterval(refresh, 3000);

    return () => {
      alive = false;
      clearInterval(timer);
      refreshRef.current = null;
    };
  }, [workspaceId, activeId, category, token]);

  useEffect(() => {
    if (nearBottom.current && scroll.current) {
      scroll.current.scrollTop =
        scroll.current.scrollHeight;
    }
  }, [messages]);

  // CHANNEL NAVIGATION

  function selectChannel(id, nextCategory = category) {setMaterialsOpen(false);
    if (busy || channelBusy) return;

    if (id !== activeId || nextCategory !== category) {
      setMessages([]);
      setDraft('');
      setSendError('');
    }

    setActiveId(id);
    setCategory(nextCategory);
    setMobile(false);
    setManage(false);
  }

  async function refreshChannels(preferredId = activeId) {
    const rows = await getChannels(workspaceId, token);

    setChannels(rows);

    const selected = rows.find(c => c.id === preferredId);
    const general = rows.find(
      c => c.name.toLowerCase() === 'general'
    );

    setActiveId(
      selected?.id ?? general?.id ?? rows[0]?.id ?? null
    );
  }

  // CREATE CHANNEL

  async function handleCreate(e) {
    e.preventDefault();

    const name = channelName.trim();

    if (!name || channelBusy || busy) return;

    setChannelBusy(true);
    setChannelError('');

    try {
      const created = await createChannel(
        workspaceId,
        name,
        token
      );

      setChannelName('');

      await refreshChannels(created.id);

      setDraft('');
      setMessages([]);
      setManage(false);
      setMobile(false);
    } catch (e) {
      setChannelError(e.message);
    } finally {
      setChannelBusy(false);
    }
  }

  // RENAME CHANNEL

  async function handleRename(channel) {
    if (channelBusy || busy) return;

    const input = window.prompt(
      'Enter the new channel name:',
      channel.name
    );

    const name = input?.trim();

    if (!name || name === channel.name) return;

    setChannelBusy(true);
    setChannelError('');

    try {
      await renameChannel(
        workspaceId,
        channel.id,
        name,
        token
      );

      await refreshChannels();
    } catch (e) {
      setChannelError(e.message);
    } finally {
      setChannelBusy(false);
    }
  }

  // DELETE CHANNEL

  async function handleDelete(channel) {
    if (
      channelBusy ||
      busy ||
      channel.name.toLowerCase() === 'general'
    ) return;

    const confirmed = window.confirm(
      `Delete "${channel.name}"? Its messages may also be deleted.`
    );

    if (!confirmed) return;

    setChannelBusy(true);
    setChannelError('');

    try {
      await deleteChannel(
        workspaceId,
        channel.id,
        token
      );

      if (activeId === channel.id) {
        setMessages([]);
        setDraft('');
      }

      await refreshChannels(
        activeId === channel.id
          ? generalChannel?.id
          : activeId
      );
    } catch (e) {
      setChannelError(e.message);
    } finally {
      setChannelBusy(false);
    }
  }

  // SEND MESSAGE


async function submit(e) {
  e.preventDefault();

  if (
    sending.current ||
    !draft.trim() ||
    activeId == null
  ) return;

  const submittedView = viewKey;
  const submittedDraft = draft.trim();

  sending.current = true;
  setBusy(true);
  setSendError('');
  setRoutingNotice('');

  try {
    // Determine the destination category
    let targetCategory = category;

    if (routingMode === 'academic') {
      targetCategory = 'academic';
    } else if (routingMode === 'social') {
      targetCategory = 'social';
    }


if (routingMode === 'auto') {
  setClassifying(true);
  setRoutingNotice('AI is analyzing your message...');

  try {
    const classification = await classifyMessage(
      workspaceId,
      activeId,
      submittedDraft,
      token
    );

    if (viewRef.current !== submittedView) return;

    if (classification.requires_confirmation) {
      setRoutingNotice(
        'AI is unsure. Select Academic or Social, then send again.'
      );
      return;
    }

    targetCategory = classification.category;

    setRoutingNotice(
      `AI detected ${targetCategory} intent.`
    );

  } catch (error) {
    if (viewRef.current !== submittedView) return;

    setRoutingNotice(
      'AI classification unavailable. Select Academic or Social to send manually.'
    );

    return;

  } finally {
    setClassifying(false);
  }
}

if (viewRef.current !== submittedView) return;



    const result = await sendMessage(
      workspaceId,
      submittedDraft,
      token,
      undefined,
      {
        channelId: activeId,
        category: targetCategory
      }
    );

    if (viewRef.current === submittedView) {
      setDraft('');

      if (targetCategory !== category) {
        setRoutingNotice(
          `Message successfully routed to ${targetCategory} chat.`
        );

        setCategory(targetCategory);
        setMessages([]);
      } else {
        if (result?.data?.id != null) {
          setMessages(previous =>
            previous.some(m => m.id === result.data.id)
              ? previous
              : [...previous, result.data]
          );
        }

        nearBottom.current = true;
        await refreshRef.current?.();
      }
    }

  } catch (e) {
    if (viewRef.current === submittedView) {
      setSendError(e.message);
    }
  } finally {
    sending.current = false;
    setBusy(false);
    setClassifying(false);
  }
}


  function sender(m) {
    return m.sender_username ||
      (
        String(m.sender_id) === String(session.user.id)
          ? session.user.username
          : `Member #${m.sender_id}`
      );
  }

  function time(value) {
    if (!value) return '';

    const raw = String(value);

    const normalized =
      /^\d{4}-\d{2}-\d{2}T.*$/.test(raw) &&
      !/(Z|[+-]\d{2}:\d{2})$/i.test(raw)
        ? `${raw}Z`
        : raw;

    const date = new Date(normalized);

    return Number.isNaN(date.getTime())
      ? raw
      : date.toLocaleString();
  }

  const currentTitle = activeChannel?.name || 'Workspace';

  return (
    <div className="app-shell">

      <button
        className={`mobile-scrim ${mobile ? 'visible' : ''}`}
        aria-label="Close navigation"
        onClick={() => setMobile(false)}
      />

      {/* SIDEBAR */}

      <aside
        className={`sidebar ${mobile ? 'mobile-open' : ''}`}
        aria-label="Workspace navigation"
      >
        <div className="sidebar-brand">
          <Logo />
          <IconButton
            icon={X}
            label="Close navigation"
            className="mobile-close"
            onClick={() => setMobile(false)}
          />
        </div>

        <button
          className="workspace-switch pl-workspace-switch"
          onClick={onBack}
          disabled={busy}
        >
          <div className="workspace-avatar">
            {workspace.name[0]?.toUpperCase()}
          </div>

          <div className="pl-workspace-switch-text">
            <strong>{workspace.name}</strong>
            <small>Switch workspace</small>
          </div>

          <ArrowLeft size={15} />
        </button>

        <div className="side-scroll">

          <div className="nav-group">
            <span className="side-label">WORKSPACE</span>

            <button
              className={`nav-item ${
                !manage &&
                activeId === generalChannel?.id &&
                category === 'social'
                  ? 'active'
                  : ''
              }`}
              disabled={!generalChannel || busy}
              onClick={() =>
                selectChannel(generalChannel.id, 'social')
              }
            >
              <MessageCircle size={17} />
              <span>General chat</span>
            </button>

            <button
              className={`nav-item ${
                !manage &&
                activeId === generalChannel?.id &&
                category === 'academic'
                  ? 'active'
                  : ''
              }`}
              disabled={!generalChannel || busy}
              onClick={() =>
                selectChannel(generalChannel.id, 'academic')
              }
            >
              <CircleHelp size={17} />
              <span>Study questions</span>
            </button>

         <button
  className={`nav-item ${materialsOpen ? 'active' : ''}`}
  onClick={() => {
    setMaterialsOpen(true);
    setManage(false);
    setAiOpen(false);
    setMobile(false);
  }}
>
  <FileText size={17} />
  <span>Materials</span>
</button>

            <button
              className={`nav-item ${manage ? 'active' : ''}`}
              disabled={busy}
              onClick={() => {
                setMaterialsOpen(false);
                setManage(true);
                setMobile(false);
              }}
            >
              <SlidersHorizontal size={17} />
              <span>Workspace settings</span>
            </button>

        <button
  className={`nav-item ${aiOpen ? 'active' : ''}`}
  onClick={() => {
    setAiOpen(previous => !previous);
    setMobile(false);
    setManage(false);
  }}
>
  <Sparkles size={17} />
  <span>Ask AI</span>
</button>
          </div>

          {/* SUBJECT CHANNELS */}

          <div className="nav-group">

            <div style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              paddingRight: 10
            }}>
              <span className="side-label">SUBJECTS</span>

              <IconButton
                icon={Plus}
                label="Add subject channel"
                onClick={() => {
                  setManage(true);
                  setMobile(false);
                }}
              />
            </div>

            {!subjectChannels.length && (
              <p className="muted" style={{
                padding: '8px 11px',
                fontSize: 12
              }}>
                Create your first subject channel.
              </p>
            )}

            {subjectChannels.map(channel => (
              <button
                key={channel.id}
                className={`nav-item ${
                  activeId === channel.id && !manage
                    ? 'active'
                    : ''
                }`}
                disabled={busy || channelBusy}
                onClick={() =>
                  selectChannel(channel.id, 'academic')
                }
              >
                <Hash size={17} />
                <span>{channel.name}</span>
              </button>
            ))}
          </div>
        </div>

        <div className="sidebar-bottom">
          <div className="demo-status">
            <span
              className="status-dot"
              style={{
                background:
                  error || channelError
                    ? '#f87171'
                    : undefined
              }}
            />
            <span>{status}</span>
          </div>

          <div className="profile">
            <Avatar
              name={session.user.username}
              size="medium"
            />

            <div className="auth-profile-name">
              <strong>{session.user.username}</strong>
              <small>Server account</small>
            </div>
          </div>

          <button
            className="auth-logout"
            onClick={onLogout}
          >
            <LogOut size={16} />
            Sign out
          </button>
        </div>
      </aside>

      {/* MAIN WORKSPACE */}

      <div className="app-main">

        <header className="topbar">
          <div className="breadcrumbs">

            <IconButton
              icon={Menu}
              label="Open navigation"
              className="mobile-menu"
              onClick={() => setMobile(true)}
            />

            <span className="crumb-root">Workspace</span>

            <span className="crumb-current">
              {materialsOpen ? 'Materials' : manage ? 'Settings' : currentTitle}
            </span>
          </div>

          <button
            className="button secondary small"
            disabled={channelBusy}
            onClick={async () => {
              try {
                setChannelError('');
                await refreshChannels();
                await refreshRef.current?.();
              } catch (e) {
                setChannelError(e.message);
              }
            }}
          >
            <RefreshCw size={15} />
            Refresh
          </button>
        </header>

        <main
          className="main-content workspace-view"
          style={{
  display: 'flex',
  flexDirection: 'column',
  padding: 'clamp(10px, 1.5vw, 20px)',
  gap: 10,
  minHeight: 0,
  minWidth: 0,
  overflowY: 'auto'
}}
        >

          <div className="page-intro">
            <div>
              <div className="eyebrow">
                {manage
                  ? 'WORKSPACE / ADMINISTRATION'
                  : 'CONNECTED / LEARNING SPACE'}
              </div>

              <h1>
                {materialsOpen ? 'Material Library' : manage ? 'Workspace settings' : currentTitle}
                <span className="accent-text">.</span>
              </h1>

              <p>
                {workspace.name} · Shared learning space
              </p>
            </div>
          </div>

          {/* INVITATION CODE */}

          <section
            className="panel"
            style={{ padding: 12, flexShrink: 0 }}
          >
            <div style={{
              display: 'flex',
              alignItems: 'center',
              gap: 10,
              flexWrap: 'wrap'
            }}>
              <span className="muted">Invitation code</span>

              <code style={{ overflowWrap: 'anywhere' }}>
                {workspace.code}
              </code>

              <button
                className="button secondary small"
                onClick={async () => {
                  try {
                    await navigator.clipboard.writeText(
                      workspace.code
                    );

                    setCopied(true);
                    setCopyError(false);
                  } catch {
                    setCopied(false);
                    setCopyError(true);
                  }
                }}
              >
                <Copy size={15} />
                {copied ? 'Copied' : 'Copy'}
              </button>

              {copyError && (
                <span role="status">
                  Copy the code manually.
                </span>
              )}
            </div>
          </section>

          {channelError && (
            <p role="alert" style={{ color: '#fca5a5' }}>
              {channelError}
            </p>
          )}

          {/* CHANNEL ADMINISTRATION */}

          {materialsOpen ? (
  <RemoteMaterials
    key={workspaceId}
    workspaceId={workspaceId}
    channels={channels}
    activeChannelId={activeId}
    token={token}
    user={session.user}
  />
) : manage ? (

            <section
              className="panel"
              style={{
                padding: 24,
                overflowY: 'auto'
              }}
            >

              <h2 style={{ marginBottom: 8 }}>
                Subject channels
              </h2>

              <p className="muted">
                Organize your classroom into focused
                subject-specific learning spaces.
              </p>

              <form
                onSubmit={handleCreate}
                style={{
                  display: 'flex',
                  flexWrap: 'wrap',
                  gap: 12,
                  margin: '24px 0'
                }}
              >
                <input
                  value={channelName}
                  onChange={e =>
                    setChannelName(e.target.value)
                  }
                  placeholder="Subject name"
                  aria-label="New subject name"
                  maxLength={100}
                  disabled={channelBusy}
                  style={{
                    flex: 1,
                    minWidth: 160,
                    padding: 13,
                    color: 'inherit',
                    background: 'rgba(255,255,255,.04)',
                    border: '1px solid var(--border)',
                    borderRadius: 10
                  }}
                />

                <button
                  type="submit"
                  className="button primary"
                  disabled={
                    channelBusy ||
                    !channelName.trim()
                  }
                >
                  <Plus size={16} />
                  Create channel
                </button>
              </form>

              {channels.map(channel => {
                const isGeneral =
                  channel.name.toLowerCase() === 'general';

                return (
                  <div
                    key={channel.id}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      flexWrap: 'wrap',
                      gap: 12,
                      padding: '16px 0',
                      borderBottom:
                        '1px solid var(--border)'
                    }}
                  >

                    <BookOpen size={18} />

                    <div style={{ flex: 1 }}>
                      <strong>{channel.name}</strong>
                      <div className="muted" style={{
                        fontSize: 12
                      }}>
                        {isGeneral
                          ? 'Default channel'
                          : 'Subject channel'}
                      </div>
                    </div>

                    {!isGeneral && (
                      <>
                        <button
                          className="button secondary small"
                          disabled={channelBusy}
                          onClick={() =>
                            handleRename(channel)
                          }
                        >
                          <Pencil size={14} />
                          Rename
                        </button>

                        <button
                          className="button secondary small"
                          disabled={channelBusy}
                          style={{ color: '#f87171' }}
                          onClick={() =>
                            handleDelete(channel)
                          }
                        >
                          <Trash2 size={14} />
                          Delete
                        </button>
                      </>
                    )}

                    {isGeneral && <Lock size={15} />}
                  </div>
                );
              })}

              <button
                className="button secondary"
                style={{ marginTop: 24 }}
                onClick={() => setManage(false)}
              >
                <ArrowLeft size={16} />
                Back to discussion
              </button>
            </section>

          ) : (

            <>

              {/* ACADEMIC AND SOCIAL TABS */}

              <div style={{
                display: 'flex',
                gap: 10,
                flexWrap: 'wrap'
              }}>

                <button
                  className={`button ${
                    category === 'academic'
                      ? 'primary'
                      : 'secondary'
                  }`}
                  aria-pressed={category === 'academic'}
                  disabled={activeId == null || busy}
                  onClick={() =>
                    selectChannel(activeId, 'academic')
                  }
                >
                  <GraduationCap size={17} />
                  Academic
                </button>

                <button
                  className={`button ${
                    category === 'social'
                      ? 'primary'
                      : 'secondary'
                  }`}
                  aria-pressed={category === 'social'}
                  disabled={activeId == null || busy}
                  onClick={() =>
                    selectChannel(activeId, 'social')
                  }
                >
                  <MessageCircle size={17} />
                  Social
                </button>
              </div>

              {/* CHAT PANEL */}

              <section
  className="panel chat-container"
  style={{
    flex: 1,
    minHeight: 0,
    minWidth: 0,
    display: 'flex',
    flexDirection: 'column',
    overflow: 'hidden'
  }}
>

                <div style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: 8,
                  padding: '14px 20px',
                  borderBottom:
                    '1px solid var(--border)'
                }}>
                  {category === 'academic'
                    ? <GraduationCap size={17} />
                    : <MessageCircle size={17} />}

                  <strong>
                    {category === 'academic'
                      ? 'Academic discussion'
                      : 'Social conversation'}
                  </strong>

                  <span
                    className="muted"
                    style={{
                      marginLeft: 'auto',
                      fontSize: 12
                    }}
                  >
                    Server messages
                  </span>
                </div>

                {error && (
                  <p
                    role="alert"
                    style={{
                      padding: 12,
                      color: '#fca5a5'
                    }}
                  >
                    {error}
                  </p>
                )}

                <div
                  ref={scroll}
                  className="chat-scroll"
                  aria-label={`${category} messages`}
                  onScroll={e => {
                    const el = e.currentTarget;

                    nearBottom.current =
                      el.scrollHeight -
                      el.scrollTop -
                      el.clientHeight < 80;
                  }}
                >

                  {!messages.length && !error && (
                    <div style={{
                      textAlign: 'center',
                      padding: '38px 12px'
                    }}>

                      {category === 'academic'
                        ? <GraduationCap size={32} />
                        : <MessageCircle size={32} />}

                      <h3 style={{ marginTop: 14 }}>
                        {activeId == null ||
                         status === 'Connecting...'
                          ? 'Loading workspace...'
                          : category === 'academic'
                            ? 'Start learning together'
                            : 'Start a conversation'}
                      </h3>

                      <p className="muted">
                        {category === 'academic'
                          ? 'Ask questions and discuss your subject.'
                          : 'Connect with your classmates.'}
                      </p>
                    </div>
                  )}

                  {messages.map(m => (
                    <article
                      className="message"
                      key={m.id}
                    >
                      <Avatar
                        name={sender(m)}
                        size="medium"
                      />

                      <div className="message-content">

                        <div className="message-meta">
                          <strong>{sender(m)}</strong>
                          <span className="mono">
                            {time(m.created_at)}
                          </span>
                        </div>

                        <p style={{
                          whiteSpace: 'pre-wrap',
                          overflowWrap: 'anywhere'
                        }}>
                          {m.content}
                        </p>

                      </div>
                    </article>
                  ))}

                </div>

                {/* MESSAGE COMPOSER */}

                <form
                  className="composer"
                  onSubmit={submit}
                >

<div style={{ paddingBottom: 2 }}>
  <div style={{
    display: 'flex',
    alignItems: 'center',
    gap: 7,
    color: '#7dd3fc',
    fontSize: 12,
    fontWeight: 600,
    marginBottom: 10
  }}>
    <Sparkles size={15} />
    INTELLIGENT MESSAGE ROUTING
  </div>

  <div style={{
    display: 'flex',
    flexWrap: 'wrap',
    gap: 8,
    marginBottom: 8
  }}>
    {[
      ['auto', 'Auto AI'],
      ['academic', 'Academic'],
      ['social', 'Social']
    ].map(([mode, label]) => (
      <button
        key={mode}
        type="button"
        disabled={busy || classifying}
        onClick={() => {
          setRoutingMode(mode);
          setRoutingNotice('');
        }}
        style={{
          padding: '7px 14px',
          borderRadius: 8,
          cursor: 'pointer',
          color: routingMode === mode
            ? '#7dd3fc'
            : '#94a3b8',
          background: routingMode === mode
            ? 'rgba(56,189,248,0.12)'
            : 'transparent',
          border: routingMode === mode
            ? '1px solid #38bdf8'
            : '1px solid rgba(148,163,184,0.2)'
        }}
      >
        {label}
      </button>
    ))}
  </div>

  <small style={{ color: '#94a3b8' }}>
    {routingMode === 'auto'
      ? 'AI automatically identifies academic or social intent.'
      : `Preferred destination: ${routingMode} chat`}
  </small>

  {routingNotice && (
    <p style={{ color: '#7dd3fc', fontSize: 12 }}>
      {routingNotice}
    </p>
  )}
</div>

                  <textarea
                    value={draft}
                    onChange={e =>
                      setDraft(e.target.value)
                    }
                    maxLength={4000}
                    rows={1}
                    aria-label="Your message"
                    disabled={busy || activeId == null}
                    placeholder={
                      category === 'academic'
                        ? 'Ask a study question...'
                        : 'Message your classmates...'
                    }
                  />

                  {sendError && (
                    <p
                      role="alert"
                      style={{ color: '#fca5a5' }}
                    >
                      {sendError}
                    </p>
                  )}

                  <div className="composer-foot">
                    <span className="muted">
                      {session.user.username}
                      {' · '}
                      {currentTitle}
                      {' · '}
                      {category}
                    </span>

                    <button
                      className="button primary"
                      type="submit"
                      disabled={
  busy ||
  classifying ||
  !draft.trim() ||
  activeId == null
}
                    >
                      {classifying
  ? 'Analyzing...'
  : busy
    ? 'Sending...'
    : 'Send'}

{classifying
  ? <Sparkles size={15} />
  : <Send size={15} />}

                    </button>
                  </div>
                </form>
              </section>
            </>
          )}

        </main>
      </div>

      {aiOpen && (
        <div
          style={{
            position: 'fixed',
            top: 0,
            right: 0,
            bottom: 0,
            width: 'min(420px, 100vw)',
            zIndex: 100,
            background: '#0c1422',
            boxShadow: '-10px 0 40px rgba(0,0,0,0.35)',
            display: 'flex',
            flexDirection: 'column'
          }}
        >
          <RemoteAI
  workspace={workspace}
  subject={activeChannel}
  onClose={() => setAiOpen(false)}
  onAsk={({ workspaceId, channelId, question }) =>
    askWorkspaceAI(
      workspaceId,
      channelId,
      question,
      token
    )
  }
/>
</div>
)}

</div>
);
}
