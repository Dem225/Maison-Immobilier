# Plan backend — concevoir un nouveau frontend IVOIRE TOIT

Document de référence **factual** destiné à un développeur frontend. Il décrit l'API telle qu'elle existe dans `backend/`, sans inventer de route ni de champ. Les références entre parenthèses indiquent le fichier source utilité. Aucun secret réel n'est reproduit : seules les valeurs de `backend/.env.example` sont citées.

Sources consultées : `backend/app/main.py`, `backend/app/core/*`, `backend/app/database/*`, `backend/app/models/*`, `backend/app/schemas/*`, `backend/app/services/*`, `backend/app/api/deps.py`, `backend/app/api/v1/*`, `backend/app/seeds.py`, `backend/migrations/**`, `backend/tests/**`, `backend/.env.example`, `backend/pyproject.toml`, `backend/README.md`.

> **État actuel — important** : le dossier `frontend/` a été **supprimé volontairement**. Le backend, l'API et la base vide restent opérationnels, mais `/`, `/html/...`, `/css/...`, `/js/...` et `/IMAGE/...` renvoient `404` tant qu'un nouveau frontend n'a pas été créé. Ce document décrit le **contrat à respecter** pour le reconstruire. `POST /api/v1/uploads` recréera automatiquement `frontend/IMAGE/uploads` au premier envoi.

---

## 1. Vue d'architecture

### Stack

| Composant | Rôle | Source |
|---|---|---|
| **FastAPI** | Application HTTP, routeurs versionnés, OpenAPI interactive (`/docs`, `/redoc`, `/openapi.json`) | `backend/app/main.py`, `backend/app/api/v1/router.py`, `backend/pyproject.toml` |
| **SQLAlchemy 2** | ORM (`DeclarativeBase`, `Mapped`/`mapped_column`), sessions par requête, `create_all` en dev | `backend/app/database/base.py`, `backend/app/database/session.py` |
| **Pydantic v2** | Validation des corps/query et sérialisation des réponses (`ConfigDict(from_attributes=True)`) | `backend/app/schemas/*`, `backend/pyproject.toml` |
| **Alembic** | Migrations du schéma ; `compare_type=True`, `render_as_batch=True`, URL lue depuis `settings.DATABASE_URL` | `backend/migrations/env.py`, `backend/migrations/versions/*` |
| **`.env`** | Configuration centralisée via `pydantic-settings` (`env_file = backend/.env`, `extra="ignore"`) | `backend/app/core/config.py`, `backend/.env.example` |
| **Statique** | Le backend peut servir le dossier `frontend/` du dépôt (absent actuellement, à recréer) | `backend/app/main.py` |
| **Tests** | `pytest` + `TestClient`, SQLite en mémoire, `get_db` surchargé | `backend/tests/conftest.py`, `backend/tests/helpers.py` |

### Initialisation et comportement global (`backend/app/main.py`)

- `lifespan` : si `AUTO_CREATE_TABLES` est vrai, `init_db()` crée les tables manquantes au démarrage (`backend/app/database/session.py`). En production, `AUTO_CREATE_TABLES=false` et Alembic fait foi (`backend/README.md`).
- `install_exception_handlers(app)` installe le gestionnaire des erreurs métier `AppError` (`backend/app/core/errors.py`).
- Middleware HTTP `pas_de_cache_en_dev` : uniquement si `DEBUG=true` **et** chemin `/`, `/html/*`, `/css/*`, `/js/*`, `/IMAGE/*`. Il retire les en-têtes conditionnels `If-Modified-Since` / `If-None-Match` de la requête, puis ajoute à la réponse `Cache-Control: no-store, no-cache, must-revalidate, max-age=0`, `Pragma: no-cache`, `Expires: 0` (évite les `304` pendant le dev, `backend/app/main.py`).
- CORS : `CORSMiddleware` avec `allow_origins=settings.CORS_ORIGINS`, `allow_credentials=True`, `allow_methods=["*"]`, `allow_headers=["*"]` (`backend/app/main.py`).
- Routeurs API montés avec le préfixe `settings.API_PREFIX` (`/api/v1` par défaut) dans cet ordre : `auth`, `users`, `properties`, `favorites`, `messages`, `credit`, `evaluations`, `uploads` (`backend/app/api/v1/router.py`).
- `GET /health` : `200`, corps `{"detail":"OK"}`, `response_model=StatusResponse`, `include_in_schema=False` (absent de `/docs`, `backend/app/main.py`).
- Montage statique **en dernier** : si `SERVE_FRONTEND=true` **et** `FRONTEND_DIR.is_dir()`, `app.mount("/", StaticFiles(directory=FRONTEND_DIR, html=True), name="frontend")`. Les routes API et `/health` restent prioritaires sur le montage (`backend/app/main.py`). Le dossier étant absent actuellement, le montage est ignoré et `/` répond `404`.

### Ports et URL (`backend/README.md`, `backend/app/core/config.py`)

| Élément | Valeur par défaut / commande |
|---|---|
| Lancement | `uv sync` puis `uv run uvicorn app.main:app --reload --port 3000` (`backend/README.md`) |
| API | `http://localhost:3000/api/v1/...` |
| Docs | `http://localhost:3000/docs` |
| Santé | `http://localhost:3000/health` |
| Frontend intégré | `http://localhost:3000/` (quand `SERVE_FRONTEND=true` **et** que `frontend/` existe ; absent actuellement → `404`) |
| Frontend séparé (Live Server) | `http://localhost:5500` ou `http://127.0.0.1:5500`, origines déjà autorisées dans `CORS_ORIGINS` |
| Liens email | base `FRONTEND_BASE_URL`, par défaut `http://localhost:3000/html` |
| Callback OAuth | `GOOGLE_REDIRECT_URI`, par défaut `http://localhost:3000/api/v1/auth/google/callback` |

---

## 2. Configuration / environnement

Toutes les valeurs ci-dessous proviennent de `backend/app/core/config.py` (valeurs par défaut) et de `backend/.env.example` (modèle à copier vers `backend/.env`). `BASE_DIR` = `backend/`, `ROOT_DIR` = racine du dépôt. Aucune clé secrète réelle n'est incluse ici.

