// Administration réaliste : données API, style page Clients, animations JS pilotées par les données.

import { api } from '../core/api.js';
import { esc, icon, money, number, dateFr, errorMessage, toast } from '../core/ui.js';
import { LABELS } from '../core/config.js';
import { propertyImage } from './cards.js';
import { reduced, tween, countUp, popIn } from '../core/anim.js';

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const ROLES = ['buyer', 'seller', 'super_admin'];
const ROLE_COLORS = { buyer: '#9CA3AF', seller: '#2F6BFF', super_admin: '#38BDF8' };
const ROLE_BADGE = { buyer: 'badge--muted', seller: 'badge--blue', super_admin: 'badge--outline' };
const PROPERTY_STATUSES = ['draft', 'published', 'sold', 'rented', 'archived'];
const EVAL_LABEL = { pending: 'En attente', completed: 'Terminée', rejected: 'Rejetée' };
const EVAL_BADGE = { pending: 'badge--muted', completed: 'badge--blue', rejected: 'badge--outline' };
const EV_EVAL_STATUSES = Object.keys(EVAL_LABEL);

let adminCleanups = [];
function cleanupAdmin() {
  adminCleanups.forEach((fn) => { try { fn(); } catch { /* déjà libéré */ } });
  adminCleanups = [];
}
function trackAdmin(fn) { adminCleanups.push(fn); return fn; }

const sameMonth = (value, reference) => {
  const date = new Date(value);
  return date.getFullYear() === reference.getFullYear() && date.getMonth() === reference.getMonth();
};

async function paged(endpoint) {
  const items = [];
  let skip = 0;
  while (true) {
    const rows = await api(endpoint, { params: { skip, limit: 50 } });
    if (!Array.isArray(rows)) break;
    items.push(...rows);
    if (rows.length < 50) break;
    skip += 50;
  }
  return items;
}

async function propertyCounts() {
  const counts = { all: {}, published: {}, sold: {}, byOwner: {}, items: [] };
  for (const status of PROPERTY_STATUSES) {
    let page = 1;
    while (true) {
      const data = await api('/properties', { params: { status, page, page_size: 50 } });
      (data?.items || []).forEach((item) => {
        counts.items.push(item);
        if (item.owner_id == null) return;
        counts.all[item.owner_id] = (counts.all[item.owner_id] || 0) + 1;
        if (status === 'published') counts.published[item.owner_id] = (counts.published[item.owner_id] || 0) + 1;
        if (status === 'sold') counts.sold[item.owner_id] = (counts.sold[item.owner_id] || 0) + 1;
        counts.byOwner[item.owner_id] ||= [];
        if (counts.byOwner[item.owner_id].length < 8) counts.byOwner[item.owner_id].push(item);
      });
      if (!data?.pages || page >= data.pages) break;
      page += 1;
    }
  }
  return counts;
}

