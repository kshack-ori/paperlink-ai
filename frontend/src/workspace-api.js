
import { apiRequest } from './auth-api.js';

function normalizeWorkspace(w) {
  if (
    !Number.isInteger(w?.id) ||
    typeof w.name !== 'string' ||
    typeof w.join_code !== 'string'
  ) {
    throw new Error('Unexpected workspace response.');
  }

  return {
    id: `remote-${w.id}`,
    remoteId: w.id,
    name: w.name,
    code: w.join_code,
    description: 'Server workspace',
    remote: true,
    createdBy: w.created_by,
    createdAt: w.created_at
  };
}

// WORKSPACE APIs

export async function listRemoteSpaces(token, fetcher) {
  const rows = await apiRequest('/workspaces', {
    token, fetcher
  });

  if (!Array.isArray(rows)) {
    throw new Error('Unexpected workspace list.');
  }

  return rows.map(normalizeWorkspace);
}

export async function getRemoteWorkspace(id, token, fetcher) {
  const w = await apiRequest(`/workspaces/${id}`, {
    token, fetcher
  });

  return normalizeWorkspace(w);
}

export async function createRemote(name, token, fetcher) {
  const w = await apiRequest('/workspaces', {
    method: 'POST',
    body: { name: name.trim() },
    token,
    fetcher
  });

  return normalizeWorkspace(w);
}

export async function joinRemote(code, token, fetcher) {
  code = code.trim();

  const w = await apiRequest('/workspaces/join', {
    method: 'POST',
    body: { join_code: code },
    token,
    fetcher
  });

  if (
    !Number.isInteger(w?.workspace_id) ||
    typeof w.workspace_name !== 'string'
  ) {
    throw new Error('Unexpected join response.');
  }

  return {
    id: `remote-${w.workspace_id}`,
    remoteId: w.workspace_id,
    name: w.workspace_name,
    code,
    description: 'Server workspace',
    remote: true
  };
}

// SUBJECT CHANNEL APIs

export async function getChannels(id, token, fetcher) {
  const rows = await apiRequest(
    `/workspaces/${id}/channels`,
    { token, fetcher }
  );

  if (!Array.isArray(rows)) {
    throw new Error('Unexpected channel list.');
  }

  return rows;
}

export async function createChannel(id, name, token, fetcher) {
  return apiRequest(`/workspaces/${id}/channels`, {
    method: 'POST',
    body: { name: name.trim() },
    token,
    fetcher
  });
}

export async function renameChannel(
  id, channelId, name, token, fetcher
) {
  return apiRequest(
    `/workspaces/${id}/channels/${channelId}`,
    {
      method: 'PUT',
      body: { name: name.trim() },
      token,
      fetcher
    }
  );
}

export async function deleteChannel(
  id, channelId, token, fetcher
) {
  return apiRequest(
    `/workspaces/${id}/channels/${channelId}`,
    {
      method: 'DELETE',
      token,
      fetcher
    }
  );
}

// ENHANCED MESSAGING APIs

export async function getMessages(
  id, token, fetcher, options = {}
) {
  const params = new URLSearchParams();

  if (options.channelId != null) {
    params.set('channel_id', options.channelId);
  }

  if (options.category) {
    params.set('category', options.category);
  }

  const query = params.toString();

  const rows = await apiRequest(
    `/workspaces/${id}/messages${query ? `?${query}` : ''}`,
    { token, fetcher }
  );

  if (!Array.isArray(rows)) {
    throw new Error('Unexpected message list.');
  }

  return rows;
}

export async function sendMessage(
  id, content, token, fetcher, options = {}
) {
  const body = {
    content: content.trim()
  };

  if (options.channelId != null) {
    body.channel_id = options.channelId;
  }

  if (options.category) {
    body.category = options.category;
  }

  return apiRequest(`/workspaces/${id}/messages`, {
    method: 'POST',
    body,
    token,
    fetcher
  });
}

// EXISTING LOCAL WORKSPACE SUPPORT

export function readRemoteSpaces(storage, key) {
  try {
    const list = JSON.parse(storage.getItem(key) || '[]');

    return Array.isArray(list)
      ? list.filter(w =>
          w?.remote === true &&
          Number.isInteger(w.remoteId) &&
          w.id === `remote-${w.remoteId}` &&
          typeof w.name === 'string' &&
          typeof w.code === 'string'
        )
      : [];
  } catch {
    return [];
  }
}


// GROUNDED AI QUESTION ANSWERING API

export async function askWorkspaceAI(
  workspaceId, channelId, question, token, fetcher
) {
  return apiRequest(
    `/workspaces/${workspaceId}/ai/ask`,
    {
      method: 'POST',
      body: {
        question: question.trim(),
        channel_id: channelId
      },
      token,
      fetcher
    }
  );
}

// INTELLIGENT MESSAGE CLASSIFICATION API

export async function classifyMessage(
  workspaceId,
  channelId,
  content,
  token,
  fetcher
) {
  const message = content.trim();

  if (!message) {
    throw new Error('Message cannot be empty.');
  }

  const result = await apiRequest(
    `/workspaces/${workspaceId}/messages/classify`,
    {
      method: 'POST',
      body: {
        content: message,
        channel_id: channelId
      },
      token,
      fetcher
    }
  );

    if (
    !result ||
    !['academic', 'social', 'ambiguous'].includes(result.category) ||
    typeof result.requires_confirmation !== 'boolean'
  ) {
    throw new Error('Invalid AI classification response.');
  }

  return result;
}