# Maison-Immobilier — IVOIRE TOIT

API immobilière certifiée pour la Côte d'Ivoire (Abidjan). Le dépôt contient **uniquement le backend** : le frontend a été supprimé et sera reconstruit séparément. La base de données est vide : aucun compte ni annonce de démonstration.

> 📘 **Plan backend détaillé pour concevoir le nouveau frontend : [`PLAN_BACKEND.md`](PLAN_BACKEND.md)**
>
> 💡 Mémo des commandes : [`COMMANDES.md`](COMMANDES.md)

---

## État actuel

| Élément | État |
|---|---|
| `backend/` | Opérationnel, API servie sur `http://localhost:3000/api/v1` |
| Base `backend/ivoiretoit.db` | Schéma présent, **toutes les tables métier vides** |
| `alembic_version` | `b252d3ce6e5f` (migrations à jour) |
| Comptes démo | **Supprimés** ; aucun identifiant à coder en dur |
| `frontend/` | **Absent** ; `/`, `/html/...`, `/css/...`, `/js/...` et `/IMAGE/...` renvoient `404` |
| `uv run python -m app.seeds` | Initialise le schéma uniquement, sans insérer de données |
| Tests | `uv run pytest -q` : **21 passés** |

Le backend n'ayant pas de fallback SPA, le futur frontend devra utiliser un **routage par hash** (`#/...`). Le contrat complet est décrit dans `PLAN_BACKEND.md`.

---

## 🗂️ Structure du projet

```
Maison-Immobilier/
├── backend/
│   ├── app/
│   │   ├── main.py                # FastAPI, CORS, middlewares, montage statique conditionnel
│   │   ├── core/                  # configuration .env, JWT/bcrypt, erreurs métier
│   │   ├── database/              # Base, moteur SQLAlchemy, sessions, init_db
│   │   ├── models/                # User, Property, Favorite, Message, EvaluationRequest
│   │   ├── schemas/               # Validation Pydantic (entrées/sorties)
│   │   ├── services/              # Logique métier, isolée des routes
│   │   ├── api/v1/                # Routes : auth, users, properties, favoris, messages,
│   │   │                          # credit, evaluations, uploads
│   │   └── seeds.py               # Initialise le schéma, sans données de démonstration
│   ├── tests/                     # Tests pytest (base SQLite en mémoire)
│   ├── migrations/                # Révisions Alembic
│   ├── pyproject.toml / uv.lock   # Dépendances gérées par uv
│   ├── .env.example
│   └── ivoiretoit.db              # Base SQLite vide
├── PLAN_BACKEND.md                # Référence complète pour reconstruire le frontend
├── COMMANDES.md                   # Commandes utiles
└── README.md
```

---

## 🚀 Démarrage

```bash
cd backend
uv sync
cp .env.example .env        # Windows : Copy-Item .env.example .env
uv run python -m app.seeds  # crée les tables manquantes, sans données
uv run alembic upgrade head # applique les migrations
uv run uvicorn app.main:app --reload --port 3000
```

- API : <http://localhost:3000/api/v1>
- Documentation Swagger : <http://localhost:3000/docs>
- Santé : <http://localhost:3000/health>
- Frontend : **aucun pour l'instant** — à créer selon `PLAN_BACKEND.md`

Tests :

```bash
cd backend
uv run pytest -q
```

> Après modification de `backend/.env` (SMTP, Google, `DATABASE_URL`…), **arrêter et relancer** le serveur : `--reload` ne surveille que les fichiers `.py`.

---

## 🗄️ Base de données et comptes

SQLite par défaut (`backend/ivoiretoit.db`). Le passage à PostgreSQL se fait en installant `psycopg[binary]` et en changeant `DATABASE_URL` dans `.env`, sans modifier le code applicatif.

Tables : `users`, `properties`, `favorites`, `messages`, `evaluation_requests`.

- **Aucun compte n'existe au départ.**
- L'inscription publique accepte `buyer` ou `seller` ; `super_admin` est refusé (`422`).
- Il n'existe **aucun endpoint** pour promouvoir un compte : le premier administrateur doit être créé directement en base.

Créer le premier administrateur (à faire une seule fois) :

```bash
cd backend
uv run python -c "from app.database import SessionLocal; from app.core.security import hash_password; from app.models import User; from app.models.enums import UserRole; db=SessionLocal(); db.add(User(email='admin@exemple.ci', full_name='Administrateur', hashed_password=hash_password('MotDePasseSolide'), role=UserRole.SUPER_ADMIN, is_active=True, is_verified=True)); db.commit(); db.close(); print('administrateur créé')"
```

Remplacer l'email et le mot de passe avant exécution.

---

## 🔄 Migrations (Alembic)

Le schéma est versionné dans `backend/migrations/versions/`. En développement, `AUTO_CREATE_TABLES=true` crée les tables manquantes au démarrage. En production, mettre `AUTO_CREATE_TABLES=false` et utiliser Alembic.

```bash
cd backend
uv run alembic current                                        # révision appliquée
uv run alembic upgrade head                                   # appliquer les migrations
uv run alembic downgrade -1                                   # revenir en arrière
uv run alembic revision --autogenerate -m "description"       # après modification d'un modèle
uv run alembic check                                          # vérifier qu rien n'est oublié
```

Workflow : modifier un modèle → générer la révision → **relire le fichier généré** → `alembic upgrade head`.

---

## ✉️ Vérification d'email et mot de passe oublié

