"""Test général : appelle CHAQUE route de l'API et vérifie la couverture OpenAPI."""

import re

from fastapi.testclient import TestClient

from app.core.config import settings
from app.core.security import create_email_token
from app.main import app
from app.services import users as users_service
from tests.helpers import create_user_and_token

PREFIX = "/api/v1"
CALLED: set[str] = set()

PROPERTY = {
    "title": "Appartement général test",
    "description": "Bien utilisé par le test de toutes les routes",
    "transaction_type": "sale",
    "property_type": "apartment",
    "city": "Abidjan",
    "neighborhood": "Plateau",
    "price": 95_000_000,
    "bedrooms": 3,
    "bathrooms": 2,
    "area_sqm": 160,
    "acd_verified": True,
    "acd_number": "ACD-TEST-001",
}


def operation_id(method: str, url: str) -> str | None:
    """Retrouve l'operationId OpenAPI correspondant à une URL concrète."""
    for path, item in app.openapi()["paths"].items():
        pattern = "^" + re.sub(r"\{[^}]+\}", r"[^/]+", path) + "$"
        if re.match(pattern, url) and method.lower() in item:
            return item[method.lower()]["operationId"]
    return None


def call(
    client: TestClient,
    method: str,
    path: str,
    expected: tuple[int, ...] = (200, 201),
    **kwargs,
):
    url = PREFIX + path
    response = client.request(method.upper(), url, **kwargs)
    assert response.status_code in expected, (
        f"{method.upper()} {path} -> {response.status_code} : {response.text}"
    )
    op = operation_id(method, url)
    if op:
        CALLED.add(op)
    return response


