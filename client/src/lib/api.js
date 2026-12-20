/**
 * Small API client for the LinkVault Express backend.
 * - Adds the JWT access token to every request
 * - On a 401, refreshes the token once (refresh-token rotation) and retries
 * - Throws ApiError with the server's message on failure
 */
const ACCESS = 'lv_access';
const REFRESH = 'lv_refresh';

export class ApiError extends Error {
  constructor(message, status, data) {
    super(message);
    this.status = status;
    this.data = data;
  }
}

export const tokenStore = {
  get access() { return localStorage.getItem(ACCESS); },
  get refresh() { return localStorage.getItem(REFRESH); },
  set(access, refresh) {
    localStorage.setItem(ACCESS, access);
    localStorage.setItem(REFRESH, refresh);
  },
  clear() {
    localStorage.removeItem(ACCESS);
    localStorage.removeItem(REFRESH);
  },
};

let onSessionExpired = () => {};
export function setSessionExpiredHandler(fn) { onSessionExpired = fn; }

async function parse(res) {
  if (res.status === 204) return null;
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const message = data.details?.[0]?.message || data.error || `Request failed (${res.status})`;
    throw new ApiError(message, res.status, data);
  }
  return data;
}

// Share one in-flight refresh between parallel requests
let refreshPromise = null;
function refreshTokens() {
  refreshPromise ??= fetch('/api/auth/refresh', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ refreshToken: tokenStore.refresh }),
  })
    .then(parse)
    .then((data) => tokenStore.set(data.accessToken, data.refreshToken))
    .finally(() => { refreshPromise = null; });
  return refreshPromise;
}

export async function request(path, { method = 'GET', body, raw = false, auth = true, retry = true } = {}) {
  const headers = {};
  if (auth && tokenStore.access) headers.Authorization = `Bearer ${tokenStore.access}`;
  let payload = body;
  if (body !== undefined && !(body instanceof FormData)) {
    headers['Content-Type'] = 'application/json';
    payload = JSON.stringify(body);
  }

  let res;
  try {
    res = await fetch(`/api${path}`, { method, headers, body: payload });
  } catch {
    // fetch only throws when the network itself fails (offline, server down)
    window.dispatchEvent(new Event('lv:network-error'));
    throw new ApiError(
      navigator.onLine ? 'Can’t reach LinkVault right now. Try again in a moment.' : 'You’re offline. Check your connection and try again.',
      0,
    );
  }
  window.dispatchEvent(new Event('lv:network-ok'));

  if (res.status === 401 && auth && retry && tokenStore.refresh) {
    try {
      await refreshTokens();
    } catch {
      tokenStore.clear();
      onSessionExpired();
      throw new ApiError('Your session expired. Please log in again.', 401);
    }
    return request(path, { method, body, raw, auth, retry: false });
  }

  if (raw) return res;
  return parse(res);
}

export const api = {
  get: (path, opts) => request(path, opts),
  post: (path, body, opts) => request(path, { ...opts, method: 'POST', body }),
  patch: (path, body) => request(path, { method: 'PATCH', body }),
  del: (path, body) => request(path, { method: 'DELETE', ...(body && { body }) }),
};
