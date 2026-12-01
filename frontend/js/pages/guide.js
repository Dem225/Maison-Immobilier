// Guide foncier — parcours interactif, décodeur d'annonces API et checklist persistante.

import { api } from '../core/api.js';
import * as session from '../core/session.js';
import { href } from '../core/router.js';
import { esc, icon, money, number, emptyState, errorMessage } from '../core/ui.js';
import { propertyImage, initialFavorites } from './cards.js';
import { reduced, tween, countUp, popIn } from '../core/anim.js';

const CHECK_KEY = 'ivoiretoit.checklist.v1';
const STEPS = [
  {
    title: 'Lire l’annonce',
    text: 'Repérez la commune, la surface, le prix et, pour un terrain, le numéro d’ACD affiché. Notez la référence de l’annonce avant tout contact.',
    tip: 'Un prix au m² cohérent avec la commune se compare facilement sur Ivoire Toit.',
  },
  {
    title: 'Demander les documents',
    text: 'Demandez une copie de l’ACD, le plan de lotissement et une pièce d’identité du vendeur. Comparez chaque information avec l’annonce.',
    tip: 'Un document illisible ou une donnée absente mérite une demande de précision écrite.',
  },
  {
    title: 'Voir le terrain',
    text: 'Visitez sur place : limites, accès, voisinage, occupations éventuelles. C’est le moment de poser toutes vos questions à l’annonceur.',
    tip: 'Ne versez aucun acompte avant d’avoir les documents et un accord écrit.',
  },
  {
    title: 'Vérifier auprès de l’administration',
    text: 'Faites confirmer la situation juridique du bien par les services fonciers compétents et par un notaire. Cette étape est la seule vraie garantie.',
    tip: 'Le badge d’une annonce ne remplace jamais cette vérification.',
  },
  {
    title: 'Signer en connaissance de cause',
    text: 'L’acte est rédigé par un notaire. Conservez une copie de chaque document, des échanges et de l’acte signé.',
    tip: 'Un dossier complet vous protège pendant toute la durée du projet.',
  },
];

const CHECKS = [
  { phase: 'Avant contact', text: 'Noter la référence de l’annonce et le nom de l’annonceur' },
  { phase: 'Avant contact', text: 'Demander une copie de l’ACD et le plan de lotissement' },
  { phase: 'Avant visite', text: 'Comparer le numéro d’ACD avec celui de l’annonce' },
  { phase: 'Avant visite', text: 'Vérifier l’identité du vendeur' },
  { phase: 'Avant visite', text: 'Repérer les limites et l’accès au terrain' },
  { phase: 'Avant signature', text: 'Confirmer la situation juridique auprès d’un notaire' },
  { phase: 'Avant signature', text: 'Demander une attestation de non-litige si elle existe' },
  { phase: 'Avant signature', text: 'Conserver une copie de l’acte signé' },
];

const DOCS = [
  {
    label: 'À demander',
    items: [
      ['Copie de l’ACD', 'Le titre foncier tel que renseigné par l’annonceur.'],
      ['Plan de lotissement', 'Pour situer la parcelle et ses limites.'],
      ['Pièce d’identité du vendeur', 'Pour confirmer l’identité de votre interlocuteur.'],
    ],
  },
  {
    label: 'À vérifier',
    items: [
      ['Numéro d’ACD', 'Il doit correspondre à celui de l’annonce et au document.'],
      ['Titulaire et surface', 'Les noms et mesures doivent être cohérents.'],
      ['Litige ou hypothèque', 'À confirmer auprès des services compétents.'],
    ],
  },
  {
    label: 'À conserver',
    items: [
      ['Copie des documents', 'ACD, plan, pièces d’identité et justificatifs.'],
      ['Échanges écrits', 'Messages, comptes rendus et accords.'],
      ['Acte notarié', 'L’original et une copie numérique.'],
    ],
  },
];

const FAQ = [
  {
    q: 'Qu’est-ce qu’un ACD ?',
    a: 'L’Arrêté de Concession Définitive est un titre foncier délivré par l’administration ivoirienne. Sur Ivoire Toit, son numéro est affiché lorsqu’il est renseigné par l’annonceur.',
  },
  {
    q: 'Le badge « ACD vérifié » garantit-il le titre ?',
    a: 'Non. Il indique que l’annonceur a renseigné l’information. Il ne constitue pas une garantie juridique et ne remplace pas la vérification auprès des services fonciers et d’un notaire.',
  },
  {
    q: 'Faut-il un compte pour consulter les terrains ?',
    a: 'Non. Les annonces et ce guide sont accessibles sans inscription. Un compte est seulement nécessaire pour contacter un annonceur, enregistrer des favoris ou publier une annonce.',
  },
  {
    q: 'Comment contacter l’annonceur d’un terrain ?',
    a: 'Ouvrez la fiche du bien, puis utilisez le bouton de contact. La messagerie interne nécessite un compte vérifié.',
  },
  {
    q: 'Puis-je estimer un terrain avant d’acheter ?',
    a: 'Oui. L’outil d’estimation est accessible sans compte et calcule une valeur indicative à partir des données transmises à l’API.',
  },
];