def test_every_route(client: TestClient, db, monkeypatch) -> None:
    CALLED.clear()

    # Google doit rester "non configuré" pour ce test, même si le .env local
    # contient de vraies clés.
    monkeypatch.setattr(settings, "GOOGLE_CLIENT_ID", None)
    monkeypatch.setattr(settings, "GOOGLE_CLIENT_SECRET", None)

    # ------------------------------------------------------------------ santé
    assert client.get("/health").json()["detail"] == "OK"

    # ------------------------------------------------------------------ auth
    # Tentative d'élévation de privilège : le super_admin ne peut pas être créé ici.
    escalation = client.post(
        PREFIX + "/auth/register",
        json={
            "email": "faux.super.admin@example.com",
            "full_name": "Tentative Super Admin",
            "password": "Password123",
            "role": "super_admin",
        },
    )
    assert escalation.status_code == 422

    registered = call(
        client,
        "POST",
        "/auth/register",
        json={
            "email": "general.buyer@example.com",
            "full_name": "Acheteur Général",
            "password": "Password123",
        },
    )
    assert registered.json()["role"] == "buyer"
    buyer_id = registered.json()["id"]
    nouveau = users_service.get_by_email(db, "general.buyer@example.com")
    assert nouveau is not None and nouveau.is_verified is False
    call(
        client,
        "POST",
        "/auth/verify-code",
        json={"email": "general.buyer@example.com", "code": registered.json()["dev_code"]},
    )
    db.refresh(nouveau)
    assert nouveau.is_verified is True

    tokens = call(
        client,
        "POST",
        "/auth/login",
        json={"email": "general.buyer@example.com", "password": "Password123"},
    ).json()
    buyer = {"Authorization": "Bearer " + tokens["access_token"]}
    call(client, "GET", "/auth/me", headers=buyer)

    # Google : non configuré en test -> erreur explicite.
    call(client, "GET", "/auth/google/url", expected=(400,))
    call(client, "GET", "/auth/google/callback", params={"code": "x", "state": "y"}, expected=(400,))

    # Vérification / renvoi / mot de passe oublié / réinitialisation.
    call(client, "GET", "/auth/verify-email", params={"token": create_email_token(nouveau, "verify")})
    call(client, "POST", "/auth/resend-verification", json={"email": "general.buyer@example.com"})
    call(client, "POST", "/auth/forgot-password", json={"email": "general.buyer@example.com"})
    call(
        client,
        "POST",
        "/auth/reset-password",
        json={"token": create_email_token(nouveau, "reset"), "new_password": "NouveauPass123"},
    )
    refreshed = call(
        client, "POST", "/auth/refresh", json={"refresh_token": tokens["refresh_token"]}
    )
    assert refreshed.json()["access_token"]

    # erreurs d'authentification
    assert client.get(PREFIX + "/auth/me").status_code == 401
    assert client.post(
        PREFIX + "/auth/register",
        json={"email": "general.buyer@example.com", "full_name": "Doublon", "password": "Password123"},
    ).status_code == 409

    # ------------------------------------------------------------------ users
    call(client, "GET", "/users/me", headers=buyer)
    updated = call(
        client, "PATCH", "/users/me", headers=buyer, json={"full_name": "Acheteur Modifié"}
    )
    assert updated.json()["full_name"] == "Acheteur Modifié"

    super_admin = create_user_and_token(
        client, db, email="general.admin@example.com", password="AdminPass123", role="super_admin"
    )
    call(client, "GET", "/users", headers=super_admin)
    call(client, "GET", f"/users/{buyer_id}", headers=super_admin)
    assert client.get(PREFIX + "/users", headers=buyer).status_code == 403
    assert client.get(PREFIX + "/users/999999", headers=super_admin).status_code == 404

    # ------------------------------------------------------------- properties
    seller = create_user_and_token(
        client, db, email="general.seller@example.com", password="Password123", role="seller"
    )
    created = call(client, "POST", "/properties", headers=seller, json=PROPERTY)
    property_id = created.json()["id"]
    owner_id = created.json()["owner"]["id"]

    call(client, "GET", "/properties")
    call(client, "GET", f"/properties/{property_id}")
    call(client, "GET", f"/properties/{property_id}/similar")
    call(client, "PATCH", f"/properties/{property_id}", headers=seller, json={"price": 96_000_000})
    call(
        client,
        "GET",
        "/properties",
        params={
            "city": "abidjan",
            "neighborhood": "plateau",
            "transaction_type": "sale",
            "property_type": "apartment",
            "min_price": 10_000_000,
            "max_price": 200_000_000,
            "min_bedrooms": 2,
            "acd_verified": "true",
            "featured": "false",
            "sort": "price_desc",
            "page": 1,
            "page_size": 5,
        },
    )
    assert client.get(PREFIX + "/properties/999999").status_code == 404
    assert client.post(PREFIX + "/properties", json=PROPERTY).status_code == 401
    assert client.patch(
        PREFIX + f"/properties/{property_id}", headers=buyer, json={"price": 1}
    ).status_code == 403

    # -------------------------------------------------------------- favorites
    call(client, "POST", f"/favorites/{property_id}", headers=buyer)
    assert call(client, "GET", f"/favorites/check/{property_id}", headers=buyer).json() is True
    assert len(call(client, "GET", "/favorites", headers=buyer).json()) == 1
    assert client.post(PREFIX + f"/favorites/{property_id}", headers=buyer).status_code == 409
    call(client, "DELETE", f"/favorites/{property_id}", headers=buyer, expected=(200,))
    assert client.get(PREFIX + "/favorites").status_code == 401
    assert client.delete(
        PREFIX + f"/favorites/{property_id}", headers=buyer
    ).status_code == 404

    # --------------------------------------------------------------- messages
    message = call(
        client,
        "POST",
        "/messages",
        headers=buyer,
        json={
            "receiver_id": owner_id,
            "property_id": property_id,
            "subject": "Intéressé par le bien",
            "body": "Bonjour, ce bien est-il toujours disponible ?",
        },
    )
    message_id = message.json()["id"]
    assert len(call(client, "GET", "/messages", headers=seller).json()) == 1
    assert len(
        call(client, "GET", "/messages", headers=buyer, params={"folder": "sent"}).json()
    ) == 1
    assert call(client, "GET", "/messages/unread-count", headers=seller).json() == 1
    call(client, "GET", f"/messages/{message_id}", headers=seller)
    assert call(
        client, "PATCH", f"/messages/{message_id}/read", headers=seller
    ).json()["message"]["is_read"] is True
    assert call(client, "GET", "/messages/unread-count", headers=seller).json() == 0
    # L'expéditeur peut relire son message, mais un tiers ne peut pas.
    assert client.get(PREFIX + f"/messages/{message_id}", headers=buyer).status_code == 200
    outsider = create_user_and_token(
        client, db, email="general.outsider@example.com", password="Password123", role="buyer"
    )
    assert client.get(PREFIX + f"/messages/{message_id}", headers=outsider).status_code == 403

    # Le propriétaire peut répondre à l'acheteur, et la réponse lui est visible.
    reply = call(
        client,
        "POST",
        "/messages",
        headers=seller,
        json={
            "receiver_id": buyer_id,
            "property_id": property_id,
            "subject": "Re: Intéressé par le bien",
            "body": "Bonjour, oui le bien est toujours disponible.",
        },
    )
    reply_id = reply.json()["id"]
    assert any(
        item["id"] == reply_id
        for item in call(client, "GET", "/messages", headers=buyer).json()
    )

    # ------------------------------------------------------------------ credit
    banks = call(client, "GET", "/credit/banks")
    assert len(banks.json()) >= 5
    simulation = call(
        client,
        "POST",
        "/credit/simulation",
        json={"price": 100_000_000, "down_payment": 20_000_000, "years": 20},
    )
    assert len(simulation.json()["results"]) == len(banks.json())

    # ------------------------------------------------------------- evaluations
    evaluation = call(
        client,
        "POST",
        "/evaluations",
        json={
            "city": "abidjan",
            "neighborhood": "cocody",
            "property_type": "villa",
            "transaction_type": "sale",
            "area_sqm": 500,
            "bedrooms": 5,
            "contact_email": "general.buyer@example.com",
        },
    )
    evaluation_id = evaluation.json()["id"]
    call(client, "GET", "/evaluations/me", headers=buyer)
    call(client, "GET", "/evaluations", headers=super_admin)
    call(client, "GET", f"/evaluations/{evaluation_id}", headers=super_admin)
    call(
        client,
        "PATCH",
        f"/evaluations/{evaluation_id}/status",
        headers=super_admin,
        json={"status": "completed"},
    )
    assert client.get(PREFIX + "/evaluations", headers=buyer).status_code == 403

    # ------------------------------------------------------------------ upload
    upload = call(
        client,
        "POST",
        "/uploads",
        headers=buyer,
        files={"file": ("villa.png", b"\x89PNG\r\n\x1a\n" + b"0" * 64, "image/png")},
    )
    url = upload.json()["url"]
    assert url.startswith("/IMAGE/uploads/")
    assert client.get(url).status_code == 200  # fichier servi par StaticFiles
    (settings.FRONTEND_DIR / url.lstrip("/")).unlink(missing_ok=True)
    call(
        client,
        "POST",
        "/uploads",
        headers=buyer,
        expected=(400,),
        files={"file": ("document.txt", b"pas une image", "text/plain")},
    )

    # ------------------------------------------------------------- suppression
    call(client, "DELETE", f"/properties/{property_id}", headers=seller, expected=(204,))
    assert client.get(PREFIX + f"/properties/{property_id}").status_code == 404

    # ------------------------------------------ contrôle de couverture OpenAPI
    expected = {
        operation["operationId"]
        for item in app.openapi()["paths"].values()
        for operation in item.values()
    }
    missing = expected - CALLED
    assert not missing, f"Routes non testées : {sorted(missing)}"
