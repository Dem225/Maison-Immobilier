// Mes favoris — collection animée, filtres, vues, comparateur et suggestions.

import { api } from '../core/api.js';
import { href } from '../core/router.js';
import { esc, icon, money, number, emptyState, errorMessage, toast } from '../core/ui.js';
import { LABELS } from '../core/config.js';
import { propertyImage } from './cards.js';
import { reduced, countUp, popIn } from '../core/anim.js';

const VIEW_KEY = 'ivoiretoit.favorites.view.v1';
const SORTS = [
  ['recent', 'Plus récemment ajoutés'],
  ['price_asc', 'Prix croissant'],
  ['price_desc', 'Prix décroissant'],
  ['area_desc', 'Surface décroissante'],
];

let favCleanups = [];
function cleanupFav() {
  favCleanups.forEach((fn) => { try { fn(); } catch { /* déjà libéré */ } });
  favCleanups = [];
}
function trackFav(fn) { favCleanups.push(fn); return fn; }

const place = (item) => [item.neighborhood, item.city].filter(Boolean).join(' · ');
const perSqm = (item) => (item.area_sqm ? Math.round((item.price || 0) / item.area_sqm) : 0);
const dateLabel = (value) => {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? '' : date.toLocaleDateString('fr-FR', { day: 'numeric', month: 'short', year: 'numeric' });
};

function renderFavorites() {
  return `<section class="fv-hero" id="fv-top">
    <div class="fv-hero__media"><img src="/IMAGE/Maision_1.jpeg" alt="Bien immobilier disponible" data-fv-hero></div>
    <div class="fv-hero__veil"></div>
    <div class="fv-hero__grid" aria-hidden="true"></div>
    <div class="container fv-hero__inner">
      <div class="fv-hero__copy">
        <span class="eyebrow">Ma sélection · Ivoire Toit</span>
        <h1>Vos envies,<br><em>au même endroit.</em></h1>
        <p>Retrouvez les biens que vous avez mis de côté, filtrez-les et comparez vos préférés avant de vous décider.</p>
        <div class="fv-hero__actions">
          <button type="button" class="btn btn--blue" data-fv-scroll="fv-collection">Voir ma sélection ${icon('arrow', 16)}</button>
          <a class="btn btn--outline" href="${href('/annonces')}">Explorer les annonces</a>
        </div>
      </div>
      <div class="fv-hero__panel">
        <div><strong id="fv-stat-count">0</strong><span>Biens enregistrés</span></div>
        <div><strong id="fv-stat-cities">0</strong><span>Communes</span></div>
        <div><strong id="fv-stat-avg">0</strong><span>Prix moyen</span></div>
        <div><strong id="fv-stat-sqm">0</strong><span>Prix moyen au m²</span></div>
      </div>
    </div>
  </section>

  <section class="fv-insights container" id="fv-insights">
    <article data-fv-reveal><span>Commune préférée</span><strong id="fv-insight-city">—</strong><i></i></article>
    <article data-fv-reveal><span>Type le plus ajouté</span><strong id="fv-insight-type">—</strong><i></i></article>
    <article data-fv-reveal><span>Budget le plus haut</span><strong id="fv-insight-max">—</strong><i></i></article>
    <article data-fv-reveal><span>Budget le plus bas</span><strong id="fv-insight-min">—</strong><i></i></article>
  </section>

  <section class="fv-collection container" id="fv-collection">
    <header class="fv-head" data-fv-reveal>
      <span class="eyebrow">Votre collection</span>
      <h2>Les biens que vous suivez.</h2>
      <p id="fv-count">Chargement de votre sélection…</p>
    </header>
    <div class="fv-toolbar" data-fv-reveal>
      <label class="fv-search">
        ${icon('search', 18)}
        <input id="fv-search" type="search" placeholder="Rechercher un titre, une commune…" autocomplete="off" aria-label="Filtrer mes favoris">
      </label>
      <div class="fv-pills" role="group" aria-label="Filtrer par projet">
        <button type="button" class="is-active" data-fv-transaction="" aria-pressed="true">Tous</button>
        <button type="button" data-fv-transaction="sale" aria-pressed="false">Acheter</button>
        <button type="button" data-fv-transaction="rent" aria-pressed="false">Louer</button>
      </div>
      <label class="fv-sort"><span>Trier</span>
        <select id="fv-sort" aria-label="Trier mes favoris">${SORTS.map(([value, label]) => `<option value="${value}">${esc(label)}</option>`).join('')}</select>
      </label>
      <div class="fv-views" role="group" aria-label="Mode d’affichage">
        <button type="button" data-fv-view="grid" aria-label="Affichage grille" class="is-active">${icon('area', 16)}</button>
        <button type="button" data-fv-view="list" aria-label="Affichage liste">${icon('menu', 16)}</button>
      </div>
    </div>
    <div class="fv-list" id="fv-list"><div class="fv-loading">Préparation de votre sélection…</div></div>
  </section>

  <section class="fv-suggestions" id="fv-suggestions">
    <div class="container">
      <header class="fv-head" data-fv-reveal>
        <span class="eyebrow">À découvrir aussi</span>
        <h2>D’autres biens qui pourraient vous plaire.</h2>
        <p>Une sélection tirée des annonces publiées, sans doublon avec vos favoris.</p>
      </header>
      <div class="fv-suggestions__grid" id="fv-suggestions-grid"><div class="fv-loading">Chargement des suggestions…</div></div>
    </div>
  </section>

  <div class="fv-tray" id="fv-tray" hidden>
    <div class="container fv-tray__inner">
      <div class="fv-tray__thumbs" id="fv-tray-thumbs"></div>
      <div class="fv-tray__info"><strong id="fv-tray-count">0 bien sélectionné</strong><span>Comparez jusqu’à 3 biens</span></div>
      <button type="button" class="btn btn--blue btn--sm" data-fv-open-compare>Comparer ${icon('arrow', 15)}</button>
      <button type="button" class="fv-tray__clear" data-fv-clear>Tout retirer</button>
    </div>
  </div>

  <div class="fv-compare" id="fv-compare" hidden>
    <div class="fv-compare__backdrop" data-fv-close-compare></div>
    <div class="fv-compare__sheet" role="dialog" aria-modal="true" aria-label="Comparateur de biens">
      <header class="fv-compare__head">
        <div><span class="eyebrow">Comparateur</span><h2>Vos biens, côte à côte.</h2></div>
        <button type="button" class="fv-compare__close" data-fv-close-compare aria-label="Fermer le comparateur">${icon('close', 20)}</button>
      </header>
      <div class="fv-compare__scroll" id="fv-compare-columns"></div>
      <footer class="fv-compare__foot">Les meilleures valeurs sont mises en évidence à partir des données affichées.</footer>
    </div>
  </div>`;
}

