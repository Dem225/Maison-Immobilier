// Page « Estimer » : assistant d'estimation, comparables réels et simulateur de crédit animé.

import { api } from '../core/api.js';
import { esc, icon, textField, selectField, money, number, errorMessage, toast } from '../core/ui.js';
import { LABELS, PROPERTY_TYPES, TRANSACTION_TYPES } from '../core/config.js';
import { fillCommunes } from '../data/communes.js';
import { propertyImage } from './cards.js';
import { reduced, tween, countUp, popIn } from '../core/anim.js';

const HERO_IMAGE = '/IMAGE/Acceuil3.jpeg';
const FAQ = [
  {
    q: 'L’estimation est-elle contractuelle ?',
    a: 'Non. Elle est indicative et calculée par l’API à partir des informations renseignées. Elle ne remplace pas une expertise foncière ni une visite du bien.',
  },
  {
    q: 'Faut-il avoir un compte pour estimer ou simuler ?',
    a: 'Non. Les deux outils sont accessibles sans inscription. Si vous êtes connecté, la demande est simplement rattachée à votre compte.',
  },
  {
    q: 'D’où viennent les taux des banques ?',
    a: 'Les taux sont des valeurs indicatives fournies par l’API. Les conditions réelles sont déterminées par chaque établissement.',
  },
];

const shortMoney = (value) => {
  const amount = Number(value) || 0;
  if (amount >= 1e6) return `${String(Math.round(amount / 1e6)).replace(/\B(?=(\d{3})+(?!\d))/g, ' ')} M`;
  return number(Math.round(amount));
};

