// Tableau de bord client : style aligné sur la page Clients, animations JS pilotées par les données réelles.

import { api } from '../core/api.js';
import { esc, icon, money, dateFr, errorMessage, toast } from '../core/ui.js';
import { LABELS } from '../core/config.js';
import { propertyImage } from './cards.js';
import { reduced, tween, countUp, popIn } from '../core/anim.js';

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const STATUSES = ['draft', 'published', 'sold', 'rented', 'archived'];
const COLORS = {
  draft: '#9CA3AF',
  published: '#2F6BFF',
  sold: '#38BDF8',
  rented: '#8AFFB4',
  archived: '#F59E0B',
};
const STATUS_BADGE = {
  draft: 'badge--muted',
  published: 'badge--blue',
  sold: 'badge--blue',
  rented: 'badge--outline',
  archived: 'badge--muted',
};
const compactFmt = new Intl.NumberFormat('fr-FR', { notation: 'compact', maximumFractionDigits: 0 });

const compact = (value) => `${compactFmt.format(value || 0)} F`;
const monthDate = (offset = 0) => {
  const now = new Date();
  return new Date(now.getFullYear(), now.getMonth() + offset, 1);
};
const sameMonth = (value, reference) => {
  const date = new Date(value);
  return date.getFullYear() === reference.getFullYear() && date.getMonth() === reference.getMonth();
};
const statusLabel = (status) => LABELS.status[status] || status;

function variationBadge(current, previous) {
  if (!previous && !current) return '<span class="badge badge--muted">0%</span>';
  const percent = previous ? Math.round(((current - previous) / previous) * 100) : 100;
  const up = percent >= 0;
  return `<span class="badge ${up ? 'badge--blue' : 'badge--muted'}">${up ? `↑ +${percent}` : `↓ ${percent}`}%</span>`;
}

export function renderClientDashboard() {
  return `<section class="cdash" id="client-dashboard" aria-label="Tableau de bord client">
    <header class="page-head cdash-head" style="padding-bottom:24px">
      <span class="eyebrow">Votre activité</span>
      <h1 style="margin-top:18px">Vue d'ensemble</h1>
      <p>Statistiques animées, calculées à partir de vos annonces et de votre messagerie.</p>
    </header>

    <div id="cdash-stats" class="clients-stats cdash-stats"></div>

    <section class="surface surface--pad cdash-panel" data-cdash-intro>
      <div class="clients-toolbar cdash-toolbar">
        <label class="field cdash-search">
          <span>Rechercher un bien</span>
          <input id="cdash-search" type="search" placeholder="Titre ou ville" autocomplete="off">
        </label>
        <label class="field cdash-status-filter">
          <span>Statut</span>
          <select id="cdash-status-filter">
            <option value="">Tous les statuts</option>
            ${STATUSES.map((status) => `<option value="${status}">${esc(statusLabel(status))}</option>`).join('')}
          </select>
        </label>
        <button type="button" class="btn btn--outline btn--sm" data-cdash-sort>${icon('menu', 15)} Trier</button>
        <button type="button" class="btn btn--blue btn--sm" data-cdash-refresh>${icon('arrow', 15)} Actualiser</button>
      </div>
      <p id="cdash-count" class="clients-count"></p>
      <div id="cdash-rows" class="table-wrap"></div>
      <div id="cdash-cards" class="client-cards cdash-cards"></div>
    </section>

    <div class="cdash-panels">
      <section class="surface surface--pad cdash-panel" data-cdash-intro>
        <div class="cdash-head-row"><h2>Vue des revenus</h2><span class="badge badge--outline">Cette année</span></div>
        <div id="cdash-revenue">Chargement…</div>
      </section>
      <section class="surface surface--pad cdash-panel" data-cdash-intro>
        <div class="cdash-head-row"><h2>Statut des biens</h2><span class="badge badge--outline">Temps réel</span></div>
        <div id="cdash-status">Chargement…</div>
      </section>
      <section class="surface surface--pad cdash-panel" data-cdash-intro>
        <div class="cdash-head-row"><h2>Suivi d'activité</h2><span class="badge badge--outline">Ce mois-ci</span></div>
        <div id="cdash-activity">Chargement…</div>
      </section>
      <section class="surface surface--pad cdash-panel cdash-featured" data-cdash-intro>
        <div class="cdash-head-row"><h2>Bien en avant</h2><span class="badge badge--blue">Votre annonce</span></div>
        <div id="cdash-featured">Chargement…</div>
      </section>
    </div>
  </section>`;
}

