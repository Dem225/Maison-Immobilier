// Accueil : hero SVG, recherche rapide, à propos, ACD, biens en vedette, CTA.

import { api } from '../core/api.js';
import { navigate, href } from '../core/router.js';
import { esc, icon, emptyState, skeletons, errorMessage, toast } from '../core/ui.js';
import { LABELS, PROPERTY_TYPES, BAND_IMAGES, TRANSACTION_TYPES } from '../core/config.js';
import { fillCommunes } from '../data/communes.js';
import * as session from '../core/session.js';
import { propertyCard, initialFavorites } from './cards.js';

const HERO_SVG = `<svg class="hero__art" viewBox="0 0 1400 700" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
<defs>
<linearGradient id="sk" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#1c1a26"/><stop offset=".6" stop-color="#6e4538"/><stop offset="1" stop-color="#d9964f"/></linearGradient>
<linearGradient id="gl" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ffd9a3"/><stop offset="1" stop-color="#f08a3c"/></linearGradient>
</defs>
<rect width="1400" height="700" fill="url(#sk)"/><rect y="470" width="1400" height="230" fill="#17120f"/>
<g transform="translate(200 20)">
<rect x="700" y="230" width="360" height="110" fill="#d8cfc4"/><rect x="725" y="262" width="210" height="58" fill="url(#gl)"/>
<rect x="560" y="340" width="640" height="130" fill="#ece3d7"/><rect x="550" y="330" width="670" height="14" fill="#2b2420"/>
<rect x="1010" y="346" width="120" height="124" fill="#6b4630"/><rect x="590" y="368" width="390" height="102" fill="url(#gl)"/>
<path d="M685 368v102M780 368v102M875 368v102" stroke="#2b2420" stroke-width="5"/>
<rect x="540" y="478" width="700" height="60" fill="#e4a15e" opacity=".22"/>
<circle cx="520" cy="430" r="70" fill="#0f1a12"/><circle cx="1250" cy="420" r="80" fill="#0f1a12"/>
</g></svg>`;

const options = (values, labels, first) =>
  `<option value="">${esc(first)}</option>${values.map((value) => `<option value="${esc(value)}">${esc(labels[value])}</option>`).join('')}`;

function searchBar() {
  return `<form class="search-bar" id="hero-search" role="search">
    <label class="search-field">
      <span>Je cherche à</span>
      <select name="transaction_type">${options(TRANSACTION_TYPES, LABELS.transactionShort, 'Acheter / Louer')}</select>
    </label>
    <label class="search-field">
      <span>Commune</span>
      <input type="text" name="city" id="hero-city" placeholder="Abidjan, Cocody…" autocomplete="off">
    </label>
    <label class="search-field">
      <span>Type de bien</span>
      <select name="property_type">${options(PROPERTY_TYPES, LABELS.propertyType, 'Tous les biens')}</select>
    </label>
    <label class="search-field">
      <span>Chambres</span>
      <select name="min_bedrooms">
        <option value="">Toutes</option>
        <option value="1">1+</option><option value="2">2+</option>
        <option value="3">3+</option><option value="4">4+</option><option value="5">5+</option>
      </select>
    </label>
    <label class="search-field">
      <span>Budget max (FCFA)</span>
      <input type="number" name="max_price" min="0" step="100000" placeholder="Ex. 50 000 000">
    </label>
    <button class="search-submit" type="submit" aria-label="Lancer la recherche">${icon('search', 24)}</button>
  </form>`;
}

