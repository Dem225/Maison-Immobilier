# Brief complet — reconstruire le frontend IVOIRE TOIT à partir du backend actuel

Ce document est la source de vérité pour recréer le frontend **sans modifier le backend**. Il décrit l'état réel du dépôt, le contrat HTTP exact, les données disponibles et les décisions d'implémentation à respecter.

- Référence technique exhaustive : [`PLAN_BACKEND.md`](PLAN_BACKEND.md)
- Commandes : [`COMMANDES.md`](COMMANDES.md)
- Vue générale : [`README.md`](README.md)

---

## 1. État de départ — très important

| Élément | État actuel |
|---|---|
| `backend/` | Opérationnel, API sur `http://localhost:3000/api/v1` |
| `frontend/` | **Supprimé** : `/`, `/html/...`, `/css/...`, `/js/...`, `/IMAGE/...` renvoient `404` |
| Base `backend/ivoiretoit.db` | Schéma créé, ** toutes les tables métier vides** |
| Comptes | **Aucun**, aucun compte de démonstration, aucun mot de passe à coder en dur |
| `alembic_version` | `b252d3ce6e5f` |
| `uv run python -m app.seeds` | Initialise le schéma uniquement, n'insère aucune donnée |
| Tests backend | `uv run pytest -q` → **21 passés** |

Conséquences directes pour le frontend :

1. Il doit démarrer avec des **états vides** partout (annonces, favoris, messages, estimations).
2. Il doit proposer un **premier parcours d'inscription + vérification d'email** ; il n'existe aucun compte prêt à l'emploi.
3. Le premier `super_admin` doit être créé manuellement en base (voir `README.md`) : ne pas prévoir de bouton « promouvoir en admin », aucun endpoint ne le permet.
4. Le backend **ne sert pas de fallback SPA** : utiliser un **routage par hash** (`#/...`), sinon un rechargement sur `/annonce/12` renverrait `404`.
5. Les pages passerelles attendues par le backend n'existent plus : il faut les recréer aux chemins exacts indiqués en §9.

---

## 2. Ce que le backend impose (contraintes non négociables)

### 2.1 Origine et base URL

- Quand le frontend est servi par le backend : `API_BASE = window.location.origin + '/api/v1'`.
- Quand il est servi séparément (Live Server `:5500`, Vite `:5173`, etc.) : `API_BASE = 'http://localhost:3000/api/v1'`.
- Origines CORS autorisées par défaut : `http://localhost:5500`, `http://127.0.0.1:5500`, `http://localhost:3000`, `http://127.0.0.1:3000`.
- Le backend peut servir `frontend/` sur `/` uniquement si `SERVE_FRONTEND=true` **et** si le dossier existe. Actuellement le dossier n'existe pas : le montage est ignoré.

### 2.2 Authentification

- Aucun cookie : toutes les routes protégées exigent `Authorization: Bearer <access_token>`.
-_access token_ : 60 min ; _refresh token_ : 7 jours.
- Sur `401`, tenter **une seule fois** `POST /auth/refresh`, puis rejouer la requête. Si le refresh échoue, effacer la session et rediriger vers la connexion.
- Sur `403`, ne pas tenter de refresh : afficher le message d'accès refusé.
- Ne pas confondre access et refresh : le backend vérifie le champ `type` du JWT.
- Rôles : `buyer`, `seller`, `super_admin`. L'inscription publique refuse `super_admin` (`422`).

### 2.3 Données

- Montants : entiers en **FCFA**, sans devise dans la valeur.
- Dates : ISO 8601.
- `images` et `amenities` : tableaux de chaînes.
- Booléens JSON ; en query string, `true`/`false`.
- Pagination : seule `GET /properties` est paginée ; `pages = 0` quand `total = 0`.
- Erreurs métier : `{"detail": "message français", "code": "...", ...}` ; erreurs de validation : `422` avec `detail` sous forme de tableau.

### 2.4 Assets à recréer

Le backend sert les fichiers depuis `frontend/`. Recréer au minimum :

