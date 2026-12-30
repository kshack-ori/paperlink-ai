
import { apiRequest } from './auth-api.js';

export const MAX_FILE_SIZE = 10 * 1024 * 1024;

export const ALLOWED_EXTENSIONS = [
  '.pdf',
  '.doc',
  '.docx',
  '.png',
  '.jpg',
  '.jpeg'
];

// Validate material before uploading
export function validateMaterial(file) {
  if (!file) {
    throw new Error('Please select a file.');
  }

  const extension = file.name
    .slice(file.name.lastIndexOf('.'))
    .toLowerCase();

  if (!ALLOWED_EXTENSIONS.includes(extension)) {
    throw new Error(
      'Supported formats: PDF, DOC, DOCX, PNG, JPG and JPEG.'
    );
  }

  if (file.size > MAX_FILE_SIZE) {
    throw new Error(
      'File size must not exceed 10 MB.'
    );
  }

  if (file.size === 0) {
    throw new Error('The selected file is empty.');
  }
}

// Upload material to a subject channel
export async function uploadMaterial(
  workspaceId,
  channelId,
  file,
  token
) {
  validateMaterial(file);

  if (workspaceId == null || channelId == null) {
    throw new Error(
      'Please select a workspace and subject channel.'
    );
  }

  const formData = new FormData();

  formData.append('file', file);

  return apiRequest(
    `/workspaces/${workspaceId}/materials/upload?channel_id=${channelId}`,
    {
      method: 'POST',
      body: formData,
      token,
      timeout: 60000
    }
  );
}

// Retrieve workspace or subject materials
export async function getMaterials(
  workspaceId,
  token,
  channelId = null
) {
  const query = channelId == null
    ? ''
    : `?channel_id=${channelId}`;

  const result = await apiRequest(
    `/workspaces/${workspaceId}/materials${query}`,
    {
      token
    }
  );

  if (!Array.isArray(result)) {
    throw new Error(
      'The server returned an invalid material list.'
    );
  }

  return result;
}

// Download material with authentication
export async function downloadMaterial(
  materialId,
  filename,
  token
) {
  const blob = await apiRequest(
    `/materials/${materialId}/download`,
    {
      token,
      responseType: 'blob',
      timeout: 60000
    }
  );

  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');

  try {
    link.href = url;
    link.download = filename || 'study-material';

    document.body.appendChild(link);
    link.click();
  } finally {
    link.remove();

    setTimeout(() => {
      URL.revokeObjectURL(url);
    }, 1000);
  }
}

// Delete material
export async function deleteMaterial(
  materialId,
  token
) {
  return apiRequest(
    `/materials/${materialId}`,
    {
      method: 'DELETE',
      token
    }
  );
}