function favoriteCard(row, index, selected) {
  const item = row.property;
  const sqm = perSqm(item);
  return `<article class="fv-card" data-fv-card data-id="${esc(item.id)}" style="--i:${index}">
    <div class="fv-card__media">
      <img src="${esc(propertyImage(item))}" alt="${esc(item.title)}" loading="lazy" data-fv-img data-fallback-image>
      <div class="fv-card__badges">
        <span class="badge badge--white">${esc(LABELS.transaction[item.transaction_type] || '')}</span>
        ${item.acd_verified ? `<span class="badge badge--blue">${icon('shield', 13)} ACD vérifié</span>` : ''}
      </div>
      <span class="fv-card__date">${esc(dateLabel(row.created_at))}</span>
      <button type="button" class="fv-card__remove" data-fv-remove="${esc(item.id)}" aria-label="Retirer des favoris">${icon('heart', 17)}</button>
    </div>
    <div class="fv-card__body">
      <span class="fv-card__where">${icon('pin', 13)} ${esc(place(item) || 'Côte d’Ivoire')}</span>
      <h3><a href="#/annonce/${esc(item.id)}">${esc(item.title)}</a></h3>
      <div class="fv-card__specs">
        ${item.bedrooms ? `<span>${icon('bed', 14)} ${item.bedrooms} ch.</span>` : ''}
        ${item.bathrooms ? `<span>${icon('bath', 14)} ${item.bathrooms} sdb</span>` : ''}
        ${item.area_sqm ? `<span>${icon('area', 14)} ${number(item.area_sqm)} m²</span>` : ''}
      </div>
      <div class="fv-card__foot">
        <div class="fv-card__price"><strong>${esc(money(item.price))}</strong>${item.transaction_type === 'rent' ? '<small>/ mois</small>' : ''}${sqm ? `<span>${esc(money(sqm))} / m²</span>` : ''}</div>
        <button type="button" class="fv-card__compare ${selected ? 'is-active' : ''}" data-fv-compare="${esc(item.id)}" aria-pressed="${selected}">
          ${icon('check', 14)} ${selected ? 'Sélectionné' : 'Comparer'}
        </button>
      </div>
    </div>
  </article>`;
}