let guideCleanups = [];
function cleanupGuide() {
  guideCleanups.forEach((fn) => { try { fn(); } catch { /* déjà libéré */ } });
  guideCleanups = [];
}
function trackGuide(fn) { guideCleanups.push(fn); return fn; }

const place = (item) => [item.neighborhood, item.city].filter(Boolean).join(' · ');
const perSqm = (item) => (item.area_sqm ? Math.round((item.price || 0) / item.area_sqm) : 0);

function signalList(item) {
  return [
    { ok: Boolean(item.acd_number), label: 'Numéro d’ACD', value: item.acd_number || 'Non renseigné', missing: 'Demander le numéro exact' },
    { ok: Boolean(item.acd_verified), label: 'Badge ACD vérifié', value: item.acd_verified ? 'Renseigné par l’annonceur' : 'Absent', missing: 'Demander le titre foncier' },
    { ok: Boolean(item.area_sqm), label: 'Surface', value: item.area_sqm ? `${number(item.area_sqm)} m²` : 'Non renseignée', missing: 'Demander la surface exacte' },
    { ok: Boolean(item.city && item.neighborhood), label: 'Localisation', value: place(item) || 'Non renseignée', missing: 'Demander la commune et le quartier' },
    { ok: Number(item.price) > 0, label: 'Prix affiché', value: Number(item.price) > 0 ? money(item.price) : 'Non affiché', missing: 'Demander le prix' },
  ];
}

function favButton(item, active = false, extraClass = '') {
  const label = active ? 'Retirer des favoris' : 'Ajouter aux favoris';
  return `<button type="button" class="gf-fav ${extraClass}" data-fav="${esc(item.id)}" aria-pressed="${active ? 'true' : 'false'}" aria-label="${label}">${icon('heart', 17)}</button>`;
}

