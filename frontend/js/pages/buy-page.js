// Page « Acheter » : vitrine cinématique + recherche animée alimentée par l'API.

import { api } from '../core/api.js';
import { navigate, href } from '../core/router.js';
import { esc, icon, money, number, emptyState, skeletons, errorMessage } from '../core/ui.js';
import { LABELS, PROPERTY_TYPES, TRANSACTION_TYPES, SORT_KEYS } from '../core/config.js';
import { fillCommunes } from '../data/communes.js';
import { propertyImage } from './cards.js';
import { reduced, countUp, popIn } from '../core/anim.js';

const API_KEYS = ['city', 'neighborhood', 'transaction_type', 'property_type', 'min_price', 'max_price', 'min_bedrooms', 'acd_verified', 'featured', 'sort', 'page', 'status'];
const CHIPS = [
  { key: 'all', label: 'Tout voir', params: {} },
  { key: 'villa', label: 'Villas', params: { property_type: 'villa' } },
  { key: 'apartment', label: 'Appartements', params: { property_type: 'apartment' } },
  { key: 'land', label: 'Terrains ACD', params: { property_type: 'land', acd_verified: 'true' } },
  { key: 'rent', label: 'À louer', params: { transaction_type: 'rent' } },
];

// Le routeur remplace le contenu sans démonter : on garde une liste de
// nettoyage pour éviter d'accumuler timers, observers et listeners à chaque navigation.
let buyCleanups = [];
function cleanupBuy() {
  buyCleanups.forEach((fn) => { try { fn(); } catch { /* déjà libéré */ } });
  buyCleanups = [];
}
function trackBuy(fn) { buyCleanups.push(fn); return fn; }

const apiParams = (query) => Object.fromEntries(API_KEYS.filter((key) => query[key]).map((key) => [key, query[key]]));
const isLandPage = (query) => query.property_type === 'land' && query.acd_verified === 'true';
const place = (item) => [item.neighborhood, item.city].filter(Boolean).join(' · ');
const perSqm = (item) => (item.area_sqm ? Math.round((item.price || 0) / item.area_sqm) : 0);

function favButton(item, active) {
  return `<button type="button" class="buy-fav" data-fav="${esc(item.id)}" aria-pressed="${active ? 'true' : 'false'}"
    aria-label="${active ? 'Retirer des favoris' : 'Ajouter aux favoris'}">${icon('heart', 17)}</button>`;
}

