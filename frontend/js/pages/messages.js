// Messagerie interne : reçus / envoyés, lecture, réponse, nouveau message.

import { api } from '../core/api.js';
import * as session from '../core/session.js';
import { esc, textField, textareaField, dateFr, emptyState, errorMessage, toast } from '../core/ui.js';

export const messages = {
  title: 'Mes messages — Ivoire Toit',
  auth: true,

  render(ctx) {
    return `<div class="container">
      <header class="page-head" style="padding-bottom:24px">
        <span class="eyebrow">Échanges</span>
        <h1 style="margin-top:18px">Mes messages <span id="unread-count" class="badge badge--blue"></span></h1>
        <p>Contactez directement un annonceur, sans intermédiaire.</p>
      </header>
      <div class="messages-layout">
        <section class="surface surface--pad">
          <div class="tabs" role="tablist">
            <button class="tab is-active" data-folder="inbox" type="button" role="tab" aria-selected="true">Reçus</button>
            <button class="tab" data-folder="sent" type="button" role="tab" aria-selected="false">Envoyés</button>
          </div>
          <div id="message-list" class="message-list"><p class="lead">Chargement…</p></div>
        </section>
        <section class="surface message-detail" id="message-detail">
          <p class="lead">Sélectionnez un message pour le lire.</p>
        </section>
      </div>
      <section class="surface surface--pad section" aria-labelledby="compose-title">
        <h2 id="compose-title" style="font-size:24px;margin-bottom:18px">Écrire un message</h2>
        <form id="compose-form" class="form-grid" novalidate>
          <input type="hidden" name="property_id" value="${esc(ctx.query.property_id || '')}">
          <input type="hidden" name="receiver_id" value="${esc(ctx.query.receiver_id || '')}">
          ${textField({ label: 'Email du destinataire', name: 'receiver_email', type: 'email', placeholder: 'email@exemple.ci', attrs: 'list="recipient-emails" autocomplete="off"', hint: 'Choisissez un email proposé ou saisissez celui d’un annonceur.' })}
          <datalist id="recipient-emails"></datalist>
          ${textField({ label: 'Objet (facultatif)', name: 'subject', placeholder: 'Au sujet d’un bien' })}
          ${textareaField({ label: 'Votre message', name: 'body', placeholder: 'Bonjour, votre annonce m’intéresse…', required: true })}
          <div class="form-error" id="compose-error" hidden></div>
          <button class="btn btn--blue" type="submit" style="justify-self:start">Envoyer le message</button>
        </form>
      </section>
    </div>`;
  },

  async mount(ctx, root) {
    const list = root.querySelector('#message-list');
    const detail = root.querySelector('#message-detail');
    let folder = 'inbox';
    let current = null;

    const form = root.querySelector('#compose-form');
    const emailInput = form.elements.receiver_email;
    const datalist = root.querySelector('#recipient-emails');
    const directory = new Map();

    function addRecipient(person) {
      const id = Number(person?.id);
      const email = String(person?.email || '').trim().toLowerCase();
      if (!id || !email || directory.has(id)) return;
      directory.set(id, { id, email, name: person.full_name || '' });
    }

    function renderDirectory() {
      datalist.innerHTML = [...directory.values()]
        .map((entry) => `<option value="${esc(entry.email)}">${esc(entry.name)}</option>`)
        .join('');
    }

    function selectRecipient(id, name = '') {
      const entry = directory.get(Number(id));
      form.elements.receiver_id.value = entry ? entry.id : (id || '');
      emailInput.value = entry?.email || '';
      emailInput.placeholder = entry || !id
        ? 'email@exemple.ci'
        : `Réponse à ${name || 'ce membre'} — email non renseigné`;
    }

    async function loadDirectory() {
      try {
        let page = 1;
        while (true) {
          const data = await api('/properties', { params: { page, page_size: 50 } });
          (data.items || []).forEach((item) => addRecipient(item.owner));
          if (!data.pages || page >= data.pages) break;
          page += 1;
        }
      } catch { /* annuaire facultatif */ }
      if (session.isAdmin()) {
        try {
          let skip = 0;
          while (true) {
            const users = await api('/users', { params: { skip, limit: 50 } }) || [];
            users.forEach(addRecipient);
            if (users.length < 50) break;
            skip += 50;
          }
        } catch { /* annuaire administrateur facultatif */ }
      }
      if (ctx.query.property_id) {
        try {
          const property = await api(`/properties/${ctx.query.property_id}`, { auth: false });
          addRecipient(property.owner);
        } catch { /* bien indisponible */ }
      }
      renderDirectory();
      if (form.elements.receiver_id.value) selectRecipient(form.elements.receiver_id.value);
    }

    async function loadCount() {
      try {
        const count = await api('/messages/unread-count');
        root.querySelector('#unread-count').textContent = count ? `${count} non lu(s)` : '';
      } catch { /* silencieux */ }
    }

    async function open(message) {
      current = message;
      const other = folder === 'sent' ? message.receiver : message.sender;
      detail.innerHTML = `<h2>${esc(message.subject || '(Sans objet)')}</h2>
        <p class="text-muted">${esc(other?.full_name || 'Utilisateur')} · ${esc(dateFr(message.created_at))}</p>
        ${message.property_id ? `<p><a class="text-accent" href="#/annonce/${esc(message.property_id)}">Voir l'annonce associée</a></p>` : ''}
        <div class="message-detail__body">${esc(message.body)}</div>
        <button class="btn btn--outline" id="reply-btn" type="button">Répondre</button>`;
      detail.querySelector('#reply-btn').addEventListener('click', () => {
        const form = root.querySelector('#compose-form');
        selectRecipient(other?.id, other?.full_name);
        form.elements.subject.value = message.subject?.startsWith('Re:') ? message.subject : `Re: ${message.subject || 'Votre message'}`;
        form.elements.body.value = '';
        form.scrollIntoView({ behavior: 'smooth', block: 'center' });
        form.elements.body.focus();
      });
      if (folder === 'inbox' && !message.is_read) {
        try {
          const answer = await api(`/messages/${message.id}/read`, { method: 'PATCH' });
          message.is_read = true;
          await loadCount();
          renderList(await api('/messages', { params: { folder } }));
        } catch { /* lecture autorisée uniquement au destinataire */ }
      }
    }

    function renderList(rows) {
      if (!rows.length) {
        list.innerHTML = emptyState('Aucun message', folder === 'sent' ? 'Vous n’avez pas encore envoyé de message.' : 'Votre boîte de réception est vide.');
        return;
      }
      list.innerHTML = rows.map((message) => {
        const other = folder === 'sent' ? message.receiver : message.sender;
        return `<button type="button" class="message-item ${current?.id === message.id ? 'is-active' : ''}" data-message="${esc(message.id)}">
          <strong>${!message.is_read && folder === 'inbox' ? '<span class="unread-dot"></span>' : ''}${esc(other?.full_name || 'Utilisateur')}</strong>
          <span>${esc(message.subject || '(Sans objet)')}</span>
          <span>${esc(dateFr(message.created_at))}</span>
        </button>`;
      }).join('');
      list.querySelectorAll('[data-message]').forEach((button) => {
        button.addEventListener('click', () => {
          const message = rows.find((item) => String(item.id) === button.dataset.message);
          if (message) open(message);
        });
      });
    }

    async function loadFolder() {
      try {
        const rows = await api('/messages', { params: { folder } });
        renderList(rows);
        if (rows.length) await open(rows[0]);
        else detail.innerHTML = '<p class="lead">Aucun message à afficher.</p>';
      } catch (error) {
        list.innerHTML = emptyState('Messages indisponibles', errorMessage(error));
      }
    }

    root.querySelectorAll('[data-folder]').forEach((button) => {
      button.addEventListener('click', () => {
        folder = button.dataset.folder;
        current = null;
        root.querySelectorAll('[data-folder]').forEach((node) => {
          const active = node === button;
          node.classList.toggle('is-active', active);
          node.setAttribute('aria-selected', String(active));
        });
        loadFolder();
      });
    });

    if (ctx.query.property_id) {
      api(`/properties/${ctx.query.property_id}`, { auth: false })
        .then((property) => { if (!form.elements.subject.value) form.elements.subject.value = `Au sujet de ${property.title}`; })
        .catch(() => {});
    }
    form.addEventListener('submit', async (event) => {
      event.preventDefault();
      const errorBox = root.querySelector('#compose-error');
      errorBox.hidden = true;
      const data = new FormData(form);
      const email = String(data.get('receiver_email') || '').trim().toLowerCase();
      let receiverId = Number(data.get('receiver_id'));
      if (email) {
        const found = [...directory.values()].find((entry) => entry.email === email);
        if (!found) {
          errorBox.textContent = 'Email du destinataire inconnu. Choisissez un email proposé dans la liste.';
          errorBox.hidden = false;
          return;
        }
        receiverId = found.id;
        form.elements.receiver_id.value = String(found.id);
      } else if (!receiverId) {
        errorBox.textContent = 'Saisissez l’email du destinataire.';
        errorBox.hidden = false;
        return;
      }
      const body = {
        receiver_id: receiverId,
        subject: String(data.get('subject') || '').trim() || undefined,
        body: String(data.get('body')).trim(),
      };
      const propertyId = String(data.get('property_id') || '');
      if (propertyId) body.property_id = Number(propertyId);
      try {
        await api('/messages', { method: 'POST', body });
        form.reset();
        toast('Message envoyé.', 'success');
        await loadCount();
        await loadFolder();
      } catch (error) {
        errorBox.textContent = errorMessage(error);
        errorBox.hidden = false;
      }
    });

    await loadDirectory();
    await loadCount();
    await loadFolder();
  },
};
