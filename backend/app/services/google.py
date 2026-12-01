"""Connexion / inscription via un compte Google (OAuth 2)."""

from urllib.parse import urlencode

import httpx
import jwt

from app.core import security
from app.core.config import settings
from app.core.errors import BadRequestError, UnauthorizedError

AUTH_URL = "https://accounts.google.com/o/oauth2/v2/auth"
TOKEN_URL = "https://oauth2.googleapis.com/token"
USERINFO_URL = "https://www.googleapis.com/oauth2/v3/userinfo"


def _verifier_configuration() -> None:
    if not settings.GOOGLE_CLIENT_ID or not settings.GOOGLE_CLIENT_SECRET:
        raise BadRequestError(
            "Connexion Google non configurée : renseignez GOOGLE_CLIENT_ID et GOOGLE_CLIENT_SECRET dans .env"
        )


def authorization_url() -> str:
    """URL vers laquelle rediriger l'utilisateur pour choisir son compte Google."""
    _verifier_configuration()
    params = {
        "client_id": settings.GOOGLE_CLIENT_ID,
        "redirect_uri": settings.GOOGLE_REDIRECT_URI,
        "response_type": "code",
        "scope": "openid email profile",
        "state": security.create_oauth_state(),
        "access_type": "online",
        "prompt": "select_account",
        "include_granted_scopes": "true",
    }
    return AUTH_URL + "?" + urlencode(params)


def get_user_info(code: str, state: str) -> dict:
    """Vérifie l'état anti-CSRF, échange le code et lit le profil Google."""
    _verifier_configuration()
    try:
        security.decode_oauth_state(state)
    except jwt.PyJWTError as exc:
        raise BadRequestError("Demande de connexion Google invalide ou expirée") from exc

    try:
        with httpx.Client(timeout=10.0) as client:
            reponse = client.post(
                TOKEN_URL,
                data={
                    "client_id": settings.GOOGLE_CLIENT_ID,
                    "client_secret": settings.GOOGLE_CLIENT_SECRET,
                    "code": code,
                    "grant_type": "authorization_code",
                    "redirect_uri": settings.GOOGLE_REDIRECT_URI,
                },
            )
            if reponse.status_code != 200:
                # Google renvoie par exemple invalid_grant / redirect_uri_mismatch.
                # On transmet le libellé (jamais le client_secret) pour faciliter le diagnostic.
                try:
                    corps = reponse.json()
                    detail = corps.get("error_description") or corps.get("error") or ""
                except ValueError:
                    detail = reponse.text[:200]
                message = "Le code de connexion Google est invalide"
                if detail:
                    message = f"{message} ({detail})"
                raise UnauthorizedError(message)
            access_token = reponse.json().get("access_token")
            if not access_token:
                raise UnauthorizedError("Réponse Google invalide")

            profil = client.get(
                USERINFO_URL,
                headers={"Authorization": f"Bearer {access_token}"},
            )
            if profil.status_code != 200:
                raise UnauthorizedError("Impossible de lire le profil Google")
            info = profil.json()
    except httpx.HTTPError as exc:
        raise UnauthorizedError("Google est momentanément indisponible") from exc

    if not info.get("email") or not info.get("email_verified"):
        raise UnauthorizedError("Adresse email Google non vérifiée")
    return info
