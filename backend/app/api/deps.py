from typing import Annotated

import jwt
from fastapi import Depends, Query
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from sqlalchemy.orm import Session

from app.core.config import settings
from app.core.errors import ForbiddenError, UnauthorizedError
from app.core.security import decode_token
from app.database import get_db
from app.models import User
from app.models.enums import UserRole
from app.services import users

bearer_scheme = HTTPBearer(auto_error=False, description="Bearer <access_token>")

DbSession = Annotated[Session, Depends(get_db)]


def get_current_user(
    credentials: Annotated[HTTPAuthorizationCredentials | None, Depends(bearer_scheme)] = None,
    db: DbSession = None,  # type: ignore[assignment]
) -> User:
    if credentials is None:
        raise UnauthorizedError("Authentification requise")
    try:
        payload = decode_token(credentials.credentials, expected_type="access")
        user_id = int(payload["sub"])
    except (jwt.PyJWTError, KeyError, ValueError) as exc:
        raise UnauthorizedError("Token invalide ou expiré") from exc

    user = users.get_by_id(db, user_id)
    if user is None or not user.is_active:
        raise UnauthorizedError("Utilisateur introuvable ou inactif")
    return user


CurrentUser = Annotated[User, Depends(get_current_user)]


def get_optional_user(
    credentials: Annotated[HTTPAuthorizationCredentials | None, Depends(bearer_scheme)] = None,
    db: DbSession = None,  # type: ignore[assignment]
) -> User | None:
    """Utilisateur connecté si un token valide est fourni, sinon None."""
    if credentials is None:
        return None
    try:
        payload = decode_token(credentials.credentials, expected_type="access")
        user = users.get_by_id(db, int(payload["sub"]))
    except (jwt.PyJWTError, KeyError, ValueError):
        return None
    return user if user and user.is_active else None


def require_roles(*roles: UserRole):
    """Fabrique une dépendance qui n'autorise que les rôles donnés."""

    def dependency(current_user: CurrentUser) -> User:
        if current_user.role not in roles:
            noms = ", ".join(role.value for role in roles)
            raise ForbiddenError(f"Accès réservé aux rôles : {noms}")
        return current_user

    return dependency


get_current_super_admin = require_roles(UserRole.SUPER_ADMIN)
get_current_seller = require_roles(UserRole.SELLER)
get_seller_or_admin = require_roles(UserRole.SELLER, UserRole.SUPER_ADMIN)

# Conservé pour compatibilité avec d'éventuels imports existants.
get_current_admin = get_current_super_admin


def pagination(
    page: Annotated[int, Query(ge=1)] = 1,
    page_size: Annotated[int, Query(ge=1, le=settings.MAX_PAGE_SIZE)] = settings.DEFAULT_PAGE_SIZE,
) -> tuple[int, int]:
    return page, page_size