```
frontend/
├── index.html
├── html/
│   ├── VERIFIER_EMAIL.html
│   ├── MOT_DE_PASSE_OUBLIE.html
│   └── OAUTH_CALLBACK.html
├── css/
├── js/
└── IMAGE/
    ├── Maision_1.jpeg
    ├── Maision_2.jpeg
    ├── Maision_3.jpeg
    ├── Acceuil3.jpeg
    ├── LOGO.png
    └── uploads/          # créé aussi automatiquement au 1er POST /uploads
```

Les images `Maision_*.jpeg` et `Acceuil3.jpeg` sont les images de secours historiques. Les annonces créées via l'API peuvent utiliser `/IMAGE/uploads/<uuid>.<ext>`.

---

## 3. Architecture backend en couches

| Couche | Rôle |
|---|---|
| `app/main.py` | FastAPI, CORS, middleware no-cache en dev, montage statique conditionnel, `/health` |
| `app/core/` | `.env`, JWT/bcrypt, erreurs métier `AppError` |
| `app/database/` | `Base`, moteur SQLAlchemy, `get_db`, `init_db` |
| `app/models/` | `User`, `Property`, `Favorite`, `Message`, `EvaluationRequest` |
| `app/schemas/` | Validation Pydantic des entrées et sérialisation des sorties |
| `app/services/` | Logique métier réutilisable par les routes |
| `app/api/v1/` | Routes HTTP groupées en 8 routeurs |
| `app/seeds.py` | Initialisation du schéma, sans données |
| `migrations/` | Révisions Alembic |
| `tests/` | `pytest` + `TestClient`, SQLite en mémoire |

Routeurs montés sous `/api/v1` : `auth`, `users`, `properties`, `favorites`, `messages`, `credit`, `evaluations`, `uploads`.

---

## 4. Schéma de base (utile pour formuler les écrans)

### `users`
`id`, `email` (unique), `full_name`, `hashed_password`, `phone?`, `role` (`buyer`/`seller`/`super_admin`), `is_active`, `is_verified`, `verification_code_hash?`, `verification_code_expires_at?`, `verification_code_attempts`, `created_at`.

### `properties`
`id`, `title`, `description?`, `transaction_type` (`sale`/`rent`), `property_type` (`villa`/`apartment`/`house`/`land`/`studio`/`commercial`), `status` (`draft`/`published`/`sold`/`rented`/`archived`), `city`, `neighborhood?`, `address?`, `latitude?`, `longitude?`, `price`, `bedrooms`, `bathrooms`, `area_sqm?`, `acd_verified`, `acd_number?`, `is_featured`, `images[]`, `amenities[]`, `owner_id` → `users.id`, `created_at`, `updated_at`.

### `favorites`
`id`, `user_id` → `users.id`, `property_id` → `properties.id`, `created_at`. Contrainte d'unicité sur `(user_id, property_id)`.

### `messages`
`id`, `sender_id` → `users.id`, `receiver_id` → `users.id`, `property_id?` → `properties.id`, `subject?`, `body`, `is_read`, `created_at`.

### `evaluation_requests`
`id`, `user_id?` → `users.id`, `city`, `neighborhood?`, `property_type`, `transaction_type`, `area_sqm`, `bedrooms`, `contact_email?`, `status` (`pending`/`completed`/`rejected`), `estimated_value?`, `estimated_min?`, `estimated_max?`, `created_at`.

Cascades : supprimer un utilisateur supprime ses annonces, favoris et messages ; supprimer une annonce supprime ses favoris et messages liés. Les estimations liées passent à `user_id = NULL`.

---

## 5. Contrat API complet

Préfixe global : `/api/v1`. `Auth = oui` ⇒ `Bearer` obligatoire. `422` est possible sur toute route.

### 5.1 Auth

