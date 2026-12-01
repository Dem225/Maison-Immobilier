from urllib.parse import parse_qs, urlsplit

from app.core.config import settings
from app.core.security import create_email_token
from app.services import google as google_service
from app.services import users as users_service
from tests.helpers import create_user_and_token


def test_register_login_and_me(client, db):
    headers = create_user_and_token(client, db, email="awa@example.com", password="Acheteur123", role="buyer")

    response = client.get("/api/v1/auth/me", headers=headers)
    assert response.status_code == 200
    assert response.json()["email"] == "awa@example.com"
    assert response.json()["role"] == "buyer"


def test_wrong_password_is_rejected(client, db):
    create_user_and_token(client, db, email="bad@example.com", password="Password123")
    response = client.post(
        "/api/v1/auth/login",
        json={"email": "bad@example.com", "password": "MauvaisMotDePasse"},
    )
    assert response.status_code == 401


def test_me_requires_token(client):
    assert client.get("/api/v1/auth/me").status_code == 401


def test_public_register_cannot_create_super_admin(client):
    response = client.post(
        "/api/v1/auth/register",
        json={
            "email": "faux-admin@example.com",
            "full_name": "Tentative Super Admin",
            "password": "Password123",
            "role": "super_admin",
        },
    )
    assert response.status_code == 422
    assert "super_admin" in response.text


def test_public_register_can_create_seller(client):
    response = client.post(
        "/api/v1/auth/register",
        json={
            "email": "vendeur.public@example.com",
            "full_name": "Nouveau Vendeur",
            "password": "Password123",
            "role": "seller",
        },
    )
    assert response.status_code == 201
    assert response.json()["role"] == "seller"


def test_public_register_keeps_phone_and_requires_verification(client):
    email = "telephone.public@example.com"
    response = client.post(
        "/api/v1/auth/register",
        json={
            "email": email,
            "full_name": "Acheteur Téléphone",
            "phone": "+225 01 23 45 67 89",
            "password": "Password123",
            "role": "buyer",
        },
    )
    assert response.status_code == 201
    assert response.json()["phone"] == "+225 01 23 45 67 89"
    assert response.json()["is_verified"] is False

    connexion = client.post(
        "/api/v1/auth/login", json={"email": email, "password": "Password123"}
    )
    assert connexion.status_code == 403


def test_refresh_token(client, db):
    tokens = create_user_and_token(client, db, email="refresh@example.com", password="Password123")
    # Le token d'accès ne peut pas servir de refresh token.
    response = client.post(
        "/api/v1/auth/refresh", json={"refresh_token": tokens["Authorization"].split()[1]}
    )
    assert response.status_code == 401


def test_google_login_requires_configuration(client, monkeypatch):
    # Indépendant du .env local : on simule une configuration absente.
    monkeypatch.setattr(settings, "GOOGLE_CLIENT_ID", None)
    monkeypatch.setattr(settings, "GOOGLE_CLIENT_SECRET", None)
    assert client.get("/api/v1/auth/google/url").status_code == 400
    assert client.get(
        "/api/v1/auth/google/callback", params={"code": "x", "state": "y"}
    ).status_code == 400


def test_google_url_and_callback_create_account(client, db, monkeypatch):
    monkeypatch.setattr(settings, "GOOGLE_CLIENT_ID", "test-client-id")
    monkeypatch.setattr(settings, "GOOGLE_CLIENT_SECRET", "test-secret")

    url = client.get("/api/v1/auth/google/url")
    assert url.status_code == 200
    assert "accounts.google.com" in url.json()["url"]
    assert "test-client-id" in url.json()["url"]

    # Google est simulé : pas de réseau dans les tests.
    monkeypatch.setattr(
        google_service,
        "get_user_info",
        lambda code, state: {
            "email": "google.user@example.com",
            "name": "Utilisateur Google",
            "email_verified": True,
        },
    )
    retour = client.get(
        "/api/v1/auth/google/callback",
        params={"code": "faux-code", "state": "faux-etat"},
        follow_redirects=False,
    )
    assert retour.status_code == 302
    assert "OAUTH_CALLBACK.html#" in retour.headers["location"]
    assert "access_token=" in retour.headers["location"]

    user = users_service.get_by_email(db, "google.user@example.com")
    assert user is not None
    assert user.is_verified is True

    # L'utilisateur créé via Google peut se connecter avec son token JWT.
    token = retour.headers["location"].split("access_token=")[1].split("&")[0]
    assert client.get("/api/v1/auth/me", headers={"Authorization": "Bearer " + token}).status_code == 200