export function renderEstimate() {
  return `<section class="est-hero" id="est-hero">
    <div class="est-hero__media"><img src="${HERO_IMAGE}" alt="Bien immobilier à Abidjan" data-hero-image></div>
    <div class="est-hero__shade"></div>
    <div class="est-hero__inner container">
      <div class="est-hero__copy">
        <span class="eyebrow">Estimation & financement</span>
        <h1>Votre bien vaut plus que <em>une supposition.</em></h1>
        <p>Obtenez une estimation indicative en quelques clics, comparez les annonces réelles du marché et visualizez votre mensualité avec les banques ivoiriennes.</p>
        <div class="est-hero__actions">
          <button type="button" class="btn btn--blue" data-scroll="estimation">Estimer mon bien ${icon('arrow', 16)}</button>
          <button type="button" class="btn btn--outline" data-scroll="credit">Simuler mon crédit</button>
        </div>
      </div>
      <aside class="est-hero__panel surface" data-reveal>
        <span class="eyebrow">Comment ça marche</span>
        <ol class="est-steps">
          <li><span>01</span><div><strong>Localisation</strong><small>Commune et quartier</small></div></li>
          <li><span>02</span><div><strong>Caractéristiques</strong><small>Type, surface, chambres</small></div></li>
          <li><span>03</span><div><strong>Résultat</strong><small>Valeur et fourchette</small></div></li>
        </ol>
        <div class="est-hero__stats" id="est-hero-stats">Chargement…</div>
      </aside>
    </div>
  </section>

  <section class="est-section container" id="estimation">
    <header class="est-section__head" data-reveal>
      <span class="eyebrow">Estimation de bien</span>
      <h2>Quelques informations, une valeur claire.</h2>
      <p>L’estimation est calculée par l’API. Les annonces comparables affichées à droite proviennent uniquement de notre base.</p>
    </header>
    <div class="est-layout">
      <div class="est-wizard surface surface--pad" data-reveal>
        <div class="est-progress" aria-label="Progression">
          <div class="est-progress__fill" data-progress></div>
          <span data-progress-label>Étape 1 / 3</span>
        </div>
        <form id="est-form" novalidate>
          <div class="est-step" data-step="0">
            <h3>Où se situe votre bien ?</h3>
            <p class="est-step__hint">La localisation est le premier critère de valeur.</p>
            ${textField({ label: 'Commune', name: 'city', required: true, placeholder: 'Abidjan, Cocody…', attrs: 'autocomplete="off"' })}
            ${textField({ label: 'Quartier', name: 'neighborhood', placeholder: 'Facultatif' })}
            ${selectField({ label: 'Type de bien', name: 'property_type', options: PROPERTY_TYPES.map((v) => ({ value: v, label: LABELS.propertyType[v] })) })}
          </div>
          <div class="est-step" data-step="1" hidden>
            <h3>Quelles sont ses caractéristiques ?</h3>
            <p class="est-step__hint">Soyez précis : la surface et le type de projet influencent le résultat.</p>
            ${selectField({ label: 'Projet', name: 'transaction_type', options: TRANSACTION_TYPES.map((v) => ({ value: v, label: LABELS.transactionShort[v] })) })}
            ${textField({ label: 'Surface (m²)', name: 'area_sqm', type: 'number', required: true, attrs: 'min="1" step="1"', placeholder: 'Ex. 180' })}
            ${textField({ label: 'Chambres', name: 'bedrooms', type: 'number', value: '0', attrs: 'min="0"' })}
            ${textField({ label: 'Email de contact (facultatif)', name: 'contact_email', type: 'email', placeholder: 'vous@exemple.ci' })}
          </div>
          <div class="est-step" data-step="2" hidden>
            <div id="est-result">Chargement…</div>
          </div>
        </form>
        <div class="form-error" id="est-error" hidden></div>
        <div class="est-wizard__nav">
          <button type="button" class="btn btn--outline btn--sm" data-prev hidden>Retour</button>
          <button type="button" class="btn btn--blue" data-next>Continuer ${icon('arrow', 16)}</button>
          <button type="button" class="btn btn--blue" data-submit hidden>${icon('check', 16)} Calculer l’estimation</button>
          <button type="button" class="btn btn--outline" data-restart hidden>Recommencer</button>
        </div>
      </div>
      <aside class="est-aside" data-reveal>
        <div class="surface surface--pad est-preview">
          <span class="eyebrow">Repère marché</span>
          <h3>Annonces comparables</h3>
          <p>Sélectionnées parmi les biens publiés, selon votre commune et votre type de bien.</p>
          <div class="est-comparables" id="est-comparables">Chargement…</div>
        </div>
      </aside>
    </div>
  </section>

  <section class="est-section est-credit" id="credit">
    <header class="est-section__head container" data-reveal>
      <span class="eyebrow">Simulation de crédit</span>
      <h2>Comprenez votre budget avant de vous lancer.</h2>
      <p>Ajustez le prix, votre apport et la durée : les mensualités sont recalculées par l’API avec les taux indicatifs des banques.</p>
    </header>
    <div class="container est-credit__layout">
      <div class="surface surface--pad est-credit__controls" data-reveal>
        <div class="est-range">
          <div class="est-range__head"><label for="est-price">Prix du bien</label><output id="est-price-out"></output></div>
          <input type="range" id="est-price" min="10000000" max="200000000" step="1000000" value="60000000">
          <div class="est-range__scale"><span>10 M FCFA</span><span>200 M FCFA</span></div>
        </div>
        <div class="est-range">
          <div class="est-range__head"><label for="est-down">Apport personnel</label><output id="est-down-out"></output></div>
          <input type="range" id="est-down" min="0" max="60000000" step="1000000" value="12000000">
          <div class="est-range__scale"><span>0 FCFA</span><span id="est-down-max">60 M FCFA</span></div>
        </div>
        <div class="est-range">
          <div class="est-range__head"><label for="est-years">Durée du prêt</label><output id="est-years-out"></output></div>
          <input type="range" id="est-years" min="1" max="30" step="1" value="20">
          <div class="est-range__scale"><span>1 an</span><span>30 ans</span></div>
        </div>
        <div class="est-credit__selects">
          <label class="field">
            <span>Banque</span>
            <select id="est-bank"><option value="">Toutes les banques</option></select>
          </label>
          <label class="field">
            <span>Assurance annuelle (%)</span>
            <input id="est-insurance" type="number" min="0" max="5" step="0.01" value="0.35">
          </label>
        </div>
        <p class="est-credit__note">${icon('shield', 15)} Taux indicatifs fournis par l’API — simulation non contractuelle.</p>
      </div>
      <div class="surface surface--pad est-credit__result" data-reveal>
        <div class="est-credit__amount">
          <span class="eyebrow">Mensualité estimée</span>
          <div><strong id="est-monthly">0</strong><span>FCFA / mois</span></div>
          <p id="est-best">—</p>
        </div>
        <div class="est-credit__gauge">
          <svg viewBox="0 0 170 100" role="img" aria-label="Part de l'apport personnel dans le prix du bien">
            <defs><pattern id="est-stripes" width="7" height="7" patternTransform="rotate(45)" patternUnits="userSpaceOnUse">
              <rect width="7" height="7" fill="var(--field-bg)"/><line x1="0" y1="0" x2="0" y2="7" stroke="#A6ADB8" stroke-width="3" opacity=".55"/>
            </pattern></defs>
            <path d="M18 88 A67 67 0 0 1 152 88" fill="none" stroke="url(#est-stripes)" stroke-width="15" stroke-linecap="round"/>
            <path id="est-gauge-arc" d="M18 88 A67 67 0 0 1 152 88" fill="none" stroke="var(--accent)" stroke-width="15" stroke-linecap="round" pathLength="100" stroke-dasharray="0 100"/>
            <text x="85" y="70" text-anchor="middle" id="est-gauge-value">0%</text>
            <text x="85" y="88" text-anchor="middle" class="est-gauge__label">apport</text>
          </svg>
        </div>
        <div class="est-credit__facts" id="est-facts"></div>
        <div class="est-banks" id="est-banks">Chargement…</div>
        <p class="disclaimer" id="est-disclaimer"></p>
      </div>
    </div>
  </section>

  <section class="est-section container est-faq" data-reveal>
    <header class="est-section__head">
      <span class="eyebrow">Questions fréquentes</span>
      <h2>Les réponses avant de commencer.</h2>
    </header>
    <div class="est-faq__list">
      ${FAQ.map((item, index) => `<div class="est-faq__item">
        <button type="button" class="est-faq__q" aria-expanded="false" data-faq="${index}">
          <span>${esc(item.q)}</span>${icon('chevron', 18)}
        </button>
        <div class="est-faq__a" data-faq-panel="${index}" hidden><p>${esc(item.a)}</p></div>
      </div>`).join('')}
    </div>
  </section>`;
}

