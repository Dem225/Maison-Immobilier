// Utilitaires d'interface : échappement, formats, champs, notifications.

import { FALLBACK_IMAGE } from './config.js';

const ESCAPES = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
export const esc = (value) => String(value ?? '').replace(/[&<>"']/g, (char) => ESCAPES[char]);

const nf = new Intl.NumberFormat('fr-FR');
export const money = (value) => (value === null || value === undefined ? '—' : `${nf.format(Math.round(value))} FCFA`);
export const number = (value) => nf.format(value ?? 0);
export const priceLabel = (property) => `${money(property?.price)}${property?.transaction_type === 'rent' ? ' /mois' : ''}`;

export function dateFr(value) {
  if (!value) return '—';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '—';
  return new Intl.DateTimeFormat('fr-FR', { day: '2-digit', month: 'long', year: 'numeric' }).format(date);
}

export function plural(count, singular, pluralForm) {
  return `${number(count)} ${count > 1 ? pluralForm : singular}`;
}

const ICONS = {
  search: '<circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/>',
  heart: '<path d="M12 20s-7-4.5-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.5-7 10-7 10Z"/>',
  arrow: '<path d="M5 12h14m-6-6 6 6-6 6"/>',
  chevron: '<path d="m9 6 6 6-6 6"/>',
  menu: '<path d="M4 7h16M4 12h16M4 17h16"/>',
  close: '<path d="M6 6l12 12M18 6 6 18"/>',
  pin: '<path d="M12 21s7-6 7-11a7 7 0 1 0-14 0c0 5 7 11 7 11Z"/><circle cx="12" cy="10" r="2.5"/>',
  check: '<path d="m5 12 5 5L19 8"/>',
  shield: '<path d="M12 3 5 6v5c0 5 3 8 7 10 4-2 7-5 7-10V6l-7-3Z"/><path d="m9 12 2 2 4-4"/>',
  bed: '<path d="M4 18v-7h16v7M4 14h16M6 11V7h5v4"/>',
  bath: '<path d="M5 12h14v3a4 4 0 0 1-4 4H9a4 4 0 0 1-4-4v-3ZM7 12V6a2 2 0 0 1 4 0"/>',
  area: '<path d="M4 9V4h5M20 15v5h-5M20 9V4h-5M4 15v5h5"/>',
};

export function icon(name, size = 18) {
  return `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICONS[name] || ''}</svg>`;
}

export function toast(message, type = 'info') {
  const root = document.getElementById('toast-root');
  if (!root) return;
  const box = document.createElement('div');
  box.className = `toast${type === 'error' ? ' toast--error' : type === 'success' ? ' toast--success' : ''}`;
  box.setAttribute('role', type === 'error' ? 'alert' : 'status');
  box.textContent = message;
  root.appendChild(box);
  window.setTimeout(() => {
    box.classList.add('is-leaving');
    window.setTimeout(() => box.remove(), 260);
  }, 4000);
}

export function errorMessage(error) {
  return error?.message || 'Une erreur est survenue.';
}

export function textField({ label, name, value = '', type = 'text', placeholder = '', required = false, attrs = '', hint = '' }) {
  return `<div class="field">
    <label for="f-${esc(name)}">${esc(label)}</label>
    <input id="f-${esc(name)}" name="${esc(name)}" type="${esc(type)}" value="${esc(value)}" placeholder="${esc(placeholder)}" ${required ? 'required' : ''} ${attrs}>
    ${hint ? `<span class="field-hint">${esc(hint)}</span>` : ''}
    <span class="field-error" data-error-for="${esc(name)}" hidden></span>
  </div>`;
}

export function textareaField({ label, name, value = '', placeholder = '', required = false }) {
  return `<div class="field">
    <label for="f-${esc(name)}">${esc(label)}</label>
    <textarea id="f-${esc(name)}" name="${esc(name)}" placeholder="${esc(placeholder)}" ${required ? 'required' : ''}>${esc(value)}</textarea>
    <span class="field-error" data-error-for="${esc(name)}" hidden></span>
  </div>`;
}

export function selectField({ label, name, options, value = '', required = false }) {
  const rendered = options.map((option) => {
    const item = typeof option === 'string' ? { value: option, label: option } : option;
    return `<option value="${esc(item.value)}" ${String(item.value) === String(value) ? 'selected' : ''}>${esc(item.label)}</option>`;
  }).join('');
  return `<div class="field">
    <label for="f-${esc(name)}">${esc(label)}</label>
    <select id="f-${esc(name)}" name="${esc(name)}" ${required ? 'required' : ''}>${rendered}</select>
    <span class="field-error" data-error-for="${esc(name)}" hidden></span>
  </div>`;
}

export function checkboxField({ label, name, checked = false, value }) {
  const attribute = value === undefined ? '' : ` value="${esc(value)}"`;
  return `<label class="checkline"><input type="checkbox" name="${esc(name)}"${attribute} ${checked ? 'checked' : ''}> ${esc(label)}</label>`;
}

export function formErrors(form, error) {
  form.querySelectorAll('[data-error-for]').forEach((node) => { node.hidden = true; node.textContent = ''; });
  form.querySelectorAll('[aria-invalid]').forEach((node) => node.removeAttribute('aria-invalid'));
  if (!error?.detail || !Array.isArray(error.detail)) return;
  error.detail.forEach((item) => {
    const key = item.loc?.[item.loc.length - 1];
    const target = form.querySelector(`[data-error-for="${key}"]`);
    const input = form.elements[key];
    if (target) { target.textContent = item.msg || 'Valeur invalide'; target.hidden = false; }
    if (input) input.setAttribute('aria-invalid', 'true');
  });
}

export function emptyState(title, text, action = '') {
  return `<div class="empty-state">
    <h3>${esc(title)}</h3>
    <p>${esc(text)}</p>
    ${action}
  </div>`;
}

export function skeletons(count = 3) {
  return `<div class="grid-3">${Array.from({ length: count }, () => '<div class="skeleton" aria-hidden="true"></div>').join('')}</div>`;
}

export function fallbackImage(img) {
  if (img.src.endsWith(FALLBACK_IMAGE)) return;
  img.onerror = null;
  img.src = FALLBACK_IMAGE;
}

export function debounce(fn, delay = 250) {
  let timer;
  return (...args) => {
    window.clearTimeout(timer);
    timer = window.setTimeout(() => fn(...args), delay);
  };
}
