// Connexion, inscription, vérification d'email, mot de passe oublié.

import { api } from '../core/api.js';
import * as session from '../core/session.js';
import { navigate, href } from '../core/router.js';
import { esc, icon, textField, formErrors, errorMessage, toast } from '../core/ui.js';

function authIntro(title, text, items) {
  return `<div class="auth-intro">
    <span class="eyebrow">Espace personnel</span>
    <h1>${esc(title)}</h1>
    <p>${esc(text)}</p>
    <ul class="auth-aside">${items.map((item) => `<li>${esc(item)}</li>`).join('')}</ul>
  </div>`;
}

function googleSlot() {
  return `<div id="google-slot">
    <div class="or-line">ou</div>
    <button type="button" class="btn google-btn" id="google-btn" disabled>Continuer avec Google</button>
    <p class="field-hint" id="google-hint">Vérification de la disponibilité…</p>
  </div>`;
}

async function loadGoogle(root) {
  const button = root.querySelector('#google-btn');
  const hint = root.querySelector('#google-hint');
  if (!button) return;
  try {
    const { url } = await api('/auth/google/url', { auth: false });
    button.disabled = false;
    button.addEventListener('click', () => { window.location.href = url; });
    hint.textContent = 'Connexion sécurisée via votre compte Google.';
  } catch {
    button.disabled = true;
    hint.textContent = 'Connexion Google non configurée sur ce serveur.';
  }
}

async function completeLogin(root, response, next) {
  session.setTokens(response);
  try {
    session.setUser(await api('/auth/me'));
  } catch {
    session.clear();
    throw new Error('Impossible de charger votre profil. Réessayez.');
  }
  toast('Bienvenue sur Ivoire Toit.', 'success');
  navigate(next && next.startsWith('/') ? next : '/compte', {}, { replace: true });
}

export const login = {
  title: 'Se connecter — Ivoire Toit',
  auth: false,
  notAuthed: true,

  render(ctx) {
    return `<div class="container auth-page"><div class="auth-layout">
      ${authIntro('Heureux de vous revoir.', 'Connectez-vous pour retrouver vos favoris, vos messages et vos annonces.', [
        'Recherche et mise en relation directe',
        'Annonces avec numéro d’ACD affiché',
        'Suivi de vos estimations en un seul endroit',
      ])}
      <section class="auth-card">
        <h2>Se connecter</h2>
        <p>Saisissez vos identifiants pour continuer.</p>
        <form id="login-form" novalidate>
          ${textField({ label: 'Adresse email', name: 'email', type: 'email', placeholder: 'vous@exemple.ci', required: true })}
          ${textField({ label: 'Mot de passe', name: 'password', type: 'password', placeholder: 'Votre mot de passe', required: true })}
          <div class="form-error" id="login-error" hidden></div>
          <button class="btn btn--blue btn--block" type="submit">Se connecter</button>
        </form>
        ${googleSlot()}
        <div class="auth-links">
          <a href="${href('/inscription', ctx.query.next ? { next: ctx.query.next } : {})}">Créer un compte</a>
          <a href="${href('/mot-de-passe-oublie')}">Mot de passe oublié ?</a>
        </div>
      </section>
    </div></div>`;
  },

  async mount(ctx, root) {
    loadGoogle(root);
    const form = root.querySelector('#login-form');
    const errorBox = root.querySelector('#login-error');
    form.addEventListener('submit', async (event) => {
      event.preventDefault();
      errorBox.hidden = true;
      formErrors(form, null);
      const data = new FormData(form);
      try {
        const response = await api('/auth/login', {
          method: 'POST',
          auth: false,
          body: { email: String(data.get('email')).trim(), password: String(data.get('password')) },
        });
        await completeLogin(root, response, ctx.query.next);
      } catch (error) {
        if (error.status === 403 && /vérif/i.test(error.message)) {
          toast('Vérifiez votre email avant de vous connecter.', 'error');
          navigate('/verifier-email', { email: String(data.get('email')).trim() });
          return;
        }
        errorBox.textContent = errorMessage(error);
        errorBox.hidden = false;
      }
    });
  },
};

