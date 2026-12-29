export const initialSubjects = [
    { id: 'math', name: 'Engineering Mathematics', short: 'Mathematics', code: 'MA24101', icon: 'sigma', description: 'Linear algebra, calculus and problem solving.', members: 24 },
    { id: 'python', name: 'Python Programming', short: 'Python lab', code: 'CS24101', icon: 'code', description: 'Programming fundamentals and lab preparation.', members: 24 },
    { id: 'electronics', name: 'Analog Electronics', short: 'Electronics', code: 'EC24101', icon: 'circuit', description: 'Semiconductors, rectifiers and circuit analysis.', members: 21 },
    { id: 'chem', name: 'Engineering Chemistry', short: 'Chemistry', code: 'CY24101', icon: 'flask', description: 'Water technology, corrosion and electrochemistry.', members: 18 }
];
export const initialMessages = [
    { id: 'm1', subject: 'math', name: 'Nisha', initials: 'N', time: '10:24 AM', kind: 'chat', text: 'Hey everyone! Has anyone started revising Unit 2 for the model exam?' },
    { id: 'm2', subject: 'math', name: 'Arun', initials: 'A', time: '10:28 AM', kind: 'chat', text: 'Yes! I organized the eigenvalues and diagonalization notes in Materials. We can use them for revision.' },
    { id: 'm3', subject: 'math', name: 'Priya', initials: 'P', time: '10:32 AM', kind: 'question', text: 'When is a matrix diagonalizable? Do repeated eigenvalues always mean it cannot be diagonalized?', resolved: false },
    { id: 'm4', subject: 'math', name: 'Nisha', initials: 'N', time: '10:36 AM', kind: 'chat', text: 'Thanks! Let’s keep the doubts in Study questions so we don’t lose them in the chat.' },
    { id: 'm5', subject: 'python', name: 'Arun', initials: 'A', time: '11:02 AM', kind: 'question', text: 'What is the difference between a list and a tuple?', resolved: false },
    { id: 'm6', subject: 'electronics', name: 'Priya', initials: 'P', time: '11:13 AM', kind: 'question', text: 'How does a full-wave bridge rectifier work?', resolved: false },
    { id: 'm7', subject: 'general', name: 'Nisha', initials: 'N', time: '9:41 AM', kind: 'chat', text: 'Morning, everyone! Anyone joining the study session after class?' },
    { id: 'm8', subject: 'general', name: 'Arun', initials: 'A', time: '9:45 AM', kind: 'chat', text: 'I’m in. Let’s meet in the library.' }
];
const sample = (id, subject, name, author, text, topic) => ({ id, subject, name, author, text, topic, kind: 'text/plain', size: text.length, added: 'Today' });
export const initialMaterials = [
    sample('r1', 'math', 'Unit 2 — Eigenvalues & diagonalization.txt', 'Arun', 'Eigenvalues and diagonalization\nAn eigenvalue λ satisfies Av = λv for a nonzero eigenvector v. A square matrix A is diagonalizable if it has n linearly independent eigenvectors. In this case A = PDP⁻¹, where the columns of P are eigenvectors and D contains the corresponding eigenvalues. Repeated eigenvalues do not necessarily prevent diagonalization; the geometric multiplicities must add up to n.', 'eigenvalues diagonalization repeated matrix eigenvector'),
    sample('r2', 'math', 'Linear algebra — Revision checklist.txt', 'Nisha', 'Revision checklist\n1. Compute det(A − λI) = 0.\n2. Find eigenvectors by solving (A − λI)v = 0.\n3. Check whether the eigenvectors form a basis.\n4. Form P and D, and verify AP = PD.', 'linear algebra revision characteristic equation'),
    sample('r3', 'python', 'Python — Lists and tuples.txt', 'Arun', 'Lists and tuples\nBoth are ordered sequences. A list is mutable and uses square brackets. A tuple is immutable and commonly uses parentheses. Choose a tuple for a fixed collection and a list for a collection that changes.', 'python list tuple mutable immutable'),
    sample('r4', 'electronics', 'Bridge rectifier — Key concepts.txt', 'Priya', 'Full-wave bridge rectifier\nFour diodes are arranged in a bridge. During each half cycle, two diodes conduct, maintaining the same direction of current through the load. The resulting pulsating DC has twice the frequency of the AC supply. A filter capacitor can reduce ripple.', 'bridge full wave rectifier diodes'),
    sample('r5', 'chem', 'Corrosion — Quick revision.txt', 'Nisha', 'Corrosion\nCorrosion is the deterioration of a material through chemical or electrochemical reactions with its environment. Methods of protection include protective coatings, cathodic protection and selecting suitable alloys.', 'corrosion coatings cathodic protection')
];
export const uid = () => globalThis.crypto?.randomUUID?.() || `${Date.now()}-${Math.random().toString(36).slice(2)}`;
export const timeNow = () => new Date().toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
export const initials = name => name.trim().split(/\s+/).slice(0, 2).map(s => s[0]?.toUpperCase()).join('');
export const formatSize = n => n < 1024 ? `${n} B` : n < 1048576 ? `${(n / 1024).toFixed(1)} KB` : `${(n / 1048576).toFixed(1)} MB`;
export function getDemoAnswer(question, materials) {
    const words = [...new Set(question.toLowerCase().match(/[a-z]{3,}/g) || [])].filter(w => !['what', 'how', 'when', 'does', 'can', 'the', 'and', 'from', 'with', 'why', 'for', 'explain', 'about', 'are', 'this', 'give', 'tell', 'difference', 'between', 'notes', 'please', 'would', 'could'].includes(w));
    const scored = materials.filter(m => m.text).map(m => ({ m, score: words.reduce((n, w) => n + (m.topic?.includes(w) ? 3 : 0) + (m.text.toLowerCase().includes(w) ? 1 : 0), 0) })).filter(x => x.score > 0).sort((a, b) => b.score - a.score);
    if (!scored.length)
        return { text: 'I couldn’t find a matching passage in the demo text materials. Try a question about one of the listed topics, or add a relevant .txt or .md note. PDF and document extraction will require the backend.', sources: [] };
    const m = scored[0].m;
    return { text: m.text.split('\n').slice(1).join('\n') || m.text, sources: [m.id] };
}
