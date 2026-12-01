import hashlib
import hmac
import secrets
from datetime import datetime, timedelta, timezone
from typing import Any

import jwt
from passlib.context import CryptContext

from app.core.config import settings

pwd_context = CryptContext(schemes=["bcrypt"], deprecated="auto")


def hash_password(password: str) -> str:
    return pwd_context.hash(password)


def verify_password(plain_password: str, hashed_password: str) -> bool:
    return pwd_context.verify(plain_password, hashed_password)


def generate_verification_code() -> str:
    """Code à 6 chiffres, toujours renvoyé avec des zéros de gauche."""
    return str(secrets.randbelow(10 ** settings.VERIFICATION_CODE_LENGTH)).zfill(
        settings.VERIFICATION_CODE_LENGTH
    )


def hash_verification_code(code: str) -> str:
    return hmac.new(
        settings.SECRET_KEY.encode("utf-8"), code.encode("utf-8"), hashlib.sha256
    ).hexdigest()


def verify_verification_code(code: str, code_hash: str) -> bool:
    return hmac.compare_digest(hash_verification_code(code), code_hash)


def format_verification_code(code: str) -> str:
    """123456 -> '123 456' pour une lecture plus facile dans l'email."""
    return " ".join(
        code[i:i + 3] for i in range(0, len(code), 3)
    )


def create_access_token(subject: str | int, extra: dict[str, Any] | None = None) -> str:
    return _create_token(
        subject,
        timedelta(minutes=settings.ACCESS_TOKEN_EXPIRE_MINUTES),
        "access",
        extra,
    )


def create_refresh_token(subject: str | int) -> str:
    return _create_token(
        subject,
        timedelta(days=settings.REFRESH_TOKEN_EXPIRE_DAYS),
        "refresh",
    )


def _create_token(
    subject: str | int,
    expires_delta: timedelta,
    token_type: str,
    extra: dict[str, Any] | None = None,
) -> str:
    now = datetime.now(timezone.utc)
    payload: dict[str, Any] = {
        "sub": str(subject),
        "type": token_type,
        "iat": now,
        "exp": now + expires_delta,
    }
    if extra:
        payload.update(extra)
    return jwt.encode(payload, settings.SECRET_KEY, algorithm=settings.ALGORITHM)


def decode_token(token: str, expected_type: str = "access") -> dict[str, Any]:
    """Décode un JWT et vérifie son type. Lève jwt.PyJWTError si invalide."""
    payload = jwt.decode(token, settings.SECRET_KEY, algorithms=[settings.ALGORITHM])
    if payload.get("type") != expected_type:
        raise jwt.InvalidTokenError("Type de token invalide")
    return payload


def create_email_token(user, purpose: str) -> str:
    """Lien à usage unique (verify / reset).

    L'empreinte du mot de passe invalide automatiquement un lien de
    réinitialisation dès que l'utilisateur change son mot de passe.
    """
    return _create_token(
        user.id,
        timedelta(hours=settings.EMAIL_TOKEN_EXPIRE_HOURS),
        purpose,
        {"purpose": purpose, "fingerprint": user.hashed_password[:12]},
    )


def decode_email_token(token: str, purpose: str) -> dict[str, Any]:
    payload = decode_token(token, expected_type=purpose)
    if payload.get("purpose") != purpose:
        raise jwt.InvalidTokenError("Lien invalide")
    return payload


def create_oauth_state() -> str:
    """État anti-CSRF signé pour le flux Google."""
    return _create_token(
        "google",
        timedelta(minutes=settings.GOOGLE_STATE_EXPIRE_MINUTES),
        "oauth_state",
        {"nonce": secrets.token_urlsafe(16)},
    )


def decode_oauth_state(state: str) -> dict[str, Any]:
    return decode_token(state, expected_type="oauth_state")