export function renderBuy(ctx) {
  const q = ctx.query;
  const land = isLandPage(q);
  const activeChip = CHIPS.find((chip) => {
    const entries = Object.entries(chip.params);
    return entries.length && entries.every(([key, value]) => String(q[key] || '') === value);
  })?.key || 'all';

  return `<div class="buy-progress" data-buy-progress aria-hidden="true"><i></i></div>

  <section class="buy-hero" id="buy-hero">
    <div class="buy-hero__media"><img src="/IMAGE/Maision_1.jpeg" alt="Bien immobilier disponible" data-buy-hero></div>
    <div class="buy-hero__veil"></div>
    <div class="buy-hero__grid" aria-hidden="true"></div>
    <canvas class="buy-hero__canvas" data-buy-canvas aria-hidden="true"></canvas>
    <div class="container buy-hero__inner">
      <div class="buy-hero__copy">
        <span class="eyebrow">${land ? 'Terrains ACD' : 'Collection 2026 · Côte d’Ivoire'}</span>
        <h1>${land ? 'Construisez sur<br><em>du sol sécurisé.</em>' : 'Le bon bien.<br><em>Au bon moment.</em>'}</h1>
        <p>${land
          ? 'Des terrains vérifiés, avec numéro d’ACD et informations foncières claires.'
          : 'Une sélection de biens publiés, vérifiés et géolocalisés. Trouvez votre prochaine adresse en quelques secondes.'}</p>
        <div class="buy-hero__actions">
          <button type="button" class="btn btn--blue" data-buy-scroll="results">Explorer les biens ${icon('arrow', 16)}</button>
          <button type="button" class="btn btn--outline" data-buy-scroll="spotlight">À la une</button>
        </div>
      </div>
      <div class="buy-hero__panel" data-reveal>
        <div class="buy-hero__stat"><strong id="buy-stat-total">0</strong><span>Annonces publiées</span></div>
        <div class="buy-hero__stat"><strong id="buy-stat-acd">0</strong><span>ACD vérifiés</span></div>
        <div class="buy-hero__stat"><strong id="buy-stat-cities">0</strong><span>Communes couvertes</span></div>
        <div class="buy-hero__stat buy-hero__stat--wide"><strong id="buy-stat-price">0</strong><span>Prix moyen affiché</span></div>
      </div>
    </div>
    <form class="container buy-quick" id="buy-quick-form">
      <label class="buy-quick__field"><span>Commune</span><input id="q-city" name="city" value="${esc(q.city || '')}" placeholder="Abidjan, Cocody…" autocomplete="off"></label>
      <label class="buy-quick__field"><span>Projet</span><select name="transaction_type">
        <option value="">Acheter ou louer</option>
        ${TRANSACTION_TYPES.map((value) => `<option value="${value}" ${q.transaction_type === value ? 'selected' : ''}>${esc(LABELS.transactionShort[value])}</option>`).join('')}
      </select></label>
      <label class="buy-quick__field"><span>Type de bien</span><select name="property_type">
        <option value="">Tous les biens</option>
        ${PROPERTY_TYPES.map((value) => `<option value="${value}" ${q.property_type === value ? 'selected' : ''}>${esc(LABELS.propertyType[value])}</option>`).join('')}
      </select></label>
      <label class="buy-quick__field"><span>Budget max</span><input name="max_price" type="number" min="0" step="100000" value="${esc(q.max_price || '')}" placeholder="50 000 000"></label>
      <button class="buy-quick__go" type="submit" aria-label="Rechercher">${icon('search', 22)}</button>
    </form>
    <div class="container buy-chips" aria-label="Recherches rapides">
      ${CHIPS.map((chip) => `<button type="button" class="buy-chip ${chip.key === activeChip ? 'is-active' : ''}" data-buy-chip="${chip.key}">${esc(chip.label)}</button>`).join('')}
    </div>
    <div class="buy-ticker" id="buy-ticker" aria-hidden="true"></div>
  </section>

  <section class="buy-section container" id="spotlight" data-reveal>
    <div id="buy-spotlight" class="buy-spotlight"><div class="buy-spotlight__skeleton">Préparation de la sélection…</div></div>
  </section>

  <section class="buy-section container" id="results">
    <header class="buy-section__head" data-reveal>
      <span class="eyebrow">Résultats en direct</span>
      <h2>Des biens, pas des promesses.</h2>
      <p>Filtrez, comparez et ouvrez la fiche complète. Toutes les données proviennent de l’API.</p>
    </header>
    <div class="buy-layout">
      <aside class="buy-filters surface" id="filters" data-reveal>
        <div class="buy-filters__head"><h3>Filtres</h3><span>${icon('menu', 16)}</span></div>
        <form id="buy-filter-form">
          <div class="buy-filters__field"><label for="f-city">Commune</label><input id="f-city" name="city" value="${esc(q.city || '')}" placeholder="Abidjan, Cocody…" autocomplete="off"></div>
          <div class="buy-filters__field"><label for="f-neighborhood">Quartier</label><input id="f-neighborhood" name="neighborhood" value="${esc(q.neighborhood || '')}" placeholder="Ex. Riviera"></div>
          <div class="buy-filters__field"><label for="f-transaction">Projet</label><select id="f-transaction" name="transaction_type">
            <option value="">Tous</option>
            ${TRANSACTION_TYPES.map((value) => `<option value="${value}" ${q.transaction_type === value ? 'selected' : ''}>${esc(LABELS.transactionShort[value])}</option>`).join('')}
          </select></div>
          <div class="buy-filters__field"><label for="f-type">Type de bien</label><select id="f-type" name="property_type">
            <option value="">Tous</option>
            ${PROPERTY_TYPES.map((value) => `<option value="${value}" ${q.property_type === value ? 'selected' : ''}>${esc(LABELS.propertyType[value])}</option>`).join('')}
          </select></div>
          <div class="buy-filters__row">
            <div class="buy-filters__field"><label for="f-min">Budget min</label><input id="f-min" name="min_price" type="number" min="0" step="100000" value="${esc(q.min_price || '')}" placeholder="0"></div>
            <div class="buy-filters__field"><label for="f-max">Budget max</label><input id="f-max" name="max_price" type="number" min="0" step="100000" value="${esc(q.max_price || '')}" placeholder="Max"></div>
          </div>
          <div class="buy-filters__field"><label for="f-bedrooms">Chambres min.</label><input id="f-bedrooms" name="min_bedrooms" type="number" min="0" value="${esc(q.min_bedrooms || '')}" placeholder="Toutes"></div>
          <label class="buy-toggle"><input type="checkbox" name="acd_verified" ${q.acd_verified === 'true' ? 'checked' : ''}><span>ACD vérifié uniquement</span></label>
          <button class="btn btn--blue btn--block" type="submit">Affiner la recherche ${icon('arrow', 15)}</button>
          <a class="buy-reset" href="${href('/annonces')}">Réinitialiser les filtres</a>
        </form>
      </aside>
      <div class="buy-results">
        <div class="buy-results__bar">
          <h3 id="buy-count">Recherche en cours…</h3>
          <label class="sr-only" for="buy-sort">Trier les résultats</label>
          <select id="buy-sort">${SORT_KEYS.map((key) => `<option value="${esc(key)}" ${q.sort === key ? 'selected' : ''}>${esc(LABELS.sort[key])}</option>`).join('')}</select>
        </div>
        <div class="buy-grid" id="buy-grid">${skeletons(6)}</div>
        <div id="buy-pagination"></div>
      </div>
    </div>
  </section>

  <section class="buy-section buy-places" data-reveal>
    <div class="container">
      <header class="buy-section__head">
        <span class="eyebrow">Où cherchez-vous ?</span>
        <h2>Les communes les plus recherchées.</h2>
      </header>
      <div class="buy-places__grid" id="buy-places"></div>
    </div>
  </section>

  <section class="buy-final" data-reveal>
    <div class="buy-final__media"><img src="/IMAGE/Acceuil3.jpeg" alt="Maison moderne" data-buy-final></div>
    <div class="buy-final__veil"></div>
    <div class="container buy-final__inner">
      <span class="eyebrow">Passez à l’action</span>
      <h2>Votre prochaine adresse commence ici.</h2>
      <p>Parcourez les annonces publiées ou estimez votre bien actuel en quelques clics.</p>
      <div class="buy-final__actions">
        <button type="button" class="btn btn--blue" data-buy-scroll="results">Voir les annonces ${icon('arrow', 16)}</button>
        <a class="btn btn--outline" href="${href('/estimer')}">Estimer un bien</a>
      </div>
    </div>
  </section>`;
}