export function renderAdminDashboard() {
  return `<div class="ad-progress" data-ad-progress aria-hidden="true"><i></i></div>
  <section class="ad-dash" id="admin-dashboard" aria-label="Administration">
    <header class="ad-hero" id="ad-hero">
      <div class="ad-hero__media"><img src="/IMAGE/Acceuil3.jpeg" alt="" data-ad-hero-img></div>
      <div class="ad-hero__veil"></div>
      <div class="ad-hero__grid" aria-hidden="true"></div>
      <canvas class="ad-hero__canvas" data-ad-canvas aria-hidden="true"></canvas>
      <div class="container ad-hero__inner">
        <div class="ad-hero__copy">
          <span class="eyebrow">Administration · Ivoire Toit</span>
          <h1>Utilisateurs <em>et</em> estimations</h1>
          <p>Clients, comptes, annonces et demandes : chaque chiffre affiché provient directement de l'API.</p>
          <div class="ad-head__actions">
            <button type="button" class="btn btn--blue btn--sm" data-ad-scroll="ad-users-section">Voir les clients</button>
            <button type="button" class="btn btn--outline btn--sm" data-ad-refresh>${icon('arrow', 15)} Actualiser</button>
          </div>
        </div>
        <div class="ad-hero__panel" data-ad-hero-panel>
          <div><span>Dernière synchronisation</span><strong data-ad-sync>—</strong></div>
          <div><span>Section consultée</span><strong data-ad-current>Vue d’ensemble</strong></div>
          <div><span>Événements suivis</span><strong data-ad-events>0</strong></div>
        </div>
      </div>
    </header>

    <nav class="ad-jump container" data-ad-jump aria-label="Navigation administration">
      <button type="button" class="is-active" data-ad-jump-target="ad-overview">Vue d’ensemble</button>
      <button type="button" data-ad-jump-target="ad-users-section">Utilisateurs</button>
      <button type="button" data-ad-jump-target="ad-evals-section">Estimations</button>
      <button type="button" data-ad-jump-target="ad-activity-section">Activité</button>
    </nav>

    <div class="container ad-content">
      <div id="ad-overview" class="clients-stats ad-stats"></div>

      <section class="surface surface--pad ad-panel" id="ad-users-section" data-ad-intro>
        <div class="clients-toolbar ad-toolbar">
          <label class="field ad-search">
            <span>Rechercher un utilisateur</span>
            <input id="ad-user-search" type="search" placeholder="Nom, email ou téléphone" autocomplete="off">
          </label>
          <label class="field ad-role-filter">
            <span>Rôle</span>
            <select id="ad-role-filter">
              <option value="">Tous les rôles</option>
              ${ROLES.map((role) => `<option value="${role}">${esc(LABELS.role[role] || role)}</option>`).join('')}
            </select>
          </label>
          <button type="button" class="btn btn--outline btn--sm" data-ad-user-sort>${icon('menu', 15)} Trier</button>
          <button type="button" class="btn btn--outline btn--sm" data-ad-export="users">Exporter</button>
        </div>
        <p id="ad-users-count" class="clients-count"></p>
        <div id="ad-users-rows" class="table-wrap"></div>
        <div id="ad-users-cards" class="client-cards"></div>
      </section>

      <section class="surface surface--pad ad-panel" id="ad-evals-section" data-ad-intro>
        <div class="clients-toolbar ad-toolbar">
          <label class="field ad-eval-search">
            <span>Rechercher une demande</span>
            <input id="ad-eval-search" type="search" placeholder="Ville, quartier ou email" autocomplete="off">
          </label>
          <label class="field ad-eval-filter">
            <span>Statut</span>
            <select id="ad-eval-filter">
              <option value="">Tous les statuts</option>
              ${EV_EVAL_STATUSES.map((status) => `<option value="${status}">${esc(EVAL_LABEL[status])}</option>`).join('')}
            </select>
          </label>
          <button type="button" class="btn btn--outline btn--sm" data-ad-eval-sort>${icon('menu', 15)} Trier</button>
          <button type="button" class="btn btn--outline btn--sm" data-ad-export="evals">Exporter</button>
        </div>
        <p id="ad-evals-count" class="clients-count"></p>
        <div id="ad-evals-rows" class="table-wrap"></div>
        <div id="ad-evals-cards" class="client-cards"></div>
      </section>

      <div class="ad-panels">
        <section class="surface surface--pad ad-panel" data-ad-intro>
          <div class="ad-head-row"><h2>Estimations par mois</h2><span class="badge badge--outline">Cette année</span></div>
          <div id="ad-eval-chart">Chargement…</div>
        </section>
        <section class="surface surface--pad ad-panel" data-ad-intro>
          <div class="ad-head-row"><h2>Répartition des rôles</h2><span class="badge badge--outline">Comptes</span></div>
          <div id="ad-role-donut">Chargement…</div>
        </section>
        <section class="surface surface--pad ad-panel" data-ad-intro>
          <div class="ad-head-row"><h2>Taux de traitement</h2><span class="badge badge--outline">Estimations</span></div>
          <div id="ad-treatment">Chargement…</div>
        </section>
        <section class="surface surface--pad ad-panel" id="ad-activity-section" data-ad-intro>
          <div class="ad-head-row"><h2>Activité récente</h2><span class="badge badge--outline">Journal</span></div>
          <div id="ad-activity">Chargement…</div>
        </section>
      </div>
    </div>

    <div class="ad-drawer" data-ad-drawer hidden>
      <div class="ad-drawer__backdrop" data-ad-close-drawer></div>
      <aside class="ad-drawer__sheet" role="dialog" aria-modal="true" aria-label="Fiche détaillée">
        <header class="ad-drawer__head">
          <div><span class="eyebrow">Fiche détaillée</span><h2 data-ad-drawer-title></h2></div>
          <button type="button" class="ad-drawer__close" data-ad-close-drawer aria-label="Fermer la fiche">${icon('close', 20)}</button>
        </header>
        <div class="ad-drawer__body" data-ad-drawer-body></div>
      </aside>
    </div>
  </section>`;
}

async function loadData() {
  const [users, evaluations, properties] = await Promise.all([
    paged('/users'),
    paged('/evaluations'),
    propertyCounts(),
  ]);
  return { users, evaluations, properties };
}

function drawStats(scope, state) {
  const { users, evaluations, properties } = state;
  const sum = (counts) => Object.values(counts || {}).reduce((total, value) => total + value, 0);
  const share = (value, total) => (total ? Math.max(8, Math.round((value / total) * 100)) : 0);
  const totalProperties = sum(properties.all) || 1;
  const metrics = [
    ['Utilisateurs', users.length, users.length || 1],
    ['Vendeurs', users.filter((user) => user.role === 'seller').length, users.length || 1],
    ['Acheteurs', users.filter((user) => user.role === 'buyer').length, users.length || 1],
    ['Administrateurs', users.filter((user) => user.role === 'super_admin').length, users.length || 1],
    ['Estimations', evaluations.length, evaluations.length || 1],
    ['En attente', evaluations.filter((item) => item.status === 'pending').length, evaluations.length || 1],
    ['Biens publiés', sum(properties.published), totalProperties],
    ['Ventes', sum(properties.sold), totalProperties],
  ].map(([label, value, total]) => [label, value, (v) => String(Math.round(v)), share(value, total)]);

  scope.querySelector('#ad-overview').innerHTML = metrics.map(([label, , , width], index) =>
    `<div class="client-stat ad-stat" data-stat="${index}"><span>${esc(label)}</span><strong>0</strong><i style="--w:${width}%"><b></b></i></div>`).join('');
  scope.querySelectorAll('.ad-stat').forEach((card, index) => {
    countUp(card.querySelector('strong'), metrics[index][1], metrics[index][2], index * 70);
    if (!reduced()) card.animate([{ opacity: 0, transform: 'translateY(14px)' }, { opacity: 1, transform: 'none' }],
      { duration: 460, delay: index * 60, easing: 'cubic-bezier(.22,1,.36,1)', fill: 'backwards' });
  });
  scope.querySelector('[data-ad-events]').textContent = number(users.length + evaluations.length);
  scope.querySelector('[data-ad-sync]').textContent = new Date().toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' });
}

function drawHero(scope, state) {
  const published = (state.properties.items || []).filter((item) => item.status === 'published');
  const featured = published.find((item) => item.is_featured) || published[0];
  const img = scope.querySelector('[data-ad-hero-img]');
  if (!featured || !img) return;
  img.src = propertyImage(featured);
  img.alt = featured.title;
}

