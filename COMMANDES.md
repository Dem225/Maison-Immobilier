# Commandes utiles

Toutes les commandes ci-dessous se lancent depuis le dossier `backend/` :

```bash
cd backend
```

## Démarrer le projet

```bash
uv sync
uv run python -m app.seeds          # initialise le schéma, sans données de démonstration
uv run alembic upgrade head         # applique les migrations
uv run uvicorn app.main:app --reload --port 3000
```

- API : <http://localhost:3000/api/v1>
- Documentation : <http://localhost:3000/docs>
- Santé : <http://localhost:3000/health>
- Frontend : aucun pour l'instant (`frontend/` supprimé) ; voir [`PLAN_BACKEND.md`](PLAN_BACKEND.md)

> **Après toute modification de `backend/.env`** (clés Google, SMTP, `DATABASE_URL`…),
> **arrêtez et relancez le serveur** : `--reload` ne surveille que les fichiers `.py`,
> pas le `.env`.

## Base vide et premier administrateur

Aucun compte n'existe. Créer le premier `super_admin` manuellement :

```bash
uv run python -c "from app.database import SessionLocal; from app.core.security import hash_password; from app.models import User; from app.models.enums import UserRole; db=SessionLocal(); db.add(User(email='admin@exemple.ci', full_name='Administrateur', hashed_password=hash_password('MotDePasseSolide'), role=UserRole.SUPER_ADMIN, is_active=True, is_verified=True)); db.commit(); db.close(); print('administrateur créé')"
```

## Migrations (Alembic)

```bash
uv run alembic upgrade head                              # appliquer les migrations
uv run alembic revision --autogenerate -m "ajout d'un champ"  # créer une révision
uv run alembic downgrade -1                              # revenir en arrière
uv run alembic check                                     # vérifier qu'aucun changement n'est oublié
uv run alembic current                                   # révision actuelle
uv run alembic history                                   # historique des révisions
```

Après avoir modifié un modèle, toujours **relire la révision générée** avant de faire
`uv run alembic upgrade head`.

## Vérification d'email (mode dev)

La vérification se fait avec un **code à 6 chiffres** (`POST /auth/verify-code`) ; le
lien signé (`GET /auth/verify-email?token=...`) reste disponible en secours.

Si `backend/.env` ne contient **pas `SMTP_HOST`**, aucun email n'est envoyé. Dans ce mode,
le code et le lien sont affichés dans la console d'uvicorn **et** exposés dans les champs
`dev_code` / `dev_link` des réponses API, uniquement si `DEBUG=true`.

```
[IVOIRE TOIT / EMAIL] ... -> code=123 456 | lien=http://localhost:3000/html/VERIFIER_EMAIL.html?token=...
```

Le code est valable 10 minutes, 5 essais maximum, et devient invalide après usage. Le mot
de passe oublié utilise lui aussi un lien (`/html/MOT_DE_PASSE_OUBLIE.html?token=...`).
Ces deux pages devront être recréées avec le nouveau frontend.

Pour recevoir de vrais emails, ajouter ceci dans `backend/.env` puis **arrêter et relancer
le serveur** :

```bash
SMTP_HOST="smtp.gmail.com"
SMTP_PORT=587
SMTP_USER="votre-adresse@gmail.com"
SMTP_PASSWORD="mot-de-passe-application"
SMTP_FROM="IVOIRE TOIT <votre-adresse@gmail.com>"
SMTP_TLS=true
DEBUG=false
```

Avec Gmail, `SMTP_PASSWORD` doit être un **mot de passe d'application** créé dans le
compte Google (sécurité → vérification en deux étapes → mots de passe d'application).

## Connexion Google

Dans `backend/.env` (Google Cloud → Identifiants → ID client OAuth) :

```bash
GOOGLE_CLIENT_ID="votre-client-id.apps.googleusercontent.com"
GOOGLE_CLIENT_SECRET="votre-secret-client"
GOOGLE_REDIRECT_URI="http://localhost:3000/api/v1/auth/google/callback"
```

Ajouter cette même URI dans les **URI de redirection autorisées** de Google Cloud,
et ton email comme utilisateur de test de l'écran de consentement. Le callback redirige
vers `/html/OAUTH_CALLBACK.html#access_token=...&refresh_token=...` : cette page est à
recréer avec le nouveau frontend.

## Tests

```bash
uv run pytest -q
```

## Passer à PostgreSQL

```bash
uv add "psycopg[binary]"
```

Puis modifier `DATABASE_URL` dans `.env` :

```bash
DATABASE_URL="postgresql+psycopg://user:password@localhost:5432/ivoiretoit"
```

Et appliquer les migrations :

```bash
uv run alembic upgrade head
```

Le code applicatif ne change pas : SQLAlchemy + Alembic gèrent la différence entre
SQLite et PostgreSQL.
