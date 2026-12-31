
import { useState, useEffect, useRef } from 'react';
import {
  Sparkles,
  X,
  ArrowRight,
  ArrowUpRight,
  FileText,
  AlertCircle
} from 'lucide-react';

import { IconButton } from './ui.jsx';

export default function RemoteAI({
  workspace,
  subject,
  onClose,
  onAsk,
  onMaterial,
  materialCount = null
}) {
  const [draft, setDraft] = useState('');
  const [answers, setAnswers] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [lastQuestion, setLastQuestion] = useState('');

  const bottom = useRef(null);
  const requestId = useRef(0);
  const busy = useRef(false);

  const connected = typeof onAsk === 'function';

  useEffect(() => {
    requestId.current++;
    busy.current = false;
    setAnswers([]);
    setDraft('');
    setError('');
    setLastQuestion('');
    setLoading(false);

    return () => {
      requestId.current++;
    };
  }, [workspace?.remoteId, subject?.id]);

  useEffect(() => {
    bottom.current?.scrollIntoView({
      block: 'nearest',
      behavior: 'smooth'
    });
  }, [answers, loading, error]);

  async function ask(value) {
    const question = value.trim();

    if (!question || busy.current || !connected) {
      return;
    }

    busy.current = true;
    const currentRequest = ++requestId.current;

    setDraft('');
    setError('');
    setLastQuestion(question);
    setLoading(true);

    try {
      const result = await onAsk({
        workspaceId: workspace?.remoteId,
        channelId: subject?.id,
        question
      });

      if (currentRequest !== requestId.current) return;

      if (
        typeof result?.answer !== 'string' ||
        !result.answer.trim()
      ) {
        throw new Error('Invalid AI response.');
      }

      setAnswers(previous => [
        ...previous,
        {
          id: currentRequest,
          question,
          answer: result.answer,
grounded: result.grounded,
evidenceStatus: result.evidence_status,
          sources: Array.isArray(result.sources)
            ? result.sources
            : []
        }
      ]);

    } catch (e) {
      if (currentRequest === requestId.current) {
        setError(e.message || 'Unable to generate an answer.');
      }
    } finally {
      if (currentRequest === requestId.current) {
        busy.current = false;
        setLoading(false);
      }
    }
  }

  const suggestions = [
    'Summarize the uploaded study materials',
    'Explain the important concepts',
    'Generate revision questions from my notes'
  ];

  return (
    <aside
      className="ai-panel"
      aria-label="PaperLink AI assistant"
    >
      <div className="ai-header">
        <div className="ai-mark">
          <Sparkles size={19} />
        </div>

        <div>
          <h3>PaperLink AI</h3>
          <small>Subject intelligence</small>
        </div>

        <IconButton
          icon={X}
          label="Close AI assistant"
          onClick={onClose}
        />
      </div>

      <div className="ai-scope">
        <span className="status-dot" />

        {subject?.name || 'Workspace knowledge'}

        <span className="demo-badge">
          {connected ? 'CONNECTED' : 'PREVIEW'}
        </span>
      </div>

      <div className="ai-scroll">

        {!answers.length && !loading && (
          <div className="ai-welcome">
            <span className="eyebrow">
              YOUR NOTES, YOUR ANSWERS
            </span>

            <h2>
              Knowledge begins
              <br />
              with a question.
            </h2>

            <p>
              Ask questions about your classroom's
              shared study materials and explore
              answers with supporting references.
            </p>

            {materialCount !== null && (
              <p>{materialCount} materials in context</p>
            )}

            {suggestions.map(question => (
              <button
                className="suggestion"
                key={question}
                onClick={() => setDraft(question)}
              >
                {question}
                <ArrowUpRight size={16} />
              </button>
            ))}
          </div>
        )}

        {!connected && (
          <div
            className="panel"
            style={{ padding: 14, margin: 12 }}
          >
            <AlertCircle size={18} />

            <p>
              AI service integration is pending.
              You can prepare questions, but live
              answers are not available yet.
            </p>
          </div>
        )}

        {answers.map(item => (
          <div className="ai-turn" key={item.id}>

            <div className="ai-user">
              <span>YOU</span>
              <p>{item.question}</p>
            </div>

            <div className="ai-response">
              <div className="ai-response-label">
                <Sparkles size={14} />
                PAPERLINK AI
              </div>

<div style={{
  color: item.grounded ? '#4ade80' : '#fbbf24',
  fontSize: '12px',
  fontWeight: 600,
  marginBottom: '10px'
}}>
  {item.grounded
    ? '✓ Grounded in study materials'
    : item.evidenceStatus === 'insufficient'
      ? '⚠ Insufficient evidence'
      : '⚠ Evidence not verified'}
</div>

<p style={{ whiteSpace: 'pre-wrap' }}>
  {item.answer}
</p>

              {item.sources.map((source, index) => (
  <details
    key={index}
    style={{
      marginTop: '10px',
      padding: '12px',
      borderRadius: '10px',
      background: 'rgba(56,189,248,0.08)',
      border: '1px solid rgba(56,189,248,0.2)'
    }}
  >
    <summary style={{
      cursor: 'pointer',
      fontSize: '12px',
      color: '#7dd3fc',
      fontWeight: 600
    }}>
      Source {source.source_number ?? index + 1}
      {' · '}{source.filename}
      {' · Page '}{source.page_number ?? 'Unknown'}
    </summary>

    <p style={{
      fontSize: '12px',
      lineHeight: 1.7,
      whiteSpace: 'pre-wrap',
      marginTop: '12px'
    }}>
      {source.excerpt || 'No excerpt available.'}
    </p>
  </details>
))}

              {!item.sources.length && (
                <small>No source references returned.</small>
              )}
            </div>
          </div>
        ))}

        {loading && (
          <div className="ai-turn">
            <div className="ai-user">
              <span>YOU</span>
              <p>{lastQuestion}</p>
            </div>

            <div className="skeleton" role="status">
              <span />
              <span />
              <span />
            </div>

            <small>Generating your answer...</small>
          </div>
        )}

        {error && (
          <div
            role="alert"
            style={{ padding: 12, color: '#fca5a5' }}
          >
            <p>{error}</p>

            <button
              className="button secondary small"
              disabled={loading}
              onClick={() => ask(lastQuestion)}
            >
              Retry
            </button>
          </div>
        )}

        <div ref={bottom} />
      </div>

      <form
        className="ai-composer"
        onSubmit={e => {
          e.preventDefault();
          ask(draft);
        }}
      >
        <div className="ai-input">
          <textarea
            value={draft}
            rows={2}
            maxLength={4000}
            onChange={e => setDraft(e.target.value)}
            placeholder="Ask your shared notes..."
            aria-label="Ask PaperLink AI"
            onKeyDown={e => {
              if (
                e.key === 'Enter' &&
                !e.shiftKey &&
                !e.nativeEvent.isComposing
              ) {
                e.preventDefault();
                ask(draft);
              }
            }}
          />

          <button
            className="button primary icon-only"
            type="submit"
            disabled={
              !connected || loading || !draft.trim()
            }
            aria-label="Submit question"
          >
            <ArrowRight size={17} />
          </button>
        </div>

        <small>
          {connected
            ? 'Verify AI answers against your study materials.'
            : 'Awaiting AI service connection.'}
        </small>
      </form>
    </aside>
  );
}
