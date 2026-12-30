// Shared message helpers. App.jsx remains the single source of truth.
export const CHAT_CHANNELS = ['academic', 'social'];
export function messageChannel(message) {
  if (message.kind === 'question') return 'academic';
  if (CHAT_CHANNELS.includes(message.channel)) return message.channel;
  // Preserve existing subject discussions; general messages stay social.
  return message.subject === 'general' ? 'social' : 'academic';
}
export function isOwnMessage(message, authorId, username) {
  return message.authorId != null ? String(message.authorId) === String(authorId) : message.name === username;
}
export function patchMessage(messages, id, update) {
  return messages.map(m => m.id === id ? {...m, ...update} : m);
}
export function deleteMessage(messages, id) { return messages.filter(m => m.id !== id); }