async function loadData(user) {
  if (!user?.id) return { properties: [], messages: [], unread: 0 };
  const byId = new Map();
  for (const status of STATUSES) {
    let page = 1;
    while (true) {
      const data = await api('/properties', { params: { status, page, page_size: 50 } });
      (data?.items || []).forEach((item) => {
        if (item.owner_id === user.id) byId.set(item.id, item);
      });
      if (!data?.pages || page >= data.pages) break;
      page += 1;
    }
  }
  const [messages, unread] = await Promise.all([
    api('/messages', { params: { folder: 'inbox' } }).catch(() => []),
    api('/messages/unread-count').catch(() => 0),
  ]);
  return { properties: [...byId.values()], messages: messages || [], unread: Number(unread) || 0 };
}

function drawStats(scope, state) {
  const now = monthDate();
  const previous = monthDate(-1);
  const { properties, messages, unread } = state;
  const metrics = [
    ['Annonces', properties.length, (value) => String(Math.round(value))],
    ['Créées ce mois-ci', properties.filter((item) => sameMonth(item.created_at, now)).length, (value) => String(Math.round(value))],
    ['Finalisées', properties.filter((item) => ['sold', 'rented'].includes(item.status)).length, (value) => String(Math.round(value))],
    ['Messages reçus', messages.filter((item) => sameMonth(item.created_at, now)).length, (value) => String(Math.round(value))],
    ['Non lus', unread, (value) => String(Math.round(value))],
    ["Chiffre d'affaires", properties.filter((item) => item.status === 'sold').reduce((sum, item) => sum + (item.price || 0), 0), money],
  ];
  scope.querySelector('#cdash-stats').innerHTML = metrics.map(([label], index) =>
    `<div class="client-stat cdash-stat" data-stat="${index}">
      <span>${esc(label)}</span><strong data-count="0">0</strong>
    </div>`).join('');
  scope.querySelectorAll('.cdash-stat').forEach((card, index) => {
    const strong = card.querySelector('strong');
    countUp(strong, metrics[index][1], metrics[index][2], index * 70);
    if (!reduced()) card.animate([{ opacity: 0, transform: 'translateY(14px)' }, { opacity: 1, transform: 'none' }],
      { duration: 460, delay: index * 60, easing: 'cubic-bezier(.22,1,.36,1)', fill: 'backwards' });
  });
}

function filteredProperties(state) {
  const query = state.query.trim().toLowerCase();
  return state.properties.filter((item) => {
    if (state.status && item.status !== state.status) return false;
    if (!query) return true;
    return [item.title, item.city, item.neighborhood].some((value) => String(value || '').toLowerCase().includes(query));
  }).sort((a, b) => state.sort === 'price'
    ? (b.price || 0) - (a.price || 0)
    : new Date(b.created_at) - new Date(a.created_at));
}