function suggestionCard(item) {
  return `<article class="fv-suggestion" data-fv-reveal>
    <img src="${esc(propertyImage(item))}" alt="${esc(item.title)}" loading="lazy" data-fv-img data-fallback-image>
    <div>
      <span>${icon('pin', 12)} ${esc(place(item) || 'Côte d’Ivoire')}</span>
      <h3><a href="#/annonce/${esc(item.id)}">${esc(item.title)}</a></h3>
      <strong>${esc(money(item.price))}</strong>
      <button type="button" data-fv-add="${esc(item.id)}">${icon('heart', 14)} Ajouter aux favoris</button>
    </div>
  </article>`;
}

function filteredRows(state) {
  const query = state.query.trim().toLocaleLowerCase('fr-FR');
  const rows = state.rows.filter((row) => {
    const item = row.property;
    if (!item) return false;
    if (state.transaction && item.transaction_type !== state.transaction) return false;
    if (!query) return true;
    return [item.title, item.city, item.neighborhood, LABELS.propertyType[item.property_type]]
      .filter(Boolean).some((value) => String(value).toLocaleLowerCase('fr-FR').includes(query));
  });
  const byDate = (a, b) => new Date(b.created_at) - new Date(a.created_at);
  if (state.sort === 'price_asc') rows.sort((a, b) => a.property.price - b.property.price);
  else if (state.sort === 'price_desc') rows.sort((a, b) => b.property.price - a.property.price);
  else if (state.sort === 'area_desc') rows.sort((a, b) => (b.property.area_sqm || 0) - (a.property.area_sqm || 0));
  else rows.sort(byDate);
  return rows;
}

function drawStats(root, state) {
  const items = state.rows.map((row) => row.property).filter(Boolean);
  const cities = new Set(items.map((item) => item.city).filter(Boolean));
  const prices = items.map((item) => Number(item.price) || 0).filter((value) => value > 0);
  const sqms = items.map(perSqm).filter((value) => value > 0);
  const stats = [
    ['#fv-stat-count', items.length, (value) => number(Math.round(value))],
    ['#fv-stat-cities', cities.size, (value) => String(Math.round(value))],
    ['#fv-stat-avg', prices.length ? prices.reduce((sum, value) => sum + value, 0) / prices.length : 0, (value) => (value > 0 ? money(Math.round(value)) : '—')],
    ['#fv-stat-sqm', sqms.length ? Math.round(sqms.reduce((sum, value) => sum + value, 0) / sqms.length) : 0, (value) => (value > 0 ? money(Math.round(value)) : '—')],
  ];
  stats.forEach(([selector, value, formatter], index) => countUp(root.querySelector(selector), value, formatter, 120 + index * 90));

  const tally = (key) => {
    const counts = new Map();
    items.forEach((item) => {
      const label = item[key] || '';
      if (label) counts.set(label, (counts.get(label) || 0) + 1);
    });
    return [...counts.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] || '—';
  };
  root.querySelector('#fv-insight-city').textContent = tally('city');
  root.querySelector('#fv-insight-type').textContent = LABELS.propertyType[tally('property_type')] || '—';
  root.querySelector('#fv-insight-max').textContent = prices.length ? money(Math.max(...prices)) : '—';
  root.querySelector('#fv-insight-min').textContent = prices.length ? money(Math.min(...prices)) : '—';
}