function buyCard(item, active) {
  const sqm = perSqm(item);
  return `<article class="buy-card" data-reveal data-id="${esc(item.id)}">
    <a class="buy-card__media" href="#/annonce/${esc(item.id)}">
      <img src="${esc(propertyImage(item))}" alt="${esc(item.title)}" loading="lazy" data-buy-img data-fallback-image>
      <span class="buy-card__sheen"></span>
      <span class="buy-card__badges">
        <span class="badge badge--white">${esc(LABELS.transaction[item.transaction_type] || '')}</span>
        ${item.acd_verified ? `<span class="badge badge--blue">${icon('shield', 13)} ACD</span>` : ''}
      </span>
      ${item.is_featured ? '<span class="buy-card__featured">Coup de cœur</span>' : ''}
    </a>
    <div class="buy-card__body">
      <span class="buy-card__where">${icon('pin', 13)} ${esc(place(item))}</span>
      <h3><a href="#/annonce/${esc(item.id)}">${esc(item.title)}</a></h3>
      <div class="buy-card__specs">
        <span>${icon('bed', 14)} ${item.bedrooms || 0}</span>
        <span>${icon('bath', 14)} ${item.bathrooms || 0}</span>
        <span>${icon('area', 14)} ${item.area_sqm ? `${number(item.area_sqm)} m²` : '—'}</span>
      </div>
      <div class="buy-card__foot">
        <div class="buy-card__price"><strong>${esc(money(item.price))}</strong>${item.transaction_type === 'rent' ? '<small> / mois</small>' : ''}${sqm ? `<span>${esc(money(sqm))} / m²</span>` : ''}</div>
        ${favButton(item, active)}
      </div>
    </div>
  </article>`;
}

function drawSpotlight(root, items) {
  const box = root.querySelector('#buy-spotlight');
  const list = (Array.isArray(items) ? items : [items]).filter(Boolean).slice(0, 3);
  root.__buySpotlightItems = list;
  if (!list.length) {
    box.innerHTML = '<p class="lead">Aucun bien à mettre en avant pour le moment.</p>';
    return;
  }
  renderSpotlight(root, 0);
  if (list.length > 1) startSpotlightCarousel(root);
}

