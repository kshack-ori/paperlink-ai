export const API_BASE = (import.meta.env?.VITE_API_BASE_URL || 'http://127.0.0.1:8000').replace(/\/+$/, '');

function errorMessage(data, status) {
  if (typeof data?.detail === 'string') return data.detail;
  if (Array.isArray(data?.detail)) return data.detail.map(d => d.msg || 'Invalid input').join('; ');
  if (status === 401) return 'Email or password is incorrect.';
  if (status === 404) return 'This API is not available yet. Ask your backend teammate.';
  if (status === 409) return 'This account already exists.';
  return `Request failed (${status}). Please try again.`;
}

export async function apiRequest(path, { method = 'GET', body, token, fetcher = fetch } = {}) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 12000);
  try {
    const response = await fetcher(`${API_BASE}${path}`, {
      method, signal: controller.signal,
      headers: { Accept: 'application/json', ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}), ...(token ? { Authorization: `Bearer ${token}` } : {}) },
      ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
    });
    const data = await response.json().catch(() => null);
    if (!response.ok) throw new Error(errorMessage(data, response.status));
    return data;
  } catch (error) {
    if (error.name === 'AbortError') throw new Error('The backend did not respond. Check that FastAPI is running.');
    if (error instanceof TypeError) throw new Error('Cannot reach FastAPI. Check the server URL and CORS configuration.');
    throw error;
  } finally { clearTimeout(timer); }
}

export async function register({ username, email, password }, fetcher) {
  return apiRequest('/register', { method: 'POST', body: { username, email, password }, fetcher });
}

export async function login({ email, password }, fetcher) {
  const data = await apiRequest('/login', { method: 'POST', body: { email, password }, fetcher });
  if (typeof data?.access_token !== 'string' || !data.access_token || data?.token_type?.toLowerCase() !== 'bearer') {
    throw new Error('The backend did not return a valid bearer token.');
  }
  const user = await apiRequest('/me', { token: data.access_token, fetcher });
  if (user?.id == null || typeof user?.username !== 'string' || !user.username.trim() || typeof user?.email !== 'string') {
    throw new Error('The backend returned an invalid user profile.');
  }
  return { token: data.access_token, user: { id: user.id, username: user.username, email: user.email } };
}