function showError(scope, message) {
  const box = scope.querySelector('#est-error');
  box.textContent = message;
  box.hidden = false;
  if (!reduced()) box.animate([{ opacity: 0, transform: 'translateY(-6px)' }, { opacity: 1, transform: 'none' }],
    { duration: 260, easing: 'ease-out' });
}

function setRangeFill(input) {
  const min = Number(input.min);
  const max = Number(input.max);
  const value = Number(input.value);
  input.style.setProperty('--fill', `${((value - min) / (max - min)) * 100}%`);
}

async function loadMarket() {
  const [propertiesData, banks] = await Promise.all([
    api('/properties', { params: { status: 'published', page: 1, page_size: 50 }, auth: false }),
    api('/credit/banks', { auth: false }),
  ]);
  return { properties: propertiesData?.items || [], total: propertiesData?.total || 0, banks: banks || [] };
}

function renderHeroStats(scope, market) {
  const prices = market.properties.map((item) => Number(item.price) || 0).filter((value) => value > 0);
  const average = prices.length ? prices.reduce((sum, value) => sum + value, 0) / prices.length : 0;
  const stats = [
    ['Annonces publiées', market.total, (value) => number(Math.round(value))],
    ['Banques comparées', market.banks.length, (value) => String(Math.round(value))],
    ['Prix moyen affiché', average, shortMoney],
  ];
  const box = scope.querySelector('#est-hero-stats');
  box.innerHTML = stats.map(([label]) => `<div><strong>0</strong><span>${esc(label)}</span></div>`).join('');
  box.querySelectorAll('strong').forEach((node, index) => countUp(node, stats[index][1], stats[index][2], 200 + index * 130));
}

