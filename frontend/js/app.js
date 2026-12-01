// Registre des routes, en-tête dynamique, gardes et démarrage de l'application.

import { api } from './core/api.js';
import { parseHash, matchRoute, navigate, href } from './core/router.js';
import * as session from './core/session.js';
import { esc, toast, errorMessage } from './core/ui.js';
import { FALLBACK_IMAGE } from './core/config.js';

import { home } from './pages/home.js';
import { search } from './pages/search.js';
import { propertyPage } from './pages/property.js';
import { login, register, verifyEmail, forgotPassword } from './pages/auth.js';
import { account } from './pages/account.js';
import { profile } from './pages/profile.js';
import { publish } from './pages/publish.js';
import { favorites } from './pages/favorites.js';
import { messages } from './pages/messages.js';
import { estimate } from './pages/estimate.js';
import { guide } from './pages/guide.js';
import { conditions, confidentialite } from './pages/legal.js';
import { admin } from './pages/admin.js';

const ROUTES = [
  { pattern: '/', page: home },
  { pattern: '/annonces', page: search },
  { pattern: '/annonce/:id', page: propertyPage },
  { pattern: '/connexion', page: login },
  { pattern: '/inscription', page: register },
  { pattern: '/verifier-email', page: verifyEmail },
  { pattern: '/mot-de-passe-oublie', page: forgotPassword },
  { pattern: '/compte', page: account },
  { pattern: '/modifier-profil', page: profile },
  { pattern: '/publier', page: publish },
  { pattern: '/publier/:id', page: publish },
  { pattern: '/favoris', page: favorites },
  { pattern: '/messages', page: messages },
  { pattern: '/estimer', page: estimate },
  { pattern: '/guide-foncier', page: guide },
  { pattern: '/conditions', page: conditions },
  { pattern: '/confidentialite', page: confidentialite },
  { pattern: '/confidentialité', page: confidentialite },
  { pattern: '/admin', page: admin },
];

function resolve(path) {
  for (const route of ROUTES) {
    const params = matchRoute(route.pattern, path);
    if (params) return { page: route.page, params };
  }
  return { page: null, params: {} };
}

function isActive(target, ctx) {
  if (!target.startsWith('#')) return false;
  const [targetPath, targetQuery = ''] = target.slice(1).split('?');
  if (targetPath !== ctx.path) return false;
  if (!targetQuery) return true;
  // Lien actif si ses paramètres sont présents dans l'URL courante.
  for (const [key, value] of new URLSearchParams(targetQuery)) {
    if (ctx.query?.[key] !== value) return false;
  }
  return true;
}

function navLinks(ctx) {
  const links = [
    ['Accueil', href('/')],
    ['Acheter', href('/annonces', { transaction_type: 'sale' })],
    ['Louer', href('/annonces', { transaction_type: 'rent' })],
    ['Terrains ACD', href('/annonces', { property_type: 'land', acd_verified: 'true' })],
    ['Estimer', href('/estimer')],
    ['Guide foncier', href('/guide-foncier')],
  ];
  if (session.isAuthenticated()) {
    links.push(['Favoris', href('/favoris')], ['Messages', href('/messages')]);
  }
  return links.map(([label, target]) => {
    const active = isActive(target, ctx);
    return `<a href="${target}" class="nav-link ${active ? 'is-active' : ''}" ${active ? 'aria-current="page"' : ''}>${esc(label)}</a>`;
  }).join('');
}

function headerActions() {
  if (!session.isAuthenticated()) {
    return `<a class="btn btn--white btn--sm" href="${href('/connexion')}">Se connecter</a>`;
  }
  const user = session.getUser() || {};
  return `${session.canPublish() ? `<a class="btn btn--blue btn--sm" href="${href('/publier')}">Publier</a>` : ''}
    <a class="btn btn--white btn--sm" href="${href('/compte')}">${esc((user.full_name || 'Compte').split(' ')[0])}</a>`;
}

function renderHeader(ctx) {
  const header = document.getElementById('site-header');
  if (!header) return;
  header.innerHTML = `<div class="header-inner">
    <a class="brand" href="${href('/')}" aria-label="Ivoire Toit — accueil">
      <span class="brand-mark">IT</span><span class="brand-name">Ivoire Toit</span>
    </a>
    <nav class="main-nav" aria-label="Navigation principale">${navLinks(ctx)}</nav>
    <div class="header-actions">
      ${headerActions()}
      <button class="btn btn--outline btn--sm btn--icon menu-toggle" id="menu-toggle" type="button" aria-label="Ouvrir le menu" aria-expanded="false">☰</button>
    </div>
  </div>
  <nav class="mobile-nav" id="mobile-nav" aria-label="Navigation mobile">
    ${navLinks(ctx)}
    ${headerActions()}
  </nav>`;
}