function renderGuide() {
  return `<div class="gf-progress" data-gf-progress aria-hidden="true"><i></i></div>

  <section class="gf-hero" id="gf-top">
    <div class="gf-hero__media"><img src="/IMAGE/Maision_3.jpeg" alt="Vue aérienne d’un lotissement en Côte d’Ivoire" data-gf-hero></div>
    <div class="gf-hero__veil"></div>
    <svg class="gf-hero__cadastral" viewBox="0 0 1200 700" preserveAspectRatio="none" aria-hidden="true">
      <g fill="none" stroke="rgba(143,176,255,.34)" stroke-width="1">
        <path d="M80 70 420 40 510 250 260 320Z"/><path d="M510 250 760 150 900 330 660 400 510 250Z"/>
        <path d="M260 320 510 250 520 520 190 560Z"/><path d="M660 400 900 330 1080 520 760 620 520 520 660 400Z"/>
        <path d="M190 560 520 520 760 620 430 680Z"/>
      </g>
      <g fill="rgba(47,107,255,.9)"><circle cx="510" cy="250" r="4"/><circle cx="660" cy="400" r="4"/><circle cx="520" cy="520" r="4"/></g>
      <line class="gf-hero__scan" x1="0" y1="0" x2="0" y2="700" stroke="rgba(143,176,255,.55)" stroke-width="2"/>
    </svg>
    <div class="container gf-hero__inner">
      <div class="gf-hero__copy">
        <span class="eyebrow">Guide foncier · Côte d’Ivoire</span>
        <h1>Avant de signer,<br><em>lisez le sol.</em></h1>
        <p>Un parcours clair pour comprendre ce que contient une annonce, ce que prouve un ACD et ce qui reste toujours à vérifier auprès des services compétents.</p>
        <div class="gf-hero__actions">
          <button type="button" class="btn btn--blue" data-gf-scroll="gf-parcours">Commencer le parcours ${icon('arrow', 16)}</button>
          <a class="btn btn--outline" href="${href('/annonces', { property_type: 'land', acd_verified: 'true' })}">Voir les terrains ACD</a>
        </div>
      </div>
      <div class="gf-hero__notice">
        <span class="gf-hero__notice-icon">${icon('shield', 20)}</span>
        <div><strong>À retenir</strong><p>Le badge signale une information renseignée par l’annonceur. Il ne remplace pas la vérification au cadastre.</p></div>
      </div>
    </div>
    <div class="container gf-stats" id="gf-stats">
      <div><strong id="gf-stat-lands">0</strong><span>Terrains publiés</span></div>
      <div><strong id="gf-stat-acd">0</strong><span>Avec numéro ACD</span></div>
      <div><strong id="gf-stat-cities">0</strong><span>Communes couvertes</span></div>
      <div><strong id="gf-stat-sqm">0</strong><span>Prix moyen au m²</span></div>
    </div>
  </section>

  <section class="gf-parcours" id="gf-parcours">
    <div class="container">
      <header class="gf-head" data-gf-reveal>
        <span class="eyebrow">Le parcours, étape par étape</span>
        <h2>Cinq réflexes avant de se lancer.</h2>
        <p>Faites défiler : chaque étape s’allume au bon moment. Cliquez sur une étape pour y revenir.</p>
      </header>
      <div class="gf-parcours__layout">
        <div class="gf-rail" aria-hidden="true">
          <div class="gf-rail__line"><i data-gf-rail></i></div>
          <span data-gf-rail-label>Étape 1 / 5</span>
        </div>
        <ol class="gf-steps" id="gf-steps">
          ${STEPS.map((step, index) => `<li class="gf-step" data-gf-step="${index}" tabindex="0" role="button" aria-label="Aller à l’étape ${index + 1} : ${esc(step.title)}">
            <span class="gf-step__num">${String(index + 1).padStart(2, '0')}</span>
            <div class="gf-step__body">
              <h3>${esc(step.title)}</h3>
              <p>${esc(step.text)}</p>
              <div class="gf-step__tip">${icon('check', 15)}<span>${esc(step.tip)}</span></div>
            </div>
          </li>`).join('')}
        </ol>
      </div>
    </div>
  </section>

  <section class="gf-decoder" id="gf-decodeur">
    <div class="container">
      <header class="gf-head" data-gf-reveal>
        <span class="eyebrow">Décodeur d’annonce</span>
        <h2>Lisez une annonce en 10 secondes.</h2>
        <p>Choisissez une annonce réelle publiée sur Ivoire Toit. Les signaux ci-dessous sont calculés uniquement à partir des champs renseignés.</p>
      </header>
      <div class="gf-decoder__controls" data-gf-reveal>
        <div class="gf-segment" role="group" aria-label="Type d’annonces à analyser">
          <button type="button" class="is-active" data-gf-scope="land" aria-pressed="true">Terrains</button>
          <button type="button" data-gf-scope="all" aria-pressed="false">Tous les biens</button>
        </div>
        <label class="gf-decoder__select"><span>Choisir une annonce</span><select id="gf-pick" aria-label="Choisir une annonce"></select></label>
      </div>
      <div class="gf-decoder__card" id="gf-decoder">
        <div class="gf-decoder__loading">Chargement des annonces…</div>
      </div>
      <p class="gf-disclaimer" data-gf-reveal>${icon('shield', 14)} Le score mesure la complétude de la fiche, pas la validité juridique du bien. Vérification auprès des services compétents indispensable.</p>
    </div>
  </section>

  <section class="gf-dossier" id="gf-documents">
    <div class="container gf-dossier__layout">
      <div class="gf-dossier__intro" data-gf-reveal>
        <span class="eyebrow">Le dossier du terrain</span>
        <h2>Les documents qui font la différence.</h2>
        <p>Préparez votre dossier en trois temps. Cette liste est indicative : votre notaire est le bon interlocuteur pour l’adapter à votre situation.</p>
        <div class="gf-dossier__visual" aria-hidden="true">
          <div class="gf-dossier__sheet gf-dossier__sheet--back"></div>
          <div class="gf-dossier__sheet gf-dossier__sheet--mid"></div>
          <div class="gf-dossier__sheet gf-dossier__sheet--front"><span>ACD</span><i></i><i></i><i></i></div>
        </div>
      </div>
      <div class="gf-dossier__panel" data-gf-reveal>
        <div class="gf-tabs" id="gf-tabs" role="tablist" aria-label="Étapes du dossier">
          <span class="gf-tabs__indicator" data-gf-tab-indicator></span>
          ${DOCS.map((tab, index) => `<button type="button" role="tab" class="${index === 0 ? 'is-active' : ''}" data-gf-tab="${index}" aria-selected="${index === 0}">${esc(tab.label)}</button>`).join('')}
        </div>
        <div class="gf-tabs__panel" id="gf-tab-panel" role="tabpanel"></div>
      </div>
    </div>
  </section>

  <section class="gf-check" id="gf-checklist">
    <div class="container gf-check__layout">
      <div class="gf-check__head" data-gf-reveal>
        <span class="eyebrow">Checklist personnelle</span>
        <h2>Votre chemin, cases par cases.</h2>
        <p>Cochez au fur et à mesure. Votre progression est conservée sur cet appareil.</p>
        <div class="gf-check__gauge">
          <svg viewBox="0 0 100 100" aria-hidden="true">
            <circle class="gf-check__gauge-track" cx="50" cy="50" r="42"></circle>
            <circle class="gf-check__gauge-value" cx="50" cy="50" r="42" data-gf-gauge></circle>
          </svg>
          <div><strong id="gf-check-count">0 / ${CHECKS.length}</strong><span>étapes validées</span></div>
        </div>
        <button type="button" class="gf-check__reset" data-gf-reset>Réinitialiser la checklist</button>
        <div class="gf-check__celebrate" data-gf-celebrate aria-hidden="true"></div>
      </div>
      <div class="gf-check__list" id="gf-checklist-list" data-gf-reveal>
        ${CHECKS.map((item, index) => `<label class="gf-check__item" data-gf-check-item>
          <input type="checkbox" data-gf-check="${index}">
          <span class="gf-check__box">${icon('check', 14)}</span>
          <span class="gf-check__text"><small>${esc(item.phase)}</small>${esc(item.text)}</span>
        </label>`).join('')}
      </div>
    </div>
  </section>

  <section class="gf-listings" id="gf-terrains">
    <div class="container">
      <header class="gf-head" data-gf-reveal>
        <span class="eyebrow">À analyser maintenant</span>
        <h2>Des terrains réels, pas des promesses.</h2>
        <p>Choisissez une annonce et revenez au décodeur pour lire ses signaux.</p>
      </header>
      <div class="gf-listings__grid" id="gf-listings"><div class="gf-decoder__loading">Chargement des terrains…</div></div>
      <div class="gf-listings__more" data-gf-reveal><a class="btn btn--outline" href="${href('/annonces', { property_type: 'land', acd_verified: 'true' })}">Voir tous les terrains ACD ${icon('arrow', 15)}</a></div>
    </div>
  </section>

  <section class="gf-faq" id="gf-faq">
    <div class="container gf-faq__layout">
      <header class="gf-head" data-gf-reveal>
        <span class="eyebrow">Questions fréquentes</span>
        <h2>Les réponses avant les doutes.</h2>
        <p>Une question sur le badge, le compte ou le contact ? Commencez ici.</p>
      </header>
      <div class="gf-faq__list" id="gf-faq-list">
        ${FAQ.map((item, index) => `<div class="gf-faq__item" data-gf-reveal>
          <button type="button" class="gf-faq__q" data-gf-faq="${index}" aria-expanded="false" aria-controls="gf-faq-panel-${index}">
            <span>${esc(item.q)}</span><svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="m9 6 6 6-6 6"/></svg>
          </button>
          <div class="gf-faq__a" id="gf-faq-panel-${index}" hidden><p>${esc(item.a)}</p></div>
        </div>`).join('')}
      </div>
    </div>
  </section>

  <section class="gf-final" data-gf-reveal>
    <div class="gf-final__media"><img src="/IMAGE/Acceuil3.jpeg" alt="Terrain et habitat en Côte d’Ivoire" data-gf-final></div>
    <div class="gf-final__veil"></div>
    <div class="container gf-final__inner">
      <span class="eyebrow">Passez à la lecture des annonces</span>
      <h2>Votre terrain, enfin lisible.</h2>
      <p>Appliquez ce parcours aux annonces publiées, puis contactez l’annonceur en connaissance de cause.</p>
      <div class="gf-final__actions">
        <a class="btn btn--blue" href="${href('/annonces', { property_type: 'land', acd_verified: 'true' })}">Voir les terrains ACD ${icon('arrow', 16)}</a>
        <a class="btn btn--outline" href="${href('/estimer')}">Estimer un bien</a>
      </div>
    </div>
  </section>`;
}