function renderComparables(scope, market, form) {
  const city = form.elements.city.value.trim().toLowerCase();
  const type = form.elements.property_type.value;
  let matches = market.properties.filter((item) => {
    const inCity = !city || String(item.city || '').toLowerCase().includes(city);
    const sameType = !type || item.property_type === type;
    return inCity && sameType;
  });
  if (matches.length < 3) {
    const seen = new Set(matches.map((item) => item.id));
    matches = [...matches, ...market.properties.filter((item) => !seen.has(item.id))];
  }
  matches = matches.slice(0, 3);
  const box = scope.querySelector('#est-comparables');
  box.innerHTML = matches.length ? matches.map((item) => {
    const area = Number(item.area_sqm) || 0;
    const perSqm = area ? Math.round((Number(item.price) || 0) / area) : 0;
    return `<article class="est-comp">
      <a href="#/annonce/${esc(item.id)}"><img src="${esc(propertyImage(item))}" alt="${esc(item.title)}" loading="lazy" data-fallback-image></a>
      <div class="est-comp__body">
        <strong>${esc(item.title)}</strong>
        <span>${esc([item.neighborhood, item.city].filter(Boolean).join(', '))}</span>
        <div class="est-comp__foot"><b>${esc(money(item.price))}</b><small>${perSqm ? `${esc(money(perSqm))} / m²` : `${area || '—'} m²`}</small></div>
      </div>
    </article>`;
  }).join('') : '<p class="lead">Aucune annonce publiée pour le moment.</p>';
  popIn([...box.querySelectorAll('.est-comp')], 420, 70);
}

function renderEstimation(scope, result, form) {
  const box = scope.querySelector('#est-result');
  const min = result.estimated_min;
  const max = result.estimated_max;
  const hasRange = min != null && max != null && max > min;
  const percent = hasRange ? Math.max(0, Math.min(100, ((result.estimated_value - min) / (max - min)) * 100)) : 50;
  const details = [
    ['Commune', form.elements.city.value.trim()],
    ['Quartier', form.elements.neighborhood.value.trim() || '—'],
    ['Type de bien', LABELS.propertyType[form.elements.property_type.value] || '—'],
    ['Surface', `${number(Number(form.elements.area_sqm.value))} m²`],
  ];
  box.innerHTML = `<div class="est-result">
    <div class="est-result__main">
      <span>Valeur estimée (indicative)</span>
      <strong data-count>0</strong>
      ${hasRange ? `<div class="est-rangebar"><div class="est-rangebar__fill" data-bar></div></div>
        <p class="result-range">Fourchette : ${esc(money(min))} — ${esc(money(max))}</p>` : ''}
      <span class="badge badge--blue">Demande n° ${esc(result.id)} enregistrée</span>
    </div>
    <div class="est-result__grid">${details.map(([label, value]) =>
      `<div><span>${esc(label)}</span><strong>${esc(value)}</strong></div>`).join('')}</div>
    <p class="disclaimer">Estimation indicative calculée par l’API. Elle ne remplace pas une expertise foncière.</p>
  </div>`;
  countUp(box.querySelector('[data-count]'), result.estimated_value || 0, money, 120);
  const bar = box.querySelector('[data-bar]');
  if (bar) tween(900, (progress) => { bar.style.width = `${percent * progress}%`; }, 260);
  popIn([...box.querySelectorAll('.est-result__grid > div')], 400, 80);
}

