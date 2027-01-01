
const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:4000/api';

let csrfToken;

async function readJson(response) {
  const text = await response.text();

  if (!text) return null;

  try {
    return JSON.parse(text);
  } catch {
    const contentType = response.headers.get('content-type') || 'unknown';
    const preview = text.replace(/\s+/g, ' ').slice(0, 180);

    throw new Error(
      `Expected JSON but received a non-JSON response. HTTP ${response.status}; URL: ${response.url}; Content-Type: ${contentType}; Response: ${preview}`
    );
  }
}

async function getCsrfToken(force = false) {
  if (!csrfToken || force) {
    const response = await fetch(`${API_URL}/auth/csrf`, {
      credentials: 'include'
    });

    const data = await readJson(response);

    if (!response.ok) {
      throw new Error(data?.message || 'Unable to obtain security token.');
    }

    csrfToken = data?.csrfToken;

    if (!csrfToken) {
      throw new Error('The API did not return a CSRF token.');
    }
  }

  return csrfToken;
}

export { getCsrfToken };

export async function api(path, options = {}) {
  const request = async (forceCsrf = false) => {
    const method = (options.method || 'GET').toUpperCase();

    const headers = {
      ...(options.body instanceof FormData
        ? {}
        : { 'Content-Type': 'application/json' }),
      ...(options.headers || {})
    };

    if (
      !['GET', 'HEAD', 'OPTIONS'].includes(method) &&
      !path.startsWith('/auth/')
    ) {
      headers['x-csrf-token'] = await getCsrfToken(forceCsrf);
    }

    return fetch(`${API_URL}${path}`, {
      credentials: 'include',
      headers,
      ...options
    });
  };

  let response = await request();

  if (response.status === 401 && !path.startsWith('/auth/')) {
    const refreshed = await fetch(`${API_URL}/auth/refresh`, {
      method: 'POST',
      credentials: 'include'
    });

    if (refreshed.ok) {
      response = await request();
    }
  }

  if (response.status === 403 && !path.startsWith('/auth/')) {
    const cloned = response.clone();
    const body = await cloned.json().catch(() => null);

    if (body?.message === 'CSRF validation failed.') {
      response = await request(true);
    }
  }

  const data = response.status === 204
    ? null
    : await readJson(response);

  if (!response.ok) {
    throw new Error(data?.message || 'Request failed');
  }

  return data;
}