export const register = {
  title: 'Créer un compte — Ivoire Toit',
  auth: false,
  notAuthed: true,

  render() {
    return `<div class="container auth-page"><div class="auth-layout">
      ${authIntro('Rejoignez Ivoire Toit.', 'Publiez une annonce ou trouvez un bien dont le titre a été contrôlé.', [
        'Inscription en moins de deux minutes',
        'Vérification par code à 6 chiffres ou par lien',
        'Aucune donnée de démonstration requise',
      ])}
      <section class="auth-card">
        <h2>Créer un compte</h2>
        <p>Choisissez votre profil, puis vérifiez votre email.</p>
        <div class="role-choice" role="group" aria-label="Type de compte">
          <button type="button" class="role-option" data-role="buyer" aria-pressed="true"><strong>Acheteur</strong>Je cherche un bien</button>
          <button type="button" class="role-option" data-role="seller" aria-pressed="false"><strong>Vendeur</strong>Je publie une annonce</button>
        </div>
        <form id="register-form" novalidate>
          ${textField({ label: 'Nom complet', name: 'full_name', placeholder: 'Prénom et nom', required: true })}
          ${textField({ label: 'Adresse email', name: 'email', type: 'email', placeholder: 'vous@exemple.ci', required: true })}
          ${textField({ label: 'Téléphone (facultatif)', name: 'phone', placeholder: '+225 …' })}
          ${textField({ label: 'Mot de passe', name: 'password', type: 'password', placeholder: '8 caractères minimum', required: true, hint: '8 caractères minimum' })}
          ${textField({ label: 'Confirmer le mot de passe', name: 'confirm', type: 'password', placeholder: 'Répétez le mot de passe', required: true })}
          <div class="form-error" id="register-error" hidden></div>
          <button class="btn btn--blue btn--block" type="submit">Créer mon compte</button>
        </form>
        <div class="auth-links"><a href="${href('/conditions')}">Conditions d'utilisation</a><a href="${href('/confidentialité')}">Confidentialité</a></div>
      </section>
    </div></div>`;
  },

  async mount(ctx, root) {
    let role = 'buyer';
    root.querySelectorAll('[data-role]').forEach((button) => {
      button.addEventListener('click', () => {
        role = button.dataset.role;
        root.querySelectorAll('[data-role]').forEach((node) => node.setAttribute('aria-pressed', String(node === button)));
      });
    });
    const form = root.querySelector('#register-form');
    const errorBox = root.querySelector('#register-error');
    form.addEventListener('submit', async (event) => {
      event.preventDefault();
      errorBox.hidden = true;
      formErrors(form, null);
      const data = new FormData(form);
      if (data.get('password') !== data.get('confirm')) {
        errorBox.textContent = 'Les mots de passe ne correspondent pas.';
        errorBox.hidden = false;
        return;
      }
      const email = String(data.get('email')).trim();
      try {
        const result = await api('/auth/register', {
          method: 'POST',
          auth: false,
          body: {
            email,
            full_name: String(data.get('full_name')).trim(),
            phone: String(data.get('phone') || '').trim() || undefined,
            password: String(data.get('password')),
            role,
          },
        });
        const dev = result.dev_code
          ? `<div class="dev-box">Mode développement — code de vérification : <code>${esc(result.dev_code)}</code><br>Lien : <a href="${esc(result.dev_link || '')}">${esc(result.dev_link || '')}</a></div>`
          : '<p class="field-hint">Un email de vérification vous a été envoyé.</p>';
        form.outerHTML = `<div class="form-success">Compte créé. Vérifiez votre email pour activer la connexion.</div>${dev}
          <a class="btn btn--blue btn--block" style="margin-top:18px" href="${href('/verifier-email', { email })}">Vérifier mon email</a>`;
        toast('Compte créé. Vérifiez votre email.', 'success');
      } catch (error) {
        formErrors(form, error);
        errorBox.textContent = errorMessage(error);
        errorBox.hidden = false;
      }
    });
  },
};