function userBadges(user) {
  return `<div class="client-status">
    <span class="badge ${user.is_active ? 'badge--blue' : 'badge--muted'}">${user.is_active ? 'Actif' : 'Inactif'}</span>
    <span class="badge ${user.is_verified ? 'badge--outline' : 'badge--muted'}">${user.is_verified ? 'Vérifié' : 'À vérifier'}</span>
  </div>`;
}

function filteredUsers(state) {
  const query = state.userQuery.trim().toLowerCase();
  return state.users.filter((user) => {
    if (state.userRole && user.role !== state.userRole) return false;
    if (!query) return true;
    return [user.full_name, user.email, user.phone].some((value) => String(value || '').toLowerCase().includes(query));
  }).sort((a, b) => state.userSort === 'name'
    ? String(a.full_name).localeCompare(String(b.full_name))
    : new Date(b.created_at) - new Date(a.created_at));
}

function drawUsers(scope, state, animate = true) {
  const items = filteredUsers(state);
  scope.querySelector('#ad-users-count').textContent = `${items.length} compte${items.length > 1 ? 's' : ''} affiché${items.length > 1 ? 's' : ''}`;
  const empty = '<p class="lead">Aucun compte ne correspond à cette recherche.</p>';
  const rows = scope.querySelector('#ad-users-rows');
  const cards = scope.querySelector('#ad-users-cards');
  rows.innerHTML = items.length ? `<table class="data-table ad-table">
    <thead><tr><th>Utilisateur</th><th>Téléphone</th><th>Rôle</th><th>Biens</th><th>Annonces</th><th>Vendus</th><th>Statut</th><th>Inscrit le</th></tr></thead>
    <tbody>${items.map((user) => `<tr data-id="${user.id}" data-ad-detail="user:${user.id}" tabindex="0">
      <td><strong>${esc(user.full_name)}</strong><div class="list-row__meta">${esc(user.email)}</div></td>
      <td>${esc(user.phone || '—')}</td>
      <td><span class="badge ${ROLE_BADGE[user.role] || 'badge--outline'}">${esc(LABELS.role[user.role] || user.role)}</span></td>
      <td>${state.properties.all[user.id] || 0}</td>
      <td>${state.properties.published[user.id] || 0}</td>
      <td>${state.properties.sold[user.id] || 0}</td>
      <td>${userBadges(user)}</td>
      <td>${esc(dateFr(user.created_at))}</td>
    </tr>`).join('')}</tbody>
  </table>` : empty;
  cards.innerHTML = items.length ? items.map((user) => `<article class="client-card" data-id="${user.id}" data-ad-detail="user:${user.id}" tabindex="0">
    <div class="client-card__top"><strong>${esc(user.full_name)}</strong><span class="badge ${ROLE_BADGE[user.role] || 'badge--outline'}">${esc(LABELS.role[user.role] || user.role)}</span></div>
    <div class="list-row__meta">${esc(user.email)} · ${esc(user.phone || '—')}</div>
    <div class="client-card__facts">
      <span>${state.properties.all[user.id] || 0} bien(s)</span>
      <span>${state.properties.published[user.id] || 0} annonce(s)</span>
      <span>${state.properties.sold[user.id] || 0} vendu(s)</span>
      <span>${esc(dateFr(user.created_at))}</span>
    </div>
    <div class="client-card__foot">${userBadges(user)}</div>
  </article>`).join('') : '';
  if (animate) popIn([...rows.querySelectorAll('tbody tr'), ...cards.querySelectorAll('.client-card')]);
}

function filteredEvaluations(state) {
  const query = state.evalQuery.trim().toLowerCase();
  return state.evaluations.filter((item) => {
    if (state.evalStatus && item.status !== state.evalStatus) return false;
    if (!query) return true;
    return [item.city, item.neighborhood, item.contact_email].some((value) => String(value || '').toLowerCase().includes(query));
  }).sort((a, b) => state.evalSort === 'value'
    ? (b.estimated_value || 0) - (a.estimated_value || 0)
    : new Date(b.created_at) - new Date(a.created_at));
}

function statusSelect(item) {
  return `<select class="ad-select" data-eval-status="${item.id}" aria-label="Statut de la demande">
    ${EV_EVAL_STATUSES.map((status) => `<option value="${status}" ${item.status === status ? 'selected' : ''}>${esc(EVAL_LABEL[status])}</option>`).join('')}
  </select>`;
}

function drawEvaluations(scope, state, animate = true) {
  const items = filteredEvaluations(state);
  scope.querySelector('#ad-evals-count').textContent = `${items.length} demande${items.length > 1 ? 's' : ''} affichée${items.length > 1 ? 's' : ''}`;
  const empty = "<p class=\"lead\">Aucune demande d'estimation.</p>";
  const rows = scope.querySelector('#ad-evals-rows');
  const cards = scope.querySelector('#ad-evals-cards');
  rows.innerHTML = items.length ? `<table class="data-table ad-table">
    <thead><tr><th>Localisation</th><th>Type</th><th>Surface</th><th>Valeur</th><th>Statut</th><th>Reçue le</th><th>Action</th></tr></thead>
    <tbody>${items.map((item) => `<tr data-id="${item.id}" data-ad-detail="eval:${item.id}" tabindex="0">
      <td><strong>${esc(item.city)}</strong><div class="list-row__meta">${esc(item.neighborhood || '—')}${item.contact_email ? ` · ${esc(item.contact_email)}` : ''}</div></td>
      <td>${esc(LABELS.propertyType[item.property_type] || item.property_type)} · ${esc(LABELS.transaction[item.transaction_type] || item.transaction_type)}</td>
      <td>${item.area_sqm} m²${item.bedrooms ? `<div class="list-row__meta">${item.bedrooms} ch.</div>` : ''}</td>
      <td>${item.estimated_value ? esc(money(item.estimated_value)) : '<span class="list-row__meta">En attente</span>'}</td>
      <td><span class="badge ${EVAL_BADGE[item.status] || 'badge--muted'}">${esc(EVAL_LABEL[item.status] || item.status)}</span></td>
      <td>${esc(dateFr(item.created_at))}</td>
      <td>${statusSelect(item)}</td>
    </tr>`).join('')}</tbody>
  </table>` : empty;
  cards.innerHTML = items.length ? items.map((item) => `<article class="client-card" data-id="${item.id}" data-ad-detail="eval:${item.id}" tabindex="0">
    <div class="client-card__top"><strong>${esc(item.city)}</strong><span class="badge ${EVAL_BADGE[item.status] || 'badge--muted'}">${esc(EVAL_LABEL[item.status] || item.status)}</span></div>
    <div class="list-row__meta">${esc(item.neighborhood || '—')} · ${item.area_sqm} m²</div>
    <div class="client-card__facts"><span>${item.estimated_value ? esc(money(item.estimated_value)) : 'Valeur en attente'}</span><span>${esc(dateFr(item.created_at))}</span></div>
    <div class="client-card__foot">${statusSelect(item)}</div>
  </article>`).join('') : '';
  if (animate) popIn([...rows.querySelectorAll('tbody tr'), ...cards.querySelectorAll('.client-card')]);
}

