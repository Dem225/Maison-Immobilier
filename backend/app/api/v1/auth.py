import secrets
from urllib.parse import urlencode

from fastapi import APIRouter, Depends, status
from fastapi.responses import RedirectResponse

from app.api.deps import DbSession, get_current_user
from app.core.config import settings
from app.core.errors import ForbiddenError
from app.core.security import hash_password
from app.models import User
from app.models.enums import UserRole
from app.schemas.email import (
    CodeVerificationRequest,
    EmailRequest,
    MessageAvecLienOut,
    MessageOut,
    ResetPasswordRequest,
)
from app.schemas.google import GoogleUrlOut
from app.schemas.token import RefreshRequest, Token
from app.schemas.user import RegisterOut, UserLogin, UserOut, UserCreate
from app.services import auth as auth_service
from app.services import email as email_service
from app.services import google as google_service
from app.services import users as users_service

router = APIRouter(prefix="/auth", tags=["Authentification"])


@router.post(
    "/register",
    response_model=RegisterOut,
    status_code=status.HTTP_201_CREATED,
    summary="Créer un compte",
)
def register(data: UserCreate, db: DbSession) -> RegisterOut:
    user = users_service.create(db, data)
    link, code = auth_service.envoyer_code_verification(db, user)
    response = RegisterOut.model_validate(user)
    response.dev_link = email_service.lien_dev(link)
    response.dev_code = email_service.lien_dev(code)
    return response


@router.post("/login", response_model=Token, summary="Se connecter")
def login(data: UserLogin, db: DbSession) -> Token:
    user = auth_service.authenticate(db, data.email, data.password)
    return auth_service.create_tokens(user)


@router.post("/refresh", response_model=Token, summary="Renouveler le token d'accès")
def refresh(data: RefreshRequest, db: DbSession) -> Token:
    return auth_service.refresh(db, data.refresh_token)


@router.get("/verify-email", response_model=MessageOut, summary="Vérifier son email")
def verify_email(token: str, db: DbSession) -> MessageOut:
    auth_service.verify_email(db, token)
    return {"message": "Email vérifié. Vous pouvez vous connecter."}


@router.post("/verify-code", response_model=MessageOut, summary="Vérifier son email avec le code reçu")
def verify_code(data: CodeVerificationRequest, db: DbSession) -> MessageOut:
    auth_service.verify_code(db, data.email, data.code)
    return {"message": "Email vérifié. Vous pouvez vous connecter."}


@router.post("/resend-verification", response_model=MessageAvecLienOut, summary="Renvoyer le code de vérification")
def resend_verification(data: EmailRequest, db: DbSession) -> MessageAvecLienOut:
    resultat = auth_service.resend_verification(db, data.email)
    link, code = resultat if resultat else (None, None)
    return {
        "message": "Si un compte non vérifié correspond à cette adresse, un nouveau code vient d'être envoyé. "
        "Pensez à vérifier vos courriers indésirables.",
        "dev_link": email_service.lien_dev(link) if link else None,
        "dev_code": email_service.lien_dev(code) if code else None,
    }


@router.post("/forgot-password", response_model=MessageAvecLienOut, summary="Demander un lien de réinitialisation")
def forgot_password(data: EmailRequest, db: DbSession) -> MessageAvecLienOut:
    dev_link = auth_service.request_password_reset(db, data.email)
    return {
        "message": "Si un compte correspond à cette adresse, un lien de réinitialisation vient d'être envoyé. "
        "Pensez à vérifier vos courriers indésirables.",
        "dev_link": dev_link,
    }


@router.post("/reset-password", response_model=MessageOut, summary="Réinitialiser le mot de passe")
def reset_password(data: ResetPasswordRequest, db: DbSession) -> MessageOut:
    auth_service.reset_password(db, data.token, data.new_password)
    return {"message": "Mot de passe modifié. Vous pouvez vous connecter."}


@router.get("/google/url", response_model=GoogleUrlOut, summary="Démarrer la connexion Google")
def google_url() -> GoogleUrlOut:
    return {"url": google_service.authorization_url()}


@router.get("/google/callback", summary="Retour de connexion Google")
def google_callback(code: str, state: str, db: DbSession) -> RedirectResponse:
    info = google_service.get_user_info(code, state)
    email = info["email"].strip().lower()

    user = users_service.get_by_email(db, email)
    if user is None:
        # Compte Google : mot de passe aléatoire, connexion impossible par mot de passe.
        user = User(
            email=email,
            full_name=(info.get("name") or email.split("@")[0])[:120],
            hashed_password=hash_password(secrets.token_urlsafe(32)),
            role=UserRole.BUYER,
            is_active=True,
            is_verified=True,
        )
        db.add(user)
        db.commit()
        db.refresh(user)
    else:
        if not user.is_active:
            raise ForbiddenError("Ce compte est désactivé")
        if not user.is_verified:
            user.is_verified = True
            db.commit()
            db.refresh(user)

    jetons = auth_service.create_tokens(user)
    fragment = urlencode(
        {"access_token": jetons.access_token, "refresh_token": jetons.refresh_token}
    )
    return RedirectResponse(
        f"{settings.FRONTEND_BASE_URL.rstrip('/')}/OAUTH_CALLBACK.html#{fragment}",
        status_code=status.HTTP_302_FOUND,
    )


@router.get("/me", response_model=UserOut, summary="Profil connecté")
def me(current_user: User = Depends(get_current_user)) -> User:
    return current_user