function renderSpotlight(root, index) {
  const box = root.querySelector('#buy-spotlight');
  const item = root.__buySpotlightItems[index];
  root.__buySpotlightIndex = index;
  box.innerHTML = `<div class="buy-spotlight__grid">
    <div class="buy-spotlight__media">
      <img src="${esc(propertyImage(item))}" alt="${esc(item.title)}" data-buy-img data-buy-spotlight>
      <div class="buy-spotlight__tag"><span>À la une</span><strong>${esc(place(item))}</strong></div>
      <div class="buy-spotlight__counter">${String(index + 1).padStart(2, '0')} / ${String(root.__buySpotlightItems.length).padStart(2, '0')}</div>
    </div>
    <div class="buy-spotlight__copy">
      <span class="eyebrow">Bien sélectionné</span>
      <h2>${esc(item.title)}</h2>
      <p>${esc(item.description || 'Un bien publié sur Ivoire Toit, avec informations foncières vérifiées.')}</p>
      <div class="buy-spotlight__specs">
        <span>${icon('bed', 16)} ${item.bedrooms || 0} ch.</span>
        <span>${icon('bath', 16)} ${item.bathrooms || 0} sdb</span>
        <span>${icon('area', 16)} ${item.area_sqm ? `${number(item.area_sqm)} m²` : '—'}</span>
      </div>
      <div class="buy-spotlight__price"><strong data-count>0</strong><span>${item.transaction_type === 'rent' ? '/ mois' : ''}</span></div>
      <div class="buy-spotlight__actions">
        <a class="btn btn--blue" href="#/annonce/${esc(item.id)}">Découvrir ce bien ${icon('arrow', 16)}</a>
        ${item.acd_verified ? `<span class="badge badge--outline">${icon('shield', 14)} ACD vérifié</span>` : ''}
      </div>
      ${root.__buySpotlightItems.length > 1 ? `<div class="buy-spotlight__dots" role="tablist" aria-label="Biens à la une">
        ${root.__buySpotlightItems.map((_, i) => `<button type="button" role="tab" class="buy-spotlight__dot ${i === index ? 'is-active' : ''}" data-spot-go="${i}" aria-selected="${i === index}" aria-label="Voir le bien ${i + 1}"></button>`).join('')}
      </div>` : ''}
    </div>
  </div>`;
  countUp(box.querySelector('[data-count]'), item.price || 0, money, 180);
  box.querySelectorAll('[data-spot-go]').forEach((dot) => {
    dot.addEventListener('click', () => root.__buySpotlightGo?.(Number(dot.dataset.spotGo)));
  });
  const img = box.querySelector('[data-buy-spotlight]');
  const ready = () => img.classList.add('is-loaded');
  img.addEventListener('load', ready, { once: true });
  if (img.complete) ready();
  if (!reduced()) {
    box.querySelector('.buy-spotlight__media').animate([{ opacity: 0, transform: 'scale(1.06)' }, { opacity: 1, transform: 'none' }],
      { duration: 900, easing: 'cubic-bezier(.22,1,.36,1)' });
    box.querySelector('.buy-spotlight__copy').animate([{ opacity: 0, transform: 'translateY(16px)' }, { opacity: 1, transform: 'none' }],
      { duration: 650, delay: 90, easing: 'cubic-bezier(.22,1,.36,1)' });
  }
}

function startSpotlightCarousel(root) {
  const box = root.querySelector('#buy-spotlight');
  const total = root.__buySpotlightItems.length;
  let timer = null;
  let timeout = null;
  const go = (index) => {
    clearTimeout(timeout);
    if (reduced()) { renderSpotlight(root, index); play(); return; }
    box.classList.add('is-changing');
    timeout = setTimeout(() => {
      renderSpotlight(root, index);
      box.classList.remove('is-changing');
      play();
    }, 260);
  };
  const play = () => {
    if (reduced()) return;
    clearInterval(timer);
    timer = setInterval(() => go((root.__buySpotlightIndex + 1) % total), 5500);
  };
  root.__buySpotlightGo = go;
  box.addEventListener('mouseenter', () => clearInterval(timer));
  box.addEventListener('mouseleave', play);
  box.addEventListener('focusin', () => clearInterval(timer));
  box.addEventListener('focusout', play);
  play();
  trackBuy(() => {
    clearInterval(timer);
    clearTimeout(timeout);
    delete root.__buySpotlightGo;
  });
}

