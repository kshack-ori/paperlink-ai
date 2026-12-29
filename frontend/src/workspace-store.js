const DEFAULT = Object.freeze({ id: 'campus', name: 'Campus workspace', description: 'CSE · Semester 1', code: 'CAMPUS01', sample: true });
export function baseWorkspace() { return { ...DEFAULT }; }
export function workspaceStorageKey(session) { return `paperlink-workspaces-v1-${session.demo ? 'demo' : 'user-' + encodeURIComponent(String(session.user.id))}`; }
export function readWorkspaces(storage, key) {
  try {
    const raw = JSON.parse(storage.getItem(key) || '[]');
    const seen = new Set([DEFAULT.id, DEFAULT.code]);
    const saved = Array.isArray(raw) ? raw.filter(w => {
      if (!w || typeof w.id !== 'string' || typeof w.name !== 'string' || !w.name.trim() || typeof w.description !== 'string' || typeof w.code !== 'string' || !/^[A-Z0-9]{8}$/.test(w.code) || seen.has(w.id) || seen.has(w.code)) return false;
      seen.add(w.id); seen.add(w.code); return true;
    }).map(w => ({id:w.id,name:w.name,description:w.description,code:w.code,sample:false})) : [];
    return [baseWorkspace(), ...saved];
  } catch { return [baseWorkspace()]; }
}
export function saveWorkspaces(storage, key, spaces) { storage.setItem(key, JSON.stringify(spaces.filter(w => w.id !== DEFAULT.id))); }
export const normalizeCode = value => value.toUpperCase().replace(/[^A-Z0-9]/g, '');
export function findWorkspace(spaces, code) { return spaces.find(w => w.code === normalizeCode(code)) || null; }
export function createWorkspace(spaces, name, description, cryptoApi = globalThis.crypto) {
  name = name.trim(); description = description.trim();
  if (!name || name.length > 64 || description.length > 120) throw new Error('Enter a workspace name (1–64 characters) and a short description.');
  if (spaces.some(w => w.name.toLowerCase() === name.toLowerCase())) throw new Error('A workspace with that name already exists.');
  const code=generateWorkspaceCode(spaces,cryptoApi);
  return { id: `space-${code}`, name, description: description || 'A shared learning space', code, sample: false };
}
export function generateWorkspaceCode(spaces, cryptoApi = globalThis.crypto) {
  if (!cryptoApi?.getRandomValues) throw new Error('Secure random numbers are unavailable in this browser.');
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  for (let i = 0; i < 20; i++) {
    const bytes = cryptoApi.getRandomValues(new Uint8Array(8));
    const code = Array.from(bytes, n => alphabet[n % alphabet.length]).join('');
    if (!findWorkspace(spaces, code) && !spaces.some(w=>w.id===`space-${code}`)) return code;
  }
  throw new Error('Could not generate a unique demo code. Try again.');
}
export function workspaceDataPrefix(session, workspace) {
  const base = session.demo ? 'paperlink-v1-' : 'paperlink-local-user-' + encodeURIComponent(String(session.user.id)) + '-';
  return workspace.sample ? base : `${base}workspace-${encodeURIComponent(workspace.id)}-`;
}