function flip(nodes, mutate) {
  const before = new Map(nodes.map((node) => [node.dataset.bank, node.getBoundingClientRect()]));
  mutate();
  if (reduced()) return;
  nodes.forEach((node) => {
    const old = before.get(node.dataset.bank);
    if (!old) return;
    const next = node.getBoundingClientRect();
    const dx = old.left - next.left;
    const dy = old.top - next.top;
    if (dx || dy) node.animate([{ transform: `translate(${dx}px, ${dy}px)` }, { transform: 'none' }],
      { duration: 480, easing: 'cubic-bezier(.22,1,.36,1)' });
  });
}

function renderSimulation(scope, result) {
  const sorted = [...result.results].sort((a, b) => a.monthly_total - b.monthly_total);
  const best = sorted[0];
  const box = scope.querySelector('#est-banks');
  const nodes = [...box.querySelectorAll('[data-bank]')];
  const max = Math.max(...sorted.map((row) => row.monthly_total), 1);
  flip(nodes, () => {
    box.innerHTML = sorted.map((row, index) => `<article class="est-bank" data-bank="${esc(row.bank_id)}">
      <div class="est-bank__top">
        <strong>${esc(row.bank_name)}</strong>
        <span class="badge ${index === 0 ? 'badge--blue' : 'badge--muted'}">${esc(row.annual_rate)} %</span>
      </div>
      <div class="est-bank__bar"><i style="width:${(row.monthly_total / max) * 100}%"></i></div>
      <div class="est-bank__foot"><b>${esc(money(row.monthly_total))} / mois</b><span>${index === 0 ? 'Mensualité la plus basse' : `+ ${esc(money(row.monthly_total - best.monthly_total))}`}</span></div>
    </article>`).join('');
  });
  popIn([...box.querySelectorAll('.est-bank')], 420, 55);
  countUp(scope.querySelector('#est-monthly'), best.monthly_total, money, 100);
  scope.querySelector('#est-best').textContent = `${best.bank_name} · ${esc(best.annual_rate)} %`;
  const down = Number(scope.querySelector('#est-down').value);
  const price = Number(scope.querySelector('#est-price').value);
  const percent = price ? (down / price) * 100 : 0;
  const arc = scope.querySelector('#est-gauge-arc');
  const label = scope.querySelector('#est-gauge-value');
  tween(900, (progress) => {
    const value = percent * progress;
    arc.setAttribute('stroke-dasharray', `${value} ${100 - value}`);
    label.textContent = `${Math.round(value)}%`;
  });
  scope.querySelector('#est-facts').innerHTML = [
    ['Capital financé', money(best.amount_financed)],
    ['Apport personnel', money(down)],
    ['Durée', `${result.years} ans`],
    ['Intérêts totaux', money(best.total_interest)],
  ].map(([labelText, value]) => `<div><span>${esc(labelText)}</span><strong>${esc(value)}</strong></div>`).join('');
  scope.querySelector('#est-disclaimer').textContent = result.disclaimer || '';
}