function drawPlaces(root, properties) {
  const groups = new Map();
  properties.forEach((item) => {
    const city = item.city || 'Autre';
    if (!groups.has(city)) groups.set(city, { city, count: 0, item });
    groups.get(city).count += 1;
  });
  const top = [...groups.values()].sort((a, b) => b.count - a.count).slice(0, 4);
  const box = root.querySelector('#buy-places');
  box.innerHTML = top.map((group) => `<a class="buy-place" href="${href('/annonces', { city: group.city })}" data-reveal>
    <img src="${esc(propertyImage(group.item))}" alt="${esc(group.city)}" loading="lazy" data-buy-img>
    <div class="buy-place__body"><strong>${esc(group.city)}</strong><span>${group.count} bien${group.count > 1 ? 's' : ''} publié${group.count > 1 ? 's' : ''}</span></div>
    ${icon('arrow', 18)}
  </a>`).join('') || '<p class="lead">Aucune commune disponible.</p>';
}

function setupTilt(root) {
  if (reduced() || !window.matchMedia('(pointer: fine)').matches) return;
  root.querySelectorAll('.buy-card').forEach((card) => {
    card.addEventListener('pointermove', (event) => {
      const rect = card.getBoundingClientRect();
      const x = (event.clientX - rect.left) / rect.width - 0.5;
      const y = (event.clientY - rect.top) / rect.height - 0.5;
      card.style.setProperty('--rx', `${(-y * 4).toFixed(2)}deg`);
      card.style.setProperty('--ry', `${(x * 4).toFixed(2)}deg`);
    });
    card.addEventListener('pointerleave', () => {
      card.style.setProperty('--rx', '0deg');
      card.style.setProperty('--ry', '0deg');
    });
  });
}

function setupParticles(root) {
  const canvas = root.querySelector('[data-buy-canvas]');
  const hero = root.querySelector('.buy-hero');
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
    const count = Math.max(18, Math.min(64, Math.round(width / 22)));
    dots = Array.from({ length: count }, () => ({
      x: Math.random() * width,
      y: Math.random() * height,
      vx: (Math.random() - 0.5) * 0.24,
      vy: (Math.random() - 0.5) * 0.24,
      r: Math.random() * 1.4 + 0.7,
    }));
  };

  const draw = () => {
    ctx.clearRect(0, 0, width, height);
    dots.forEach((p) => {
      p.x += p.vx;
      p.y += p.vy;
      if (p.x < 0 || p.x > width) p.vx *= -1;
      if (p.y < 0 || p.y > height) p.vy *= -1;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(143,176,255,.55)';
      ctx.fill();
    });
    const all = [...dots, { x: pointer.x, y: pointer.y, r: 0 }];
    for (let i = 0; i < all.length; i += 1) {
      for (let j = i + 1; j < all.length; j += 1) {
        const a = all[i];
        const b = all[j];
        const dx = a.x - b.x;
        const dy = a.y - b.y;
        const dist = Math.hypot(dx, dy);
        if (dist > 135) continue;
        const nearPointer = i === all.length - 1 || j === all.length - 1;
        ctx.beginPath();
        ctx.moveTo(a.x, a.y);
        ctx.lineTo(b.x, b.y);
        ctx.strokeStyle = nearPointer ? `rgba(47,107,255,${(1 - dist / 135) * 0.5})` : `rgba(143,176,255,${(1 - dist / 135) * 0.14})`;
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
  trackBuy(() => {
    cancelAnimationFrame(frame);
    hero.removeEventListener('pointermove', onPointer);
    hero.removeEventListener('pointerleave', onLeave);
    window.removeEventListener('resize', resize);
  });
}

function setupMagnetic(root) {
  if (reduced() || !window.matchMedia('(pointer: fine)').matches) return;
  const buttons = [...root.querySelectorAll('[data-buy-scroll], .buy-quick__go')];
  buttons.forEach((button) => {
    const move = (event) => {
      const rect = button.getBoundingClientRect();
      const x = (event.clientX - rect.left - rect.width / 2) * 0.18;
      const y = (event.clientY - rect.top - rect.height / 2) * 0.18;
      button.style.transform = `translate3d(${x.toFixed(1)}px, ${y.toFixed(1)}px, 0)`;
    };
    const leave = () => { button.style.transform = ''; };
    button.addEventListener('pointermove', move);
    button.addEventListener('pointerleave', leave);
    trackBuy(() => {
      button.removeEventListener('pointermove', move);
      button.removeEventListener('pointerleave', leave);
    });
  });
}

function setupProgress(root) {
  const bar = root.querySelector('[data-buy-progress] i');
  if (!bar) return;
  let ticking = false;
  const update = () => {
    const max = document.documentElement.scrollHeight - window.innerHeight;
    const ratio = max > 0 ? Math.min(window.scrollY / max, 1) : 0;
    bar.style.transform = `scaleX(${ratio})`;
    ticking = false;
  };
  const onScroll = () => { if (!ticking) { ticking = true; requestAnimationFrame(update); } };
  window.addEventListener('scroll', onScroll, { passive: true });
  window.addEventListener('resize', update);
  update();
  trackBuy(() => {
    window.removeEventListener('scroll', onScroll);
    window.removeEventListener('resize', update);
  });
}

function drawTicker(root, properties) {
  const box = root.querySelector('#buy-ticker');
  if (!box) return;
  const items = properties.filter((item) => item.title).slice(0, 8);
  if (!items.length) { box.hidden = true; return; }
  const line = items.map((item) => `<span><i></i>${esc(item.title)} <b>${esc(place(item))}</b> <strong>${esc(money(item.price))}</strong></span>`).join('');
  box.innerHTML = `<div class="buy-ticker__track"><div class="buy-ticker__group">${line}</div><div class="buy-ticker__group">${line}</div></div>`;
}

function setupReveal(root) {
  const nodes = [...root.querySelectorAll('[data-reveal]')];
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
  }, { threshold: 0.1 });
  nodes.forEach((node) => observer.observe(node));
  trackBuy(() => observer.disconnect());
}