export const verifyEmail = {
  title: 'Vérifier mon email — Ivoire Toit',
  auth: false,

  render(ctx) {
    return `<div class="container auth-page"><div class="form-narrow">
      <span class="eyebrow">Activation du compte</span>
      <h1 style="font-size:44px;margin:20px 0 12px">Vérifiez votre email</h1>
      <p class="lead">Utilisez le lien reçu par email ou saisissez le code à 6 chiffres.</p>
      <div class="auth-card" style="margin-top:28px">
        <div id="verify-result"></div>
        <div class="verify-tabs">
          <button type="button" class="pill is-active" data-tab="link">Par lien</button>
          <button type="button" class="pill" data-tab="code">Par code</button>
        </div>
        <div data-panel="link">
          <p class="lead" id="link-status">${ctx.query.token ? 'Vérification du lien en cours…' : 'Ouvrez le lien envoyé à votre adresse email. Le lien est valable 24 heures.'}</p>
        </div>
        <div data-panel="code" hidden>
          <form id="code-form" novalidate>
            ${textField({ label: 'Adresse email', name: 'email', type: 'email', value: ctx.query.email || '', required: true })}
            ${textField({ label: 'Code à 6 chiffres', name: 'code', value: '', required: true, attrs: 'class="code-input" inputmode="numeric" maxlength="6" pattern="[0-9]{6}"' })}
            <div class="form-error" id="code-error" hidden></div>
            <button class="btn btn--blue btn--block" type="submit">Vérifier le code</button>
          </form>
          <button type="button" class="resend" id="resend-btn">Renvoyer le code et le lien</button>
          <div id="resend-result"></div>
        </div>
      </div>
      <div class="auth-links"><a href="${href('/connexion')}">Retour à la connexion</a></div>
    </div></div>`;
  },

  async mount(ctx, root) {
    root.querySelectorAll('[data-tab]').forEach((button) => {
      button.addEventListener('click', () => {
        root.querySelectorAll('[data-tab]').forEach((node) => node.classList.toggle('is-active', node === button));
        root.querySelectorAll('[data-panel]').forEach((panel) => {
          panel.hidden = panel.dataset.panel !== button.dataset.tab;
        });
      });
    });

    const result = root.querySelector('#verify-result');
    if (ctx.query.token) {
      try {
        const answer = await api(`/auth/verify-email?token=${encodeURIComponent(ctx.query.token)}`, { auth: false });
        result.innerHTML = `<div class="form-success">${esc(answer.message || 'Email vérifié.')}</div>
          <a class="btn btn--blue btn--block" style="margin-top:18px" href="${href('/connexion')}">Se connecter</a>`;
        root.querySelector('#link-status').textContent = 'Email vérifié avec succès.';
      } catch (error) {
        root.querySelector('#link-status').textContent = errorMessage(error);
      }
    }

    const form = root.querySelector('#code-form');
    form.addEventListener('submit', async (event) => {
      event.preventDefault();
      const errorBox = root.querySelector('#code-error');
      errorBox.hidden = true;
      const data = new FormData(form);
      try {
        const answer = await api('/auth/verify-code', {
          method: 'POST',
          auth: false,
          body: { email: String(data.get('email')).trim(), code: String(data.get('code')).trim() },
        });
        form.outerHTML = `<div class="form-success">${esc(answer.message || 'Email vérifié.')}</div>
          <a class="btn btn--blue btn--block" style="margin-top:18px" href="${href('/connexion')}">Se connecter</a>`;
        toast('Email vérifié. Vous pouvez vous connecter.', 'success');
      } catch (error) {
        errorBox.textContent = errorMessage(error);
        errorBox.hidden = false;
      }
    });

    root.querySelector('#resend-btn')?.addEventListener('click', async () => {
      const email = String(new FormData(form).get('email') || ctx.query.email || '');
      if (!email) { toast('Saisissez votre adresse email.', 'error'); return; }
      try {
        const answer = await api('/auth/resend-verification', { method: 'POST', auth: false, body: { email } });
        root.querySelector('#resend-result').innerHTML = `<div class="dev-box">${esc(answer.message)}${answer.dev_code ? `<br>Code : <code>${esc(answer.dev_code)}</code>` : ''}</div>`;
      } catch (error) {
        toast(errorMessage(error), 'error');
      }
    });
  },
};

