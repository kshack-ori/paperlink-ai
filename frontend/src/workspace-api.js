import { apiRequest } from './auth-api.js';
export async function createRemote(name, token, fetcher) {
  const w = await apiRequest('/workspaces', {method:'POST',body:{name:name.trim()},token,fetcher});
  if (!Number.isInteger(w?.id) || typeof w.name !== 'string' || typeof w.join_code !== 'string' || !w.join_code) throw new Error('Unexpected workspace response.');
  return {id:`remote-${w.id}`,remoteId:w.id,name:w.name,code:w.join_code,description:'Server workspace',remote:true};
}
export async function joinRemote(code, token, fetcher) {
  code=code.trim();
  const w=await apiRequest('/workspaces/join',{method:'POST',body:{join_code:code},token,fetcher});
  if (!Number.isInteger(w?.workspace_id) || typeof w.workspace_name !== 'string') throw new Error('Unexpected join response.');
  return {id:`remote-${w.workspace_id}`,remoteId:w.workspace_id,name:w.workspace_name,code,description:'Server workspace',remote:true};
}
export async function getMessages(id,token,fetcher) {
  const rows=await apiRequest(`/workspaces/${id}/messages`,{token,fetcher});
  if(!Array.isArray(rows)) throw new Error('Unexpected message list.');
  return rows;
}
export async function sendMessage(id,content,token,fetcher) {
  return apiRequest(`/workspaces/${id}/messages`,{method:'POST',body:{content:content.trim()},token,fetcher});
}
export function readRemoteSpaces(storage,key) {
  try {const list=JSON.parse(storage.getItem(key)||'[]');return Array.isArray(list)?list.filter(w=>w?.remote===true&&Number.isInteger(w.remoteId)&&w.id===`remote-${w.remoteId}`&&typeof w.name==='string'&&typeof w.code==='string'):[];}catch{return [];}
}