| Méthode / chemin | Auth | Corps / query | Réponse | Notes |
|---|---|---|---|---|
| `POST /auth/register` | non | `email`, `full_name` 2–120, `phone?`, `password` 8–128, `role?` = `buyer` (`seller` autorisé, `super_admin` interdit) | `RegisterOut` (+ `dev_link?`, `dev_code?`) | `201`, `409`, `422`, `403` si appel direct avec `super_admin`. Compte créé non vérifié. |
| `POST /auth/login` | non | `email`, `password` | `Token` | `401`, `403` (inactif/non vérifié). `token_type="bearer"`, `expires_in=3600`. |
| `POST /auth/refresh` | non | `refresh_token` | `Token` | `401`, `403`, `404`. Renvoie un nouveau couple. |
| `GET /auth/verify-email` | non | `token` | `MessageOut` | `200`, `400`, `404`. Lien JWT 24 h. |
| `POST /auth/verify-code` | non | `email`, `code` (6 chiffres) | `MessageOut` | `200`, `400`. 10 min, 5 essais. |
| `POST /auth/resend-verification` | non | `email` | `MessageAvecLienOut` | `200` toujours, même si l'email est inconnu. |
| `POST /auth/forgot-password` | non | `email` | `MessageAvecLienOut` | `200` toujours (anti-énumération). |
| `POST /auth/reset-password` | non | `token`, `new_password` 8–128 | `MessageOut` | `200`, `400`, `404`. Ne connecte pas : rediriger vers login. |
| `GET /auth/google/url` | non | — | `{url}` | `400` si OAuth non configuré : désactiver le bouton. |
| `GET /auth/google/callback` | non | `code`, `state` | `302` | Redirection vers `/html/OAUTH_CALLBACK.html#access_token=...&refresh_token=...`. |
| `GET /auth/me` | oui | — | `UserOut` | Alias de `/users/me`. |

`UserOut` = `id`, `email`, `full_name`, `phone`, `role`, `is_active`, `is_verified`, `created_at`.

### 5.2 Users

| Méthode / chemin | Auth | Corps / query | Réponse | Notes |
|---|---|---|---|---|
| `GET /users/me` | oui | — | `UserOut` | Profil courant. |
| `PATCH /users/me` | oui | `email?`, `full_name?`, `phone?`, `password?` | `UserOut` | `exclude_none` : seuls les champs envoyés sont modifiés. `409` si email pris. |
| `GET /users` | oui, admin | `skip=0`, `limit=50` | `list[UserOut]` | Tableau brut. |
| `GET /users/{user_id}` | oui, admin | — | `UserOut` | `404` si absent. |

### 5.3 Properties

| Méthode / chemin | Auth | Paramètres | Réponse | Notes |
|---|---|---|---|---|
| `GET /properties` | non | `city`, `neighborhood`, `transaction_type`, `property_type`, `min_price`, `max_price`, `min_bedrooms`, `acd_verified`, `featured`, `status=published`, `sort=recent`, `page=1`, `page_size=12` (max 50) | `Paginated[PropertyOut]` | `city` exact insensible à la casse ; `neighborhood` partiel ; statut par défaut `published` ; `sort` ∈ `recent`, `price_asc`, `price_desc`, `area_desc`. |
| `GET /properties/{id}` | non | — | `PropertyOut` | Inclut `owner`. |
| `GET /properties/{id}/similar` | non | — | `list[PropertyOut]` | Max 4, même `transaction_type`, publiées. |
| `POST /properties` | oui, seller/admin | `PropertyCreate` | `PropertyOut` | `201`. `owner_id` ignoré (injecté du token). `buyer` ⇒ `403`. |
| `PATCH /properties/{id}` | oui, propriétaire/admin | `PropertyUpdate` (champs optionnels) | `PropertyOut` | `exclude_none`. Tiers ⇒ `403`. |
| `DELETE /properties/{id}` | oui, propriétaire/admin | — | **204, sans corps** | Supprime aussi favoris et messages liés. |

`Paginated[T]` = `items`, `total`, `page`, `page_size`, `pages`. Liste vide ⇒ `pages = 0`.