function drawUnits(scope, state, animate = true) {
  const items = filteredProperties(state);
  scope.querySelector('#cdash-count').textContent = `${items.length} bien${items.length > 1 ? 's' : ''} affiché${items.length > 1 ? 's' : ''}`;
  const empty = '<p class="lead">Aucun bien ne correspond à cette recherche.</p>';
  const rows = scope.querySelector('#cdash-rows');
  const cards = scope.querySelector('#cdash-cards');
  rows.innerHTML = items.length ? `<table class="data-table cdash-table">
    <thead><tr><th>Bien</th><th>Type</th><th>Publié</th><th>Prix</th><th>Statut</th></tr></thead>
    <tbody>${items.map((item) => `<tr data-id="${item.id}">
      <td><strong>${esc(item.title)}</strong><div class="list-row__meta">${esc(item.city || '')}</div></td>
      <td>${esc(LABELS.transaction[item.transaction_type] || item.transaction_type)}</td>
      <td>${esc(dateFr(item.created_at))}</td>
      <td>${esc(money(item.price))}${item.transaction_type === 'rent' ? ' /mois' : ''}</td>
      <td><span class="badge ${STATUS_BADGE[item.status] || 'badge--muted'}">${esc(statusLabel(item.status))}</span></td>
    </tr>`).join('')}</tbody>
  </table>` : empty;
  cards.innerHTML = items.length ? items.map((item) => `<article class="client-card" data-id="${item.id}">
    <div class="client-card__top"><strong>${esc(item.title)}</strong><span class="badge ${STATUS_BADGE[item.status] || 'badge--muted'}">${esc(statusLabel(item.status))}</span></div>
    <div class="list-row__meta">${esc(item.city || '')} · ${esc(LABELS.transaction[item.transaction_type] || item.transaction_type)}</div>
    <div class="client-card__facts"><span>${esc(money(item.price))}${item.transaction_type === 'rent' ? ' /mois' : ''}</span><span>${esc(dateFr(item.created_at))}</span></div>
  </article>`).join('') : '';
  if (animate) popIn([...rows.querySelectorAll('tbody tr'), ...cards.querySelectorAll('.client-card')]);
}

function flipSort(scope, state) {
  const rows = scope.querySelector('#cdash-rows');
  const cards = scope.querySelector('#cdash-cards');
  const container = getComputedStyle(rows).display === 'none' ? cards : rows;
  const before = new Map([...container.querySelectorAll('[data-id]')].map((node) => [node.dataset.id, node.getBoundingClientRect()]));
  state.sort = state.sort === 'recent' ? 'price' : 'recent';
  scope.querySelector('[data-cdash-sort]').lastChild.textContent = state.sort === 'price' ? ' Prix' : ' Trier';
  drawUnits(scope, state, false);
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
  let box = scope.querySelector('.cdash-tooltip');
  if (!box) {
    box = document.createElement('div');
    box.className = 'cdash-tooltip';
    scope.appendChild(box);
  }
  box.textContent = text;
  box.style.opacity = '1';
  box.style.left = `${Math.min(event.clientX + 14, window.innerWidth - 180)}px`;
  box.style.top = `${event.clientY - 42}px`;
}

