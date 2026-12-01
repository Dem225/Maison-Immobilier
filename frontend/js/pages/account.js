// Espace client : raccourcis, tableau de bord, estimations, déconnexion.
// La modification du profil vit sur une page dédiée : /modifier-profil.

import { api } from '../core/api.js';
import * as session from '../core/session.js';
import { navigate, href } from '../core/router.js';
import { esc, money, dateFr, errorMessage, toast } from '../core/ui.js';
import { LABELS } from '../core/config.js';
import { renderClientDashboard, mountClientDashboard } from './account-dashboard.js';

export const account = {
  title: 'Mon compte — Ivoire Toit',
  auth: true,

  render() {
    const user = session.getUser() || {};
    const links = [
      `<a class="btn btn--outline" href="${href('/favoris')}">Mes favoris</a>`,
      `<a class="btn btn--outline" href="${href('/messages')}">Mes messages</a>`,
      `<a class="btn btn--outline" href="${href('/estimer')}">Estimer un bien</a>`,
    ];
    if (session.canPublish()) links.push(`<a class="btn btn--blue" href="${href('/publier')}">Publier une annonce</a>`);
    links.push(`<a class="btn btn--outline" href="${href('/modifier-profil')}">Modifier mon profil</a>`);
    if (session.isAdmin()) links.push(`<a class="btn btn--outline" href="${href('/admin')}">Administration</a>`);

    return `<div class="container">
      <header class="page-head account-head" style="padding-bottom:24px">
        <div>
          <span class="eyebrow">${esc(LABELS.role[user.role] || 'Mon espace')}</span>
          <h1 style="margin-top:18px">Bonjour ${esc((user.full_name || '').split(' ')[0] || '')}</h1>
          <p>${esc(user.email || '')} · Membre depuis le ${esc(dateFr(user.created_at))}</p>
        </div>
        <button class="btn btn--outline" id="logout-btn">Se déconnecter</button>
      </header>
      <nav class="account-links" aria-label="Raccourcis">${links.join('')}</nav>

      ${renderClientDashboard(user)}

      <section class="surface surface--pad">
        <h2 style="font-size:26px;margin-bottom:22px">Mes estimations</h2>
        <div id="my-estimates" class="list-rows"><p class="lead">Chargement…</p></div>
      </section>
    </div>`;
  },

  async mount(ctx, root) {
    // Le profil affiché doit venir de l'API et non du seul cache local.
    let activeUser = session.getUser() || {};
    try {
      const fresh = await api('/auth/me');
      session.setUser(fresh);
      activeUser = fresh;
      const accountLink = document.querySelector('.header-actions a[href="#/compte"]');
      if (accountLink) accountLink.textContent = (fresh.full_name || 'Compte').split(' ')[0];
    } catch (error) {
      if (error?.status === 401) {
        session.clear();
        navigate('/connexion', { next: '/compte' }, { replace: true });
        return;
      }
    }

    await mountClientDashboard(root, activeUser);

    root.querySelector('#logout-btn').addEventListener('click', () => {
      session.clear();
      toast('Vous êtes déconnecté.', 'success');
      navigate('/', {}, { replace: true });
    });

    const list = root.querySelector('#my-estimates');
    try {
      const rows = await api('/evaluations/me');
      if (!rows.length) {
        list.innerHTML = `<p class="lead">Aucune estimation enregistrée. <a class="text-accent" href="${href('/estimer')}">Estimer un bien</a>.</p>`;
        return;
      }
      list.innerHTML = rows.map((row) => `<div class="list-row">
        <div>
          <div class="list-row__title">${esc(row.city)}${row.neighborhood ? ` · ${esc(row.neighborhood)}` : ''}</div>
          <div class="list-row__meta">${esc(LABELS.propertyType[row.property_type] || '')} · ${esc(numberArea(row.area_sqm))} · ${esc(dateFr(row.created_at))}</div>
        </div>
        <div style="text-align:right">
          <strong>${esc(money(row.estimated_value))}</strong>
          <div class="list-row__meta">${esc(row.status)}</div>
        </div>
      </div>`).join('');
    } catch (error) {
      list.innerHTML = `<p class="lead">${esc(errorMessage(error))}</p>`;
    }
  },
};

function numberArea(value) {
  return value ? `${new Intl.NumberFormat('fr-FR').format(value)} m²` : 'Surface non précisée';
}