`PropertyCreate` / `PropertyUpdate` : `title` 3–180, `description?`, `transaction_type`, `property_type`, `status?`, `city` 2–80, `neighborhood?`, `address?`, `latitude?`, `longitude?`, `price > 0`, `bedrooms >= 0`, `bathrooms >= 0`, `area_sqm? >= 1`, `acd_verified?`, `acd_number?`, `is_featured?`, `images[]`, `amenities[]`.

### 5.4 Favoris

| Méthode / chemin | Auth | Réponse | Notes |
|---|---|---|---|
| `GET /favorites` | oui | `list[FavoriteOut]` | Triés par `created_at` desc. `FavoriteOut` contient le bien complet. |
| `GET /favorites/check/{property_id}` | oui | `bool` JSON | Pas de `404` : renvoie `false` si le bien n'existe pas. |
| `POST /favorites/{property_id}` | oui | `FavoriteOut` | `201`, `404`, `409` si déjà favori. |
| `DELETE /favorites/{property_id}` | oui | `{"detail":"Bien retiré des favoris"}` | `200`, `404` si pas dans les favoris. |

### 5.5 Messages

| Méthode / chemin | Auth | Corps / query | Réponse | Notes |
|---|---|---|---|---|
| `POST /messages` | oui | `receiver_id`, `property_id?`, `subject?`, `body` 5–5000 | `MessageOut` | `201`, `400` (envoi à soi-même), `404`. |
| `GET /messages` | oui | `folder=inbox`, `unread_only=false` | `list[MessageOut]` | `folder=sent` ⇒ expéditeur ; **toute autre valeur** ⇒ destinataire. Pas de pagination. |
| `GET /messages/unread-count` | oui | — | `int` JSON | Messages reçus non lus. |
| `GET /messages/{id}` | oui | — | `MessageOut` | `403` si tiers. **Ne marque pas comme lu.** |
| `PATCH /messages/{id}/read` | oui | — | `{detail, message}` | Seul le destinataire peut marquer comme lu. |

### 5.6 Crédit

| Méthode / chemin | Auth | Corps / query | Réponse | Notes |
|---|---|---|---|---|
| `GET /credit/banks` | non | — | `list[BankOut]` | 6 banques en dur : `sgci` 6.2, `bicici` 6.5, `bnb` 6.8, `boa` 7.0, `ecobank` 6.9, `uba` 7.2. |
| `POST /credit/simulation` | non | `price > 0`, `down_payment >= 0 = 0`, `years 1..30 = 20`, `bank_id?`, `annual_rate? 0..30`, `insurance_rate 0..5 = 0.35` | `CreditSimulationOut` | `400` si apport ≥ prix, `404` si `bank_id` inconnu. Sans `bank_id`, simule les 6 banques. |

Résultat par banque : `bank_id`, `bank_name`, `annual_rate`, `amount_finished`, `monthly_payment`, `monthly_insurance`, `monthly_total`, `total_paid`, `total_interest` (floats arrondis à 2 décimales).

### 5.7 Estimations

| Méthode / chemin | Auth | Corps / query | Réponse | Notes |
|---|---|---|---|---|
| `POST /evaluations` | non (token optionnel) | `city` 2–80, `neighborhood?`, `property_type`, `transaction_type=sale`, `area_sqm > 0`, `bedrooms >= 0 = 0`, `contact_email?` | `EvaluationOut` | `201`. Estimation **immédiate** : `status=completed`, montants calculés. `user_id` renseigné si token valide. |
| `GET /evaluations/me` | oui | — | `list[EvaluationOut]` | Tableau brut. |
| `GET /evaluations` | oui, admin | `skip=0`, `limit=50` | `list[EvaluationOut]` | Tri desc. |
| `GET /evaluations/{id}` | oui, admin | — | `EvaluationOut` | `404`. |
| `PATCH /evaluations/{id}/status` | oui, admin | `status` ∈ `pending`/`completed`/`rejected` | `EvaluationOut` | Ne recalcule pas les montants. |

Estimation indicative : `estimated_value` arrondi au million FCFA, `estimated_min = 90 %`, `estimated_max = 110 %`.