| Variable | Défaut (`config.py`) | Valeur dans `.env.example` | Impact frontend |
|---|---|---|---|
| `APP_NAME` | `"IVOIRE TOIT API"` | `"IVOIRE TOIT API"` | Titre OpenAPI uniquement |
| `VERSION` | `"1.0.0"` | non renseigné | Version OpenAPI |
| `DEBUG` | `true` | `true` | Active le middleware no-cache **et** l'exposition `dev_link`/`dev_code` (sans SMTP) |
| `API_PREFIX` | `/api/v1` | `/api/v1` | Préfixe de **toutes** les routes API dans le client HTTP |
| `AUTO_CREATE_TABLES` | `true` | `true` | `false` en production : utiliser `alembic upgrade head` (`backend/README.md`) |
| `DATABASE_URL` | `sqlite:///<backend>/ivoiretoit.db` (chemin absolu) | `sqlite:///ivoiretoit.db` (relatif, commentaire PostgreSQL fourni) | Aucun impact direct ; détermine la source des données |
| `SECRET_KEY` | `"changez-cette-cle-dans-votre-fichier-env"` | même valeur **factice**, à remplacer (`openssl rand -hex 32`) | Signe JWT, liens email et état OAuth ; ne jamais l'exposer au frontend |
| `ALGORITHM` | `HS256` | `HS256` | Le frontend n'a pas à le connaître (vérification côté serveur) |
| `ACCESS_TOKEN_EXPIRE_MINUTES` | `60` | `60` | `expires_in = 3600` s dans la réponse de login/refresh |
| `REFRESH_TOKEN_EXPIRE_DAYS` | `7` | `7` | Durée de vie du refresh token |
| `EMAIL_TOKEN_EXPIRE_HOURS` | `24` | `24` | Expiration des liens `/VERIFIER_EMAIL.html` et `/MOT_DE_PASSE_OUBLIE.html` |
| `VERIFICATION_CODE_LENGTH` | `6` | `6` | Code à 6 chiffres, zéros de gauche conservés |
| `VERIFICATION_CODE_EXPIRE_MINUTES` | `10` | `10` | Fenêtre de saisie du code |
| `VERIFICATION_MAX_ATTEMPTS` | `5` | `5` | 5 essais erronés puis « Code invalide ou expiré » |
| `FRONTEND_BASE_URL` | `http://localhost:3000/html` | identique | **Base des liens email et de la redirection OAuth** ; doit correspondre au serveur réel du frontend |
| `SMTP_HOST` | `None` | commenté (`smtp.gmail.com` en exemple) | `None` ⇒ aucun email envoyé, liens/code affichés en console **et** renvoyés dans la réponse en dev |
| `SMTP_PORT` | `587` | commenté (`587`) | — |
| `SMTP_USER` / `SMTP_PASSWORD` | `None` / `None` | commentés | — |
| `SMTP_FROM` | `IVOIRE TOIT <contact@ivoiretoit.ci>` | commenté | Expéditeur des emails |
| `SMTP_TLS` | `true` | commenté (`true`) | — |
| `GOOGLE_CLIENT_ID` / `GOOGLE_CLIENT_SECRET` | `None` / `None` | commentés | Absents ⇒ `GET /auth/google/url` et le callback répondent `400` ; bouton à désactiver avec message explicite |
| `GOOGLE_REDIRECT_URI` | `http://localhost:3000/api/v1/auth/google/callback` | commenté, identique | À enregistrer comme URI autorisée dans Google Cloud |
| `GOOGLE_STATE_EXPIRE_MINUTES` | `10` | commenté (`10`) | État anti-CSRF signé |
| `CORS_ORIGINS` | `["http://localhost:5500", "http://127.0.0.1:5500", "http://localhost:3000", "http://127.0.0.1:3000"]` | JSON identique | Origines autorisées si le frontend tourne sur un autre port |
| `SERVE_FRONTEND` | `true` | `true` | `false` en développement séparé (Live Server) ; dans ce cas garder `CORS_ORIGINS` à jour |
| `FRONTEND_DIR` | `ROOT_DIR / "frontend"` | non renseigné | Dossier servi à `/` et cible des uploads (`FRONTEND_DIR/IMAGE/uploads`) |
| `DEFAULT_PAGE_SIZE` | `12` | non renseigné | `page_size` par défaut de `GET /properties` |
| `MAX_PAGE_SIZE` | `50` | non renseigné | `page_size > 50` ⇒ `422` |

Points d'attention pour le frontend :

1. Actuellement aucun frontend n'est servi (`frontend/` supprimé) : les liens email et le callback OAuth pointent vers des URL `404` jusqu'à la création du nouveau frontend. Quand il sera servi par le backend sur `:3000`, `FRONTEND_BASE_URL` doit rester `http://localhost:3000/html` ; s'il est servi par Live Server sur `:5500`, le mettre à `http://localhost:5500/html` et passer `SERVE_FRONTEND=false` (`backend/README.md`, `backend/app/main.py`).
2. `DEBUG=true` **sans** `SMTP_HOST` est le seul cas où `dev_link` / `dev_code` sont renvoyés dans les réponses JSON (`backend/app/services/email.py`, fonction `lien_dev`). En production ces champs valent `null` : prévoir une page de saisie du code et un message « vérifiez vos courriers indésirables ».
3. Commandes utiles : `uv run python -m app.seeds`, `uv run alembic upgrade head`, `uv run alembic current`, `uv run pytest -q` (`backend/README.md`).

---

## 3. Schéma de base complet

### 3.1 Enums (`backend/app/models/enums.py`)

| Enum | Valeurs |
|---|---|
| `UserRole` | `buyer`, `seller`, `super_admin` |
| `TransactionType` | `sale`, `rent` |
| `PropertyType` | `villa`, `apartment`, `house`, `land`, `studio`, `commercial` |
| `PropertyStatus` | `draft`, `published`, `sold`, `rented`, `archived` |
| `EvaluationStatus` | `pending`, `completed`, `rejected` |

Les enums sont stockés en `VARCHAR(20)` (`native_enum=False`, `values_callable` sur les valeurs), ce qui rend le schéma compatible SQLite/PostgreSQL (`backend/README.md`). La migration initiale contenait historiquement `owner`/`admin` pour les rôles ; **le modèle courant et la validation Pydantic n'acceptent que `buyer`, `seller`, `super_admin`** (`backend/migrations/versions/01794e6aefbb_initial_schema.py`, `backend/app/models/enums.py`, `backend/app/schemas/user.py`).

### 3.2 Table `users` (`backend/app/models/user.py`)