function drawList(root, state) {
  const list = root.querySelector('#fv-list');
  const rows = filteredRows(state);
  list.classList.toggle('is-list', state.view === 'list');
  root.querySelector('#fv-count').textContent = rows.length
    ? `${rows.length} bien${rows.length > 1 ? 's' : ''} dans votre sélection`
    : (state.rows.length ? 'Aucun bien ne correspond à votre recherche.' : 'Votre sélection est vide pour le moment.');

  if (!rows.length) {
    const action = state.rows.length
      ? '<button type="button" class="btn btn--outline" data-fv-reset-filters>Réinitialiser les filtres</button>'
      : `<a class="btn btn--blue" href="${href('/annonces')}">Découvrir les annonces ${icon('arrow', 15)}</a>`;
    list.innerHTML = `<div class="fv-empty" data-fv-reveal>
      <div class="fv-empty__art" aria-hidden="true">
        <img src="/IMAGE/Acceuil3.jpeg" alt=""><img src="/IMAGE/Maision_2.jpeg" alt=""><img src="/IMAGE/Maision_3.jpeg" alt="">
        <span>${icon('heart', 26)}</span>
      </div>
      <h3>${state.rows.length ? 'Aucun résultat ici.' : 'Aucun favori pour le moment.'}</h3>
      <p>${state.rows.length ? 'Essayez un autre mot-clé ou un autre filtre.' : 'Ajoutez un bien à vos favoris depuis sa fiche ou les annonces, puis retrouvez-le ici.'}</p>
      ${action}
    </div>`;
    list.querySelector('[data-fv-reset-filters]')?.addEventListener('click', () => {
      state.query = '';
      state.transaction = '';
      root.querySelector('#fv-search').value = '';
      root.querySelectorAll('[data-fv-transaction]').forEach((button) => {
        const active = button.dataset.fvTransaction === '';
        button.classList.toggle('is-active', active);
        button.setAttribute('aria-pressed', String(active));
      });
      drawList(root, state);
    });
    return;
  }

  list.innerHTML = `<div class="fv-grid">${rows.map((row, index) => favoriteCard(row, index, state.selected.has(String(row.property.id)))).join('')}</div>`;
  list.querySelectorAll('[data-fv-img]').forEach((img) => {
    const ready = () => img.classList.add('is-loaded');
    img.addEventListener('load', ready, { once: true });
    if (img.complete) ready();
  });
  popIn([...list.querySelectorAll('.fv-card')], 480, 55);
  list.querySelectorAll('[data-fv-remove]').forEach((button) => {
    button.addEventListener('click', () => removeFavorite(root, state, button.dataset.fvRemove, button.closest('.fv-card')));
  });
  list.querySelectorAll('[data-fv-compare]').forEach((button) => {
    button.addEventListener('click', () => toggleCompare(root, state, button.dataset.fvCompare));
  });
}

async function removeFavorite(root, state, id, card) {
  if (card && !reduced()) {
    try {
      await card.animate([{ opacity: 1, transform: 'scale(1)' }, { opacity: 0, transform: 'scale(.94) translateY(-10px)' }],
        { duration: 240, easing: 'cubic-bezier(.4,0,1,1)', fill: 'forwards' }).finished;
    } catch { /* animation interrompue */ }
  }
  try {
    await api(`/favorites/${id}`, { method: 'DELETE' });
    toast('Bien retiré des favoris.', 'success');
    state.selected.delete(String(id));
    await load(root, state);
  } catch (error) {
    card?.getAnimations().forEach((animation) => animation.cancel());
    toast(errorMessage(error), 'error');
  }
}

function updateTray(root, state) {
  const tray = root.querySelector('#fv-tray');
  const ids = [...state.selected];
  tray.hidden = ids.length === 0;
  if (!ids.length) return;
  const items = ids.map((id) => state.rows.find((row) => String(row.property?.id) === id)?.property).filter(Boolean);
  root.querySelector('#fv-tray-thumbs').innerHTML = items.map((item) => `<img src="${esc(propertyImage(item))}" alt="${esc(item.title)}">`).join('');
  const count = root.querySelector('#fv-tray-count');
  count.textContent = `${items.length} bien${items.length > 1 ? 's' : ''} sélectionné${items.length > 1 ? 's' : ''}`;
  root.querySelector('[data-fv-open-compare]').disabled = items.length < 2;
}

function toggleCompare(root, state, id) {
  if (state.selected.has(id)) state.selected.delete(id);
  else if (state.selected.size < 3) state.selected.add(id);
  else { toast('Vous pouvez comparer 3 biens au maximum.', 'error'); return; }
  drawList(root, state);
  updateTray(root, state);
}

