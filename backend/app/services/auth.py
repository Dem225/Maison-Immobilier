from datetime import datetime, timedelta, timezone

import jwt
from sqlalchemy.orm import Session

from app.core import security
from app.core.config import settings
from app.core.errors import BadRequestError, ForbiddenError, UnauthorizedError
from app.schemas.token import Token
from app.schemas.user import UserUpdate
from app.services import email as email_service
from app.services import users


def authenticate(db: Session, email: str, password: str):
    user = users.get_by_email(db, email)
    if user is None or not security.verify_password(password, user.hashed_password):
        raise UnauthorizedError("Email ou mot de passe incorrect")
    if not user.is_active:
        raise ForbiddenError("Ce compte est désactivé")
    if not user.is_verified:
        raise ForbiddenError("Vérifiez votre email avant de vous connecter")
    return user


def create_tokens(user) -> Token:
    return Token(
        access_token=security.create_access_token(user.id, {"role": user.role.value}),
        refresh_token=security.create_refresh_token(user.id),
        expires_in=settings.ACCESS_TOKEN_EXPIRE_MINUTES * 60,
    )


def refresh(db: Session, refresh_token: str) -> Token:
    try:
        payload = security.decode_token(refresh_token, expected_type="refresh")
        user_id = int(payload["sub"])
    except (jwt.PyJWTError, KeyError, ValueError) as exc:
        raise UnauthorizedError("Token de rafraîchissement invalide ou expiré") from exc

    user = users.get_or_404(db, user_id)
    if not user.is_active:
        raise ForbiddenError("Ce compte est désactivé")
    if not user.is_verified:
        raise ForbiddenError("Vérifiez votre email avant de vous connecter")
    return create_tokens(user)


def verify_email(db: Session, token: str):
    """Active le compte à partir du lien signé envoyé par email."""
    try:
        payload = security.decode_email_token(token, "verify")
        user_id = int(payload["sub"])
    except (jwt.PyJWTError, KeyError, ValueError) as exc:
        raise BadRequestError("Lien de vérification invalide ou expiré") from exc

    user = users.get_or_404(db, user_id)
    if payload.get("fingerprint") != user.hashed_password[:12]:
        raise BadRequestError("Lien de vérification invalide")

    if not user.is_verified:
        user.is_verified = True
    _invalidate_code(user)
    db.commit()
    db.refresh(user)
    return user


def _invalidate_code(user) -> None:
    """Efface le code après une vérification réussie."""
    user.verification_code_hash = None
    user.verification_code_expires_at = None
    user.verification_code_attempts = 0


def envoyer_code_verification(db: Session, user) -> tuple[str, str]:
    """Génère un code à 6 chiffres, le stocke haché et envoie code + lien."""
    code = security.generate_verification_code()
    user.verification_code_hash = security.hash_verification_code(code)
    user.verification_code_expires_at = datetime.now(timezone.utc) + timedelta(
        minutes=settings.VERIFICATION_CODE_EXPIRE_MINUTES
    )
    user.verification_code_attempts = 0
    db.commit()
    db.refresh(user)
    link = email_service.send_verification(user, code)
    return link, code


def verify_code(db: Session, email: str, code: str):
    """Vérifie le code saisi par l'utilisateur (6 chiffres, 10 minutes)."""
    user = users.get_by_email(db, email)
    expires = user.verification_code_expires_at if user else None
    if expires is not None and expires.tzinfo is None:
        expires = expires.replace(tzinfo=timezone.utc)

    if (
        user is None
        or user.is_verified
        or not user.verification_code_hash
        or expires is None
        or expires < datetime.now(timezone.utc)
        or user.verification_code_attempts >= settings.VERIFICATION_MAX_ATTEMPTS
    ):
        raise BadRequestError("Code invalide ou expiré")

    if not security.verify_verification_code(code, user.verification_code_hash):
        user.verification_code_attempts += 1
        db.commit()
        raise BadRequestError("Code invalide ou expiré")

    user.is_verified = True
    _invalidate_code(user)
    db.commit()
    db.refresh(user)
    return user


def resend_verification(db: Session, email: str) -> tuple[str, str] | None:
    """Renvoie (lien, code) pour un compte non vérifié, sinon `None`."""
    user = users.get_by_email(db, email)
    if user is None or user.is_verified:
        return None
    return envoyer_code_verification(db, user)


def request_password_reset(db: Session, email: str) -> str | None:
    """N'indique pas si le compte existe (anti-énumération)."""
    user = users.get_by_email(db, email)
    if user is None:
        return None
    link = email_service.send_password_reset(user)
    return email_service.lien_dev(link)


def reset_password(db: Session, token: str, new_password: str) -> None:
    try:
        payload = security.decode_email_token(token, "reset")
        user_id = int(payload["sub"])
    except (jwt.PyJWTError, KeyError, ValueError) as exc:
        raise BadRequestError("Lien de réinitialisation invalide ou expiré") from exc

    user = users.get_or_404(db, user_id)
    if payload.get("fingerprint") != user.hashed_password[:12]:
        raise BadRequestError("Lien de réinitialisation invalide ou déjà utilisé")

    users.update(db, user, UserUpdate(password=new_password))