function flipSort(scope, state, kind) {
  const rows = scope.querySelector(kind === 'users' ? '#ad-users-rows' : '#ad-evals-rows');
  const cards = scope.querySelector(kind === 'users' ? '#ad-users-cards' : '#ad-evals-cards');
  const container = getComputedStyle(rows).display === 'none' ? cards : rows;
  const before = new Map([...container.querySelectorAll('[data-id]')].map((node) => [node.dataset.id, node.getBoundingClientRect()]));
  if (kind === 'users') {
    state.userSort = state.userSort === 'recent' ? 'name' : 'recent';
    scope.querySelector('[data-ad-user-sort]').lastChild.textContent = state.userSort === 'name' ? ' Nom' : ' Trier';
    drawUsers(scope, state, false);
  } else {
    state.evalSort = state.evalSort === 'recent' ? 'value' : 'recent';
    scope.querySelector('[data-ad-eval-sort]').lastChild.textContent = state.evalSort === 'value' ? ' Valeur' : ' Trier';
    drawEvaluations(scope, state, false);
  }
  if (reduced()) return;
  [...container.querySelectorAll('[data-id]')].forEach((node) => {
    const old = before.get(node.dataset.id);
    if (!old) return;
    const next = node.getBoundingClientRect();
    const dx = old.left - next.left;
    const dy = old.top - next.top;
    if (dx || dy) node.animate([{ transform: `translate(${dx}px, ${dy}px)` }, { transform: 'none' }],
      { duration: 460, easing: 'cubic-bezier(.22,1,.36,1)' });
  });
}

function tooltip(scope, text, event) {
  let box = scope.querySelector('.ad-tooltip');
  if (!box) {
    box = document.createElement('div');
    box.className = 'ad-tooltip';
    scope.appendChild(box);
  }
  box.textContent = text;
  box.style.opacity = '1';
  box.style.left = `${Math.min(event.clientX + 14, window.innerWidth - 180)}px`;
  box.style.top = `${event.clientY - 42}px`;
}

function drawEvalChart(scope, state) {
  const year = new Date().getFullYear();
  const count = (status, index) => state.evaluations.filter((item) => {
    const date = new Date(item.created_at);
    return item.status === status && date.getFullYear() === year && date.getMonth() === index;
  }).length;
  const pending = MONTHS.map((_, index) => count('pending', index));
  const completed = MONTHS.map((_, index) => count('completed', index));
  const max = Math.max(...pending, ...completed, 1);
  const bars = MONTHS.map((label, index) => {
    const x = 48 + index * 55;
    const p = (pending[index] / max) * 70;
    const c = (completed[index] / max) * 70;
    return `${p ? `<rect class="ad-bar" data-tip="${label} · ${pending[index]} en attente" x="${x}" y="${110 - p}" width="14" height="${p}" rx="5" fill="url(#ad-hatch)"/>` : ''}
      ${c ? `<rect class="ad-bar" data-tip="${label} · ${completed[index]} terminée(s)" x="${x + 16}" y="${110 - c}" width="14" height="${c}" rx="5" fill="var(--accent)"/>` : ''}
      <text x="${x + 15}" y="146" text-anchor="middle" class="ad-chart__month">${label}</text>`;
  }).join('');
  const grid = [max, Math.round(max / 2), 0].map((value, index) => {
    const y = 10 + index * 50;
    return `<line x1="40" y1="${y}" x2="700" y2="${y}" stroke="rgba(255,255,255,.07)"/>
      <text x="34" y="${y + 4}" text-anchor="end" class="ad-chart__axis">${value}</text>`;
  }).join('');
  const box = scope.querySelector('#ad-eval-chart');
  box.innerHTML = `<div class="ad-legend"><span><i class="ad-dot" style="background:var(--accent)"></i>Terminée</span><span><i class="ad-dot ad-dot--hatch"></i>En attente</span></div>
    <svg class="ad-chart" viewBox="0 0 720 160" role="img" aria-label="Estimations reçues et traitées par mois">
      <defs><pattern id="ad-hatch" width="8" height="8" patternTransform="rotate(45)" patternUnits="userSpaceOnUse">
        <rect width="8" height="8" fill="#2B2D35"/><line x1="0" y1="0" x2="0" y2="8" stroke="#A6ADB8" stroke-width="3" opacity=".55"/>
      </pattern></defs>${grid}<line x1="40" y1="110" x2="700" y2="110" stroke="rgba(255,255,255,.2)"/>${bars}
    </svg>`;
  if (!reduced()) box.querySelectorAll('.ad-bar').forEach((bar, index) => {
    bar.animate([{ transform: 'scaleY(0)' }, { transform: 'scaleY(1)' }],
      { duration: 700, delay: index * 45, easing: 'cubic-bezier(.22,1,.36,1)', fill: 'backwards' });
  });
  box.querySelectorAll('.ad-bar').forEach((bar) => {
    bar.addEventListener('pointermove', (event) => tooltip(scope, bar.dataset.tip, event));
    bar.addEventListener('pointerleave', () => {
      const tip = scope.querySelector('.ad-tooltip');
      if (tip) tip.style.opacity = '0';
    });
  });
}

