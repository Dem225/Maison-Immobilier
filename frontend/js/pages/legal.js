// Pages légales — contenus à compléter, aucun texte juridique inventé.

import { esc } from '../core/ui.js';

function legalPage(title, sections) {
  return {
    title: `${title} — Ivoire Toit`,
    auth: false,
    render() {
      return `<div class="container">
        <header class="page-head" style="padding-bottom:24px">
          <span class="eyebrow">Informations légales</span>
          <h1 style="margin-top:18px">${esc(title)}</h1>
          <p class="todo-note">[Texte à compléter et à valider juridiquement avant mise en production.]</p>
        </header>
        <div class="prose">
          ${sections.map((section) => `<h2>${esc(section.title)}</h2><p>${esc(section.text)}</p><p class="todo-note">[À compléter]</p>`).join('')}
          <h2>Contact</h2>
          <p>Ivoire Toit · Plateau, Immeuble CCIA, Abidjan · contact@ivoiretoit.ci · +225 01 40 44 53 50</p>
        </div>
      </div>`;
    },
  };
}

export const conditions = legalPage("Conditions d'utilisation", [
  { title: 'Objet de la plateforme', text: 'Ivoire Toit met en relation des annonceurs et des personnes recherchant un bien immobilier en Côte d’Ivoire, avec un accent particulier sur la transparence des titres fonciers.' },
  { title: 'Compte utilisateur', text: 'L’accès aux favoris, à la messagerie et à la publication d’annonces nécessite un compte vérifié. Chaque utilisateur est responsable de l’exactitude des informations qu’il publie.' },
  { title: 'Annonces et certification ACD', text: 'Le badge « ACD vérifié » signale que le numéro d’ACD a été renseigné par l’annonceur. Il ne constitue pas une garantie et ne remplace pas les vérifications auprès de l’administration.' },
  { title: 'Responsabilités', text: 'Les transactions se font sous la responsabilité des parties. Ivoire Toit n’intervient pas comme intermédiaire financier.' },
]);

export const confidentialite = legalPage('Politique de confidentialité', [
  { title: 'Données collectées', text: 'Les informations fournies lors de l’inscription, de la publication d’annonces et des échanges via la messagerie sont utilisées pour le fonctionnement du service.' },
  { title: 'Utilisation des données', text: 'Les données servent à afficher les annonces, à authentifier les utilisateurs et à permettre la prise de contact entre les parties.' },
  { title: 'Conservation et sécurité', text: 'Les mots de passe sont hachés côté serveur. Les jetons d’accès sont conservés localement sur l’appareil de l’utilisateur.' },
  { title: 'Vos droits', text: 'Vous pouvez modifier votre profil depuis votre espace personnel. [Compléter : procédure d’exercice des droits et contact du délégué à la protection des données.]' },
]);