function guard(page, ctx) {
  if (page.auth && !session.isAuthenticated()) return '/connexion';
  if (page.notAuthed && session.isAuthenticated()) return '/compte';
  if (page.role === 'publisher' && !session.canPublish()) {
    // L'admin ne crée pas d'annonce, mais peut modifier celles existantes.
    if (!(ctx.params?.id && session.isAdmin())) return '/compte';
  }
  if (page.role === 'admin' && !session.isAdmin()) return '/compte';
  return null;
}

async function render() {
  const ctx = parseHash();
  const { page, params } = resolve(ctx.path);
  const fullCtx = { ...ctx, params };
  document.body.dataset.page = ctx.path === '/' ? 'home' : 'inner';
  renderHeader(ctx);
  document.getElementById('mobile-nav')?.classList.remove('is-open');

  const root = document.getElementById('app');
  if (!page) {
    document.title = 'Page introuvable — Ivoire Toit';
    root.innerHTML = `<div class="container page-head">
      <span class="eyebrow">Erreur 404</span>
      <h1 style="margin-top:18px">Cette page n'existe pas.</h1>
      <p><a class="text-accent" href="${href('/')}">Retour à l'accueil</a></p>
    </div>`;
    return;
  }

  const denied = guard(page, fullCtx);
  if (denied) {
    navigate(denied, denied === '/connexion' ? { next: ctx.raw } : {}, { replace: true });
    return;
  }

  document.title = page.title || 'Ivoire Toit';
  root.innerHTML = page.render(fullCtx);
  window.scrollTo(0, 0);
  syncHeaderGlass();
  try {
    if (page.mount) await page.mount(fullCtx, root);
  } catch (error) {
    console.error('[Ivoire Toit]', error);
    toast(errorMessage(error), 'error');
  }
}

function setFavoriteState(button, active) {
  button.setAttribute('aria-pressed', String(active));
  button.setAttribute('aria-label', active ? 'Retirer des favoris' : 'Ajouter aux favoris');
  const label = button.querySelector('span');
  if (label) label.textContent = active ? 'Retirer des favoris' : 'Ajouter aux favoris';
}

document.addEventListener('click', async (event) => {
  const menu = event.target.closest('#menu-toggle');
  if (menu) {
    const panel = document.getElementById('mobile-nav');
    const open = panel?.classList.toggle('is-open');
    menu.setAttribute('aria-expanded', String(Boolean(open)));
    return;
  }

  const button = event.target.closest('[data-fav]');
  if (!button) return;
  event.preventDefault();
  if (!session.isAuthenticated()) {
    toast('Connectez-vous pour gérer vos favoris.', 'error');
    navigate('/connexion', { next: parseHash().raw });
    return;
  }
  const id = button.dataset.fav;
  const active = button.getAttribute('aria-pressed') === 'true';
  button.disabled = true;
  try {
    await api(`/favorites/${id}`, { method: active ? 'DELETE' : 'POST' });
    setFavoriteState(button, !active);
  } catch (error) {
    if (error.status === 409) setFavoriteState(button, true);
    else if (error.status === 404) setFavoriteState(button, false);
    else toast(errorMessage(error), 'error');
  } finally {
    button.disabled = false;
  }
});

document.addEventListener('error', (event) => {
  const image = event.target;
  if (image instanceof HTMLImageElement && image.hasAttribute('data-fallback-image') && !image.src.endsWith(FALLBACK_IMAGE)) {
    image.src = FALLBACK_IMAGE;
  }
}, true);

// Liquid Glass (iOS 26) : verre de la barre activé quand du contenu passe dessous.
const siteHeader = document.getElementById('site-header');
function syncHeaderGlass() {
  if (!siteHeader) return;
  siteHeader.classList.toggle('is-scrolled', window.scrollY > 8);
}
window.addEventListener('scroll', syncHeaderGlass, { passive: true });

window.addEventListener('hashchange', render);
window.addEventListener('session:expired', () => {
  renderHeader(parseHash());
  toast('Votre session a expiré. Connectez-vous à nouveau.', 'error');
  navigate('/connexion', { next: parseHash().raw }, { replace: true });
});

if (!window.location.hash) {
  window.history.replaceState(null, '', `${window.location.pathname}${window.location.search}#/`);
}
render();
