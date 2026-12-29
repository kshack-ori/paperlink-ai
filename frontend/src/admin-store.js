import { generateWorkspaceCode } from './workspace-store.js';

export function editWorkspace(spaces,id,name,description) {
  const current=spaces.find(w=>w.id===id);
  if (!current || current.sample) throw new Error('The sample workspace identity is fixed. Create your own workspace to edit it.');
  name=name.trim(); description=description.trim();
  if (!name || name.length>64 || description.length>120) throw new Error('Enter a name of 1–64 characters and a description of up to 120 characters.');
  if (spaces.some(w=>w.id!==id && w.name.toLowerCase()===name.toLowerCase())) throw new Error('A workspace with that name already exists.');
  return spaces.map(w=>w.id===id?{...w,name,description}:w);
}
export function rotateWorkspaceCode(spaces,id,cryptoApi=globalThis.crypto) {
  const current=spaces.find(w=>w.id===id);
  if (!current || current.sample) throw new Error('The sample code is fixed.');
  const code=generateWorkspaceCode(spaces,cryptoApi);
  return spaces.map(w=>w.id===id?{...w,code}:w);
}
export function removeWorkspace(spaces,id,confirmation) {
  const current=spaces.find(w=>w.id===id);
  if (!current || current.sample) throw new Error('The sample workspace cannot be removed.');
  if (confirmation!==current.name) throw new Error('Type the exact workspace name to confirm.');
  return spaces.filter(w=>w.id!==id);
}
export function renameSubject(subjects,id,name,description) {
  const current=subjects.find(s=>s.id===id);
  if (!current || id==='general') throw new Error('Choose a subject to edit.');
  name=name.trim(); description=description.trim();
  if (!name || name.length>64 || description.length>160) throw new Error('Enter a name of 1–64 characters and a description of up to 160 characters.');
  if (subjects.some(s=>s.id!==id && s.name.toLowerCase()===name.toLowerCase())) throw new Error('A subject with that name already exists.');
  return subjects.map(s=>s.id===id?{...s,name,short:name,description}:s);
}
export function removeSubject(subjects,messages,materials,id,confirmation) {
  const current=subjects.find(s=>s.id===id);
  if (!current || id==='general') throw new Error('Choose a removable subject.');
  if (confirmation!==current.name) throw new Error('Type the exact subject name to confirm.');
  return {subjects:subjects.filter(s=>s.id!==id),messages:messages.filter(m=>m.subject!==id),materials:materials.filter(m=>m.subject!==id)};
}