À l'inscription, le compte est créé avec `is_verified = false` : la connexion est bloquée jusqu'à validation.

- **Code à 6 chiffres** : `POST /auth/verify-code`, valable 10 minutes, 5 essais maximum, stocké haché (HMAC-SHA256).
- **Lien signé** : `GET /auth/verify-email?token=...`, valable 24 h, disponible en secours.
- Les deux sont invalidés après vérification ou changement de mot de passe.
- **Mot de passe oublié** : `POST /auth/forgot-password` puis `POST /auth/reset-password`.

En développement sans `SMTP_HOST`, aucun email n'est envoyé : le code et le lien sont affichés dans la console et exposés dans `dev_code` / `dev_link` (uniquement si `DEBUG=true`). Le futur frontend devra prévoir les deux parcours ; les pages attendues sont :

```
/html/VERIFIER_EMAIL.html?token=...
/html/MOT_DE_PASSE_OUBLIE.html?token=...
```

En production, configurer `SMTP_HOST`, `SMTP_USER`, `SMTP_PASSWORD`, `SMTP_FROM` dans `backend/.env` avec un mot de passe d'application, puis relancer le serveur.

---

## 🔵 Connexion Google

Configuration dans `backend/.env` :

```bash
GOOGLE_CLIENT_ID="votre-client-id.apps.googleusercontent.com"
GOOGLE_CLIENT_SECRET="votre-secret-client"
GOOGLE_REDIRECT_URI="http://localhost:3000/api/v1/auth/google/callback"
```

Dans Google Cloud : *API et services → Identifiants → ID client OAuth* (type « Application Web »), puis ajouter `GOOGLE_REDIRECT_URI` aux URI de redirection autorisées et ton email comme utilisateur de test.

Le flux crée automatiquement un compte `buyer` vérifié si l'email n'existe pas. Le callback redirige vers :

```
/html/OAUTH_CALLBACK.html#access_token=...&refresh_token=...
```

Les tokens sont dans le **fragment** (`#`), pas dans la query string. Sans configuration, `GET /auth/google/url` répond `400` : le bouton doit être désactivé côté frontend.

---

## 🔌 Endpoints principaux

Préfixe global : `/api/v1`. La liste exhaustive des **38 opérations** est dans [`PLAN_BACKEND.md`](PLAN_BACKEND.md).

| Méthode | Route | Description | Auth |
|---|---|---|---|
| POST | `/auth/register` | Créer un compte (`buyer`/`seller`) | non |
| POST | `/auth/login` | Obtenir access + refresh token | non |
| POST | `/auth/refresh` | Renouveler le token | non |
| GET | `/auth/me` | Profil connecté | oui |
| GET | `/auth/verify-email?token=…` | Vérifier par lien | non |
| POST | `/auth/verify-code` | Vérifier par code 6 chiffres | non |
| POST | `/auth/forgot-password` | Demander un lien de réinitialisation | non |
| POST | `/auth/reset-password` | Définir un nouveau mot de passe | non |
| GET | `/auth/google/url` | Démarrer OAuth Google | non |
| GET | `/properties` | Recherche, filtres et pagination | non |
| GET | `/properties/{id}` | Détail d'un bien | non |
| GET | `/properties/{id}/similar` | Annonces similaires | non |
| POST | `/properties` | Publier une annonce | vendeur ou admin |
| PATCH / DELETE | `/properties/{id}` | Modifier / supprimer | propriétaire ou admin |
| GET / POST / DELETE | `/favorites` | Gestion des favoris | oui |
| POST / GET | `/messages` | Envoyer / lire des messages | oui |
| GET | `/credit/banks` | Banques et taux indicatifs | non |
| POST | `/credit/simulation` | Comparaison des mensualités | non |
| POST | `/evaluations` | Estimation immédiate | non (auth optionnelle) |
| POST | `/uploads` | Téléverser un fichier (5 Mo max) | oui |

Exemple :

```text
GET /api/v1/properties?city=Abidjan&transaction_type=rent&max_price=1500000&acd_verified=true
```

---

## 🧱 Choix d'architecture

- **FastAPI** + **SQLAlchemy 2** + **Pydantic v2** + **Alembic**, gérés avec `uv`.
- Séparation stricte : routes → services → modèles ; validation par schémas.
- **JWT** : access 60 min, refresh 7 jours ; mots de passe hachés avec bcrypt.
- Les endpoints protégés attendent `Authorization: Bearer <access_token>` (pas de cookies).
- Statique : `SERVE_FRONTEND=true` monte `frontend/` sur `/` uniquement si le dossier existe. Il n'y a pas de fallback SPA → routing par hash côté frontend.
- Les taux bancaires de `/credit/banks` sont des valeurs indicatives codées dans le service, non contractuelles.

> Changez `SECRET_KEY` dans `backend/.env` avant toute mise en production.

---

## 🔐 Concept clé : certification ACD

L'**Arrêté de Concession Définitive (ACD)** est le titre foncier officiel en Côte d'Ivoire. Chaque annonce peut porter un badge « ACD vérifié », un numéro d'ACD et être filtrée via `GET /properties?acd_verified=true`.

---

## 📞 Contact

| Canal | Information |
|---|---|
| Téléphone | +225 01 40 44 53 50 |
| Email | contact@ivoiretoit.ci |
| Adresse | Plateau, Immeuble CCIA, Abidjan |

*© 2026 IVOIRE TOIT — Immobilier Certifié.*