export async function mountEstimate(root) {
  const form = root.querySelector('#est-form');
  const errorBox = root.querySelector('#est-error');
  const steps = [...root.querySelectorAll('.est-step')];
  const prev = root.querySelector('[data-prev]');
  const next = root.querySelector('[data-next]');
  const submit = root.querySelector('[data-submit]');
  const restart = root.querySelector('[data-restart]');
  const progress = root.querySelector('[data-progress]');
  const progressLabel = root.querySelector('[data-progress-label]');
  fillCommunes(form.elements.city);

  let step = 0;
  let busy = false;
  let market = { properties: [], total: 0, banks: [] };
  let simSeq = 0;
  let simTimer = null;

  function showStep(index) {
    const outgoing = steps[step];
    const incoming = steps[index];
    step = index;
    progress.style.width = `${((index + 1) / steps.length) * 100}%`;
    progressLabel.textContent = `Étape ${index + 1} / ${steps.length}`;
    prev.hidden = index === 0;
    next.hidden = index !== 0;
    submit.hidden = index !== 1;
    restart.hidden = index !== 2;
    incoming.hidden = false;
    if (!reduced() && outgoing !== incoming) {
      outgoing.animate([{ opacity: 1, transform: 'none' }, { opacity: 0, transform: 'translateX(-16px)' }],
        { duration: 180, easing: 'ease-in' });
      incoming.animate([{ opacity: 0, transform: 'translateX(18px)' }, { opacity: 1, transform: 'none' }],
        { duration: 360, delay: 110, easing: 'cubic-bezier(.22,1,.36,1)', fill: 'backwards' });
    }
    outgoing.hidden = true;
    errorBox.hidden = true;
  }

  function validate(index) {
    errorBox.hidden = true;
    if (index === 0 && !form.elements.city.value.trim()) {
      showError(root, 'Indiquez la commune du bien.');
      form.elements.city.focus();
      return false;
    }
    if (index === 1) {
      const area = Number(form.elements.area_sqm.value);
      if (!Number.isFinite(area) || area <= 0) {
        showError(root, 'Indiquez une surface supérieure à 0 m².');
        form.elements.area_sqm.focus();
        return false;
      }
      const email = form.elements.contact_email;
      if (email.value.trim() && !email.checkValidity()) {
        showError(root, 'L’adresse email renseignée est invalide.');
        email.focus();
        return false;
      }
    }
    return true;
  }

  async function runSimulation() {
    const price = Number(root.querySelector('#est-price').value);
    const down = Number(root.querySelector('#est-down').value);
    const years = Number(root.querySelector('#est-years').value);
    const bank = root.querySelector('#est-bank').value;
    const insurance = Number(root.querySelector('#est-insurance').value);
    const body = { price, down_payment: down, years, insurance_rate: insurance, ...(bank ? { bank_id: bank } : {}) };
    const seq = ++simSeq;
    root.querySelector('#est-banks').classList.add('is-loading');
    try {
      const result = await api('/credit/simulation', { method: 'POST', auth: false, body });
      if (seq !== simSeq) return;
      renderSimulation(root, result);
    } catch (error) {
      if (seq === simSeq) toast(errorMessage(error), 'error');
    } finally {
      if (seq === simSeq) root.querySelector('#est-banks').classList.remove('is-loading');
    }
  }

  root.querySelectorAll('[data-scroll]').forEach((button) => {
    button.addEventListener('click', () => {
      root.querySelector(`#${button.dataset.scroll}`)?.scrollIntoView({ behavior: reduced() ? 'auto' : 'smooth', block: 'start' });
    });
  });

  next.addEventListener('click', () => {
    if (busy || !validate(step)) return;
    busy = true;
    showStep(1);
    busy = false;
  });
  prev.addEventListener('click', () => {
    if (busy) return;
    showStep(0);
  });
  submit.addEventListener('click', async () => {
    if (busy || !validate(1)) return;
    busy = true;
    submit.disabled = true;
    submit.classList.add('is-loading');
    const body = {
      city: form.elements.city.value.trim(),
      neighborhood: form.elements.neighborhood.value.trim() || undefined,
      property_type: form.elements.property_type.value,
      transaction_type: form.elements.transaction_type.value,
      area_sqm: Number(form.elements.area_sqm.value),
      bedrooms: Number(form.elements.bedrooms.value || 0),
      contact_email: form.elements.contact_email.value.trim() || undefined,
    };
    try {
      const result = await api('/evaluations', { method: 'POST', body });
      showStep(2);
      renderEstimation(root, result, form);
      toast('Estimation calculée.', 'success');
    } catch (error) {
      showError(root, errorMessage(error));
    } finally {
      busy = false;
      submit.disabled = false;
      submit.classList.remove('is-loading');
    }
  });
  restart.addEventListener('click', () => showStep(0));

  form.elements.city.addEventListener('input', () => renderComparables(root, market, form));
  form.elements.property_type.addEventListener('change', () => renderComparables(root, market, form));

  const price = root.querySelector('#est-price');
  const down = root.querySelector('#est-down');
  const years = root.querySelector('#est-years');
  const bankSelect = root.querySelector('#est-bank');
  const insurance = root.querySelector('#est-insurance');

  function updateRangeLabels() {
    [price, down, years].forEach(setRangeFill);
    root.querySelector('#est-price-out').textContent = `${shortMoney(price.value)} FCFA`;
    root.querySelector('#est-down-out').textContent = `${shortMoney(down.value)} FCFA`;
    root.querySelector('#est-years-out').textContent = `${years.value} an${Number(years.value) > 1 ? 's' : ''}`;
    down.max = price.value;
    root.querySelector('#est-down-max').textContent = `${shortMoney(price.value)} FCFA`;
    if (Number(down.value) > Number(price.value)) down.value = price.value;
    setRangeFill(down);
  }
  function scheduleSimulation() {
    updateRangeLabels();
    window.clearTimeout(simTimer);
    simTimer = window.setTimeout(runSimulation, 220);
  }
  [price, down, years, insurance].forEach((input) => input.addEventListener('input', scheduleSimulation));
  bankSelect.addEventListener('change', runSimulation);

  root.querySelectorAll('[data-faq]').forEach((button) => {
    button.addEventListener('click', () => {
      const panel = root.querySelector(`[data-faq-panel="${button.dataset.faq}"]`);
      const open = button.getAttribute('aria-expanded') === 'true';
      button.setAttribute('aria-expanded', String(!open));
      if (open) {
        panel.animate([{ height: `${panel.scrollHeight}px`, opacity: 1 }, { height: 0, opacity: 0 }],
          { duration: 260, easing: 'ease-in' }).finished.then(() => { panel.hidden = true; panel.style.height = ''; });
      } else {
        panel.hidden = false;
        const animation = panel.animate([{ height: 0, opacity: 0 }, { height: `${panel.scrollHeight}px`, opacity: 1 }],
          { duration: 300, easing: 'cubic-bezier(.22,1,.36,1)' });
        animation.finished.then(() => { panel.style.height = ''; });
      }
    });
  });

  const hero = root.querySelector('[data-hero-image]');
  let ticking = false;
  const parallax = () => {
    if (!reduced()) {
      const offset = Math.min(window.scrollY, 700);
      hero.style.transform = `translate3d(0, ${offset * 0.16}px, 0) scale(1.08)`;
    }
    ticking = false;
  };
  window.addEventListener('scroll', () => {
    if (!ticking) { ticking = true; requestAnimationFrame(parallax); }
  }, { passive: true });

  const reveal = new IntersectionObserver((entries) => {
    entries.forEach((entry) => {
      if (entry.isIntersecting) {
        entry.target.classList.add('is-visible');
        reveal.unobserve(entry.target);
      }
    });
  }, { threshold: 0.12 });
  root.querySelectorAll('[data-reveal]').forEach((node) => reveal.observe(node));

  updateRangeLabels();
  try {
    market = await loadMarket();
    renderHeroStats(root, market);
    renderComparables(root, market, form);
    bankSelect.insertAdjacentHTML('beforeend', market.banks.map((bank) =>
      `<option value="${esc(bank.id)}">${esc(bank.name)} — ${esc(bank.annual_rate)} %</option>`).join(''));
    await runSimulation();
  } catch (error) {
    toast(errorMessage(error), 'error');
    root.querySelector('#est-hero-stats').textContent = errorMessage(error);
    root.querySelector('#est-comparables').textContent = errorMessage(error);
  }
}