function drawDecoder(root, item, activeFavorite = false) {
  const box = root.querySelector('#gf-decoder');
  if (!item) {
    box.innerHTML = emptyState('Aucune annonce à analyser.', 'Les annonces publiées apparaîtront ici.');
    return;
  }
  const signals = signalList(item);
  const score = signals.filter((signal) => signal.ok).length;
  const sqm = perSqm(item);
  box.innerHTML = `<div class="gf-decoder__grid">
    <div class="gf-decoder__property">
      <img src="${esc(propertyImage(item))}" alt="${esc(item.title)}" data-gf-img>
      <div class="gf-decoder__property-body">
        <div class="gf-decoder__topline">
          <span class="badge badge--blue">${icon('shield', 13)} ${item.acd_verified ? 'ACD vérifié' : 'Terrain / bien publié'}</span>
          ${favButton(item, activeFavorite)}
        </div>
        <h3>${esc(item.title)}</h3>
        <p>${icon('pin', 14)} ${esc(place(item) || 'Localisation non renseignée')}</p>
        <div class="gf-decoder__price"><strong>${esc(money(item.price))}</strong>${item.transaction_type === 'rent' ? '<small>/ mois</small>' : ''}</div>
        <div class="gf-decoder__meta">
          <span>${icon('area', 14)} ${item.area_sqm ? `${number(item.area_sqm)} m²` : 'Surface non renseignée'}</span>
          ${sqm ? `<span>${esc(money(sqm))} / m²</span>` : ''}
        </div>
        <a class="gf-decoder__link" href="#/annonce/${esc(item.id)}">Ouvrir l’annonce ${icon('arrow', 14)}</a>
      </div>
    </div>
    <div class="gf-decoder__analysis">
      <div class="gf-decoder__score">
        <svg viewBox="0 0 100 100" aria-hidden="true">
          <circle class="gf-check__gauge-track" cx="50" cy="50" r="42"></circle>
          <circle class="gf-check__gauge-value" cx="50" cy="50" r="42" data-gf-decoder-gauge></circle>
        </svg>
        <div><strong data-gf-decoder-score>0 / 5</strong><span>champs renseignés</span></div>
      </div>
      <ul class="gf-signals">
        ${signals.map((signal) => `<li class="${signal.ok ? 'is-ok' : 'is-missing'}">
          <span class="gf-signals__icon">${icon(signal.ok ? 'check' : 'arrow', 13)}</span>
          <span class="gf-signals__body"><small>${esc(signal.label)}</small><strong>${esc(signal.value)}</strong>${signal.ok ? '' : `<em>${esc(signal.missing)}</em>`}</span>
        </li>`).join('')}
      </ul>
    </div>
  </div>`;
  const circumference = 2 * Math.PI * 42;
  const gauge = box.querySelector('[data-gf-decoder-gauge]');
  gauge.style.strokeDasharray = String(circumference);
  tween(750, (progress) => {
    gauge.style.strokeDashoffset = String(circumference * (1 - (score / signals.length) * progress));
  });
  countUp(box.querySelector('[data-gf-decoder-score]'), score, (value) => `${Math.round(value)} / 5`);
  popIn([...box.querySelectorAll('.gf-signals li')], 380, 55);
  const img = box.querySelector('[data-gf-img]');
  const ready = () => img.classList.add('is-loaded');
  img.addEventListener('load', ready, { once: true });
  if (img.complete) ready();
  if (!reduced()) {
    box.animate([{ opacity: 0, transform: 'translateY(10px)' }, { opacity: 1, transform: 'none' }],
      { duration: 420, easing: 'cubic-bezier(.22,1,.36,1)' });
  }
}