function drawRoleDonut(scope, state) {
  const segments = ROLES.map((role) => ({ role, count: state.users.filter((user) => user.role === role).length }))
    .filter((segment) => segment.count > 0);
  const total = state.users.length;
  let offset = 0;
  const circles = segments.map((segment) => {
    const percent = (segment.count / total) * 100;
    const markup = `<circle class="ad-donut-segment" cx="100" cy="100" r="72" fill="none" stroke="${ROLE_COLORS[segment.role]}" stroke-width="22"
      pathLength="100" stroke-dasharray="0 100" stroke-dashoffset="-${offset}" data-percent="${percent}"/>`;
    offset += percent;
    return markup;
  }).join('');
  const callouts = segments.slice(0, 3).map((segment, index) =>
    `<span class="badge badge--blue ad-callout ad-callout--${index + 1}">${Math.round((segment.count / total) * 100)}%</span>`).join('');
  scope.querySelector('#ad-role-donut').innerHTML = `<div class="ad-donut-wrap">
      <svg class="ad-donut" viewBox="0 0 200 200" role="img" aria-label="Répartition des ${total} comptes par rôle">
        <g transform="rotate(-90 100 100)">
          <circle cx="100" cy="100" r="72" fill="none" stroke="var(--field-bg)" stroke-width="22" pathLength="100"/>${circles}
        </g>
        <text x="100" y="92" text-anchor="middle" class="ad-donut__label">comptes</text>
        <text x="100" y="120" text-anchor="middle" class="ad-donut__value">${total}</text>
      </svg>${callouts}
    </div>
    <div class="ad-legend ad-legend--center">${segments.map((segment) =>
      `<span><i class="ad-dot" style="background:${ROLE_COLORS[segment.role]}"></i>${esc(LABELS.role[segment.role] || segment.role)} <strong>${segment.count}</strong></span>`).join('')}</div>`;
  scope.querySelectorAll('.ad-donut-segment').forEach((circle, index) => {
    const percent = Number(circle.dataset.percent);
    tween(950, (progress) => {
      const value = percent * progress;
      circle.setAttribute('stroke-dasharray', `${value} ${100 - value}`);
    }, index * 110);
  });
}

function drawTreatment(scope, state) {
  const total = state.evaluations.length;
  const completed = state.evaluations.filter((item) => item.status === 'completed').length;
  const percent = total ? Math.round((completed / total) * 100) : 0;
  scope.querySelector('#ad-treatment').innerHTML = `<div class="ad-treatment">
      <svg viewBox="0 0 170 100" role="img" aria-label="${percent}% des estimations traitées">
        <defs><pattern id="ad-gauge-stripes" width="7" height="7" patternTransform="rotate(45)" patternUnits="userSpaceOnUse">
          <rect width="7" height="7" fill="var(--field-bg)"/><line x1="0" y1="0" x2="0" y2="7" stroke="#A6ADB8" stroke-width="3" opacity=".55"/>
        </pattern></defs>
        <path d="M18 88 A67 67 0 0 1 152 88" fill="none" stroke="url(#ad-gauge-stripes)" stroke-width="15" stroke-linecap="round"/>
        <path class="ad-gauge-progress" d="M18 88 A67 67 0 0 1 152 88" fill="none" stroke="var(--accent)" stroke-width="15" stroke-linecap="round" pathLength="100" stroke-dasharray="0 100"/>
        <text x="85" y="72" text-anchor="middle" class="ad-gauge__value">0%</text>
        <text x="85" y="89" text-anchor="middle" class="ad-gauge__label">Traitées</text>
      </svg>
      <p>${completed} demande${completed > 1 ? 's' : ''} terminée${completed > 1 ? 's' : ''} sur ${total}</p>
    </div>`;
  const progress = scope.querySelector('.ad-gauge-progress');
  const value = scope.querySelector('.ad-gauge__value');
  tween(1000, (ratio) => {
    const current = percent * ratio;
    progress.setAttribute('stroke-dasharray', `${current} ${100 - current}`);
    value.textContent = `${Math.round(current)}%`;
  });
}

function drawActivity(scope, state) {
  const events = [
    ...state.users.map((user) => ({ date: user.created_at, label: 'Inscription', detail: user.full_name, icon: 'check' })),
    ...state.evaluations.map((item) => ({ date: item.created_at, label: 'Estimation', detail: `${item.city} · ${EVAL_LABEL[item.status] || item.status}`, icon: 'pin' })),
  ].sort((a, b) => new Date(b.date) - new Date(a.date)).slice(0, 5);
  const box = scope.querySelector('#ad-activity');
  box.innerHTML = events.length ? `<div class="list-rows ad-activity">${events.map((event) => `<div class="list-row">
    <div>${icon(event.icon, 16)} <span>${esc(event.label)}</span><div class="list-row__meta">${esc(event.detail)}</div></div>
    <div class="list-row__meta">${esc(dateFr(event.date))}</div>
  </div>`).join('')}</div>` : '<p class="lead">Aucune activité récente.</p>';
  popIn([...box.querySelectorAll('.list-row')], 360, 55);
}