function openCompare(root, state) {
  const items = [...state.selected]
    .map((id) => state.rows.find((row) => String(row.property?.id) === id)?.property)
    .filter(Boolean);
  if (items.length < 2) return;
  const prices = items.map((item) => item.price);
  const sqms = items.map(perSqm).filter((value) => value > 0);
  const areas = items.map((item) => item.area_sqm || 0);
  const minPrice = Math.min(...prices);
  const minSqm = sqms.length ? Math.min(...sqms) : 0;
  const maxArea = Math.max(...areas);
  root.querySelector('#fv-compare-columns').innerHTML = items.map((item) => {
    const sqm = perSqm(item);
    const priceWidth = Math.max(18, Math.round((minPrice / item.price) * 100));
    const areaWidth = item.area_sqm && maxArea ? Math.max(18, Math.round((item.area_sqm / maxArea) * 100)) : 0;
    const sqmWidth = sqm && minSqm ? Math.max(18, Math.round((minSqm / sqm) * 100)) : 0;
    const metric = (label, value, extra = '', highlight = false, width = 0) => `<div class="fv-compare__metric ${highlight ? 'is-best' : ''}">
      <span>${label}</span><strong>${value}</strong>${extra}
      ${width ? `<i style="--w:${width}%"></i>` : ''}
    </div>`;
    return `<article class="fv-compare__col">
      <img src="${esc(propertyImage(item))}" alt="${esc(item.title)}">
      <h3>${esc(item.title)}</h3>
      <p>${icon('pin', 13)} ${esc(place(item) || 'Côte d’Ivoire')}</p>
      ${metric('Prix', money(item.price), item.transaction_type === 'rent' ? '<small>/ mois</small>' : '', item.price === minPrice, priceWidth)}
      ${metric('Surface', item.area_sqm ? `${number(item.area_sqm)} m²` : '—', '', Boolean(item.area_sqm && item.area_sqm === maxArea), areaWidth)}
      ${metric('Prix / m²', sqm ? money(sqm) : '—', '', Boolean(sqm && sqm === minSqm), sqmWidth)}
      ${metric('Chambres', String(item.bedrooms || 0))}
      ${metric('Salles de bain', String(item.bathrooms || 0))}
      ${metric('Type', LABELS.propertyType[item.property_type] || '—')}
      ${metric('ACD', item.acd_number ? esc(item.acd_number) : (item.acd_verified ? 'Vérifié' : 'Non renseigné'), '', Boolean(item.acd_verified))}
      <a class="btn btn--blue btn--sm" href="#/annonce/${esc(item.id)}">Voir la fiche</a>
    </article>`;
  }).join('');
  const overlay = root.querySelector('#fv-compare');
  overlay.hidden = false;
  document.body.style.overflow = 'hidden';
  requestAnimationFrame(() => {
    overlay.classList.add('is-open');
    overlay.querySelectorAll('.fv-compare__metric i').forEach((bar) => { bar.style.width = bar.style.getPropertyValue('--w'); });
  });
}

function closeCompare(root) {
  const overlay = root.querySelector('#fv-compare');
  if (overlay.hidden) return;
  overlay.classList.remove('is-open');
  document.body.style.overflow = '';
  const timer = setTimeout(() => { overlay.hidden = true; }, reduced() ? 0 : 260);
  trackFav(() => clearTimeout(timer));
}

async function loadSuggestions(root, state) {
  const box = root.querySelector('#fv-suggestions-grid');
  try {
    const result = await api('/properties', { params: { status: 'published', page: 1, page_size: 50 }, auth: false });
    const favoritesIds = new Set(state.rows.map((row) => String(row.property?.id)));
    const pool = (result.items || []).filter((item) => !favoritesIds.has(String(item.id)));
    const reference = state.rows[0]?.property;
    const scored = pool.map((item) => ({
      item,
      score: (reference && item.city === reference.city ? 2 : 0) + (reference && item.property_type === reference.property_type ? 1 : 0) + (item.is_featured ? 1 : 0),
    })).sort((a, b) => b.score - a.score).slice(0, 3).map((entry) => entry.item);
    box.innerHTML = scored.length ? scored.map(suggestionCard).join('') : '<p class="lead">Aucune suggestion disponible pour le moment.</p>';
    box.querySelectorAll('[data-fv-img]').forEach((img) => {
      const ready = () => img.classList.add('is-loaded');
      img.addEventListener('load', ready, { once: true });
      if (img.complete) ready();
    });
    box.querySelectorAll('[data-fv-add]').forEach((button) => {
      button.addEventListener('click', async () => {
        button.disabled = true;
        try {
          await api(`/favorites/${button.dataset.fvAdd}`, { method: 'POST' });
          toast('Bien ajouté à vos favoris.', 'success');
          await load(root, state);
        } catch (error) {
          if (error.status === 409) toast('Ce bien est déjà dans vos favoris.', 'info');
          else toast(errorMessage(error), 'error');
          button.disabled = false;
        }
      });
    });
    setupReveal(root);
  } catch (error) {
    box.innerHTML = `<p class="lead">${esc(errorMessage(error))}</p>`;
  }
}