### 5.8 Uploads

| Méthode / chemin | Auth | Corps | Réponse | Notes |
|---|---|---|---|---|
| `POST /uploads` | oui | `multipart/form-data`, champ **`file`** | `{url, filename}` | `201`, `400`, `422`. Extensions `.jpg/.jpeg/.png/.webp/.pdf`, max 5 Mo. `url = /IMAGE/uploads/<uuid>.<ext>`. |

Le dossier `frontend/IMAGE/uploads` est créé automatiquement. Ne pas fixer `Content-Type` manuellement dans `FormData`.

### 5.9 Divers

- `GET /health` → `{"detail":"OK"}` (hors OpenAPI).
- `GET /docs`, `/redoc`, `/openapi.json` : documentation FastAPI.

---

## 6. Conventions et pièges à ne pas rater

1. `GET /properties` filtre `status=published` par défaut. Il n'existe pas de valeur « tous ».
2. `featured=true` filtre `is_featured`.
3. `GET /messages?folder=sent` = envoyés ; **toute autre valeur** = reçus.
4. `PATCH /users/me` et `PATCH /properties/{id}` ignorent les `null`.
5. `DELETE /properties/{id}` répond **204 sans corps** ; `DELETE /favorites/{id}` répond **200 avec corps**.
6. `POST /favorites/{id}` n'est **pas idempotent** : `409` si déjà présent. `DELETE` renvoie `404` si absent. Le frontend doit gérer ces deux codes comme des états déjà atteints.
7. `GET /favorites/check/{id}` renvoie un booléen, pas un objet, et pas de `404`.
8. `dev_link` / `dev_code` ne sont exposés que si `DEBUG=true` **et** `SMTP_HOST` absent. Prévoir `null` en production.
9. Tokens OAuth dans le **fragment** `#`, jamais dans la query string.
10. `pages = 0` sur une liste vide : ne pas afficher « page 1 sur 1 ».
11. Erreurs : afficher `detail` si c'est une chaîne ; si c'est un tableau (422), afficher le premier `msg` ou mapper par `loc`.
12. Le bouton « Publier » doit être conditionné à `seller`/`super_admin` ; un `buyer` recevrait `403`.
13. La modification d'une annonce est autorisée au propriétaire ou à `super_admin` ; comparer `property.owner.id` avec `user.id`.

---

## 7. Parcours à implémenter, page par page

| Route hash | Données backend | Comportement clé |
|---|---|---|
| `#/` | `GET /properties?featured=true&page_size=6`, `GET /properties?page_size=1` | Hero, recherche rapide, annonces en vedette, état vide. |
| `#/annonces` | `GET /properties` + filtres + `page` | Filtres synchronisés dans le hash, pagination, favoris initiaux via `/favorites/check/{id}`. |
| `#/annonce/:id` | `GET /properties/{id}`, `{id}/similar`, `/favorites/check/{id}` | Galerie, ACD, specs, vendeur, contact vers `#/messages?property_id=…&receiver_id=…`, bouton favori, lien Modifier si propriétaire/admin. |
| `#/connexion` | `POST /auth/login`, `GET /auth/google/url` | Redirection `next`, 403 email non vérifié → `#/verifier-email`. |
| `#/inscription` | `POST /auth/register` | Rôles `buyer`/`seller`, force du mot de passe, conditions/confidentialité, affichage `dev_code` si présent. |
| `#/verifier-email?token=…` | `GET /auth/verify-email`, `POST /auth/verify-code`, `POST /auth/resend-verification` | Onglet lien + code 6 chiffres. |
| `#/mot-de-passe-oublie?token=…` | `POST /auth/forgot-password`, `POST /auth/reset-password` | Demande puis réinitialisation. |
| `#/compte` | `GET /auth/me`, `PATCH /users/me`, `GET /evaluations/me` | Profil, mot de passe, estimations, déconnexion. |
| `#/publier` | `POST /properties`, `POST /uploads` | Garde `seller`/admin, 198 communes, uploads multiples. |
| `#/publier/:id` | `GET /properties/{id}`, `PATCH /properties/{id}`, `DELETE /properties/{id}` | Pré-remplissage, suppression confirmée. |
| `#/favoris` | `GET /favorites`, `DELETE /favorites/{id}` | Cartes avec bouton Retirer, état vide. |
| `#/messages` | `GET /messages?folder=…`, `/messages/unread-count`, `PATCH /messages/{id}/read`, `POST /messages` | Onglets Reçus/Envoyés, détail, répondre avec `Re:`. |
| `#/estimer` | `GET /credit/banks`, `POST /credit/simulation`, `POST /evaluations` | Comparateur crédit + estimation bien, mention indicatif. |
| `#/guide-foncier` | Contenu statique + `GET /properties` optionnel | ACD, documents, checklist `localStorage`, FAQ. |
| `#/conditions`, `#/confidentialite` | Contenu statique | Pages légales. |
| Admin (optionnel) | `GET /users`, `GET /evaluations`, `PATCH /evaluations/{id}/status` | Garde `super_admin` ; aucun compte n'existe tant qu'il n'est pas créé manuellement. |