function drawListings(root, lands, favorites = {}) {
  const box = root.querySelector('#gf-listings');
  if (!lands.length) {
    box.innerHTML = emptyState('Aucun terrain publié pour le moment.', 'Les terrains avec ACD apparaîtront ici dès leur publication.');
    return;
  }
  box.innerHTML = lands.slice(0, 6).map((item) => {
    const sqm = perSqm(item);
    return `<article class="gf-listing" data-gf-reveal data-gf-open="${esc(item.id)}" tabindex="0" role="button" aria-label="Analyser ${esc(item.title)}">
      <div class="gf-listing__media">
        <img src="${esc(propertyImage(item))}" alt="${esc(item.title)}" loading="lazy" data-gf-img>
        ${favButton(item, Boolean(favorites[item.id]), 'gf-fav--overlay')}
      </div>
      <div class="gf-listing__body">
        <span>${icon('pin', 13)} ${esc(place(item) || 'Côte d’Ivoire')}</span>
        <h3>${esc(item.title)}</h3>
        <div class="gf-listing__foot">
          <strong>${esc(money(item.price))}</strong>
          <span>${item.acd_number ? `ACD n° ${esc(item.acd_number)}` : 'Numéro ACD à demander'}</span>
        </div>
        ${sqm ? `<small>${esc(money(sqm))} / m²</small>` : ''}
      </div>
    </article>`;
  }).join('');
  box.querySelectorAll('[data-gf-img]').forEach((img) => {
    const ready = () => img.classList.add('is-loaded');
    img.addEventListener('load', ready, { once: true });
    if (img.complete) ready();
  });
  popIn([...box.querySelectorAll('.gf-listing')], 480, 70);
}

