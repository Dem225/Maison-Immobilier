// Page dédiée, uniquement pour modifier son profil.

import { api } from '../core/api.js';
import * as session from '../core/session.js';
import { navigate } from '../core/router.js';
import { esc, textField, formErrors, errorMessage, toast } from '../core/ui.js';
import { LABELS } from '../core/config.js';

function initials(name) {
  const parts = String(name || '').trim().split(/\s+/).filter(Boolean);
  if (!parts.length) return '?';
  return (parts[0][0] + (parts.length > 1 ? parts[parts.length - 1][0] : '')).toUpperCase();
}

export const profile = {
  title: 'Modifier mon profil — Ivoire Toit',
  auth: true,

  render() {
    const user = session.getUser() || {};
    return `<div class="container profile-page">
      <header class="profile-hero">
        <div class="profile-avatar" id="profile-avatar" aria-hidden="true">${esc(initials(user.full_name))}</div>
        <div class="profile-hero__text">
          <span class="eyebrow">Espace client</span>
          <h1 class="profile-hero__title">Modifier mon profil</h1>
          <p class="profile-hero__sub" id="profile-sub">
            <span id="profile-sub-name">${esc(user.full_name || '')}</span>
            <span class="profile-role" id="profile-role">${esc(LABELS.role[user.role] || 'Mon espace')}</span>
          </p>
        </div>
      </header>

      <section class="profile-card" aria-label="Modifier mon profil">
        <form class="profile-form" id="profile-form" novalidate>
          <div class="profile-form__grid">
            ${textField({ label: 'Nom complet', name: 'full_name', value: user.full_name || '', required: true })}
            ${textField({ label: 'Adresse email', name: 'email', type: 'email', value: user.email || '', required: true })}
            ${textField({ label: 'Téléphone', name: 'phone', value: user.phone || '', placeholder: '+225 …' })}
            <hr class="divider profile-form__divider">
            ${textField({ label: 'Nouveau mot de passe (facultatif)', name: 'password', type: 'password', placeholder: '8 caractères minimum', attrs: 'autocomplete="new-password"' })}
          </div>
          <div class="form-error" id="profile-error" hidden></div>
          <button class="btn btn--blue profile-submit" type="submit">Enregistrer les modifications</button>
        </form>
      </section>
    </div>`;
  },

  async mount(ctx, root) {
    const form = root.querySelector('#profile-form');

    function paintHeader(user) {
      const avatar = root.querySelector('#profile-avatar');
      if (avatar) avatar.textContent = initials(user.full_name);
      const nameEl = root.querySelector('#profile-sub-name');
      if (nameEl) nameEl.textContent = user.full_name || '';
      const roleEl = root.querySelector('#profile-role');
      if (roleEl) roleEl.textContent = LABELS.role[user.role] || 'Mon espace';
    }

    // Remplir avec les données fraîches de l'API, pas seulement le cache local.
    try {
      const fresh = await api('/auth/me');
      session.setUser(fresh);
      form.elements.full_name.value = fresh.full_name || '';
      form.elements.email.value = fresh.email || '';
      form.elements.phone.value = fresh.phone || '';
      paintHeader(fresh);
      const accountLink = document.querySelector('.header-actions a[href="#/compte"]');
      if (accountLink) accountLink.textContent = (fresh.full_name || 'Compte').split(' ')[0];
    } catch (error) {
      if (error?.status === 401) {
        session.clear();
        navigate('/connexion', { next: '/modifier-profil' }, { replace: true });
        return;
      }
    }

    form.addEventListener('submit', async (event) => {
      event.preventDefault();
      const errorBox = root.querySelector('#profile-error');
      errorBox.hidden = true;
      formErrors(form, null);
      const data = new FormData(form);
      const body = {
        full_name: String(data.get('full_name')).trim(),
        email: String(data.get('email')).trim(),
        phone: String(data.get('phone') || '').trim(),
      };
      const password = String(data.get('password') || '');
      if (password) body.password = password;
      try {
        const user = await api('/users/me', { method: 'PATCH', body });
        session.setUser(user);
        paintHeader(user);
        toast('Profil mis à jour.', 'success');
      } catch (error) {
        formErrors(form, error);
        errorBox.textContent = errorMessage(error);
        errorBox.hidden = false;
      }
    });
  },
};
