// Cartes de biens — composants partagés accueil / recherche / favoris / similaires.

import { esc, icon, priceLabel, number } from '../core/ui.js';
import { LABELS, DEFAULT_PROPERTY_IMAGE } from '../core/config.js';

export function propertyImage(property) {
  return property?.images?.[0] || DEFAULT_PROPERTY_IMAGE;
}

function badges(property) {
  const transaction = LABELS.transaction[property.transaction_type] || '';
  const acd = property.acd_verified
    ? '<span class="badge badge--blue">' + icon('shield', 14) + ' ACD vérifié</span>'
    : '';
  return `<div class="property-card__labels">
    <span class="badge badge--white">${esc(transaction)}</span>
    ${acd}
  </div>`;
}

function specs(property) {
  const parts = [];
  if (property.bedrooms) parts.push(`${number(property.bedrooms)} ch`);
  if (property.bathrooms) parts.push(`${number(property.bathrooms)} sdb`);
  if (property.area_sqm) parts.push(`${number(property.area_sqm)} m²`);
  return parts.length ? parts.join(' · ') : 'Informations sur demande';
}

export function locationLabel(property) {
  return [property.neighborhood, property.city].filter(Boolean).map(esc).join(', ');
}

export function favoriteButton(property, active = false) {
  return `<button type="button" class="btn btn--outline property-card__fav"
    data-fav="${esc(property.id)}" aria-pressed="${active ? 'true' : 'false'}"
    aria-label="${active ? 'Retirer des favoris' : 'Ajouter aux favoris'}">
    ${icon('heart', 16)} <span>${active ? 'Retirer des favoris' : 'Ajouter aux favoris'}</span>
  </button>`;
}

export function propertyCard(property, active = false) {
  return `<article class="surface property-card">
    <div class="property-card__media">
      <img src="${esc(propertyImage(property))}" alt="${esc(property.title)}" loading="lazy" data-fallback-image>
      ${badges(property)}
    </div>
    <div class="property-card__body">
      <h3 class="property-card__title"><a href="#/annonce/${esc(property.id)}">${esc(property.title)}</a></h3>
      <p class="property-card__where">${locationLabel(property)}</p>
    </div>
    <div class="property-card__foot">
      <span class="property-card__specs">${esc(specs(property))}</span>
      <span class="property-card__price">${esc(priceLabel(property))}</span>
    </div>
    ${favoriteButton(property, active)}
  </article>`;
}

export function propertyRow(property, active = false) {
  return `<article class="property-row">
    <div class="property-row__media">
      <img src="${esc(propertyImage(property))}" alt="${esc(property.title)}" loading="lazy" data-fallback-image>
      <div class="property-row__labels">
        <span class="badge badge--white">${esc(LABELS.transaction[property.transaction_type] || '')}</span>
        ${property.acd_verified ? '<span class="badge badge--blue">' + icon('shield', 14) + ' ACD vérifié</span>' : ''}
      </div>
    </div>
    <div class="property-row__body">
      <h3><a href="#/annonce/${esc(property.id)}">${esc(property.title)}</a></h3>
      <p class="property-row__meta">${locationLabel(property)} · ${esc(specs(property))}</p>
      ${property.acd_number ? `<p class="property-row__meta">ACD n° ${esc(property.acd_number)}</p>` : ''}
      <div class="property-row__bottom">
        <span class="property-row__price">${esc(priceLabel(property))}</span>
        <span style="display:flex;gap:8px;flex-wrap:wrap">
          ${favoriteButton(property, active)}
          <a class="btn btn--sm btn--outline" href="#/annonce/${esc(property.id)}">Voir la fiche</a>
        </span>
      </div>
    </div>
  </article>`;
}

export async function initialFavorites(properties) {
  const { api } = await import('../core/api.js');
  const { isAuthenticated } = await import('../core/session.js');
  const flags = {};
  if (!isAuthenticated() || !properties.length) return flags;
  await Promise.all(properties.map(async (property) => {
    try {
      flags[property.id] = Boolean(await api(`/favorites/check/${property.id}`));
    } catch {
      flags[property.id] = false;
    }
  }));
  return flags;
}