function userDrawer(state, user) {
  const properties = state.properties.byOwner[user.id] || [];
  const facts = [
    ['Email', user.email || '—'], ['Téléphone', user.phone || '—'],
    ['Rôle', LABELS.role[user.role] || user.role], ['Inscrit le', dateFr(user.created_at)],
    ['Biens', number(state.properties.all[user.id] || 0)],
    ['Annonces publiées', number(state.properties.published[user.id] || 0)],
    ['Ventes', number(state.properties.sold[user.id] || 0)],
  ];
  return `<div class="ad-drawer__badges">${userBadges(user)}<span class="badge ${ROLE_BADGE[user.role] || 'badge--outline'}">${esc(LABELS.role[user.role] || user.role)}</span></div>
    <div class="ad-drawer__grid">${facts.map(([label, value]) => `<div><span>${esc(label)}</span><strong>${esc(value)}</strong></div>`).join('')}</div>
    <h3>Biens associés au compte</h3>
    ${properties.length ? `<div class="ad-drawer__props">${properties.map((item) => `<article>
      <img src="${esc(propertyImage(item))}" alt="${esc(item.title)}">
      <div><strong>${esc(item.title)}</strong><span>${esc([item.neighborhood, item.city].filter(Boolean).join(' · ') || 'Côte d’Ivoire')}</span>
      <small>${esc(money(item.price))} · ${esc(LABELS.status[item.status] || item.status)}</small></div>
    </article>`).join('')}</div>` : '<p class="lead">Aucun bien associé à ce compte.</p>'}`;
}

function evalDrawer(state, item) {
  const facts = [
    ['Quartier', item.neighborhood || '—'], ['Type', LABELS.propertyType[item.property_type] || item.property_type],
    ['Projet', LABELS.transaction[item.transaction_type] || item.transaction_type],
    ['Surface', item.area_sqm ? `${number(item.area_sqm)} m²` : '—'],
    ['Chambres', String(item.bedrooms || 0)], ['Reçue le', dateFr(item.created_at)],
    ['Email', item.contact_email || '—'],
    ['Valeur estimée', item.estimated_value ? money(item.estimated_value) : 'En attente'],
    ['Fourchette basse', item.estimated_min ? money(item.estimated_min) : '—'],
    ['Fourchette haute', item.estimated_max ? money(item.estimated_max) : '—'],
  ];
  return `<div class="ad-drawer__badges"><span class="badge ${EVAL_BADGE[item.status] || 'badge--muted'}">${esc(EVAL_LABEL[item.status] || item.status)}</span>${statusSelect(item)}</div>
    <div class="ad-drawer__grid">${facts.map(([label, value]) => `<div><span>${esc(label)}</span><strong>${esc(value)}</strong></div>`).join('')}</div>
    ${item.description ? `<h3>Description transmise</h3><p class="lead">${esc(item.description)}</p>` : ''}`;
}

function renderDrawerBody(scope, state) {
  if (!state.drawer) return;
  const title = scope.querySelector('[data-ad-drawer-title]');
  const body = scope.querySelector('[data-ad-drawer-body]');
  if (state.drawer.kind === 'user') {
    const user = state.users.find((entry) => entry.id === state.drawer.id);
    if (!user) { closeDrawer(scope, state); return; }
    title.textContent = user.full_name;
    body.innerHTML = userDrawer(state, user);
    return;
  }
  const item = state.evaluations.find((entry) => entry.id === state.drawer.id);
  if (!item) { closeDrawer(scope, state); return; }
  title.textContent = `${item.city} · estimation`;
  body.innerHTML = evalDrawer(state, item);
}

function openDrawer(scope, state, kind, id) {
  state.drawer = { kind, id };
  renderDrawerBody(scope, state);
  const drawer = scope.querySelector('[data-ad-drawer]');
  drawer.hidden = false;
  document.body.style.overflow = 'hidden';
  requestAnimationFrame(() => drawer.classList.add('is-open'));
}

function closeDrawer(scope, state) {
  const drawer = scope.querySelector('[data-ad-drawer]');
  if (drawer.hidden) return;
  state.drawer = null;
  drawer.classList.remove('is-open');
  document.body.style.overflow = '';
  const timer = setTimeout(() => {
    if (!drawer.classList.contains('is-open')) drawer.hidden = true;
  }, reduced() ? 0 : 240);
  trackAdmin(() => clearTimeout(timer));
}

function setupDrawer(scope, state) {
  scope.querySelectorAll('[data-ad-close-drawer]').forEach((button) => {
    button.addEventListener('click', () => closeDrawer(scope, state));
  });
  scope.addEventListener('click', (event) => {
    const node = event.target.closest('[data-ad-detail]');
    if (!node || event.target.closest('select, button, a, input')) return;
    const [kind, id] = node.dataset.adDetail.split(':');
    openDrawer(scope, state, kind, Number(id));
  });
  scope.addEventListener('keydown', (event) => {
    if (event.key !== 'Enter' && event.key !== ' ') return;
    const node = event.target.closest?.('[data-ad-detail]');
    if (!node || event.target.closest('select, button, a, input')) return;
    event.preventDefault();
    const [kind, id] = node.dataset.adDetail.split(':');
    openDrawer(scope, state, kind, Number(id));
  });
  const onKey = (event) => { if (event.key === 'Escape') closeDrawer(scope, state); };
  document.addEventListener('keydown', onKey);
  trackAdmin(() => { document.removeEventListener('keydown', onKey); document.body.style.overflow = ''; });
}

function csvCell(value) { return `"${String(value ?? '').replace(/"/g, '""')}"`; }

