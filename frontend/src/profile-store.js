export const profileKey = session => `paperlink-profile-v1-${session.demo ? 'demo' : 'user-' + encodeURIComponent(String(session.user.id))}`;
const trim = (v,n) => typeof v === 'string' ? v.trim().slice(0,n) : '';
export const isAvatar = v => typeof v === 'string' && v.length <= 420000 && /^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/]+={0,2}$/.test(v);
export function cleanProfile(v, user) {
  return { displayName:trim(v?.displayName,60)||trim(user?.username,60)||'Student', institution:trim(v?.institution,100), course:trim(v?.course,80), semester:trim(v?.semester,30), bio:trim(v?.bio,180), avatar:isAvatar(v?.avatar)?v.avatar:'', reduceMotion:v?.reduceMotion===true, defaultAI:v?.defaultAI!==false };
}
export function readProfile(storage,session) { try { return cleanProfile(JSON.parse(storage.getItem(profileKey(session))||'null'),session.user); } catch { return cleanProfile(null,session.user); } }
export function saveProfile(storage,session,draft) { if(!trim(draft.displayName,60)) throw new Error('Please enter a display name.'); const next=cleanProfile(draft,session.user); storage.setItem(profileKey(session),JSON.stringify(next)); return next; }