function setupScrollEffects(root) {
  const bar = root.querySelector('[data-gf-progress] i');
  const hero = root.querySelector('[data-gf-hero]');
  const final = root.querySelector('[data-gf-final]');
  let ticking = false;
  const update = () => {
    const max = document.documentElement.scrollHeight - window.innerHeight;
    bar.style.transform = `scaleX(${max > 0 ? Math.min(window.scrollY / max, 1) : 0})`;
    if (!reduced() && hero) hero.style.transform = `scale(1.08) translate3d(0, ${Math.min(window.scrollY, 640) * 0.12}px, 0)`;
    if (!reduced() && final) {
      const rect = final.getBoundingClientRect();
      if (rect.top < window.innerHeight && rect.bottom > 0) {
        final.style.transform = `scale(1.1) translate3d(0, ${(rect.top / window.innerHeight) * -16}px, 0)`;
      }
    }
    ticking = false;
  };
  const onScroll = () => { if (!ticking) { ticking = true; requestAnimationFrame(update); } };
  window.addEventListener('scroll', onScroll, { passive: true });
  window.addEventListener('resize', update);
  update();
  trackGuide(() => {
    window.removeEventListener('scroll', onScroll);
    window.removeEventListener('resize', update);
  });
}

function setupSteps(root) {
  const steps = [...root.querySelectorAll('[data-gf-step]')];
  const rail = root.querySelector('[data-gf-rail]');
  const label = root.querySelector('[data-gf-rail-label]');
  let lockedUntil = 0;
  const activate = (index, lock = false) => {
    steps.forEach((step, i) => step.classList.toggle('is-active', i === index));
    rail.style.height = `${((index + 1) / steps.length) * 100}%`;
    label.textContent = `Étape ${index + 1} / ${steps.length}`;
    if (lock) lockedUntil = Date.now() + 900;
  };
  activate(0);
  steps.forEach((step, index) => {
    const go = () => {
      activate(index, true);
      step.scrollIntoView({ behavior: reduced() ? 'auto' : 'smooth', block: 'center' });
    };
    step.addEventListener('click', go);
    step.addEventListener('keydown', (event) => {
      if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); go(); }
    });
  });
  if (!('IntersectionObserver' in window)) return;
  const observer = new IntersectionObserver((entries) => {
    if (Date.now() < lockedUntil) return;
    const visible = entries.filter((entry) => entry.isIntersecting)
      .sort((a, b) => b.intersectionRatio - a.intersectionRatio)[0];
    if (visible) activate(steps.indexOf(visible.target));
  }, { rootMargin: '-25% 0px -55% 0px', threshold: [0, 0.2, 0.6] });
  steps.forEach((step) => observer.observe(step));
  trackGuide(() => observer.disconnect());
}

function setupTabs(root) {
  const tabs = [...root.querySelectorAll('[data-gf-tab]')];
  const indicator = root.querySelector('[data-gf-tab-indicator]');
  const panel = root.querySelector('#gf-tab-panel');
  let current = -1;
  let timeout = null;
  const paint = (index) => {
    panel.innerHTML = `<ul>${DOCS[index].items.map(([title, text], i) => `<li style="--i:${i}"><span>${String(i + 1).padStart(2, '0')}</span><div><strong>${esc(title)}</strong><p>${esc(text)}</p></div></li>`).join('')}</ul>`;
    current = index;
  };
  const show = (index, immediate = false) => {
    tabs.forEach((tab, i) => {
      tab.classList.toggle('is-active', i === index);
      tab.setAttribute('aria-selected', String(i === index));
    });
    // Suivre l'onglet actif même lorsqu'il passe sur une seconde ligne (320 px).
    indicator.style.setProperty('--tab-x', `${tabs[index].offsetLeft}px`);
    indicator.style.setProperty('--tab-y', `${tabs[index].offsetTop + tabs[index].offsetHeight - 2}px`);
    indicator.style.setProperty('--tab-w', `${tabs[index].offsetWidth}px`);
    if (index === current) return;
    clearTimeout(timeout);
    if (reduced() || immediate) {
      panel.classList.remove('is-leaving');
      paint(index);
      return;
    }
    panel.classList.add('is-leaving');
    timeout = setTimeout(() => {
      paint(index);
      requestAnimationFrame(() => panel.classList.remove('is-leaving'));
    }, 260);
  };
  tabs.forEach((tab, index) => tab.addEventListener('click', () => show(index)));
  show(0, true);
  const onResize = () => show(tabs.findIndex((tab) => tab.classList.contains('is-active')), true);
  window.addEventListener('resize', onResize);
  trackGuide(() => { clearTimeout(timeout); window.removeEventListener('resize', onResize); });
}