function downloadCsv(scope, state, kind) {
  const isUsers = kind === 'users';
  const rows = isUsers ? filteredUsers(state) : filteredEvaluations(state);
  const headers = isUsers
    ? ['Nom', 'Email', 'Téléphone', 'Rôle', 'Biens', 'Annonces publiées', 'Vendus', 'Actif', 'Vérifié', 'Inscrit le']
    : ['Ville', 'Quartier', 'Type', 'Projet', 'Surface m²', 'Chambres', 'Email', 'Valeur estimée', 'Statut', 'Reçue le'];
  const lines = rows.map((row) => isUsers
    ? [row.full_name, row.email, row.phone, LABELS.role[row.role] || row.role,
      state.properties.all[row.id] || 0, state.properties.published[row.id] || 0, state.properties.sold[row.id] || 0,
      row.is_active ? 'Oui' : 'Non', row.is_verified ? 'Oui' : 'Non', dateFr(row.created_at)]
    : [row.city, row.neighborhood, LABELS.propertyType[row.property_type] || row.property_type,
      LABELS.transaction[row.transaction_type] || row.transaction_type, row.area_sqm, row.bedrooms,
      row.contact_email, row.estimated_value, EVAL_LABEL[row.status] || row.status, dateFr(row.created_at)]);
  const csv = [headers, ...lines].map((line) => line.map(csvCell).join(';')).join('\n');
  const url = URL.createObjectURL(new Blob(['\ufeff', csv], { type: 'text/csv;charset=utf-8' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = `ivoiretoit-${isUsers ? 'utilisateurs' : 'estimations'}-${new Date().toISOString().slice(0, 10)}.csv`;
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  toast(`Export ${isUsers ? 'des utilisateurs' : 'des estimations'} prêt.`, 'success');
}

function setupProgress(root, scope) {
  const bar = root.querySelector('[data-ad-progress] i');
  const hero = scope.querySelector('[data-ad-hero-img]');
  let ticking = false;
  const update = () => {
    const max = document.documentElement.scrollHeight - window.innerHeight;
    bar.style.transform = `scaleX(${max > 0 ? Math.min(window.scrollY / max, 1) : 0})`;
    if (!reduced() && hero) {
      hero.style.transform = `scale(1.08) translate3d(0, ${Math.min(window.scrollY, 700) * 0.12}px, 0)`;
    }
    ticking = false;
  };
  const onScroll = () => { if (!ticking) { ticking = true; requestAnimationFrame(update); } };
  window.addEventListener('scroll', onScroll, { passive: true });
  window.addEventListener('resize', update);
  update();
  trackAdmin(() => {
    window.removeEventListener('scroll', onScroll);
    window.removeEventListener('resize', update);
  });
}

function setupJump(scope) {
  const nav = scope.querySelector('[data-ad-jump]');
  const buttons = [...nav.querySelectorAll('[data-ad-jump-target]')];
  const label = scope.querySelector('[data-ad-current]');
  const activate = (button) => {
    buttons.forEach((other) => other.classList.toggle('is-active', other === button));
    label.textContent = button.textContent.trim();
  };
  buttons.forEach((button) => {
    button.addEventListener('click', () => {
      const target = scope.querySelector(`#${button.dataset.adJumpTarget}`);
      if (!target) return;
      activate(button);
      target.scrollIntoView({ behavior: reduced() ? 'auto' : 'smooth', block: 'start' });
    });
  });
  if ('IntersectionObserver' in window && !reduced()) {
    const observer = new IntersectionObserver((entries) => {
      const visible = entries.filter((entry) => entry.isIntersecting)
        .sort((a, b) => b.intersectionRatio - a.intersectionRatio)[0];
      if (!visible) return;
      const button = buttons.find((node) => node.dataset.adJumpTarget === visible.target.id);
      if (button) activate(button);
    }, { rootMargin: '-90px 0px -68% 0px', threshold: [0, 0.2, 0.6] });
    buttons.forEach((button) => {
      const target = scope.querySelector(`#${button.dataset.adJumpTarget}`);
      if (target) observer.observe(target);
    });
    trackAdmin(() => observer.disconnect());
  }
}

function setupParticles(scope) {
  const canvas = scope.querySelector('[data-ad-canvas]');
  const hero = scope.querySelector('.ad-hero');
  if (!canvas || !hero || reduced()) return;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  let width = 0;
  let height = 0;
  let dots = [];
  let frame = 0;
  const pointer = { x: -1000, y: -1000 };
  const dpr = () => Math.min(window.devicePixelRatio || 1, 2);
  const resize = () => {
    const rect = hero.getBoundingClientRect();
    width = rect.width;
    height = rect.height;
    canvas.width = Math.round(width * dpr());
    canvas.height = Math.round(height * dpr());
    canvas.style.width = `${width}px`;
    canvas.style.height = `${height}px`;
    ctx.setTransform(dpr(), 0, 0, dpr(), 0, 0);
    dots = Array.from({ length: Math.max(16, Math.min(52, Math.round(width / 26))) }, () => ({
      x: Math.random() * width, y: Math.random() * height,
      vx: (Math.random() - 0.5) * 0.22, vy: (Math.random() - 0.5) * 0.22,
      r: Math.random() * 1.3 + 0.7,
    }));
  };
  const draw = () => {
    ctx.clearRect(0, 0, width, height);
    dots.forEach((dot) => {
      dot.x += dot.vx;
      dot.y += dot.vy;
      if (dot.x < 0 || dot.x > width) dot.vx *= -1;
      if (dot.y < 0 || dot.y > height) dot.vy *= -1;
      ctx.beginPath();
      ctx.arc(dot.x, dot.y, dot.r, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(143,176,255,.5)';
      ctx.fill();
    });
    const all = [...dots, { x: pointer.x, y: pointer.y }];
    for (let i = 0; i < all.length; i += 1) {
      for (let j = i + 1; j < all.length; j += 1) {
        const dx = all[i].x - all[j].x;
        const dy = all[i].y - all[j].y;
        const distance = Math.hypot(dx, dy);
        if (distance > 130) continue;
        const nearPointer = i === all.length - 1 || j === all.length - 1;
        ctx.beginPath();
        ctx.moveTo(all[i].x, all[i].y);
        ctx.lineTo(all[j].x, all[j].y);
        ctx.strokeStyle = nearPointer
          ? `rgba(47,107,255,${(1 - distance / 130) * 0.5})`
          : `rgba(143,176,255,${(1 - distance / 130) * 0.13})`;
        ctx.lineWidth = nearPointer ? 1.2 : 0.7;
        ctx.stroke();
      }
    }
    frame = requestAnimationFrame(draw);
  };
  const onPointer = (event) => {
    const rect = hero.getBoundingClientRect();
    pointer.x = event.clientX - rect.left;
    pointer.y = event.clientY - rect.top;
  };
  const onLeave = () => { pointer.x = -1000; pointer.y = -1000; };
  hero.addEventListener('pointermove', onPointer);
  hero.addEventListener('pointerleave', onLeave);
  window.addEventListener('resize', resize);
  resize();
  draw();
  trackAdmin(() => {
    cancelAnimationFrame(frame);
    hero.removeEventListener('pointermove', onPointer);
    hero.removeEventListener('pointerleave', onLeave);
    window.removeEventListener('resize', resize);
  });
}

function drawAll(scope, state, animate = true) {
  drawHero(scope, state);
  drawStats(scope, state);
  drawUsers(scope, state, animate);
  drawEvaluations(scope, state, animate);
  drawEvalChart(scope, state);
  drawRoleDonut(scope, state);
  drawTreatment(scope, state);
  drawActivity(scope, state);
}

export async function mountAdminDashboard(root) {
  const scope = root.querySelector('#admin-dashboard');
  if (!scope) return;
  cleanupAdmin();
  const state = {
    users: [], evaluations: [], properties: { all: {}, published: {}, sold: {}, byOwner: {}, items: [] },
    userQuery: '', userRole: '', userSort: 'recent',
    evalQuery: '', evalStatus: '', evalSort: 'recent',
    intro: false, drawer: null,
  };
  const fill = (data) => {
    state.users = data.users || [];
    state.evaluations = data.evaluations || [];
    state.properties = data.properties || {};
  };

  async function refresh() {
    fill(await loadData());
    drawAll(scope, state);
    renderDrawerBody(scope, state);
    if (!state.intro) {
      popIn([...scope.querySelectorAll('[data-ad-intro]')], 560, 90);
      state.intro = true;
    }
  }

  try {
    await refresh();
  } catch (error) {
    scope.querySelectorAll('#ad-overview, #ad-users-rows, #ad-evals-rows, #ad-eval-chart, #ad-role-donut, #ad-treatment, #ad-activity')
      .forEach((node) => { node.textContent = errorMessage(error); });
    return;
  }

  scope.querySelector('#ad-user-search').addEventListener('input', (event) => {
    state.userQuery = event.target.value;
    drawUsers(scope, state);
  });
  scope.querySelector('#ad-role-filter').addEventListener('change', (event) => {
    state.userRole = event.target.value;
    drawUsers(scope, state);
  });
  scope.querySelector('#ad-eval-search').addEventListener('input', (event) => {
    state.evalQuery = event.target.value;
    drawEvaluations(scope, state);
  });
  scope.querySelector('#ad-eval-filter').addEventListener('change', (event) => {
    state.evalStatus = event.target.value;
    drawEvaluations(scope, state);
  });
  scope.querySelector('[data-ad-user-sort]').addEventListener('click', () => flipSort(scope, state, 'users'));
  scope.querySelector('[data-ad-eval-sort]').addEventListener('click', () => flipSort(scope, state, 'evals'));
  scope.querySelectorAll('[data-ad-export]').forEach((button) => {
    button.addEventListener('click', () => downloadCsv(scope, state, button.dataset.adExport));
  });
  setupProgress(root, scope);
  setupJump(scope);
  setupDrawer(scope, state);
  setupParticles(scope);
  scope.querySelector('[data-ad-scroll]').addEventListener('click', (event) => {
    const target = scope.querySelector(`#${event.currentTarget.dataset.adScroll}`);
    target?.scrollIntoView({ behavior: reduced() ? 'auto' : 'smooth', block: 'start' });
  });
  scope.querySelector('[data-ad-refresh]').addEventListener('click', async (event) => {
    const button = event.currentTarget;
    button.disabled = true;
    button.classList.add('is-loading');
    try {
      await refresh();
      toast('Données d’administration actualisées.', 'success');
    } catch (error) {
      toast(errorMessage(error), 'error');
    } finally {
      button.disabled = false;
      button.classList.remove('is-loading');
    }
  });

  async function changeStatus(select) {
    const id = Number(select.dataset.evalStatus);
    const item = state.evaluations.find((entry) => entry.id === id);
    const previous = item?.status;
    if (!item || previous === select.value) return;
    select.disabled = true;
    try {
      const updated = await api(`/evaluations/${id}/status`, { method: 'PATCH', body: { status: select.value } });
      Object.assign(item, updated);
      drawAll(scope, state, false);
      renderDrawerBody(scope, state);
      const target = [...scope.querySelectorAll(`[data-id="${id}"]`)].find((node) => getComputedStyle(node).display !== 'none');
      if (target && !reduced()) target.animate([{ backgroundColor: 'rgba(47,107,255,.28)' }, { backgroundColor: 'transparent' }],
        { duration: 900, easing: 'ease-out' });
      toast('Statut de l’estimation mis à jour.', 'success');
    } catch (error) {
      item.status = previous;
      drawEvaluations(scope, state, false);
      renderDrawerBody(scope, state);
      toast(errorMessage(error), 'error');
    } finally {
      select.disabled = false;
    }
  }

  scope.addEventListener('change', (event) => {
    const select = event.target.closest('[data-eval-status]');
    if (select) changeStatus(select);
  });
}
