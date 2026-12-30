
export const API_BASE = (
  import.meta.env?.VITE_API_BASE_URL ||
  'http://127.0.0.1:8000'
).replace(/\/+$/, '');

function errorMessage(data, status) {
  if (typeof data?.detail === 'string')
    return data.detail;

  if (Array.isArray(data?.detail))
    return data.detail
      .map(d => d.msg || 'Invalid input')
      .join('; ');

  const errors = {
    400: 'Invalid request. Please check your input.',
    401: 'Authentication failed. Please sign in again.',
    403: 'You do not have permission for this action.',
    404: 'The requested resource is unavailable.',
    409: 'This resource already exists.',
    413: 'The uploaded file is too large.',
    415: 'Unsupported file format.',
    429: 'Too many requests. Please try again later.',
    500: 'Server error. Please try again.',
    503: 'The service is temporarily unavailable.'
  };

  return errors[status] ||
    `Request failed (${status}). Please try again.`;
}

export async function apiRequest(
  path,
  {
    method = 'GET',
    body,
    token,
    fetcher = fetch,
    timeout = 12000,
    responseType = 'json'
  } = {}
) {
  const controller = new AbortController();

  const timer = setTimeout(
    () => controller.abort(),
    timeout
  );

  const isFormData = body instanceof FormData;

  const headers = {
    ...(responseType === 'json'
      ? { Accept: 'application/json' }
      : {}),
    ...(body !== undefined && !isFormData
      ? { 'Content-Type': 'application/json' }
      : {}),
    ...(token
      ? { Authorization: `Bearer ${token}` }
      : {})
  };

  try {
    const response = await fetcher(
      `${API_BASE}${path}`,
      {
        method,
        signal: controller.signal,
        headers,
        ...(body !== undefined
          ? {
              body: isFormData
                ? body
                : JSON.stringify(body)
            }
          : {})
      }
    );

    if (!response.ok) {
      const data = await response
        .json()
        .catch(() => null);

      throw new Error(
        errorMessage(data, response.status)
      );
    }

    if (responseType === 'blob')
      return await response.blob();

    if (responseType === 'text')
      return await response.text();

    return await response
      .json()
      .catch(() => null);

  } catch (error) {
    if (error.name === 'AbortError') {
      throw new Error(
        'The request timed out. Check the connection or try again.'
      );
    }

    if (error instanceof TypeError) {
      throw new Error(
        'Cannot reach FastAPI. Check the server URL and CORS configuration.'
      );
    }

    throw error;

  } finally {
    clearTimeout(timer);
  }
}

export async function register(
  { username, email, password },
  fetcher
) {
  return apiRequest('/register', {
    method: 'POST',
    body: { username, email, password },
    fetcher
  });
}

export async function login(
  { email, password },
  fetcher
) {
  const data = await apiRequest('/login', {
    method: 'POST',
    body: { email, password },
    fetcher
  });

  if (
    typeof data?.access_token !== 'string' ||
    !data.access_token ||
    data?.token_type?.toLowerCase() !== 'bearer'
  ) {
    throw new Error(
      'The backend did not return a valid bearer token.'
    );
  }

  const user = await apiRequest('/me', {
    token: data.access_token,
    fetcher
  });

  if (
    user?.id == null ||
    typeof user?.username !== 'string' ||
    !user.username.trim() ||
    typeof user?.email !== 'string'
  ) {
    throw new Error(
      'The backend returned an invalid user profile.'
    );
  }

  return {
    token: data.access_token,
    user: {
      id: user.id,
      username: user.username,
      email: user.email
    }
  };
}
