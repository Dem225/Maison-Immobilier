// Session stockée dans localStorage : access / refresh / user.

const KEY = 'ivoiretoit.session.v2';
let cache = read();

function read() {
  try {
    return JSON.parse(window.localStorage.getItem(KEY)) || {};
  } catch {
    return {};
  }
}

function write(next) {
  cache = next;
  try {
    window.localStorage.setItem(KEY, JSON.stringify(next));
  } catch {
    /* stockage indisponible : session en mémoire uniquement */
  }
}

export const getAccess = () => cache.access || null;
export const getRefresh = () => cache.refresh || null;
export const getUser = () => cache.user || null;
export const isAuthenticated = () => Boolean(cache.access && cache.user);
export const isAdmin = () => getUser()?.role === 'super_admin';
// Seuls les vendeurs créent des annonces ; l'admin modère mais ne publie pas.
export const canPublish = () => getUser()?.role === 'seller';

export function setTokens(tokens = {}) {
  write({
    ...cache,
    access: tokens.access_token || null,
    refresh: tokens.refresh_token || null,
  });
}

export function setUser(user) {
  write({ ...cache, user: user || null });
}

export function clear() {
  write({});
}

export function isOwner(property) {
  const user = getUser();
  return Boolean(user && property?.owner?.id && user.id === property.owner.id);
}

export function canManage(property) {
  return isOwner(property) || isAdmin();
}