def test_verification_par_code(client, db):
    email = "code.verification@example.com"
    inscrit = client.post(
        "/api/v1/auth/register",
        json={"email": email, "full_name": "Code Verification", "password": "Password123"},
    )
    assert inscrit.status_code == 201
    code = inscrit.json()["dev_code"]
    assert code and len(code) == 6 and code.isdigit()

    mauvais = "000000" if code != "000000" else "111111"
    assert client.post(
        "/api/v1/auth/verify-code", json={"email": email, "code": mauvais}
    ).status_code == 400

    bon = client.post("/api/v1/auth/verify-code", json={"email": email, "code": code})
    assert bon.status_code == 200, bon.text
    assert client.post(
        "/api/v1/auth/login", json={"email": email, "password": "Password123"}
    ).status_code == 200

    # Le code devient invalide après usage.
    assert client.post(
        "/api/v1/auth/verify-code", json={"email": email, "code": code}
    ).status_code == 400


def test_email_verification_and_password_reset(client, db):
    email = "verification@example.com"
    inscrit = client.post(
        "/api/v1/auth/register",
        json={"email": email, "full_name": "A Vérifier", "password": "Password123"},
    )
    assert inscrit.status_code == 201
    assert inscrit.json()["is_verified"] is False

    # En dev sans SMTP, le lien est renvoyé à la page au lieu d'un email.
    dev_link = inscrit.json()["dev_link"]
    assert dev_link and "VERIFIER_EMAIL.html?token=" in dev_link
    assert parse_qs(urlsplit(dev_link).query)["token"][0]
    assert len(inscrit.json()["dev_code"]) == 6

    # Connexion bloquée tant que l'email n'est pas vérifié.
    assert client.post(
        "/api/v1/auth/login", json={"email": email, "password": "Password123"}
    ).status_code == 403

    renvoi = client.post("/api/v1/auth/resend-verification", json={"email": email})
    assert renvoi.json()["dev_link"] and "token=" in renvoi.json()["dev_link"]
    assert len(renvoi.json()["dev_code"]) == 6

    user = users_service.get_by_email(db, email)
    assert user is not None
    assert client.get(
        "/api/v1/auth/verify-email", params={"token": "token-invalide"}
    ).status_code == 400

    token = create_email_token(user, "verify")
    assert client.get("/api/v1/auth/verify-email", params={"token": token}).status_code == 200
    assert client.post(
        "/api/v1/auth/login", json={"email": email, "password": "Password123"}
    ).status_code == 200

    # Renvoi et demande de réinitialisation : même réponse, compte existe ou non.
    assert client.post("/api/v1/auth/resend-verification", json={"email": email}).status_code == 200
    assert client.post(
        "/api/v1/auth/forgot-password", json={"email": email}
    ).status_code == 200
    assert client.post(
        "/api/v1/auth/forgot-password", json={"email": "inconnu@example.com"}
    ).status_code == 200

    reset = create_email_token(user, "reset")
    changement = client.post(
        "/api/v1/auth/reset-password",
        json={"token": reset, "new_password": "NouveauMot123"},
    )
    assert changement.status_code == 200, changement.text

    # Le lien de réinitialisation devient invalide après usage.
    assert client.post(
        "/api/v1/auth/reset-password", json={"token": reset, "new_password": "Encore123"}
    ).status_code == 400
    assert client.post(
        "/api/v1/auth/login", json={"email": email, "password": "Password123"}
    ).status_code == 401
    assert client.post(
        "/api/v1/auth/login", json={"email": email, "password": "NouveauMot123"}
    ).status_code == 200