---

## 8. Structure de fichiers recommandée

```
frontend/
├── index.html                    # coquille SPA : header, <main id="app">, footer
├── html/
│   ├── VERIFIER_EMAIL.html       # → /#/verifier-email?<query>
│   ├── MOT_DE_PASSE_OUBLIE.html  # → /#/mot-de-passe-oublie?<query>
│   └── OAUTH_CALLBACK.html       # lit #access_token & #refresh_token, loadMe, → /#/compte
├── css/
│   ├── tokens.css                # couleurs, espacements, typographie
│   ├── base.css                  # reset, layout, header, footer
│   ├── components.css            # cartes, boutons, champs, badges, modales
│   ├── home.css
│   ├── auth.css
│   ├── properties.css
│   └── tools.css
├── js/
│   ├── core/
│   │   ├── config.js             # API_BASE, SITE, enums, labels
│   │   ├── api.js                # fetch, Bearer, refresh 401, ApiError
│   │   ├── router.js             # route, navigate, href, parseHash, guards
│   │   └── ui.js                 # esc, money, dateFr, toast, modal, skeletons
│   ├── data/communes.js          # 198 communes + fillCommunes()
│   ├── pages/                    # une page par écran, export { title, auth, role, render, mount }
│   │   ├── cards.js
│   │   ├── home.js
│   │   ├── search.js
│   │   ├── property.js
│   │   ├── publish.js
│   │   ├── auth.js
│   │   ├── account.js
│   │   ├── favorites.js
│   │   ├── messages.js
│   │   ├── estimate.js
│   │   ├── guide.js
│   │   └── legal.js
│   └── app.js                    # registre des routes, header dynamique, démarrage
└── IMAGE/
    ├── Maision_1.jpeg
    ├── Maision_2.jpeg
    ├── Maision_3.jpeg
    ├── Acceuil3.jpeg
    ├── LOGO.png
    └── uploads/
```

Contrat de module page :

```js
export const maPage = {
  title: 'Titre',
  auth: false,              // ou true
  role: undefined,          // ou guards.publisher / guards.admin
  render(ctx) { return `...`; },
  async mount(ctx, root) { /* événements + appels API */ },
};
```

`ctx = { path, raw, params, query }`.

---

## 9. Pages passerelles — chemins exacts exigés par le backend

### `frontend/html/VERIFIER_EMAIL.html`

Le backend génère `/html/VERIFIER_EMAIL.html?token=...`. La page doit lire `location.search` et rediriger vers `/#/verifier-email?token=...`.

### `frontend/html/MOT_DE_PASSE_OUBLIE.html`

Le backend génère `/html/MOT_DE_PASSE_OUBLIE.html?token=...`. Redirection vers `/#/mot-de-passe-oublie?token=...`.

### `frontend/html/OAUTH_CALLBACK.html`