export const forgotPassword = {
  title: 'Mot de passe oublié — Ivoire Toit',
  auth: false,

  render(ctx) {
    const resetting = Boolean(ctx.query.token);
    return `<div class="container auth-page"><div class="form-narrow">
      <span class="eyebrow">Récupération d'accès</span>
      <h1 style="font-size:44px;margin:20px 0 12px">${resetting ? 'Définir un nouveau mot de passe' : 'Mot de passe oublié ?'}</h1>
      <p class="lead">${resetting ? 'Choisissez un nouveau mot de passe, puis connectez-vous.' : 'Nous enverrons un lien de réinitialisation à votre adresse email.'}</p>
      <div class="auth-card" style="margin-top:28px">
        ${resetting ? `
          <form id="reset-form" novalidate>
            <input type="hidden" name="token" value="${esc(ctx.query.token)}">
            ${textField({ label: 'Nouveau mot de passe', name: 'new_password', type: 'password', required: true, placeholder: '8 caractères minimum' })}
            <div class="form-error" id="reset-error" hidden></div>
            <button class="btn btn--blue btn--block" type="submit">Modifier le mot de passe</button>
          </form>` : `
          <form id="forgot-form" novalidate>
            ${textField({ label: 'Adresse email', name: 'email', type: 'email', required: true, placeholder: 'vous@exemple.ci' })}
            <div class="form-error" id="forgot-error" hidden></div>
            <button class="btn btn--blue btn--block" type="submit">Envoyer le lien</button>
          </form>
          <div id="forgot-result"></div>`}
      </div>
      <div class="auth-links"><a href="${href('/connexion')}">Retour à la connexion</a></div>
    </div></div>`;
  },

  async mount(ctx, root) {
    const resetForm = root.querySelector('#reset-form');
    if (resetForm) {
      resetForm.addEventListener('submit', async (event) => {
        event.preventDefault();
        const data = new FormData(resetForm);
        try {
          const answer = await api('/auth/reset-password', {
            method: 'POST', auth: false,
            body: { token: String(data.get('token')), new_password: String(data.get('new_password')) },
          });
          resetForm.outerHTML = `<div class="form-success">${esc(answer.message || 'Mot de passe modifié.')}</div>
            <a class="btn btn--blue btn--block" style="margin-top:18px" href="${href('/connexion')}">Se connecter</a>`;
        } catch (error) {
          const box = root.querySelector('#reset-error');
          box.textContent = errorMessage(error);
          box.hidden = false;
        }
      });
      return;
    }

    const form = root.querySelector('#forgot-form');
    form.addEventListener('submit', async (event) => {
      event.preventDefault();
      const email = String(new FormData(form).get('email')).trim();
      try {
        const answer = await api('/auth/forgot-password', { method: 'POST', auth: false, body: { email } });
        root.querySelector('#forgot-result').innerHTML = `<div class="form-success" style="margin-top:18px">${esc(answer.message)}</div>
          ${answer.dev_link ? `<div class="dev-box">Lien de développement : <a href="${esc(answer.dev_link)}">${esc(answer.dev_link)}</a></div>` : ''}`;
        toast('Lien envoyé si ce compte existe.', 'success');
      } catch (error) {
        const box = root.querySelector('#forgot-error');
        box.textContent = errorMessage(error);
        box.hidden = false;
      }
    });
  },
};