function setupChecklist(root) {
  const boxes = [...root.querySelectorAll('[data-gf-check]')];
  const gauge = root.querySelector('[data-gf-gauge]');
  const count = root.querySelector('#gf-check-count');
  const celebrate = root.querySelector('[data-gf-celebrate]');
  const circumference = 2 * Math.PI * 42;
  gauge.style.strokeDasharray = String(circumference);
  let saved = [];
  try { saved = JSON.parse(window.localStorage.getItem(CHECK_KEY) || '[]'); } catch { saved = []; }
  if (!Array.isArray(saved)) saved = [];

  const paint = (animate = true) => {
    const done = boxes.filter((box) => box.checked).length;
    boxes.forEach((box) => box.closest('[data-gf-check-item]')?.classList.toggle('is-done', box.checked));
    count.textContent = `${done} / ${boxes.length}`;
    const offset = circumference * (1 - done / boxes.length);
    if (animate && !reduced()) tween(520, (progress) => { gauge.style.strokeDashoffset = String(circumference - (circumference - offset) * progress); });
    else gauge.style.strokeDashoffset = String(offset);
    if (done === boxes.length && animate && !reduced()) {
      celebrate.innerHTML = Array.from({ length: 12 }, (_, i) => `<i style="--i:${i};--x:${(Math.random() - 0.5) * 220}px"></i>`).join('');
      const timer = setTimeout(() => { celebrate.innerHTML = ''; }, 1400);
      trackGuide(() => clearTimeout(timer));
    }
  };

  boxes.forEach((box) => {
    box.checked = saved.includes(Number(box.dataset.gfCheck));
    box.addEventListener('change', () => {
      const state = boxes.filter((node) => node.checked).map((node) => Number(node.dataset.gfCheck));
      window.localStorage.setItem(CHECK_KEY, JSON.stringify(state));
      paint();
    });
  });
  root.querySelector('[data-gf-reset]').addEventListener('click', () => {
    boxes.forEach((box) => { box.checked = false; });
    window.localStorage.setItem(CHECK_KEY, '[]');
    paint();
  });
  paint(false);
}

function setupFaq(root) {
  const buttons = [...root.querySelectorAll('[data-gf-faq]')];
  buttons.forEach((button) => {
    button.addEventListener('click', () => {
      const panel = root.querySelector(`#${button.getAttribute('aria-controls')}`);
      const open = button.getAttribute('aria-expanded') === 'true';
      buttons.forEach((other) => {
        if (other === button) return;
        other.setAttribute('aria-expanded', 'false');
        const otherPanel = root.querySelector(`#${other.getAttribute('aria-controls')}`);
        otherPanel.hidden = true;
        otherPanel.style.height = '';
      });
      if (open) {
        button.setAttribute('aria-expanded', 'false');
        panel.hidden = true;
        panel.style.height = '';
        return;
      }
      button.setAttribute('aria-expanded', 'true');
      panel.hidden = false;
      if (reduced()) { panel.style.height = ''; return; }
      panel.style.height = '0px';
      requestAnimationFrame(() => { panel.style.height = `${panel.scrollHeight}px`; });
      panel.addEventListener('transitionend', () => { if (button.getAttribute('aria-expanded') === 'true') panel.style.height = 'auto'; }, { once: true });
    });
  });
}

function setupReveal(root) {
  const nodes = [...root.querySelectorAll('[data-gf-reveal]')];
  if (reduced() || !('IntersectionObserver' in window)) {
    nodes.forEach((node) => node.classList.add('is-visible'));
    return;
  }
  const observer = new IntersectionObserver((entries) => {
    entries.forEach((entry) => {
      if (entry.isIntersecting) {
        entry.target.classList.add('is-visible');
        observer.unobserve(entry.target);
      }
    });
  }, { threshold: 0.08 });
  nodes.forEach((node) => observer.observe(node));
  trackGuide(() => observer.disconnect());
}

