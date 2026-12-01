// Client HTTP unique : Bearer, refresh 401 en single-flight, erreurs métier.

import { API_BASE } from './config.js';
import * as session from './session.js';

function messageFrom(detail) {
  if (typeof detail === 'string') return detail;
  if (Array.isArray(detail)) {
    const first = detail[0];
    return first?.msg || 'Veuillez vérifier les champs du formulaire.';
  }
  if (detail && typeof detail.detail === 'string') return detail.detail;
  return 'Une erreur est survenue. Réessayez.';
}

export class ApiError extends Error {
  constructor(status, detail, code) {
    super(messageFrom(detail));
    this.name = 'ApiError';
    this.status = status;
    this.detail = detail;
    this.code = code || null;
  }
}

let refreshInFlight = null;

async function refreshSession() {
  const refresh = session.getRefresh();
  if (!refresh) return false;
  if (!refreshInFlight) {
    refreshInFlight = (async () => {
      try {
        const response = await fetch(`${API_BASE}/auth/refresh`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
          body: JSON.stringify({ refresh_token: refresh }),
        });
        if (!response.ok) return false;
        const tokens = await response.json();
        session.setTokens(tokens);
        return true;
      } catch {
        return false;
      }
    })().finally(() => { refreshInFlight = null; });
  }
  return refreshInFlight;
}

async function request(path, { method = 'GET', body, params, auth = true, form = false } = {}) {
  const url = new URL(`${API_BASE}${path}`);
  if (params) {
    Object.entries(params).forEach(([key, value]) => {
      if (value !== undefined && value !== null && value !== '') url.searchParams.set(key, String(value));
    });
  }

  const headers = { Accept: 'application/json' };
  if (auth && session.getAccess()) headers.Authorization = `Bearer ${session.getAccess()}`;
  if (body !== undefined && !form) headers['Content-Type'] = 'application/json';

  let response;
  try {
    response = await fetch(url, {
      method,
      headers,
      body: form ? body : body !== undefined ? JSON.stringify(body) : undefined,
    });
  } catch {
    throw new ApiError(0, 'Impossible de joindre le serveur. Vérifiez qu’il est lancé.', 'network');
  }

  let data = null;
  if (response.status !== 204) {
    const text = await response.text();
    if (text) {
      try { data = JSON.parse(text); } catch { data = text; }
    }
  }

  if (!response.ok) {
    throw new ApiError(response.status, data?.detail ?? data, data?.code);
  }
  return data;
}

export async function api(path, options = {}) {
  const { auth = true, retry = true } = options;
  try {
    return await request(path, options);
  } catch (error) {
    if (error instanceof ApiError && error.status === 401 && auth && retry && session.getRefresh()) {
      const refreshed = await refreshSession();
      if (refreshed) return api(path, { ...options, retry: false });
      session.clear();
      window.dispatchEvent(new Event('session:expired'));
    }
    throw error;
  }
}

export async function uploadFile(file) {
  const body = new FormData();
  body.append('file', file); // ne pas fixer Content-Type manuellement
  return api('/uploads', { method: 'POST', body: body, form: true });
}
