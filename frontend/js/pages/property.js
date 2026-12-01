// Fiche détaillée d'un bien : galerie, certification, contact, similaires.

import { api } from '../core/api.js';
import { href } from '../core/router.js';
import { esc, icon, priceLabel, dateFr, number, emptyState, errorMessage } from '../core/ui.js';
import { LABELS, DEFAULT_PROPERTY_IMAGE } from '../core/config.js';
import { canManage, isAuthenticated } from '../core/session.js';
import { propertyCard, initialFavorites, propertyImage, favoriteButton } from './cards.js';

function specs(property) {
  const items = [
    property.bedrooms ? `${icon('bed', 16)} ${number(property.bedrooms)} ${property.bedrooms > 1 ? 'chambres' : 'chambre'}` : null,
    property.bathrooms ? `${icon('bath', 16)} ${number(property.bathrooms)} ${property.bathrooms > 1 ? 'salles de bain' : 'salle de bain'}` : null,
    property.area_sqm ? `${icon('area', 16)} ${number(property.area_sqm)} m²` : null,
  ].filter(Boolean);
  return `<div class="detail-specs">${items.join('')}</div>`;
}

export const propertyPage = {
  title: 'Fiche du bien — Ivoire Toit',
  auth: false,

  render() {
    return `<div class="container"><div id="property-content">${'<div class="skeleton" style="height:520px"></div>'}</div></div>`;
  },

  async mount(ctx, root) {
    const target = root.querySelector('#property-content');
    const id = ctx.params.id;
    try {
      const property = await api(`/properties/${encodeURIComponent(id)}`, { auth: false });
      document.title = `${property.title} — Ivoire Toit`;
      let active = false;
      if (isAuthenticated()) {
        try { active = Boolean(await api(`/favorites/check/${property.id}`)); } catch { active = false; }
      }

      const images = property.images?.length ? property.images : [DEFAULT_PROPERTY_IMAGE];
      const ownerId = property.owner?.id;
      const contactHref = ownerId
        ? href('/messages', { property_id: property.id, receiver_id: ownerId })
        : href('/messages');
      const similar = await api(`/properties/${encodeURIComponent(id)}/similar`, { auth: false }).catch(() => []);

      const typeLabel = esc(LABELS.propertyType[property.property_type] || 'Bien');
      const transactionLabel = esc(LABELS.transaction[property.transaction_type] || '');
      const location = esc([property.neighborhood, property.city].filter(Boolean).join(', '));

      target.innerHTML = `
        <header class="page-head detail-head">
          <span class="eyebrow">${typeLabel}${transactionLabel ? ` · ${transactionLabel}` : ''}</span>
          <h1 class="detail-title">${esc(property.title)}</h1>
          ${location || property.created_at ? `<p class="detail-meta">${[location, `Publié le ${esc(dateFr(property.created_at))}`].filter(Boolean).join(' · ')}</p>` : ''}
        </header>

        <div class="detail-grid">
          <div class="detail-main">
            <img id="gallery-main" class="gallery__main" src="${esc(propertyImage(property))}" alt="${esc(property.title)}" data-fallback-image>
            ${images.length > 1 ? `<div class="gallery__thumbs">${images.map((src, index) => `<img src="${esc(src)}" alt="Vue ${index + 1} du bien" data-gallery-src="${esc(src)}" class="${index === 0 ? 'is-active' : ''}" data-fallback-image>`).join('')}</div>` : ''}
          </div>
          <aside class="surface detail-aside">
            <p class="detail-price">${esc(priceLabel(property))}</p>
            <div class="detail-badges">
              ${property.acd_verified ? `<span class="badge badge--blue">${icon('shield', 14)} ACD vérifié</span>` : ''}
              ${property.acd_number ? `<span class="badge badge--white">ACD n° ${esc(property.acd_number)}</span>` : ''}
            </div>
            ${specs(property)}
            <div class="detail-owner">
              <strong>Annonceur</strong><br>
              <span class="text-muted">${esc(property.owner?.full_name || 'Vendeur identifié sur la plateforme')}</span>
              ${property.owner?.phone ? `<br><span class="text-muted">${esc(property.owner.phone)}</span>` : ''}
            </div>
            <div class="detail-actions">
              <a class="btn btn--blue btn--block" href="${esc(contactHref)}">${icon('arrow', 16)} Contacter l'annonceur</a>
              ${favoriteButton(property, active)}
              ${canManage(property) ? `<a class="btn btn--outline btn--block" href="${href(`/publier/${property.id}`)}">Modifier l'annonce</a>` : ''}
            </div>
          </aside>
        </div>

        <section class="detail-block section">
          <h2>Description du bien</h2>
          <p class="lead">${esc(property.description || 'Aucune description détaillée fournie pour cette annonce.')}</p>
        </section>

        ${property.amenities?.length ? `<section class="detail-block">
          <h2>Équipements</h2>
          <ul class="amenity-list">${property.amenities.map((item) => `<li>${esc(item)}</li>`).join('')}</ul>
        </section>` : ''}

        ${similar.length ? `<section class="detail-block section">
          <h2>Biens similaires</h2>
          <div class="grid-3">${similar.map((item) => propertyCard(item)).join('')}</div>
        </section>` : ''}`;

      target.querySelectorAll('[data-gallery-src]').forEach((thumb) => {
        thumb.addEventListener('click', () => {
          const main = target.querySelector('#gallery-main');
          main.src = thumb.dataset.gallerySrc;
          target.querySelectorAll('[data-gallery-src]').forEach((node) => node.classList.remove('is-active'));
          thumb.classList.add('is-active');
        });
      });
    } catch (error) {
      target.innerHTML = emptyState('Annonce introuvable', errorMessage(error), `<a class="btn btn--blue" href="${href('/annonces')}">Retour aux annonces</a>`);
    }
  },
};