export const guide = {
  title: 'Guide foncier — Ivoire Toit',
  auth: false,
  render: renderGuide,

  async mount(ctx, root) {
    cleanupGuide();
    setupScrollEffects(root);
    setupSteps(root);
    setupTabs(root);
    setupChecklist(root);
    setupFaq(root);
    root.querySelectorAll('[data-gf-scroll]').forEach((button) => {
      button.addEventListener('click', () => root.querySelector(`#${button.dataset.gfScroll}`)?.scrollIntoView({ behavior: reduced() ? 'auto' : 'smooth' }));
    });

    try {
      const [landResult, allResult] = await Promise.all([
        api('/properties', { params: { property_type: 'land', status: 'published', page: 1, page_size: 50 }, auth: false }),
        api('/properties', { params: { status: 'published', page: 1, page_size: 50 }, auth: false }),
      ]);
      const lands = landResult.items || [];
      const all = allResult.items || [];
      const favorites = await initialFavorites(all.length ? all : lands);
      root.__gfFavorites = favorites;
      const cities = new Set(lands.map((item) => item.city).filter(Boolean));
      const perSqmValues = lands.map(perSqm).filter((value) => value > 0);
      const avgSqm = perSqmValues.length ? Math.round(perSqmValues.reduce((sum, value) => sum + value, 0) / perSqmValues.length) : 0;
      const stats = [
        ['#gf-stat-lands', landResult.total || 0, (value) => number(Math.round(value))],
        ['#gf-stat-acd', lands.filter((item) => item.acd_number).length, (value) => String(Math.round(value))],
        ['#gf-stat-cities', cities.size, (value) => String(Math.round(value))],
        ['#gf-stat-sqm', avgSqm, (value) => (value > 0 ? money(Math.round(value)) : '—')],
      ];
      stats.forEach(([selector, value, formatter], index) => countUp(root.querySelector(selector), value, formatter, 160 + index * 110));

      drawListings(root, lands, favorites);
      const pick = root.querySelector('#gf-pick');
      let scope = 'land';
      const fillPick = () => {
        const items = scope === 'land' ? lands : all;
        pick.innerHTML = items.map((item) => `<option value="${esc(item.id)}">${esc(item.title)}</option>`).join('');
        if (items[0]) drawDecoder(root, items[0], Boolean(root.__gfFavorites[items[0].id]));
        else drawDecoder(root, null);
      };
      fillPick();
      pick.addEventListener('change', () => {
        const items = scope === 'land' ? lands : all;
        const selected = items.find((item) => String(item.id) === pick.value);
        drawDecoder(root, selected, Boolean(root.__gfFavorites[selected?.id]));
      });
      root.querySelectorAll('[data-gf-scope]').forEach((button) => {
        button.addEventListener('click', () => {
          scope = button.dataset.gfScope;
          root.querySelectorAll('[data-gf-scope]').forEach((other) => {
            const active = other === button;
            other.classList.toggle('is-active', active);
            other.setAttribute('aria-pressed', String(active));
          });
          fillPick();
        });
      });
      root.querySelectorAll('[data-gf-open]').forEach((card) => {
        const open = (event) => {
          if (event?.target?.closest?.('[data-fav]')) return;
          const id = card.dataset.gfOpen;
          const inLand = lands.some((item) => String(item.id) === id);
          scope = inLand ? 'land' : 'all';
          root.querySelectorAll('[data-gf-scope]').forEach((other) => {
            const active = other.dataset.gfScope === scope;
            other.classList.toggle('is-active', active);
            other.setAttribute('aria-pressed', String(active));
          });
          fillPick();
          pick.value = id;
          const selected = (scope === 'land' ? lands : all).find((item) => String(item.id) === id);
          drawDecoder(root, selected, Boolean(root.__gfFavorites[id]));
          root.querySelector('#gf-decodeur').scrollIntoView({ behavior: reduced() ? 'auto' : 'smooth' });
        };
        card.addEventListener('click', open);
        card.addEventListener('keydown', (event) => {
          if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); open(event); }
        });
      });

      // Le gestionnaire global de l'app traite le clic sur [data-fav] ; on
      // resynchronise ensuite toutes les cartes et la fiche analysée avec l'API.
      root.addEventListener('click', (event) => {
        const button = event.target.closest('[data-fav]');
        if (!button || !session.isAuthenticated()) return;
        const id = button.dataset.fav;
        const expected = button.getAttribute('aria-pressed') !== 'true';
        root.__gfFavorites = { ...(root.__gfFavorites || {}), [id]: expected };
        setTimeout(async () => {
          try {
            const state = Boolean(await api(`/favorites/check/${id}`));
            root.__gfFavorites = { ...(root.__gfFavorites || {}), [id]: state };
            root.querySelectorAll(`[data-fav="${id}"]`).forEach((node) => {
              node.setAttribute('aria-pressed', String(state));
              node.setAttribute('aria-label', state ? 'Retirer des favoris' : 'Ajouter aux favoris');
            });
          } catch { /* l'état appliqué par le gestionnaire global reste inchangé */ }
        }, 450);
      });
    } catch (error) {
      root.querySelector('#gf-decoder').innerHTML = emptyState('Données indisponibles', errorMessage(error));
      root.querySelector('#gf-listings').innerHTML = emptyState('Chargement impossible', errorMessage(error));
    }
    setupReveal(root);
  },
};
