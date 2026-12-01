# Backend — API IVOIRE TOIT

FastAPI + SQLAlchemy 2 + Pydantic v2 + Alembic, géré avec [`uv`](https://docs.astral.sh/uv/).

```bash
uv sync                        # installer l'environnement (.venv)
uv run python -m app.seeds     # initialise le schéma (base vide, sans compte démo)
uv run alembic upgrade head    # appliquer les migrations
uv run uvicorn app.main:app --reload --port 3000
uv run pytest -q               # tests (13 tests, toutes les routes)
uv add <paquet>                # ajouter une dépendance
```

Documentation interactive : http://localhost:3000/docs

## Couches

| Dossier | Rôle |
|---|---|
| `app/core` | configuration `.env`, JWT + hachage, exceptions métier |
| `app/database` | `Base`, moteur SQLAlchemy, `get_db`, `init_db` |
| `app/models` | tables SQLAlchemy (user, property, favorite, message, evaluation) |
| `app/schemas` | modèles Pydantic de validation et de sérialisation |
| `app/services` | logique métier, réutilisable par les routes |
| `app/api/v1` | endpoints HTTP + dépendances d'authentification |
| `migrations/` | révisions Alembic du schéma |

## Migrations

```bash
uv run alembic revision --autogenerate -m "description du changement"
uv run alembic upgrade head
uv run alembic downgrade -1
uv run alembic current
uv run alembic check
```

Toujours relire la révision générée avant de l'appliquer. En production,
`AUTO_CREATE_TABLES=false` dans `.env` : Alembic est alors la seule source du schéma.

## Configuration

Copier `.env.example` vers `.env`. Variables principales :

- `DATABASE_URL` — SQLite par défaut, accepte une URL PostgreSQL
- `AUTO_CREATE_TABLES` — `true` en dev, `false` en prod
- `SECRET_KEY` — à remplacer en production
- `CORS_ORIGINS` — origines autorisées (Live Server, port 3000...)
- `SERVE_FRONTEND` — servir `../frontend` depuis le même serveur
- `FRONTEND_BASE_URL` — base des liens envoyés par email (`localhost:3000/html`)
- `GOOGLE_CLIENT_ID` / `GOOGLE_CLIENT_SECRET` / `GOOGLE_REDIRECT_URI` — connexion Google (absents → bouton désactivé avec message)
- `SMTP_HOST` / `SMTP_USER` / `SMTP_PASSWORD` — envoi réel ; absent → liens affichés en console

Inscription : `is_verified = false` → connexion bloquée jusqu'à
`GET /auth/verify-email?token=...`. Le lien expire après `EMAIL_TOKEN_EXPIRE_HOURS`
et un lien de réinitialisation devient invalide dès que le mot de passe change.

## Migration vers PostgreSQL

```bash
uv add "psycopg[binary]"
# .env : DATABASE_URL="postgresql+psycopg://user:pass@localhost:5432/ivoiretoit"
uv run alembic upgrade head
```

Le code applicatif ne change pas : enums non natifs, colonnes `JSON` génériques,
aucune requête SQL spécifique à SQLite.
