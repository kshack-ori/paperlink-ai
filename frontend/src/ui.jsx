import { useEffect, useRef, useState, useId } from 'react';
import { X, Search, ArrowUpRight, Check, Plus, FileText, ChevronRight, MessageSquare, Sigma, Code2, CircuitBoard, FlaskConical, Hash, Sparkles, Command, Inbox, BookOpen } from 'lucide-react';
export const subjectIcons = { sigma: Sigma, code: Code2, circuit: CircuitBoard, flask: FlaskConical, hash: Hash };
export function SubjectIcon({ subject, size = 18 }) { const Icon = subjectIcons[subject?.icon] || Hash; return <Icon size={size} aria-hidden="true"/>; }
export function Logo() { return <div className="logo"><div className="logomark"><BookOpen size={19} strokeWidth={2.4}/><span /></div><div>PaperLink<span className="logo-ai"> AI</span></div></div>; }
export function Avatar({ name = 'You', size = 'small' }) { const colors = ['#353B52', '#354A42', '#493F54', '#554438']; let i = [...name].reduce((a, c) => a + c.charCodeAt(0), 0) % colors.length; return <span aria-hidden="true" className={`avatar ${size}`} style={{ background: colors[i] }}>{name.split(' ').map(s => s[0]).slice(0, 2).join('').toUpperCase()}</span>; }
export function IconButton({ icon: Icon, label, onClick, className = '', ...props }) { return <button type="button" className={`icon-button ${className}`} aria-label={label} title={label} onClick={onClick} {...props}><Icon size={18} aria-hidden="true"/></button>; }
export function Empty({ title, description, icon: Icon = Inbox, action, onAction }) { return <div className="empty"><div className="empty-icon"><Icon size={25}/></div><h3>{title}</h3><p>{description}</p>{action && <button className="button primary" onClick={onAction}>{action}</button>}</div>; }
export function Dialog({ title, description, onClose, children, className = '' }) {
    const ref = useRef(null);
    const titleId = useId();
    useEffect(() => { const d = ref.current; d.showModal(); return () => { if (d.open)
        d.close(); }; }, []);
    return <dialog ref={ref} aria-labelledby={titleId} className={`dialog ${className}`} onCancel={e => { e.preventDefault(); onClose(); }} onClick={e => { if (e.target === ref.current)
        onClose(); }}><div className="dialog-content"><div className="dialog-head"><div><h2 id={titleId}>{title}</h2>{description && <p>{description}</p>}</div><IconButton icon={X} label="Close dialog" onClick={onClose}/></div>{children}</div></dialog>;
}
export function CommandPalette({ commands, onClose }) {
    const [query, setQuery] = useState('');
    const [active, setActive] = useState(0);
    const listRef = useRef(null);
    const results = commands.filter(c => `${c.label} ${c.description || ''}`.toLowerCase().includes(query.toLowerCase()));
    function select(c) { if (c) {
        onClose();
        c.action();
    } }
    useEffect(() => { listRef.current?.querySelector('[data-selected="true"]')?.scrollIntoView({ block: 'nearest' }); }, [active]);
    return <Dialog title="Jump to anything" description="Navigate workspaces, find materials, or take an action." className="command-dialog" onClose={onClose}><div className="command-search"><Search size={19}/><input autoFocus placeholder="Search commands…" aria-label="Search commands" value={query} onChange={e => { setQuery(e.target.value); setActive(0); }} onKeyDown={e => { if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
        e.preventDefault();
        setActive(a => Math.max(0, Math.min(results.length - 1, a + (e.key === 'ArrowDown' ? 1 : -1))));
    } if (e.key === 'Enter') {
        e.preventDefault();
        select(results[active]);
    } }}/><kbd>ESC</kbd></div><div className="command-results" ref={listRef}>{results.map((c, i) => <button key={c.id} data-selected={i === active} className={`command-item ${i === active ? 'selected' : ''}`} onMouseEnter={() => setActive(i)} onClick={() => select(c)}><c.icon size={17}/><span>{c.label}<small>{c.description}</small></span><ChevronRight size={16}/></button>)}{!results.length && <Empty title="No matching commands" description="Try another search."/>}</div><div className="dialog-foot"><span><kbd>↑</kbd> <kbd>↓</kbd> Navigate</span><span><kbd>↵</kbd> Select</span></div></Dialog>;
}
export function Toast({ toast, onClose }) { if (!toast)
    return null; return <div className="toast" role="status"><span className="toast-icon"><Check size={17}/></span><span>{toast}</span><IconButton icon={X} label="Dismiss notification" onClick={onClose}/></div>; }
