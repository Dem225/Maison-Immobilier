// Routage par hash : le backend ne sert pas de fallback SPA.

export function parseHash() {
  const raw = window.location.hash.startsWith('#')
    ? window.location.hash.slice(1)
    : window.location.hash;
  const [pathPart = '', queryPart = ''] = raw.split('?');
  let path = pathPart || '/';
  try { path = decodeURIComponent(path); } catch { /* chemin déjà décodé */ }
  const query = Object.fromEntries(new URLSearchParams(queryPart));
  return { path, query, raw: `${path}${queryPart ? `?${queryPart}` : ''}` };
}

export function buildHash(path, params = {}) {
  const clean = Object.entries(params)
    .filter(([, value]) => value !== undefined && value !== null && value !== '')
    .map(([key, value]) => [key, String(value)]);
  const qs = new URLSearchParams(clean).toString();
  return `#${path.startsWith('/') ? path : `/${path}`}${qs ? `?${qs}` : ''}`;
}

export function href(path, params) {
  return buildHash(path, params);
}

export function navigate(path, params = {}, options = {}) {
  const target = path.startsWith('#') ? path.slice(1) : path.replace(/^\//, '');
  const next = target.startsWith('?') ? `/${target}` : `/${target}`;
  const hash = buildHash(next, params);
  if (options.replace) {
    window.history.replaceState(null, '', `${window.location.pathname}${window.location.search}${hash}`);
    window.dispatchEvent(new Event('hashchange'));
  } else {
    window.location.hash = hash.slice(1);
  }
}

export function matchRoute(pattern, path) {
  const patternParts = pattern.split('/').filter(Boolean);
  const pathParts = path.split('/').filter(Boolean);
  if (patternParts.length !== pathParts.length) return null;
  const params = {};
  for (let i = 0; i < patternParts.length; i += 1) {
    if (patternParts[i].startsWith(':')) {
      let value = pathParts[i];
      try { value = decodeURIComponent(value); } catch { /* valeur brute */ }
      params[patternParts[i].slice(1)] = value;
    } else if (patternParts[i] !== pathParts[i]) {
      return null;
    }
  }
  return params;
}