function drawRevenue(scope, state) {
  const year = new Date().getFullYear();
  const created = MONTHS.map((_, index) => state.properties
    .filter((item) => {
      const date = new Date(item.created_at);
      return date.getFullYear() === year && date.getMonth() === index;
    }).reduce((sum, item) => sum + (item.price || 0), 0));
  const sold = MONTHS.map((_, index) => state.properties
    .filter((item) => {
      const date = new Date(item.created_at);
      return item.status === 'sold' && date.getFullYear() === year && date.getMonth() === index;
    }).reduce((sum, item) => sum + (item.price || 0), 0));
  const max = Math.max(...created, ...sold, 1);
  const axis = [max, Math.round(max * 2 / 3), Math.round(max / 3), 0, Math.round(max / 3), Math.round(max * 2 / 3), max];
  const bars = MONTHS.map((label, index) => {
    const x = 48 + index * 55;
    const top = (created[index] / max) * 62;
    const bottom = (sold[index] / max) * 62;
    return `${top ? `<rect class="cdash-bar" data-tip="${esc(`${label} · ${money(created[index])} publiés`)}" x="${x}" y="${130 - top}" width="30" height="${top}" rx="7" fill="url(#cdash-hatch)"/>` : ''}
      ${bottom ? `<rect class="cdash-bar" data-tip="${esc(`${label} · ${money(sold[index])} vendus`)}" x="${x}" y="130" width="30" height="${bottom}" rx="7" fill="var(--accent)"/>` : ''}
      <text x="${x + 15}" y="256" text-anchor="middle" class="cdash-chart__month">${label}</text>`;
  }).join('');
  const grid = axis.map((value, index) => {
    const y = 30 + index * 42;
    return `<line x1="40" y1="${y}" x2="700" y2="${y}" stroke="rgba(255,255,255,.07)"/>
      <text x="34" y="${y + 4}" text-anchor="end" class="cdash-chart__axis">${compact(value)}</text>`;
  }).join('');
  const peak = sold.indexOf(Math.max(...sold));
  const peakText = sold[peak] ? `${MONTHS[peak]} · ${compact(sold[peak])}` : `${MONTHS[peak]} · 0 F`;
  const revenue = state.properties.filter((item) => item.status === 'sold').reduce((sum, item) => sum + (item.price || 0), 0);
  const sales = state.properties.filter((item) => item.status === 'sold').length;
  const box = scope.querySelector('#cdash-revenue');
  box.innerHTML = `<div class="cdash-revenue__meta">
      <div><span>Chiffre d'affaires</span><strong>${esc(money(revenue))}</strong><span class="badge badge--blue">${sales} vente${sales > 1 ? 's' : ''}</span></div>
      <div class="cdash-legend"><span><i class="cdash-dot" style="background:var(--accent)"></i>Ventes</span><span><i class="cdash-dot cdash-dot--hatch"></i>Valeur publiée</span></div>
    </div>
    <svg class="cdash-revenue" viewBox="0 0 720 270" role="img" aria-label="Montants mensuels des ventes et des annonces publiées">
      <defs><pattern id="cdash-hatch" width="8" height="8" patternTransform="rotate(45)" patternUnits="userSpaceOnUse">
        <rect width="8" height="8" fill="#2B2D35"/><line x1="0" y1="0" x2="0" y2="8" stroke="#A6ADB8" stroke-width="3" opacity=".55"/>
      </pattern></defs>
      ${grid}<line x1="40" y1="130" x2="700" y2="130" stroke="rgba(255,255,255,.2)"/>${bars}
      <rect class="cdash-peak" x="${36 + peak * 55}" y="76" width="86" height="22" rx="11" fill="var(--accent)"/>
      <text x="${79 + peak * 55}" y="91" text-anchor="middle" class="cdash-chart__badge">${esc(peakText)}</text>
    </svg>`;
  if (!reduced()) {
    box.querySelectorAll('.cdash-bar').forEach((bar, index) => {
      bar.animate([{ transform: 'scaleY(0)' }, { transform: 'scaleY(1)' }],
        { duration: 760, delay: index * 45, easing: 'cubic-bezier(.22,1,.36,1)', fill: 'backwards' });
    });
    box.querySelector('.cdash-peak')?.animate([{ opacity: 0, transform: 'translateY(8px)' }, { opacity: 1, transform: 'none' }],
      { duration: 420, delay: 520, easing: 'ease-out', fill: 'backwards' });
  }
  box.querySelectorAll('.cdash-bar').forEach((bar) => {
    bar.addEventListener('pointermove', (event) => tooltip(scope, bar.dataset.tip, event));
    bar.addEventListener('pointerleave', () => {
      const tip = scope.querySelector('.cdash-tooltip');
      if (tip) tip.style.opacity = '0';
    });
  });
}