export const home = {
  title: 'Ivoire Toit — Votre prochain chez-vous, avec un titre sûr.',
  auth: false,

  render() {
    return `
    <div class="hero-wrap">
      <section class="hero">
        ${HERO_SVG}
        <div class="hero__veil"></div>
        <div class="hero__content">
          <p class="hero__eyebrow">Maisons · Villas · Terrains avec ACD<span id="total-announces"></span></p>
          <h1>Votre prochain chez-vous,<br>avec un titre sûr.</h1>
          ${searchBar()}
        </div>
      </section>
    </div>

    <section class="about container" aria-labelledby="about-title">
      <div class="about__top">
        <div class="about__left">
          <span class="eyebrow">À propos</span>
          <h2 id="about-title"><span>Votre maison,</span><span>notre expertise.</span></h2>
        </div>
        <p class="about__text">Nous aidons les familles et les investisseurs à acheter, louer ou construire en Côte d'Ivoire. Chaque terrain publié indique son numéro d'ACD avant la première visite.</p>
      </div>
      <div class="photo-band">
        ${BAND_IMAGES.map((src, index) => `<img src="${esc(src)}" alt="Photo d'illustration ${index + 1} — architecture et habitat" loading="lazy" data-fallback-image>`).join('')}
      </div>
    </section>

    <section class="acd-section" aria-labelledby="acd-title">
      <div class="acd-panel">
        <div>
          <span class="badge badge--blue">${icon('shield', 14)} ACD vérifié</span>
          <h2 id="acd-title">Un titre plus transparent.<br>Vérifiable avant signature.</h2>
          <p>Une annonce de terrain peut préciser son numéro d'Arrêté de Concession Définitive (ACD). Le badge indique que l'annonceur a renseigné cette information : il ne constitue pas une garantie juridique. La vérification auprès des services fonciers et d'un notaire reste indispensable.</p>
          <div class="acd-rows">
            <div><span>Numéro d'ACD</span><strong>Affiché lorsqu'il est renseigné</strong></div>
            <div><span>Badge « ACD vérifié »</span><strong>Numéro renseigné, pas une garantie</strong></div>
            <div><span>Annonceur identifié</span><strong>Contact par messagerie</strong></div>
          </div>
        </div>
        <div class="acd-panel__photo">
          <img src="/IMAGE/Maision_3.jpeg" alt="Vue aérienne d'un lotissement" loading="lazy" data-fallback-image>
        </div>
      </div>
    </section>

    <section class="listings container" aria-labelledby="listings-title">
      <div class="section-head">
        <h2 id="listings-title">Découvrez nos biens disponibles</h2>
        <nav class="pills" aria-label="Filtrer les biens">
          <a class="pill is-active" href="${href('/annonces')}">Tous</a>
          <a class="pill" href="${href('/annonces', { property_type: 'villa' })}">Villas</a>
          <a class="pill" href="${href('/annonces', { property_type: 'apartment' })}">Appartements</a>
          <a class="pill" href="${href('/annonces', { property_type: 'land' })}">Terrains</a>
        </nav>
      </div>
      <div id="featured-grid">${skeletons(3)}</div>
    </section>

    ${session.isAdmin() ? '' : `<section class="container" aria-label="Publier une annonce">
      <div class="cta-card">
        <h2>Vous vendez ou louez un bien ? Publiez-le avec ses documents.</h2>
        <a class="btn btn--blue btn--lg" href="${href('/publier')}">Publier une annonce ${icon('arrow', 18)}</a>
      </div>
    </section>`}`;
  },

  async mount(ctx, root) {
    const form = root.querySelector('#hero-search');
    fillCommunes(root.querySelector('#hero-city'));
    form?.addEventListener('submit', (event) => {
      event.preventDefault();
      const data = new FormData(form);
      const params = {};
      ['transaction_type', 'city', 'property_type', 'min_bedrooms', 'max_price'].forEach((key) => {
        const value = String(data.get(key) || '').trim();
        if (value) params[key] = value;
      });
      navigate('/annonces', params);
    });

    // Compteur global demandé par le cahier des charges (une seule page suffit).
    api('/properties', { params: { page_size: 1 }, auth: false })
      .then((result) => {
        const counter = root.querySelector('#total-announces');
        if (counter) counter.textContent = ` · ${result.total} annonce(s) publiée(s)`;
      })
      .catch(() => {});

    const grid = root.querySelector('#featured-grid');
    try {
      const result = await api('/properties', { params: { featured: true, page_size: 6 }, auth: false });
      if (!result.items?.length) {
        grid.innerHTML = emptyState(
          'Aucune annonce pour le moment.',
          'Les biens publiés apparaîtront ici dès que des vendeurs les auront ajoutés.',
          `<a class="btn btn--blue" href="${href('/annonces')}">Voir toutes les annonces</a>`,
        );
        return;
      }
      const favorites = await initialFavorites(result.items);
      grid.innerHTML = `<div class="grid-3">${result.items.map((item) => propertyCard(item, favorites[item.id])).join('')}</div>`;
    } catch (error) {
      grid.innerHTML = emptyState('Annonces indisponibles', errorMessage(error));
      toast(errorMessage(error), 'error');
    }
  },
};
