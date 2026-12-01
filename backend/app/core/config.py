from functools import lru_cache
from pathlib import Path

from pydantic_settings import BaseSettings, SettingsConfigDict

# backend/
BASE_DIR = Path(__file__).resolve().parents[2]
# racine du dépôt (backend/ -> ../)
ROOT_DIR = BASE_DIR.parent


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_file=BASE_DIR / ".env",
        env_file_encoding="utf-8",
        extra="ignore",
    )

    # Application
    APP_NAME: str = "IVOIRE TOIT API"
    VERSION: str = "1.0.0"
    API_PREFIX: str = "/api/v1"
    DEBUG: bool = True

    # En dev, crée les tables manquantes au démarrage.
    # En production : false + `alembic upgrade head` (Alembic fait foi).
    AUTO_CREATE_TABLES: bool = True

    # Base de données — SQLite par défaut, postgres accepté via DATABASE_URL
    DATABASE_URL: str = f"sqlite:///{BASE_DIR / 'ivoiretoit.db'}"

    # Sécurité JWT
    SECRET_KEY: str = "changez-cette-cle-dans-votre-fichier-env"
    ALGORITHM: str = "HS256"
    ACCESS_TOKEN_EXPIRE_MINUTES: int = 60
    REFRESH_TOKEN_EXPIRE_DAYS: int = 7
    EMAIL_TOKEN_EXPIRE_HOURS: int = 24
    # Code à 6 chiffres saisi par l'utilisateur (vérification "vrais sites").
    VERIFICATION_CODE_LENGTH: int = 6
    VERIFICATION_CODE_EXPIRE_MINUTES: int = 10
    VERIFICATION_MAX_ATTEMPTS: int = 5

    # Vérification d'email / réinitialisation de mot de passe.
    # Sans SMTP_HOST, les liens sont affichés dans la console (mode dev).
    FRONTEND_BASE_URL: str = "http://localhost:3000/html"
    SMTP_HOST: str | None = None
    SMTP_PORT: int = 587
    SMTP_USER: str | None = None
    SMTP_PASSWORD: str | None = None
    SMTP_FROM: str = "IVOIRE TOIT <contact@ivoiretoit.ci>"
    SMTP_TLS: bool = True

    # Connexion / inscription avec un compte Google (OAuth 2).
    GOOGLE_CLIENT_ID: str | None = None
    GOOGLE_CLIENT_SECRET: str | None = None
    GOOGLE_REDIRECT_URI: str = "http://localhost:3000/api/v1/auth/google/callback"
    GOOGLE_STATE_EXPIRE_MINUTES: int = 10

    # Frontend
    CORS_ORIGINS: list[str] = [
        "http://localhost:5500",
        "http://127.0.0.1:5500",
        "http://localhost:3000",
        "http://127.0.0.1:3000",
    ]
    SERVE_FRONTEND: bool = True
    FRONTEND_DIR: Path = ROOT_DIR / "frontend"

    # Pagination
    DEFAULT_PAGE_SIZE: int = 12
    MAX_PAGE_SIZE: int = 50


@lru_cache
def get_settings() -> Settings:
    return Settings()


settings = get_settings()