function drawStatus(scope, state) {
  const segments = STATUSES.map((status) => ({
    status,
    count: state.properties.filter((item) => item.status === status).length,
  })).filter((segment) => segment.count > 0);
  const total = state.properties.length;
  let offset = 0;
  const circles = segments.map((segment) => {
    const percent = (segment.count / total) * 100;
    const markup = `<circle class="cdash-donut-segment" cx="100" cy="100" r="72" fill="none" stroke="${COLORS[segment.status]}" stroke-width="22" pathLength="100"
      stroke-dasharray="0 100" stroke-dashoffset="-${offset}" data-percent="${percent}"/>`;
    offset += percent;
    return markup;
  }).join('');
  const callouts = segments.slice(0, 3).map((segment, index) =>
    `<span class="badge badge--blue cdash-callout cdash-callout--${index + 1}">${Math.round((segment.count / total) * 100)}%</span>`).join('');
  scope.querySelector('#cdash-status').innerHTML = `<div class="cdash-donut-wrap">
      <svg class="cdash-donut" viewBox="0 0 200 200" role="img" aria-label="Répartition des ${total} biens par statut">
        <g transform="rotate(-90 100 100)">
          <circle cx="100" cy="100" r="72" fill="none" stroke="var(--field-bg)" stroke-width="22" pathLength="100"/>
          ${circles}
        </g>
        <text x="100" y="92" text-anchor="middle" class="cdash-donut__label">biens au total</text>
        <text x="100" y="120" text-anchor="middle" class="cdash-donut__value">${total}</text>
      </svg>${callouts}
    </div>
    <div class="cdash-legend cdash-legend--status">${segments.map((segment) =>
      `<span><i class="cdash-dot" style="background:${COLORS[segment.status]}"></i>${esc(statusLabel(segment.status))} <strong>${segment.count}</strong></span>`).join('') || '<span>Aucun bien</span>'}</div>`;
  scope.querySelectorAll('.cdash-donut-segment').forEach((circle, index) => {
    const percent = Number(circle.dataset.percent);
    tween(950, (progress) => {
      const value = percent * progress;
      circle.setAttribute('stroke-dasharray', `${value} ${100 - value}`);
    }, index * 110);
  });
}

function drawActivity(scope, state) {
  const now = monthDate();
  const previous = monthDate(-1);
  const current = state.properties.filter((item) => sameMonth(item.created_at, now)).length;
  const last = state.properties.filter((item) => sameMonth(item.created_at, previous)).length;
  const completed = state.properties.filter((item) => ['sold', 'rented'].includes(item.status)).length;
  const percent = state.properties.length ? Math.round((completed / state.properties.length) * 100) : 0;
  const weeks = [0, 0, 0, 0];
  state.messages.forEach((item) => {
    const index = Math.floor((now - new Date(item.created_at)) / 604800000);
    if (index >= 0 && index < 4) weeks[3 - index] += 1;
  });
  const blocks = weeks.map((count, index) => {
    const active = Math.min(count, 5);
    return `<div class="cdash-blocks__col">${Array.from({ length: 5 }, (_, row) =>
      `<span class="${row < active ? (index % 2 ? 'is-teal' : 'is-blue') : ''}"></span>`).join('')}</div>`;
  }).join('');
  const box = scope.querySelector('#cdash-activity');
  box.innerHTML = `<div class="cdash-activity">
      <div class="cdash-activity__item">
        <div class="cdash-activity__label">Finalisation ${variationBadge(current, last)}</div>
        <svg class="cdash-gauge" viewBox="0 0 170 100" role="img" aria-label="${completed} biens finalisés sur ${state.properties.length}">
          <defs><pattern id="cdash-gauge-stripes" width="7" height="7" patternTransform="rotate(45)" patternUnits="userSpaceOnUse">
            <rect width="7" height="7" fill="var(--field-bg)"/><line x1="0" y1="0" x2="0" y2="7" stroke="#A6ADB8" stroke-width="3" opacity=".55"/>
          </pattern></defs>
          <path d="M18 88 A67 67 0 0 1 152 88" fill="none" stroke="url(#cdash-gauge-stripes)" stroke-width="15" stroke-linecap="round"/>
          <path class="cdash-gauge-progress" d="M18 88 A67 67 0 0 1 152 88" fill="none" stroke="var(--accent)" stroke-width="15" stroke-linecap="round" pathLength="100" stroke-dasharray="0 100" data-percent="${percent}"/>
          <text x="85" y="70" text-anchor="middle" class="cdash-gauge__value">${completed}</text>
          <text x="85" y="88" text-anchor="middle" class="cdash-gauge__label">Finalisés</text>
        </svg>
      </div>
      <div class="cdash-activity__item">
        <div class="cdash-activity__label">Messages par semaine <span class="badge badge--muted">${state.unread} non lu${state.unread > 1 ? 's' : ''}</span></div>
        <div class="cdash-blocks">${blocks}</div>
      </div>
    </div>`;
  const progress = box.querySelector('.cdash-gauge-progress');
  tween(1000, (ratio) => {
    const value = percent * ratio;
    progress.setAttribute('stroke-dasharray', `${value} ${100 - value}`);
  });
  if (!reduced()) popIn([...box.querySelectorAll('.cdash-blocks__col span')], 320, 28);
}

