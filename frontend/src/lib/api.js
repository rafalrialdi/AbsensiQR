export const API_ORIGIN = (import.meta.env.VITE_API_BASE_URL || '').replace(/\/+$/, '');
export const API_BASE_URL = API_ORIGIN ? `${API_ORIGIN}/api` : '/api';

let unauthorizedHandler = null;

export function setUnauthorizedHandler(handler) {
  unauthorizedHandler = typeof handler === 'function' ? handler : null;
}

export function triggerUnauthorized() {
  if (unauthorizedHandler) {
    unauthorizedHandler({ status: 401 });
  }
}

export class ApiError extends Error {
  constructor(message, status, data = null) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.data = data;
  }
}

export async function api(path, { method = 'GET', body, headers: customHeaders = {} } = {}) {
  const isGet = method.toUpperCase() === 'GET';
  const token = localStorage.getItem('token');
  const isFormData = typeof FormData !== 'undefined' && body instanceof FormData;

  const headers = {
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
    ...(!isFormData && body !== undefined ? { 'Content-Type': 'application/json' } : {}),
    ...customHeaders,
  };

  const res = await fetch(`${API_BASE_URL}${path}`, {
    method,
    headers,
    body: body !== undefined ? (isFormData ? body : JSON.stringify(body)) : undefined,
    ...(isGet ? { cache: 'no-cache' } : {}),
  });

  if (res.status === 204) return null;

  const contentType = res.headers.get('content-type') || '';
  const data = contentType.includes('application/json') ? await res.json() : null;

  if (!res.ok) {
    if (res.status === 401) triggerUnauthorized();
    const message = data?.message || `Request gagal (${res.status})`;
    throw new ApiError(message, res.status, data);
  }

  return data;
}

export async function downloadFile(path, filename) {
  const token = localStorage.getItem('token');
  const res = await fetch(`${API_BASE_URL}${path}`, {
    method: 'GET',
    headers: token ? { Authorization: `Bearer ${token}` } : {},
    cache: 'no-cache',
  });

  if (!res.ok) {
    if (res.status === 401) triggerUnauthorized();
    const data = await res.json().catch(() => null);
    throw new ApiError(data?.message || `Gagal mengunduh (${res.status})`, res.status, data);
  }

  const blob = await res.blob();
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}