async function load(root, state) {
  const list = root.querySelector('#fv-list');
  try {
    const rows = await api('/favorites');
    state.rows = Array.isArray(rows) ? rows.filter((row) => row.property) : [];
    const valid = new Set(state.rows.map((row) => String(row.property.id)));
    [...state.selected].forEach((id) => { if (!valid.has(id)) state.selected.delete(id); });
    drawStats(root, state);
    drawList(root, state);
    updateTray(root, state);
    await loadSuggestions(root, state);
  } catch (error) {
    list.innerHTML = emptyState('Favoris indisponibles', errorMessage(error), `<a class="btn btn--outline" href="${href('/')}">Retour à l’accueil</a>`);
  }
}

function setupParallax(root) {
  const hero = root.querySelector('[data-fv-hero]');
  if (!hero || reduced()) return;
  const onScroll = () => {
    hero.style.transform = `scale(1.1) translate3d(0, ${Math.min(window.scrollY, 700) * 0.14}px, 0)`;
  };
  window.addEventListener('scroll', onScroll, { passive: true });
  trackFav(() => window.removeEventListener('scroll', onScroll));
}

function setupReveal(root) {
  const nodes = [...root.querySelectorAll('[data-fv-reveal]')].filter((node) => !node.classList.contains('is-visible'));
  if (reduced() || !('IntersectionObserver' in window)) {
    nodes.forEach((node) => node.classList.add('is-visible'));
    return;
  }
  const observer = new IntersectionObserver((entries) => {
    entries.forEach((entry) => {
      if (entry.isIntersecting) {
        entry.target.classList.add('is-visible');
        observer.unobserve(entry.target);
      }
    });
  }, { threshold: 0.08 });
  nodes.forEach((node) => observer.observe(node));
  trackFav(() => observer.disconnect());
}

export const favorites = {
  title: 'Mes favoris — Ivoire Toit',
  auth: true,
  render: renderFavorites,

  async mount(ctx, root) {
    cleanupFav();
    let view = 'grid';
    try { view = window.localStorage.getItem(VIEW_KEY) || 'grid'; } catch { /* stockage indisponible */ }
    const state = { rows: [], query: '', transaction: '', sort: 'recent', view, selected: new Set() };

    setupParallax(root);
    root.querySelectorAll('[data-fv-scroll]').forEach((button) => {
      button.addEventListener('click', () => root.querySelector(`#${button.dataset.fvScroll}`)?.scrollIntoView({ behavior: reduced() ? 'auto' : 'smooth' }));
    });

    root.querySelector('#fv-search').addEventListener('input', (event) => {
      state.query = event.target.value;
      drawList(root, state);
    });
    root.querySelectorAll('[data-fv-transaction]').forEach((button) => {
      button.addEventListener('click', () => {
        state.transaction = button.dataset.fvTransaction;
        root.querySelectorAll('[data-fv-transaction]').forEach((other) => {
          const active = other === button;
          other.classList.toggle('is-active', active);
          other.setAttribute('aria-pressed', String(active));
        });
        drawList(root, state);
      });
    });
    root.querySelector('#fv-sort').addEventListener('change', (event) => {
      state.sort = event.target.value;
      drawList(root, state);
    });
    root.querySelectorAll('[data-fv-view]').forEach((button) => {
      button.addEventListener('click', () => {
        state.view = button.dataset.fvView;
        try { window.localStorage.setItem(VIEW_KEY, state.view); } catch { /* stockage indisponible */ }
        root.querySelectorAll('[data-fv-view]').forEach((other) => other.classList.toggle('is-active', other === button));
        drawList(root, state);
      });
    });
    root.querySelectorAll('[data-fv-view]').forEach((button) => button.classList.toggle('is-active', button.dataset.fvView === state.view));
    root.querySelector('[data-fv-clear]').addEventListener('click', () => {
      state.selected.clear();
      drawList(root, state);
      updateTray(root, state);
    });
    root.querySelector('[data-fv-open-compare]').addEventListener('click', () => openCompare(root, state));
    root.querySelectorAll('[data-fv-close-compare]').forEach((button) => button.addEventListener('click', () => closeCompare(root)));
    const onKey = (event) => { if (event.key === 'Escape') closeCompare(root); };
    document.addEventListener('keydown', onKey);
    trackFav(() => { document.removeEventListener('keydown', onKey); document.body.style.overflow = ''; });

    await load(root, state);
  },
};
