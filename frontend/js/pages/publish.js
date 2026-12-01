// Publication et modification d'une annonce, avec téléversement d'images.

import { api, uploadFile } from '../core/api.js';
import { navigate, href } from '../core/router.js';
import { esc, icon, textField, textareaField, selectField, checkboxField, formErrors, errorMessage, toast } from '../core/ui.js';
import { LABELS, PROPERTY_TYPES, TRANSACTION_TYPES, AMENITIES } from '../core/config.js';
import { fillCommunes } from '../data/communes.js';
import { canManage } from '../core/session.js';

export const publish = {
  title: 'Publier une annonce — Ivoire Toit',
  auth: true,
  role: 'publisher',

  render(ctx) {
    const editing = Boolean(ctx.params.id);
    return `<div class="container">
      <header class="page-head" style="padding-bottom:32px">
        <span class="eyebrow">${editing ? 'Gestion des annonces' : 'Nouvelle annonce'}</span>
        <h1 style="margin-top:18px">${editing ? 'Modifier l’annonce' : 'Publier un bien'}</h1>
        <p>Décrivez précisément le bien et ajoutez ses documents. Le numéro d'ACD est affiché s'il est renseigné.</p>
      </header>
      <form id="publish-form" class="publish-form surface surface--pad" novalidate>
        <fieldset>
          <legend>Informations du bien</legend>
          <div class="form-grid form-grid--two">
            ${textField({ label: 'Titre de l’annonce', name: 'title', required: true, placeholder: 'Ex. Villa 4 chambres à Cocody' })}
            ${textField({ label: 'Commune', name: 'city', required: true, placeholder: 'Abidjan, Cocody…' })}
            ${selectField({ label: 'Type de contrat', name: 'transaction_type', options: TRANSACTION_TYPES.map((v) => ({ value: v, label: LABELS.transactionShort[v] })) })}
            ${selectField({ label: 'Type de bien', name: 'property_type', options: PROPERTY_TYPES.map((v) => ({ value: v, label: LABELS.propertyType[v] })) })}
            ${textField({ label: 'Quartier', name: 'neighborhood', placeholder: 'Ex. Riviera Golf' })}
            ${textField({ label: 'Adresse', name: 'address', placeholder: 'Adresse précise (facultatif)' })}
          </div>
          <div class="form-grid" style="margin-top:20px">
            ${textareaField({ label: 'Description', name: 'description', placeholder: 'Décrivez le bien, son environnement, ses atouts…' })}
          </div>
        </fieldset>

        <fieldset>
          <legend>Caractéristiques et prix</legend>
          <div class="form-grid form-grid--two">
            ${textField({ label: 'Prix (FCFA)', name: 'price', type: 'number', required: true, attrs: 'min="1" step="1000"' })}
            ${textField({ label: 'Surface (m²)', name: 'area_sqm', type: 'number', attrs: 'min="1"' })}
            ${textField({ label: 'Chambres', name: 'bedrooms', type: 'number', value: '0', attrs: 'min="0"' })}
            ${textField({ label: 'Salles de bain', name: 'bathrooms', type: 'number', value: '0', attrs: 'min="0"' })}
            ${textField({ label: 'Latitude (facultatif)', name: 'latitude', type: 'number', attrs: 'step="any"' })}
            ${textField({ label: 'Longitude (facultatif)', name: 'longitude', type: 'number', attrs: 'step="any"' })}
          </div>
        </fieldset>

        <fieldset>
          <legend>Certification ACD</legend>
          <div class="form-grid form-grid--two">
            <div>${checkboxField({ label: 'ACD vérifié', name: 'acd_verified' })}</div>
            ${textField({ label: 'Numéro d’ACD', name: 'acd_number', placeholder: 'Ex. ACD-2026-0000' })}
          </div>
        </fieldset>

        <fieldset>
          <legend>Publication</legend>
          <div class="form-grid form-grid--two">
            ${selectField({ label: 'Statut de l’annonce', name: 'status', options: [
              { value: 'published', label: 'Publiée' },
              { value: 'draft', label: 'Brouillon' },
              { value: 'sold', label: 'Vendue' },
              { value: 'rented', label: 'Louée' },
              { value: 'archived', label: 'Archivée' },
            ] })}
            <div>${checkboxField({ label: 'Mettre en vedette sur l’accueil', name: 'is_featured' })}</div>
          </div>
          <span class="field-hint">Seules les annonces publiées apparaissent dans la recherche publique.</span>
        </fieldset>

        <fieldset>
          <legend>Photos et équipements</legend>
          <div class="field">
            <label for="f-images">Ajouter des photos</label>
            <input id="f-images" name="images" type="file" accept=".jpg,.jpeg,.png,.webp" multiple>
            <span class="field-hint">JPG, PNG ou WEBP — 5 Mo maximum par fichier.</span>
            <div class="upload-list" id="upload-list"></div>
          </div>
          <div class="form-grid form-grid--two" style="margin-top:22px">
            ${AMENITIES.map((name) => `<div>${checkboxField({ label: name, name: 'amenities', value: name })}</div>`).join('')}
          </div>
        </fieldset>

        <div class="form-error" id="publish-error" hidden></div>
        <div style="display:flex;gap:10px;flex-wrap:wrap;margin-top:12px">
          <button class="btn btn--blue" type="submit">${editing ? 'Enregistrer les modifications' : 'Publier l’annonce'}</button>
          ${editing ? '<button class="btn btn--outline" type="button" id="delete-btn">Supprimer l’annonce</button>' : ''}
          <a class="btn btn--outline" href="${href('/annonces')}">Annuler</a>
        </div>
      </form>
    </div>`;
  },

  async mount(ctx, root) {
    const form = root.querySelector('#publish-form');
    const errorBox = root.querySelector('#publish-error');
    fillCommunes(form.elements.city);
    const images = [];
    const uploadList = root.querySelector('#upload-list');

    function renderUploads() {
      uploadList.innerHTML = images.map((url) => `<img src="${esc(url)}" alt="Photo téléversée" data-fallback-image>`).join('');
    }

    form.elements.images.addEventListener('change', async (event) => {
      const files = [...event.target.files];
      for (const file of files) {
        if (file.size > 5 * 1024 * 1024) { toast(`${file.name} dépasse 5 Mo.`, 'error'); continue; }
        try {
          const answer = await uploadFile(file);
          images.push(answer.url);
          renderUploads();
        } catch (error) {
          toast(errorMessage(error), 'error');
        }
      }
      event.target.value = '';
    });

    if (ctx.params.id) {
      try {
        const property = await api(`/properties/${encodeURIComponent(ctx.params.id)}`);
        if (!canManage(property)) {
          toast('Vous ne pouvez pas modifier cette annonce.', 'error');
          navigate('/annonces', {}, { replace: true });
          return;
        }
        Object.entries({
          title: property.title, description: property.description, transaction_type: property.transaction_type,
          property_type: property.property_type, city: property.city, neighborhood: property.neighborhood,
          address: property.address, price: property.price, bedrooms: property.bedrooms,
          bathrooms: property.bathrooms, area_sqm: property.area_sqm, acd_number: property.acd_number,
          latitude: property.latitude, longitude: property.longitude,
        }).forEach(([key, value]) => {
          if (form.elements[key] && value !== null && value !== undefined) form.elements[key].value = value;
        });
        form.elements.acd_verified.checked = Boolean(property.acd_verified);
        if (form.elements.status) form.elements.status.value = property.status || 'published';
        if (form.elements.is_featured) form.elements.is_featured.checked = Boolean(property.is_featured);
        images.push(...(property.images || []));
        renderUploads();
        [...form.elements.amenities].forEach((input) => {
          input.checked = (property.amenities || []).includes(input.value);
        });
      } catch (error) {
        errorBox.textContent = errorMessage(error);
        errorBox.hidden = false;
      }
    }

    form.addEventListener('submit', async (event) => {
      event.preventDefault();
      errorBox.hidden = true;
      formErrors(form, null);
      const data = new FormData(form);
      const text = (key) => String(data.get(key) || '').trim();
      const numberOrNull = (key) => {
        const value = text(key);
        return value === '' ? null : Number(value);
      };
      const editing = Boolean(ctx.params.id);
      const body = {
        title: text('title'),
        description: text('description'),
        transaction_type: data.get('transaction_type'),
        property_type: data.get('property_type'),
        city: text('city'),
        neighborhood: text('neighborhood'),
        address: text('address'),
        price: numberOrNull('price'),
        bedrooms: Number(data.get('bedrooms') || 0),
        bathrooms: Number(data.get('bathrooms') || 0),
        acd_verified: Boolean(data.get('acd_verified')),
        acd_number: text('acd_number'),
        status: data.get('status') || 'published',
        is_featured: Boolean(data.get('is_featured')),
        images,
        amenities: data.getAll('amenities'),
      };
      // Le backend ignore les `null` en PATCH (exclude_none). Les champs texte
      // vides sont donc envoyés comme "" pour permettre une remise à zéro ;
      // les champs numériques vides sont omis afin de conserver la valeur existante.
      ['area_sqm', 'latitude', 'longitude'].forEach((key) => {
        if (!editing) body[key] = numberOrNull(key);
        else if (text(key) !== '') body[key] = Number(text(key));
      });
      try {
        const saved = ctx.params.id
          ? await api(`/properties/${encodeURIComponent(ctx.params.id)}`, { method: 'PATCH', body })
          : await api('/properties', { method: 'POST', body });
        toast(ctx.params.id ? 'Annonce mise à jour.' : 'Annonce publiée.', 'success');
        navigate(`/annonce/${saved.id}`, {}, { replace: true });
      } catch (error) {
        formErrors(form, error);
        errorBox.textContent = errorMessage(error);
        errorBox.hidden = false;
      }
    });

    root.querySelector('#delete-btn')?.addEventListener('click', async () => {
      if (!window.confirm('Supprimer définitivement cette annonce ?')) return;
      try {
        await api(`/properties/${encodeURIComponent(ctx.params.id)}`, { method: 'DELETE' });
        toast('Annonce supprimée.', 'success');
        navigate('/annonces', {}, { replace: true });
      } catch (error) {
        toast(errorMessage(error), 'error');
      }
    });
  },
};