Le backend redirige vers `/html/OAUTH_CALLBACK.html#access_token=...&refresh_token=...`.

Étapes :

1. Lire `location.hash`, extraire `access_token` et `refresh_token`.
2. Stocker via `setTokens()`.
3. Appeler `GET /auth/me` pour charger le profil.
4. Rediriger vers `/#/compte?oauth=1`.
5. En cas d'erreur : effacer la session et afficher un lien vers `/#/connexion`.

---

## 10. Recommandations d'implémentation

- **Stack** : JavaScript ES modules vanilla, sans CDN ni framework, pour rester servi par `StaticFiles` sans build.
- **Session** : `localStorage['ivoiretoit.session.v2']` contenant `access`, `refresh`, `user`.
- **Client API** : une seule fonction `api(path, {method, body, params, auth, form})` qui gère `ApiError`, le refresh 401 et le `single-flight`.
- **Échappement** : passer toute donnée API dans `esc()` avant injection HTML.
- **Favoris globaux** : délégation d'événement sur `[data-fav]` ; sur `409`/`404`, considérer l'état voulu comme atteint et mettre à jour `aria-label`/`title`.
- **Uploads** : `FormData` avec champ `file`, validation extension + 5 Mo côté client.
- **Images** : fallback `/IMAGE/LOGO.png` via `onerror`.
- **Mobile-first** : menu burger, grilles une colonne sous 640 px, cibles tactiles ≥ 40 px.
- **FillCommunes** : réutiliser la liste des 198 communes (source data.gouv.ci) pour les filtres et formulaires.

---

## 11. Checklist de validation finale

```bash
cd backend
uv run pytest -q                         # 21 tests attendus
curl http://127.0.0.1:3000/health        # {"detail":"OK"}
curl http://127.0.0.1:3000/api/v1/properties  # items [], total 0, pages 0
```

Dans le navigateur :

- [ ] `/` affiche l'accueil avec état vide, 0 erreur console.
- [ ] `#/annonces` affiche « Aucune annonce ».
- [ ] `#/connexion`, `#/inscription`, `#/verifier-email`, `#/mot-de-passe-oublie` s'affichent.
- [ ] `#/estimer` charge `/credit/banks` et la simulation sans compte.
- [ ] `#/guide-foncier` et pages légales s'affichent.
- [ ] Inscription → `dev_code` en dev → vérification → login → avatar en header.
- [ ] `#/favoris`, `#/messages`, `#/compte` affichent leurs états vides.
- [ ] `#/publier` redirige un acheteur et s'ouvre pour un vendeur créé manuellement.
- [ ] Passage `VERIFIER_EMAIL.html?token=x`, `MOT_DE_PASSE_OUBLIE.html?token=x`, `OAUTH_CALLBACK.html#access_token=...`.
- [ ] Aucun identifiant de démonstration n'apparaît dans le code.

---

## 12. Prompt prêt à l'emploi pour un agent ou un développeur

> Recréer le frontend de IVOIRE TOIT à partir du backend existant, **sans modifier `backend/`**.
> Lire `REFAIRE_FRONTEND.md`, `PLAN_BACKEND.md`, `README.md` et `COMMANDES.md` à la racine.
> Le dossier `frontend/` n'existe pas : le créer avec une SPA en JavaScript ES modules vanilla,
> sans framework ni CDN, UI en français, mobile-first, routing par hash.
> Respecter exactement le contrat API décrit, les trois pages passerelles sous `frontend/html/`,
> les assets sous `frontend/IMAGE/`, l'authentification Bearer avec refresh 401, les gardes de
> rôle `buyer`/`seller`/`super_admin`, et les états vides imposés par une base sans données.
> Ne coder aucun compte de démonstration. Valider avec `uv run pytest -q` et un test navigateur
> de toutes les routes hash.

---

*Document généré à partir de l'état réel du dépôt. Pour le détail ligne par ligne des endpoints et des schémas, se reporter à [`PLAN_BACKEND.md`](PLAN_BACKEND.md).*