function drawFeatured(scope, state) {
  const featured = state.properties.find((item) => item.is_featured) || state.properties[0];
  const box = scope.querySelector('#cdash-featured');
  if (!featured) {
    box.innerHTML = '<p class="lead">Aucun bien à mettre en avant. <a class="text-accent" href="#/publier">Publier une annonce</a>.</p>';
    return;
  }
  box.innerHTML = `<img src="${esc(propertyImage(featured))}" alt="${esc(featured.title)}" loading="lazy" data-fallback-image>
    <div class="cdash-featured__info">
      <div><h3>${esc(featured.title)}</h3><p>${esc(featured.address || featured.neighborhood || featured.city || '')}</p></div>
      <div class="cdash-featured__price"><strong>${esc(money(featured.price))}</strong><span>${featured.transaction_type === 'rent' ? '/mois' : ''}</span></div>
    </div>
    <div class="cdash-featured__metrics">
      <span>${icon('bed', 16)} ${featured.bedrooms || 0}</span>
      <span>${icon('bath', 16)} ${featured.bathrooms || 0}</span>
      <span>${icon('area', 16)} ${featured.area_sqm ? `${featured.area_sqm} m²` : '—'}</span>
    </div>`;
}

function drawAll(scope, state, animate = true) {
  drawStats(scope, state);
  drawUnits(scope, state, animate);
  drawRevenue(scope, state);
  drawStatus(scope, state);
  drawActivity(scope, state);
  drawFeatured(scope, state);
}

export async function mountClientDashboard(root, user) {
  const scope = root.querySelector('#client-dashboard');
  if (!scope) return;
  const state = { properties: [], messages: [], unread: 0, query: '', status: '', sort: 'recent', intro: false };
  const setError = (error) => {
    scope.querySelectorAll('#cdash-stats, #cdash-rows, #cdash-revenue, #cdash-status, #cdash-activity, #cdash-featured')
      .forEach((node) => { node.textContent = errorMessage(error); });
  };

  async function refresh() {
    const data = await loadData(user);
    Object.assign(state, data);
    drawAll(scope, state);
    if (!state.intro) {
      popIn([...scope.querySelectorAll('[data-cdash-intro]')], 560, 90);
      state.intro = true;
    }
  }

  try {
    await refresh();
  } catch (error) {
    setError(error);
    return;
  }

  scope.querySelector('#cdash-search').addEventListener('input', (event) => {
    state.query = event.target.value;
    drawUnits(scope, state);
  });
  scope.querySelector('#cdash-status-filter').addEventListener('change', (event) => {
    state.status = event.target.value;
    drawUnits(scope, state);
  });
  scope.querySelector('[data-cdash-sort]').addEventListener('click', () => flipSort(scope, state));
  scope.querySelector('[data-cdash-refresh]').addEventListener('click', async (event) => {
    const button = event.currentTarget;
    button.disabled = true;
    button.classList.add('is-loading');
    try {
      await refresh();
      toast('Statistiques actualisées.', 'success');
    } catch (error) {
      toast(errorMessage(error), 'error');
    } finally {
      button.disabled = false;
      button.classList.remove('is-loading');
    }
  });
}