function setupParallax(root) {
  const hero = root.querySelector('[data-buy-hero]');
  const final = root.querySelector('[data-buy-final]');
  let ticking = false;
  const update = () => {
    if (!reduced()) {
      hero.style.transform = `scale(1.1) translate3d(0, ${Math.min(window.scrollY, 700) * 0.14}px, 0)`;
      const rect = final.getBoundingClientRect();
      if (rect.top < window.innerHeight && rect.bottom > 0) {
        final.style.transform = `scale(1.12) translate3d(0, ${(rect.top / window.innerHeight) * -18}px, 0)`;
      }
    }
    ticking = false;
  };
  const onScroll = () => {
    if (!ticking) { ticking = true; requestAnimationFrame(update); }
  };
  window.addEventListener('scroll', onScroll, { passive: true });
  update();
  trackBuy(() => window.removeEventListener('scroll', onScroll));
}

export async function mountBuy(ctx, root) {
  cleanupBuy();
  const q = ctx.query;
  const quick = root.querySelector('#buy-quick-form');
  const filters = root.querySelector('#buy-filter-form');
  const grid = root.querySelector('#buy-grid');
  const pagination = root.querySelector('#buy-pagination');
  fillCommunes(root.querySelector('#q-city'));
  fillCommunes(root.querySelector('#f-city'));
  setupProgress(root);
  setupParticles(root);
  setupMagnetic(root);

  root.querySelectorAll('[data-buy-scroll]').forEach((button) => {
    button.addEventListener('click', () => root.querySelector(`#${button.dataset.buyScroll}`)?.scrollIntoView({ behavior: reduced() ? 'auto' : 'smooth' }));
  });
  root.querySelectorAll('[data-buy-chip]').forEach((button) => {
    button.addEventListener('click', () => navigate('/annonces', CHIPS.find((chip) => chip.key === button.dataset.buyChip).params));
  });
  quick.addEventListener('submit', (event) => {
    event.preventDefault();
    const data = new FormData(quick);
    navigate('/annonces', Object.fromEntries(['city', 'transaction_type', 'property_type', 'max_price']
      .map((key) => [key, String(data.get(key) || '').trim()]).filter(([, value]) => value)));
  });
  filters.addEventListener('submit', (event) => {
    event.preventDefault();
    const data = new FormData(filters);
    const params = {};
    ['city', 'neighborhood', 'transaction_type', 'property_type', 'min_price', 'max_price', 'min_bedrooms'].forEach((key) => {
      const value = String(data.get(key) || '').trim();
      if (value) params[key] = value;
    });
    if (data.get('acd_verified')) params.acd_verified = 'true';
    navigate('/annonces', params);
  });
  root.querySelector('#buy-sort').addEventListener('change', (event) => {
    navigate('/annonces', { ...q, sort: event.target.value, page: undefined });
  });

  const params = { ...apiParams(q), page: q.page || 1, page_size: 12 };
  if (!params.sort) params.sort = 'recent';

  try {
    const [result, market] = await Promise.all([
      api('/properties', { params, auth: false }),
      api('/properties', { params: { status: 'published', page: 1, page_size: 50 }, auth: false }),
    ]);
    const listings = market.items || [];
    const all = listings.length ? listings : (result.items || []);
    const hero = all.find((item) => item.is_featured) || all[0];
    if (hero) {
      const img = root.querySelector('[data-buy-hero]');
      img.src = propertyImage(hero);
      img.alt = hero.title;
      setupParallax(root);
    }
    const final = root.querySelector('[data-buy-final]');
    if (all[1]) final.src = propertyImage(all[1]);
    final.addEventListener('load', () => final.classList.add('is-loaded'), { once: true });

    const verified = all.filter((item) => item.acd_verified).length;
    const cities = new Set(all.map((item) => item.city).filter(Boolean));
    const prices = all.map((item) => Number(item.price) || 0).filter((value) => value > 0);
    const avg = prices.length ? prices.reduce((sum, value) => sum + value, 0) / prices.length : 0;
    const stats = [
      ['#buy-stat-total', market.total || 0, (value) => number(Math.round(value))],
      ['#buy-stat-acd', verified, (value) => String(Math.round(value))],
      ['#buy-stat-cities', cities.size, (value) => String(Math.round(value))],
      ['#buy-stat-price', avg, (value) => value >= 1e6 ? `${number(Math.round(value / 1e6))} M` : number(Math.round(value))],
    ];
    stats.forEach(([selector, value, formatter], index) => countUp(root.querySelector(selector), value, formatter, 220 + index * 120));

    const seen = new Set();
    const spotlightItems = [
      ...(hero ? [hero] : []),
      ...(result.items || []).filter((item) => item.is_featured),
      ...(result.items || []).filter((item) => !item.is_featured),
    ].filter((item) => {
      if (!item || seen.has(item.id)) return false;
      seen.add(item.id);
      return true;
    }).slice(0, 3);
    drawSpotlight(root, spotlightItems);
    drawTicker(root, all);
    drawPlaces(root, all);

    root.querySelector('#buy-count').textContent = `${result.total} ${isLandPage(q) ? 'terrain(s)' : 'annonce(s)'} disponible${result.total > 1 ? 's' : ''}`;
    if (!result.items?.length) {
      grid.innerHTML = emptyState('Aucun bien pour le moment.', 'Essayez d’élargir votre recherche ou de réinitialiser les filtres.', `<a class="btn btn--blue" href="${href('/annonces')}">Tout voir</a>`);
    } else {
      const { initialFavorites } = await import('./cards.js');
      const favorites = await initialFavorites(result.items);
      grid.innerHTML = result.items.map((item) => buyCard(item, favorites[item.id])).join('');
      grid.querySelectorAll('img[data-buy-img]').forEach((img) => {
        const ready = () => img.classList.add('is-loaded');
        img.addEventListener('load', ready, { once: true });
        if (img.complete) ready();
      });
      popIn([...grid.querySelectorAll('.buy-card')], 520, 70);
      setupTilt(root);
    }

    if (result.pages > 1) {
      pagination.innerHTML = `<nav class="buy-pagination" aria-label="Pagination">
        <button class="btn btn--outline btn--sm" data-page="${result.page - 1}" ${result.page <= 1 ? 'disabled' : ''}>Précédent</button>
        <span>Page ${result.page} sur ${result.pages}</span>
        <button class="btn btn--outline btn--sm" data-page="${result.page + 1}" ${result.page >= result.pages ? 'disabled' : ''}>Suivant</button>
      </nav>`;
      pagination.querySelectorAll('[data-page]').forEach((button) => {
        button.addEventListener('click', () => navigate('/annonces', { ...q, page: button.dataset.page }));
      });
    } else {
      pagination.innerHTML = '';
    }
    setupReveal(root);
  } catch (error) {
    grid.innerHTML = emptyState('Recherche indisponible', errorMessage(error));
    root.querySelector('#buy-count').textContent = 'Erreur de chargement';
    setupReveal(root);
  }
}