| Champ | Type | Null | Défaut | Remarques |
|---|---|---|---|---|
| `id` | `Integer`, PK, index `ix_users_id` | non | auto | Identifiant numérique |
| `email` | `String(255)`, index **unique** `ix_users_email` | non | — | Normalisé `strip().lower()` côté service (`backend/app/services/users.py`) |
| `full_name` | `String(120)` | non | — | `strip()` à la création |
| `hashed_password` | `String(255)` | non | — | bcrypt ; jamais sérialisé dans `UserOut` |
| `phone` | `String(30)` | oui | `NULL` | Optionnel |
| `role` | `Enum(UserRole)` `VARCHAR(20)` | non | Python `buyer` (pas de `server_default`) | Voir §4 |
| `is_active` | `Boolean` | non | Python `True` | Un compte inactif est refusé au login et au refresh |
| `is_verified` | `Boolean` | non | Python `False` (migration `aa2e96beccdb` l'a ajouté avec `server_default=false`, puis retiré le défaut serveur) | Connexion bloquée tant que `false` |
| `verification_code_hash` | `String(64)` | oui | `NULL` | HMAC-SHA256 du code, jamais le code en clair |
| `verification_code_expires_at` | `DateTime(timezone=True)` | oui | `NULL` | Expiration du code |
| `verification_code_attempts` | `Integer` | non | `0` (Python **et** `server_default='0'`) | Compteur d'échecs |
| `created_at` | `DateTime(timezone=True)` | non | `server_default=CURRENT_TIMESTAMP` | — |

Relations : `properties`, `favorites`, `messages_sent`, `messages_received` en `cascade="all, delete-orphan"` ; `evaluations` sans cascade (le `user_id` passe à `NULL` si l'utilisateur est supprimé, via `ON DELETE SET NULL`).

### 3.3 Table `properties` (`backend/app/models/property.py`)

| Champ | Type | Null | Défaut | Remarques |
|---|---|---|---|---|
| `id` | `Integer`, PK, index `ix_properties_id` | non | auto | — |
| `title` | `String(180)` | non | — | API : 3 à 180 caractères |
| `description` | `Text` | oui | `NULL` | — |
| `transaction_type` | `Enum(TransactionType)` `VARCHAR(20)` | non | — | `sale` / `rent` |
| `property_type` | `Enum(PropertyType)` `VARCHAR(20)` | non | — | 6 valeurs |
| `status` | `Enum(PropertyStatus)` `VARCHAR(20)` | non | Python `published` | La liste publique filtre sur `published` par défaut |
| `city` | `String(80)`, index `ix_properties_city` | non | — | API : 2 à 80 caractères |
| `neighborhood` | `String(120)` | oui | `NULL` | — |
| `address` | `String(255)` | oui | `NULL` | — |
| `latitude` / `longitude` | `Float` | oui | `NULL` | — |
| `price` | `Integer`, index `ix_properties_price` | non | — | FCFA, `> 0` côté API |
| `bedrooms` | `Integer` | non | Python `0` | `>= 0` côté API |
| `bathrooms` | `Integer` | non | Python `0` | `>= 0` côté API |
| `area_sqm` | `Integer` | oui | `NULL` | `>= 1` côté API si fourni |
| `acd_verified` | `Boolean` | non | Python `False` | Certification ACD |
| `acd_number` | `String(80)` | oui | `NULL` | — |
| `is_featured` | `Boolean` | non | Python `False` | Filtre `featured` |
| `images` | `JSON` | non | Python `list` (`[]`) | Tableau de chaînes d'URL |
| `amenities` | `JSON` | non | Python `list` (`[]`) | Tableau de chaînes |
| `owner_id` | `Integer`, FK `users.id` `ON DELETE CASCADE`, index `ix_properties_owner_id` | non | — | Injecté depuis le token, jamais accepté du client |
| `created_at` | `DateTime(timezone=True)` | non | `server_default=CURRENT_TIMESTAMP` | — |
| `updated_at` | `DateTime(timezone=True)` | non | `server_default=CURRENT_TIMESTAMP`, `onupdate=func.now()` (Python) | — |

Index composites : `ix_properties_city_type_status` sur `(city, transaction_type, status)` et `ix_properties_price` sur `price` (`backend/app/models/property.py`, `backend/migrations/versions/01794e6aefbb_initial_schema.py`). Relations : `owner` (chargee via `selectinload` dans les listings), `favorites` et `messages` en `cascade="all, delete-orphan"`.

### 3.4 Table `favorites` (`backend/app/models/favorite.py`)

| Champ | Type | Null | Défaut | Remarques |
|---|---|---|---|---|
| `id` | `Integer`, PK | non | auto | — |
| `user_id` | `Integer`, FK `users.id` `ON DELETE CASCADE`, index `ix_favorites_user_id` | non | — | — |
| `property_id` | `Integer`, FK `properties.id` `ON DELETE CASCADE`, index `ix_favorites_property_id` | non | — | — |
| `created_at` | `DateTime(timezone=True)` | non | `server_default=CURRENT_TIMESTAMP` | Tri des favoris (desc) |

Contrainte : `UniqueConstraint("user_id", "property_id", name="uq_favorite_user_property")` ⇒ un seul favori par couple utilisateur/bien (doublon ⇒ `409`). Relations `user` et `property`.

### 3.5 Table `messages` (`backend/app/models/message.py`)

| Champ | Type | Null | Défaut | Remarques |
|---|---|---|---|---|
| `id` | `Integer`, PK, index `ix_messages_id` | non | auto | — |
| `sender_id` | `Integer`, FK `users.id` `ON DELETE CASCADE`, index `ix_messages_sender_id` | non | — | Expéditeur |
| `receiver_id` | `Integer`, FK `users.id` `ON DELETE CASCADE`, index `ix_messages_receiver_id` | non | — | Destinataire |
| `property_id` | `Integer`, FK `properties.id` `ON DELETE SET NULL`, index `ix_messages_property_id` | oui | `NULL` | Message éventuellement rattaché à une annonce |
| `subject` | `String(180)` | oui | `NULL` | API : max 180 caractères |
| `body` | `Text` | non | — | API : 5 à 5000 caractères, `strip()` à la création |
| `is_read` | `Boolean` | non | Python `False` | Seul le destinataire peut passer à `true` |
| `created_at` | `DateTime(timezone=True)` | non | `server_default=CURRENT_TIMESTAMP` | Tri (desc) |

Relations : `sender` / `receiver` (deux FK distinctes vers `users`, `foreign_keys` explicites) et `property`. Supprimer un utilisateur supprime ses messages ; supprimer une annonce conserve les messages avec `property_id = NULL`.

### 3.6 Table `evaluation_requests` (`backend/app/models/evaluation.py`)

| Champ | Type | Null | Défaut | Remarques |
|---|---|---|---|---|
| `id` | `Integer`, PK, index `ix_evaluation_requests_id` | non | auto | — |
| `user_id` | `Integer`, FK `users.id` `ON DELETE SET NULL`, index `ix_evaluation_requests_user_id` | oui | `NULL` | `NULL` si estimation anonyme |
| `city` | `String(80)` | non | — | API : 2 à 80 caractères |
| `neighborhood` | `String(120)` | oui | `NULL` | — |
| `property_type` | `Enum(PropertyType)` `VARCHAR(20)` | non | — | — |
| `transaction_type` | `Enum(TransactionType)` `VARCHAR(20)` | non | — | API : défaut `sale` |
| `area_sqm` | `Integer` | non | — | API : `> 0` |
| `bedrooms` | `Integer` | non | Python `0` | API : `>= 0` |
| `contact_email` | `String(255)` | oui | `NULL` | Email du corps, sinon email du compte connecté, sinon `NULL` |
| `status` | `Enum(EvaluationStatus)` `VARCHAR(20)` | non | Python `pending` | **Mais le service `create` force `completed` avec les montants calculés** (`backend/app/services/evaluations.py`) |
| `estimated_value` | `Integer` | oui | `NULL` | FCFA, arrondi au million le plus proche |
| `estimated_min` | `Integer` | oui | `NULL` | 90 % de `estimated_value` |
| `estimated_max` | `Integer` | oui | `NULL` | 110 % de `estimated_value` |
| `created_at` | `DateTime(timezone=True)` | non | `server_default=CURRENT_TIMESTAMP` | Tri (desc) |

Relation `user` (pas de cascade ; `ON DELETE SET NULL`).

### 3.7 État actuel de la base (`backend/ivoiretoit.db`)

- Les cinq tables applicatives existent avec tous leurs index (`ix_users_id`, `ix_users_email`, `ix_properties_*`, `ix_favorites_*`, `ix_messages_*`, `ix_evaluation_requests_*`).
- **Toutes sont vides** : `users = 0`, `properties = 0`, `favorites = 0`, `messages = 0`, `evaluation_requests = 0`.
- La table `alembic_version` est **conservée** et contient la révision `b252d3ce6e5f` (`head` : `01794e6aefbb` → `aa2e96beccdb` → `b252d3ce6e5f` ; `backend/migrations/versions/*`).
- `backend/app/seeds.py` ne crée que les tables manquantes : « Aucun compte de démonstration ». Les tests utilisent une base SQLite en mémoire et injectent les comptes nécessaires (`backend/tests/conftest.py`, `backend/tests/helpers.py`) ; aucun de ces comptes n'existe en base réelle.

---

## 4. Authentification et rôles

### 4.1 Inscription et vérification d'email (`backend/app/api/v1/auth.py`, `backend/app/services/auth.py`, `backend/app/services/email.py`)

1. `POST /api/v1/auth/register` crée un compte `is_verified=false` et génère **immédiatement** un code à 6 chiffres stocké haché avec expiration de 10 minutes et compteur remis à zéro.
2. Deux canaux de vérification coexistent :
   - **Lien signé** : `GET /api/v1/auth/verify-email?token=...` (`JWT` de type `verify`, 24 h, empreinte `hashed_password[:12]`). Le lien construit est `{FRONTEND_BASE_URL}/VERIFIER_EMAIL.html?token=<token>`.
   - **Code 6 chiffres** : `POST /api/v1/auth/verify-code` avec `{email, code}` ; expression régulière `^\d{6}$`, 10 minutes, 5 essais maximum. Le code est formaté `123 456` dans l'email.
3. `POST /api/v1/auth/resend-verification` régénère code **et** lien pour un compte non vérifié ; réponse identique si le compte n'existe pas ou est déjà vérifié (anti-énumération) et renvoie `dev_link` / `dev_code` uniquement en dev sans SMTP.
4. En dev sans SMTP, aucun email n'est envoyé : lien et code sont imprimés dans la console du serveur et exposés dans `dev_link` / `dev_code` (`RegisterOut`, `MessageAvecLienOut`). Le frontend doit donc prévoir **les deux parcours** : saisie du code et ouverture automatique/manuelle du lien.
5. Un lien de vérification ou de réinitialisation devient invalide si le mot de passe change (comparaison de l'empreinte) ; un code devient invalide après usage (champs remis à `NULL`/`0`).

### 4.2 Mot de passe oublié (`backend/app/api/v1/auth.py`, `backend/app/services/auth.py`)

- `POST /api/v1/auth/forgot-password` répond toujours `200` avec le même message, que le compte existe ou non ; en dev sans SMTP, `dev_link` contient `{FRONTEND_BASE_URL}/MOT_DE_PASSE_OUBLIE.html?token=<token>`.
- `POST /api/v1/auth/reset-password` prend `{token, new_password}` (8 à 128 caractères). Le token expire après 24 h et est à usage unique du fait de l'empreinte du mot de passe. Le succès ne connecte pas automatiquement : rediriger vers le login.

### 4.3 Login, refresh et profil (`backend/app/api/v1/auth.py`, `backend/app/core/security.py`, `backend/app/api/deps.py`)

- `POST /api/v1/auth/login` : `{email, password}`. Vérifie mot de passe (bcrypt), `is_active` puis `is_verified`. Réponse `Token` : `access_token`, `refresh_token`, `token_type="bearer"`, `expires_in=<secondes>` (3600 par défaut).
- JWT : charge `{"sub": "<id>", "type": "access"|"refresh", "iat", "exp"}`, plus `{"role": "<rôle>"}` dans le token d'accès ; signé en HS256. Le refresh token ne peut **pas** être utilisé comme access token et inversement (`decode_token(..., expected_type=...)`).
- `POST /api/v1/auth/refresh` : `{refresh_token}` ⇒ nouveau couple de tokens ; vérifie que l'utilisateur existe toujours, est actif et vérifié.
- `GET /api/v1/auth/me` et `GET /api/v1/users/me` : `Authorization: Bearer <access_token>` obligatoire ⇒ `UserOut` (`id`, `email`, `full_name`, `phone`, `role`, `is_active`, `is_verified`, `created_at`).
- Dépendance `get_current_user` : retourne `401 {"detail":"Authentification requise","code":"unauthorized"}` sans en-tête, `401 {"detail":"Token invalide ou expiré","code":"unauthorized"}` si le JWT est invalide, `401 {"detail":"Utilisateur introuvable ou inactif","code":"unauthorized"}` si le compte a disparu ou est inactif (`backend/app/api/deps.py`, `backend/app/core/errors.py`).
- `PATCH /api/v1/users/me` permet de modifier `email`, `full_name`, `phone` et `password` ; le changement d'email détecte les doublons (`409`), le mot de passe est re-haché (`backend/app/services/users.py`).

### 4.4 Google OAuth (`backend/app/api/v1/auth.py`, `backend/app/services/google.py`)

- `GET /api/v1/auth/google/url` ⇒ `{"url": "https://accounts.google.com/o/oauth2/v2/auth?..."}` avec `client_id`, `redirect_uri`, `response_type=code`, `scope=openid email profile`, `state` signé (10 min), `access_type=online`, `prompt=select_account`, `include_granted_scopes=true`. `400` si `GOOGLE_CLIENT_ID` ou `GOOGLE_CLIENT_SECRET` manquant : le bouton doit être désactivé avec ce message.
- `GET /api/v1/auth/google/callback?code=...&state=...` : valide l'état anti-CSRF, échange le code contre un `access_token` Google, lit le profil (`email`, `email_verified`, `name`). Crée un compte `buyer` vérifié avec mot de passe aléatoire (**connexion par mot de passe impossible**), ou marque un compte existant non vérifié comme vérifié ; compte désactivé ⇒ `403`.
- **Redirection finale (302)** : `{FRONTEND_BASE_URL}/OAUTH_CALLBACK.html#access_token=<access>&refresh_token=<refresh>` — les tokens sont dans le **fragment** (`#`), pas dans la query string. La page statique doit les lire via `location.hash`, les stocker, puis effacer le fragment et rediriger vers l'application (`backend/app/api/v1/auth.py`, `backend/tests/test_auth.py`).

### 4.5 Rôles et permissions (`backend/app/api/deps.py`, `backend/app/services/properties.py`)

| Action | buyer | seller | super_admin | Non connecté |
|---|---|---|---|---|
| S'inscrire / vérifier son email / login / refresh | oui | oui | compte interdit à l'inscription (`422`) | oui |
| Voir le profil (`/auth/me`, `/users/me`) | oui | oui | oui | `401` |
| Modifier son profil (`PATCH /users/me`) | oui | oui | oui | `401` |
| **Publier** une annonce (`POST /properties`) | `403` | oui | oui | `401` |
| Modifier / supprimer **sa** annonce | oui si propriétaire | oui si propriétaire | oui pour toutes | `401` ; tiers ⇒ `403` |
| Lire les annonces (y compris détails/similaires) | oui | oui | oui | oui |
| Favoris, messages, uploads, `/evaluations/me` | oui | oui | oui | `401` |
| Lister les utilisateurs (`GET /users`, `/users/{id}`) | `403` | `403` | oui | `401` |
| Lister/gérer les estimations (`/evaluations`, `/{id}`, `/{id}/status`) | `403` | `403` | oui | `401` |
| Créer une estimation (publique) | oui | oui | oui | oui (token optionnel) |
| Simulation de crédit / liste des banques | oui | oui | oui | oui |

- `get_seller_or_admin = require_roles(seller, super_admin)` est utilisé uniquement sur `POST /properties` ; `PATCH`/`DELETE /properties/{id}` utilisent `CurrentUser` puis le contrôle métier `ensure_can_manage` (propriétaire ou `super_admin`) (`backend/app/api/v1/properties.py`, `backend/app/services/properties.py`).
- `get_current_seller` et `get_current_admin` (alias de `get_current_super_admin`) existent dans `backend/app/api/deps.py` mais ne sont attachés à aucune route.
- **Plus aucun compte de démonstration** : `backend/app/seeds.py` ne crée aucun utilisateur ; `UserCreate.role_inscription_publique` refuse `super_admin` (`422`) et le service refuse aussi un appel direct (`403`). Si un admin est nécessaire, il doit être **créé manuellement en base** (insérer `users` avec `role='super_admin'`, `is_active=1`, `is_verified=1` et `hashed_password` bcrypt), car aucun endpoint ne permet de promouvoir un compte (`backend/tests/helpers.py` montre la même injection pour les tests). Ne pas coder de compte demo en dur dans le frontend.

---

## 5. Inventaire EXHAUSTIF des endpoints

Préfixe global : `/api/v1` (`settings.API_PREFIX`). Les tableaux ci-dessous décrivent **toutes** les routes des huit routeurs (`backend/app/api/v1/router.py`). `Auth` = `oui` signifie `Authorization: Bearer <access_token>` requis. Les codes listés sont les codes métier attendus ; `422` (validation Pydantic) et `405` (mauvaise méthode) sont possibles sur toute route.

### 5.1 Routeur `auth` (`backend/app/api/v1/auth.py`)

| Méthode / chemin | Auth | Paramètres de requête | Corps Pydantic | Réponse | Statuts | Particularités |
|---|---|---|---|---|---|---|
| `POST /api/v1/auth/register` | non | — | `UserCreate` : `email` (EmailStr), `full_name` 2–120, `phone?` ≤30, `password` 8–128, `role?` = `buyer` (`seller` autorisé, `super_admin` interdit) | `RegisterOut` (`UserOut` + `dev_link?`, `dev_code?`) | `201`, `409` (email existant), `422`, `403` (appel direct avec `super_admin`) | Crée `is_verified=false`, génère et envoie le code + le lien. `dev_*` non nuls seulement si `DEBUG` et pas de `SMTP_HOST` (`backend/app/services/users.py`, `backend/app/services/auth.py`) |
| `POST /api/v1/auth/login` | non | — | `UserLogin` : `email`, `password` | `Token` (`access_token`, `refresh_token`, `token_type="bearer"`, `expires_in`) | `200`, `401` (identifiants invalides), `403` (compte inactif ou non vérifié), `422` | Le message d'erreur distingue « Email ou mot de passe incorrect », « Ce compte est désactivé », « Vérifiez votre email avant de vous connecter » |
| `POST /api/v1/auth/refresh` | non | — | `RefreshRequest` : `refresh_token` | `Token` | `200`, `401` (refresh invalide/expiré ou mauvais type), `403` (inactif/non vérifié), `404` (utilisateur supprimé) | Renvoie un nouveau couple access + refresh (`backend/app/services/auth.py`) |
| `GET /api/v1/auth/verify-email` | non | `token: str` (obligatoire, JWT `verify`) | — | `MessageOut` : `{"message":"Email vérifié. Vous pouvez vous connecter."}` | `200`, `400` (lien invalide/expiré ou empreinte obsolète), `404`, `422` (token absent) | Passe `is_verified=true` et invalide le code |
| `POST /api/v1/auth/verify-code` | non | — | `CodeVerificationRequest` : `email` (EmailStr), `code` (6 chiffres, regex `^\d{6}$`) | `MessageOut` (même message que ci-dessus) | `200`, `400` (code invalide/expiré/épuisé ou compte déjà vérifié), `422` | 5 essais maximum, 10 minutes ; code invalide après succès (`backend/app/core/security.py`) |
| `POST /api/v1/auth/resend-verification` | non | — | `EmailRequest` : `email` (EmailStr) | `MessageAvecLienOut` : `message`, `dev_link?`, `dev_code?` | `200`, `422` | Réponse volontairement identique si le compte est inconnu ou déjà vérifié (les `dev_*` sont alors `null`) |
| `POST /api/v1/auth/forgot-password` | non | — | `EmailRequest` : `email` | `MessageAvecLienOut` : `message`, `dev_link?` | `200`, `422` | Anti-énumération : même message quelle que soit l'existence du compte |
| `POST /api/v1/auth/reset-password` | non | — | `ResetPasswordRequest` : `token` (≥10 caractères), `new_password` 8–128 | `MessageOut` : `{"message":"Mot de passe modifié. Vous pouvez vous connecter."}` | `200`, `400` (lien invalide/expiré/déjà utilisé), `404`, `422` | Change le mot de passe ; rediriger vers le login (pas de token renvoyé) |
| `GET /api/v1/auth/google/url` | non | — | — | `GoogleUrlOut` : `{"url": "..."}` | `200`, `400` (OAuth non configuré) | Le frontend doit ouvrir `url` dans le navigateur ; gérer le `400` en désactivant le bouton |
| `GET /api/v1/auth/google/callback` | non | `code: str`, `state: str` (obligatoires) | — | `RedirectResponse` **302** vers `/html/OAUTH_CALLBACK.html#access_token=...&refresh_token=...` | `302`, `400` (config absente ou state invalide), `401` (code Google invalide / profil non vérifié), `403` (compte désactivé), `422` | Les tokens sont dans le fragment. Google n'est jamais appelé si la config manque (`backend/app/services/google.py`) |
| `GET /api/v1/auth/me` | oui | — | — | `UserOut` | `200`, `401` | Alias fonctionnel de `GET /users/me` |

### 5.2 Routeur `users` (`backend/app/api/v1/users.py`)

| Méthode / chemin | Auth | Paramètres de requête | Corps Pydantic | Réponse | Statuts | Particularités |
|---|---|---|---|---|---|---|
| `GET /api/v1/users/me` | oui | — | — | `UserOut` | `200`, `401` | Profil du token courant |
| `PATCH /api/v1/users/me` | oui | — | `UserUpdate` : `email?`, `full_name?` 2–120, `phone?` ≤30, `password?` 8–128 (tous optionnels) | `UserOut` | `200`, `401`, `409` (email déjà pris), `422` | `exclude_unset/exclude_none` : seuls les champs envoyés sont modifiés |
| `GET /api/v1/users` | oui, **super_admin** | `skip: int = 0`, `limit: int = 50` | — | `list[UserOut]` (tableau brut, **pas** de `Paginated`) | `200`, `401`, `403`, `422` | Tri par `id` croissant ; `skip`/`limit` sans bornes déclarées dans la signature (`backend/app/services/users.py`) |
| `GET /api/v1/users/{user_id}` | oui, **super_admin** | — | — | `UserOut` | `200`, `401`, `403`, `404` | `404 {"detail":"Utilisateur introuvable","code":"not_found"}` |

### 5.3 Routeur `properties` (`backend/app/api/v1/properties.py`)

| Méthode / chemin | Auth | Paramètres de requête | Corps Pydantic | Réponse | Statuts | Particularités |
|---|---|---|---|---|---|---|
| `GET /api/v1/properties` | non | `city?`, `neighborhood?`, `transaction_type?`, `property_type?`, `min_price? ≥0`, `max_price? ≥0`, `min_bedrooms? ≥0`, `acd_verified? bool`, `featured? bool`, `status? = published`, `sort? ∈ {recent, price_asc, price_desc, area_desc}`, `page? ≥1 =1`, `page_size? 1..50 =12` | — | `Paginated[PropertyOut]` : `items`, `total`, `page`, `page_size`, `pages` | `200`, `422` | Voir §6.1 et §6.2. `owner` est chargé dans chaque `PropertyOut` |
| `GET /api/v1/properties/{property_id}/similar` | non | — | — | `list[PropertyOut]` (max 4) | `200`, `404` | Même `transaction_type`, `status=published`, autre identifiant, ordre aléatoire (`backend/app/services/properties.py`) |
| `GET /api/v1/properties/{property_id}` | non | — | — | `PropertyOut` (avec `owner`) | `200`, `404` | Détail public |
| `POST /api/v1/properties` | oui, `seller` ou `super_admin` | — | `PropertyCreate` (tous les champs de `PropertyBase`, voir §3.3 et §6.4) | `PropertyOut` | `201`, `401`, `403` (buyer), `422` | `owner_id` ignoré/forcé au compte courant ; `status` forcé à `published` si absent |
| `PATCH /api/v1/properties/{property_id}` | oui (propriétaire ou super_admin) | — | `PropertyUpdate` (tous les champs optionnels) | `PropertyOut` | `200`, `401`, `403` (tiers), `404`, `422` | `exclude_unset/exclude_none` ; le statut peut passer à `sold`, `archived`, etc. |
| `DELETE /api/v1/properties/{property_id}` | oui (propriétaire ou super_admin) | — | — | Aucun corps (`204 No Content`) | `204`, `401`, `403`, `404` | Supprime aussi favoris et messages liés (cascades) ; les messages avec `property_id` sont supprimés via la relation ORM |

### 5.4 Routeur `favorites` (`backend/app/api/v1/favorites.py`)

| Méthode / chemin | Auth | Paramètres de requête | Corps Pydantic | Réponse | Statuts | Particularités |
|---|---|---|---|---|---|---|
| `GET /api/v1/favorites` | oui | — | — | `list[FavoriteOut]` : `id`, `property_id`, `created_at`, `property` (`PropertyOut` avec `owner`) | `200`, `401` | Tri par `created_at` décroissant ; tableau brut, sans pagination |
| `GET /api/v1/favorites/check/{property_id}` | oui | — | — | `bool` JSON (`true` / `false`) | `200`, `401` | **Pas de 404** si le bien n'existe pas : renvoie simplement `false` |
| `POST /api/v1/favorites/{property_id}` | oui | — | — | `FavoriteOut` | `201`, `401`, `404` (bien introuvable), `409` (déjà en favori) | Contrainte unique `uq_favorite_user_property` (`backend/app/services/favorites.py`) |
| `DELETE /api/v1/favorites/{property_id}` | oui | — | — | `StatusResponse` : `{"detail":"Bien retiré des favoris"}` | `200`, `401`, `404` (pas dans les favoris) | **200 avec corps**, contrairement au `DELETE /properties` |

### 5.5 Routeur `messages` (`backend/app/api/v1/messages.py`)

| Méthode / chemin | Auth | Paramètres de requête | Corps Pydantic | Réponse | Statuts | Particularités |
|---|---|---|---|---|---|---|
| `POST /api/v1/messages` | oui | — | `MessageCreate` : `receiver_id`, `property_id?`, `subject?` ≤180, `body` 5–5000 | `MessageOut` : `id`, `sender_id`, `receiver_id`, `property_id`, `subject`, `body`, `is_read`, `created_at`, `sender`/`receiver` (`{id, full_name}`) | `201`, `400` (envoi à soi-même), `401`, `404` (destinataire ou bien introuvable), `422` | Le frontend doit fournir `receiver_id` (contrôle inexistant : il n'y a pas d'endpoint « contacter le vendeur » dédié) |
| `GET /api/v1/messages` | oui | `folder: str = "inbox"`, `unread_only: bool = false` | — | `list[MessageOut]` | `200`, `401`, `422` | `folder="sent"` filtre sur `sender_id`, **toute autre valeur** filtre sur `receiver_id` ; tri par `created_at` desc, sans pagination (`backend/app/services/messages.py`) |
| `GET /api/v1/messages/unread-count` | oui | — | — | `int` JSON (ex. `3`) | `200`, `401` | Compte les messages reçus avec `is_read=false` ; route déclarée avant `/{message_id}` |
| `GET /api/v1/messages/{message_id}` | oui | — | — | `MessageOut` | `200`, `401`, `403` (ni expéditeur ni destinataire), `404` | La lecture d'un message **ne le marque pas** automatiquement comme lu |
| `PATCH /api/v1/messages/{message_id}/read` | oui | — | — | `MessageReadResponse` : `{"detail":"Message marqué comme lu","message": MessageOut}` | `200`, `401`, `403` (si destinataire ≠ utilisateur courant), `404` | Seul le destinataire peut marquer comme lu ; l'expéditeur peut lire mais pas marquer |

### 5.6 Routeur `credit` (`backend/app/api/v1/credit.py`, `backend/app/services/credit.py`)

| Méthode / chemin | Auth | Paramètres de requête | Corps Pydantic | Réponse | Statuts | Particularités |
|---|---|---|---|---|---|---|
| `GET /api/v1/credit/banks` | non | — | — | `list[BankOut]` : `id`, `name`, `annual_rate`, `note` | `200` | 6 banques **en dur dans le code** : `sgci` 6.2, `bicici` 6.5, `bnb` 6.8, `boa` 7.0, `ecobank` 6.9, `uba` 7.2 ; `note = "Taux indicatif"` |
| `POST /api/v1/credit/simulation` | non | — | `CreditSimulationIn` : `price >0`, `down_payment ≥0 =0`, `years 1..30 =20`, `bank_id?`, `annual_rate? 0..30`, `insurance_rate 0..5 =0.35` | `CreditSimulationOut` : `price`, `down_payment`, `years`, `results: list[CreditResult]`, `disclaimer` | `200`, `400` (apport ≥ prix), `404` (`bank_id` inconnu), `422` | Sans `bank_id`, simule les 6 banques ; `annual_rate` fourni **remplace** le taux de chaque banque. `CreditResult` : `bank_id`, `bank_name`, `annual_rate`, `amount_financed`, `monthly_payment`, `monthly_insurance`, `monthly_total`, `total_paid`, `total_interest` (montants `float` arrondis à 2 décimales) |

### 5.7 Routeur `evaluations` (`backend/app/api/v1/evaluations.py`, `backend/app/services/evaluations.py`)

| Méthode / chemin | Auth | Paramètres de requête | Corps Pydantic | Réponse | Statuts | Particularités |
|---|---|---|---|---|---|---|
| `POST /api/v1/evaluations` | **non** (token optionnel : `get_optional_user`) | — | `EvaluationCreate` : `city` 2–80, `neighborhood?` ≤120, `property_type`, `transaction_type = sale`, `area_sqm >0`, `bedrooms ≥0 =0`, `contact_email?` EmailStr | `EvaluationOut` | `201`, `422` | Estimation **immédiate** : `status="completed"`, `estimated_value` / `min` / `max` calculés ; `user_id` renseigné si un token valide est fourni, `contact_email` = celui du corps ou du compte |
| `GET /api/v1/evaluations/me` | oui | — | — | `list[EvaluationOut]` | `200`, `401` | Uniquement les demandes liées au compte ; tableau brut (service `skip=0, limit=50`) |
| `GET /api/v1/evaluations` | oui, **super_admin** | `skip: int = 0`, `limit: int = 50` | — | `list[EvaluationOut]` | `200`, `401`, `403`, `422` | Toutes les demandes, triées par `created_at` desc |
| `GET /api/v1/evaluations/{request_id}` | oui, **super_admin** | — | — | `EvaluationOut` | `200`, `401`, `403`, `404` | `404 {"detail":"Demande d'estimation introuvable","code":"not_found"}` |
| `PATCH /api/v1/evaluations/{request_id}/status` | oui, **super_admin** | — | `EvaluationStatusUpdate` : `status ∈ {pending, completed, rejected}` | `EvaluationOut` | `200`, `401`, `403`, `404`, `422` | Change uniquement `status` ; ne recalcule pas les montants |

### 5.8 Routeur `uploads` (`backend/app/api/v1/uploads.py`)

| Méthode / chemin | Auth | Paramètres de requête | Corps | Réponse | Statuts | Particularités |
|---|---|---|---|---|---|---|
| `POST /api/v1/uploads` | oui | — | `multipart/form-data`, champ de fichier **`file`** (`UploadFile = File(...)`) | `UploadOut` : `{"url": "/IMAGE/uploads/<uuid>.<ext>", "filename": "<nom d'origine>"}` | `201`, `400`, `401`, `422` (fichier absent) | Extensions autorisées (insensibles à la casse) : `.jpg`, `.jpeg`, `.png`, `.webp`, `.pdf` ; taille max **5 Mo** ; nom de fichier UUID hex ; dossier cible `settings.FRONTEND_DIR / "IMAGE" / "uploads"` (créé si absent). Erreurs : « Formats acceptés : JPG, PNG, WEBP, PDF » / « Le fichier ne doit pas dépasser 5 Mo » |

### 5.9 Hors routeurs

| Méthode / chemin | Auth | Réponse | Statuts | Particularités |
|---|---|---|---|---|
| `GET /health` | non | `StatusResponse` `{"detail":"OK"}` | `200` | `include_in_schema=False` (`backend/app/main.py`) |
| `GET /docs`, `/redoc`, `/openapi.json` | non | Documentation FastAPI | `200` | Non désactivées dans `backend/app/main.py` |

---

## 6. Conventions de données

### 6.1 Pagination

- Seule `GET /api/v1/properties` est paginée. Enveloppe `Paginated[T]` (`backend/app/schemas/common.py`) : `items: list[T]`, `total: int`, `page: int`, `page_size: int`, `pages: int`.
- `page ≥ 1` (défaut `1`), `page_size` entre `1` et `settings.MAX_PAGE_SIZE = 50` (défaut `settings.DEFAULT_PAGE_SIZE = 12`). Hors bornes ⇒ `422` (dépendance `pagination`, `backend/app/api/deps.py`).
- `pages = ceil(total / page_size)` si `total > 0`, sinon `0` — **une liste vide donne `pages: 0`, pas `1`** (`backend/app/api/v1/properties.py`).
- Les autres listes sont des **tableaux JSON bruts** : `GET /users`, `/favorites`, `/messages`, `/evaluations`, `/evaluations/me`, `/properties/{id}/similar`, `/credit/banks` (certaines avec `skip`/`limit`, sans enveloppe ni `total`).

### 6.2 Filtres et tri des annonces (`backend/app/api/v1/properties.py`, `backend/app/services/properties.py`)

| Paramètre | Comportement |
|---|---|
| `city` | Comparaison **exacte insensible à la casse** (`lower(city) == city.lower()`, après `strip`) |
| `neighborhood` | Recherche partielle insensible à la casse (`ILIKE %...%`) |
| `transaction_type` / `property_type` / `status` | Égalité sur l'enum ; valeurs invalides ⇒ `422` |
| `min_price` / `max_price` | Bornes **inclusives** sur `price` (FCFA) |
| `min_bedrooms` | `bedrooms >= valeur` |
| `acd_verified` / `featured` | Booléens de query (`true`/`false`, également acceptés par Pydantic sous `1`/`0`, `yes`/`no`) |
| `status` | Défaut `published` : la liste publique n'affiche **que** les annonces publiées. Les autres statuts (`draft`, `sold`, `rented`, `archived`) doivent être demandés explicitement ; il n'existe pas de valeur « tous » |
| `sort` | `recent` (défaut, `created_at desc`), `price_asc`, `price_desc`, `area_desc` ; départage secondaire `id desc`. Toute autre valeur est rejetée par le `Literal` de la route (`422`), le service ayant un repli interne sur `recent` |
| Secondaire | `id desc` appliqué après le tri principal |

### 6.3 Statuts et valeurs enumerées

- Annonces : `draft`, `published`, `sold`, `rented`, `archived` (`PropertyStatus`) ; une annonce créée sans `status` est `published`.
- Estimations : `pending`, `completed`, `rejected` (`EvaluationStatus`) ; la création via `POST /evaluations` produit directement `completed` avec montants renseignés (`backend/app/services/evaluations.py`).
- Transactions : `sale`, `rent`. Types de bien : `villa`, `apartment`, `house`, `land`, `studio`, `commercial`.
- Rôles : `buyer`, `seller`, `super_admin` (`UserRole`).
- Estimation indicative : `estimated_value` arrondi au million FCFA le plus proche ; `estimated_min = 90 %`, `estimated_max = 110 %` (`backend/app/services/evaluations.py`).

### 6.4 Images, montants, dates, booléens

- `images` et `amenities` sont des **tableaux de chaînes** (`list[str]`), avec `default_factory=list` ; envoyer `[]` si aucune image (`backend/app/schemas/property.py`).
- Formats d'URL d'images à prévoir : `/IMAGE/Maision_1.jpeg`, `/IMAGE/Maision_2.jpeg`, `/IMAGE/Acceuil3.jpeg` (assets statiques du dossier `frontend/IMAGE`, à recréer avec le nouveau frontend) et `/IMAGE/uploads/<uuid>.<ext>` pour les fichiers envoyés via `POST /api/v1/uploads`. Le contrat de l'upload est `url = /IMAGE/uploads/...` (`backend/tests/test_all_routes.py` vérifie que cette URL est servie en `200` quand le montage est actif).
- Montants : entiers en **FCFA** (`price`, `estimated_*`, `amount_financed`), sans devise dans la valeur ; le frontend doit formater l'affichage. Les résultats de crédit sont des `float` (2 décimales) ; `annual_rate` et `insurance_rate` sont des **pourcentages** (`6.2` = 6,2 %).
- Dates : champs `datetime` sérialisés en **ISO 8601** (`created_at`, `updated_at`, `verification_code_expires_at` côté base). Exemples de champs exposés : `created_at`, `updated_at` dans `PropertyOut`/`UserOut`/`MessageOut`/`FavoriteOut`/`EvaluationOut`.
- Booléens : JSON `true`/`false` dans les corps et réponses (`is_verified`, `is_active`, `is_read`, `acd_verified`, `is_featured`, `dev_link` présence) ; en query string, `true`/`false` (Pydantic gère aussi `1`/`0`).
- Aucun enveloppe globale de succès : les réponses sont directement l'objet ou le tableau déclaré, sauf `Paginated[T]`, `MessageReadResponse` (`detail` + `message`) et `StatusResponse` (`detail`).

### 6.5 Erreurs HTTP et format `detail`

- Erreurs métier (`AppError` et sous-classes) : corps `{"detail": "<message français>", "code": "<code>", ...extra}` avec `code` parmi `bad_request` (400), `unauthorized` (401), `forbidden` (403), `not_found` (404), `conflict` (409) (`backend/app/core/errors.py`).
- Validation Pydantic/FastAPI : `422` avec le format standard `{"detail": [{"loc": [...], "msg": "...", "type": "...", "input": ...}]}` (ex. tentative d'inscription en `super_admin` ⇒ `422` contenant `super_admin`, `backend/tests/test_auth.py`).
- Erreurs utiles à afficher telles quelles : « Email ou mot de passe incorrect », « Ce compte est désactivé », « Vérifiez votre email avant de vous connecter », « Code invalide ou expiré », « Cet email est déjà utilisé », « Ce bien est déjà dans vos favoris », « Ce bien n'est pas dans vos favoris », « Vous n'êtes pas autorisé à modifier ce bien », « Vous ne pouvez pas vous envoyer de message », « L'apport doit être inférieur au prix du bien », « Formats acceptés : JPG, PNG, WEBP, PDF », « Connexion Google non configurée : renseignez GOOGLE_CLIENT_ID et GOOGLE_CLIENT_SECRET dans .env ».
- Anti-énumération : `resend-verification` et `forgot-password` répondent `200` avec le même texte même si l'email est inconnu (`backend/app/services/auth.py`).

---

## 7. Contrat statique et assets

- Le montage `StaticFiles(directory=settings.FRONTEND_DIR, html=True)` est **conditionnel** : `SERVE_FRONTEND=true` **et** dossier `frontend/` présent (`backend/app/main.py`). Actuellement le dossier n'existe plus : le montage est ignoré. Pour le nouveau frontend, recréer au minimum `frontend/index.html`, `frontend/html/`, `frontend/css/`, `frontend/js/`, `frontend/IMAGE/uploads/` et les images de secours (`Maision_1.jpeg`, `Maision_2.jpeg`, `Maision_3.jpeg`, `Acceuil3.jpeg`, `LOGO.png`).
- URLs servies directement par le backend (port `3000` par défaut) :
  - `/` → `frontend/index.html` (à créer ; actuellement `404`) ;
  - `/html/VERIFIER_EMAIL.html?token=<jwt>` → page de vérification par lien ;
  - `/html/MOT_DE_PASSE_OUBLIE.html?token=<jwt>` → page de réinitialisation ;
  - `/html/OAUTH_CALLBACK.html#access_token=...&refresh_token=...` → page de récupération des tokens Google ;
  - `/css/*` (`auth.css`, `base.css`, `components.css`, `home.css`, `properties.css`, `tokens.css`, `tools.css`) ;
  - `/js/*` (`app.js`) ;
  - `/IMAGE/*` : `Maision_1.jpeg`, `Maision_2.jpeg`, `Maision_3.jpeg`, `Acceuil3.jpeg`, `LOGO.png`, et `/IMAGE/uploads/*` pour les fichiers téléversés.
- **Pas de fallback SPA** : `html=True` sert les fichiers et les `index.html` de dossier, mais il n'existe aucune route « catch-all » renvoyant `index.html` pour une URL inconnue. Un rafraîchissement sur `/properties/42` ou `/favoris` renverrait `404`. **Conséquence : le nouveau frontend doit utiliser un routing par hash (`#/properties/42`, `#/favoris`, ...)** ou fournir un mécanisme de fallback côté serveur, ce qui n'est pas le cas actuellement (`backend/app/main.py`).
- En développement (`DEBUG=true`), les réponses statiques ci-dessus sont forcément `no-store`/`no-cache` et les en-têtes conditionnels du navigateur sont ignorés (`backend/app/main.py`).
- Si `SERVE_FRONTEND=false`, le frontend est servi ailleurs (Live Server `:5500`) : les appels API doivent partir de l'origine autorisée par `CORS_ORIGINS`, et `FRONTEND_BASE_URL` doit être alignée pour que les liens email et le callback OAuth pointent vers la bonne origine (`backend/README.md`, `backend/app/core/config.py`).
- `POST /api/v1/uploads` écrit dans `frontend/IMAGE/uploads` via `uuid4().hex + extension` ; le dossier est créé automatiquement au premier appel, même s'il n'existe pas encore. L'URL renvoyée n'est servie que si le montage statique est actif, c'est-à-dire une fois le nouveau frontend recréé (`backend/app/api/v1/uploads.py`, `backend/tests/test_all_routes.py`).

---

## 8. Conséquences pour un nouveau frontend après vidage de la base

État vérifié : `users`, `properties`, `favorites`, `messages`, `evaluation_requests` sont vides ; `alembic_version` reste à `b252d3ce6e5f` (§3.7). Le frontend doit donc être conçu pour démarrer **à vide**.

1. **Annonces** : `GET /api/v1/properties` renvoie `{"items":[],"total":0,"page":1,"page_size":12,"pages":0}`. Prévoir un état vide explicite (« Aucune annonce publiée »), pas un `pages: 1`. Le détail, les similaires et les filtres donneront `404` / tableaux vides tant qu'il n'y a rien.
2. **Favoris** : `GET /api/v1/favorites` renvoie `[]`, `GET /api/v1/favorites/check/{id}` renvoie `false`. Ne pas supposer de favori prérempli.
3. **Messages** : `GET /api/v1/messages` renvoie `[]`, `/unread-count` renvoie `0`. Pas de conversation ni de vendeur à contacter tant qu'il n'y a ni annonce ni utilisateur.
4. **Estimations** : `GET /api/v1/evaluations/me` renvoie `[]` ; `POST /api/v1/evaluations` fonctionne sans compte mais crée une demande (elle apparaîtra dans `/evaluations/me` uniquement si le token a été envoyé).
5. **Inscription obligatoire** : aucun compte n'existe. Le premier parcours est `POST /auth/register` → vérification (code ou lien) → `POST /auth/login`. Il n'existe **aucun identifiant de démonstration** à pré-remplir (`backend/app/seeds.py`).
6. **Premier admin** : l'inscription publique refuse `super_admin` (`422`). Les écrans admin (liste des utilisateurs, estimations) resteront vides/indisponibles jusqu'à ce qu'un `super_admin` soit créé manuellement en base (§4.5). Prévoir un état « accès réservé aux administrateurs » (403) et non un crash. Le frontend ne doit pas tenter de promouvoir un compte : aucun endpoint ne le permet.
7. **Messages d'erreur utiles** : afficher le `detail` renvoyé par l'API (§6.5) ; en dev sans SMTP, afficher `dev_code` / `dev_link` retournés à l'inscription pour permettre la vérification sans boîte mail, tout en restant prêt à les voir `null` en production.
8. **Uploads** : le dossier `frontend/IMAGE/uploads` n'existe pas encore ; il sera créé au premier `POST /uploads`. Prévoir une image par défaut (`/IMAGE/Maision_1.jpeg`) pour les annonces sans images (`images: []`).

---

## 9. Recommandations pratiques pour le frontend

### 9.1 Structure de modules suggérée

```
src/
  api/client.js          # baseURL = /api/v1, intercepteurs Bearer + refresh 401
  api/auth.js            # register, login, refresh, verify-email/code, resend, forgot/reset, google
  api/users.js           # me (GET/PATCH), liste admin
  api/properties.js      # liste paginée, détail, similaires, create/update/delete
  api/favorites.js       # list, check, add, remove
  api/messages.js        # send, list(folder, unread_only), unread-count, get, mark-read
  api/credit.js          # banks, simulation
  api/evaluations.js     # create public, /me, admin list/detail/status
  api/uploads.js         # multipart
  session/tokens.js      # stockage access/refresh, rôle, gardes
  views/...              # une vue par écran, routage par hash
  components/...         # cartes annonce, états vides, formulaires, toasts d'erreur
```

### 9.2 Routing par hash

Routes conseillées : `#/`, `#/login`, `#/register`, `#/verify`, `#/forgot-password`, `#/reset-password?token=...`, `#/auth-callback`, `#/properties`, `#/properties/:id`, `#/properties/new`, `#/properties/:id/edit`, `#/favorites`, `#/messages`, `#/messages/:id`, `#/estimate`, `#/credit`, `#/profile`, `#/admin/users`, `#/admin/evaluations`. Le lien signé arrive avec `?token=` sur `/html/VERIFIER_EMAIL.html`, et le callback Google avec `#access_token=...&refresh_token=...` sur `/html/OAUTH_CALLBACK.html` : ces deux pages statiques doivent lire la query/hash puis rediriger vers la vue hash correspondante (§7).

### 9.3 Gardes d'authentification et de rôle

- Gardes : `requireAuth` (présence d'un access token valide ou rafraîchissable), `requireRole(['seller','super_admin'])` pour `#/properties/new`, `requireRole(['super_admin'])` pour `#/admin/*`.
- Le bouton « Publier » est conditionné au rôle : un `buyer` reçoit `403` de `POST /properties`. Pour la modification, le frontend doit comparer `property.owner.id` avec l'id du profil connecté, ou laisser le `super_admin` passer ; sinon `403` attendu.
- Afficher `Connexion Google non configurée...` et désactiver le bouton Google sur `400` de `GET /auth/google/url`.

### 9.4 Stockage de session et refresh automatique 401

- Le backend n'utilise **pas** de cookies de session : tous les endpoints protégés attendent `Authorization: Bearer <access_token>` (`backend/app/api/deps.py`). `allow_credentials=True` ne doit pas être confondu avec une authentification par cookie.
- Conserver `access_token`, `refresh_token`, `expires_in` et `role` ; utiliser `GET /api/v1/auth/me` au démarrage pour vérifier la session et récupérer un rôle frais (le `role` est également présent dans le JWT, mais `UserOut` fait foi).
- Sur `401` : tenter **une seule** fois `POST /api/v1/auth/refresh` avec le refresh token (verrou « single-flight » pour éviter les appels concurrents), remplacer les tokens, rejouer la requête ; si le refresh échoue (`401`/`403`/`404`), effacer la session et rediriger vers `#/login`. Ne pas confondre refresh token et access token (le serveur vérifie le champ `type`).
- Sur `403`, ne pas tenter de refresh : afficher le message d'accès refusé.

### 9.5 Client API et conventions

- Centraliser `baseURL = window.location.origin + '/api/v1'` quand le backend sert le frontend ; sinon `http://localhost:3000/api/v1` avec CORS actif (§2).
- Sérialiser les erreurs : si `detail` est une chaîne, l'afficher avec son `code` ; si c'est un tableau (422), afficher le premier `msg` ou mapper les champs par `loc`.
- Envoyer les query booléennes sous `true`/`false`, les enums sous leurs valeurs exactes (`sale`, `villa`, `published`, ...), et les montants sous forme d'entiers FCFA.
- Pour la liste des annonces, construire l'URL depuis les filtres du formulaire et afficher la pagination via `page`, `page_size`, `total`, `pages` (attention `pages=0` quand `total=0`).

### 9.6 Favoris

- `POST /favorites/{id}` et `DELETE /favorites/{id}` **ne sont pas idempotents** : doublon ⇒ `409`, retrait d'un inexistant ⇒ `404` (`backend/app/services/favorites.py`).
- Avant de basculer l'état du cœur, appeler `GET /favorites/check/{id}` (retourne un booléen) ou se baser sur la liste `/favorites` chargée au démarrage ; gagner la course en ignorant/bien affichant `409` et `404` (un `404` au retrait signifie simplement que l'état voulu est déjà atteint).
- `FavoriteOut` contient le bien complet avec `owner`, ce qui évite un appel supplémentaire pour afficher la carte.

### 9.7 Uploads multipart

- `FormData` avec le champ exact `file` ; ne pas fixer manuellement le `Content-Type` (le navigateur ajoute la boundary) ; joindre le Bearer.
- Valider côté frontend avant l'envoi : extension `.jpg/.jpeg/.png/.webp/.pdf` et taille ≤ 5 Mo, pour éviter un `400` évitable.
- Le serveur renvoie `{url, filename}` ; stocker **l'URL renvoyée** (`/IMAGE/uploads/...`) dans le tableau `images` de `PropertyCreate`/`PropertyUpdate`, et utiliser `filename` uniquement pour l'affichage.
- Prévoir un fallback d'affichage si le montage statique est désactivé (`SERVE_FRONTEND=false`) : l'URL `/IMAGE/uploads/...` ne serait alors pas servie par le backend (`backend/app/api/v1/uploads.py`, `backend/app/main.py`).
