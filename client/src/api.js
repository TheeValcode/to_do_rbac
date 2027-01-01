const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:4000/api';
let csrfToken;
async function getCsrfToken() { if (!csrfToken) { const response = await fetch(`${API_URL}/auth/csrf`, { credentials: 'include' }); const data = await response.json(); csrfToken = data.csrfToken; } return csrfToken; }
export { getCsrfToken };
export async function api(path, options = {}) {
  const request = async () => { const method = (options.method || 'GET').toUpperCase(); const headers = { ...(options.body instanceof FormData ? {} : { 'Content-Type': 'application/json' }), ...(options.headers || {}) }; if (!['GET', 'HEAD', 'OPTIONS'].includes(method) && !path.startsWith('/auth/')) headers['x-csrf-token'] = await getCsrfToken(); return fetch(`${API_URL}${path}`, { credentials: 'include', headers, ...options }); };
  let response = await request();
  if (response.status === 401 && !path.startsWith('/auth/')) {
    const refreshed = await fetch(`${API_URL}/auth/refresh`, { method: 'POST', credentials: 'include' });
    if (refreshed.ok) response = await request();
  }
  const data = response.status === 204 ? null : await response.json();
  if (!response.ok) throw new Error(data?.message || 'Request failed');
  return data;
}
