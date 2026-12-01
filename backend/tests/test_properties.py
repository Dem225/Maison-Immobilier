from tests.helpers import create_user_and_token

PROPERTY = {
    "title": "Villa test Cocody",
    "description": "Bien de test avec ACD",
    "transaction_type": "sale",
    "property_type": "villa",
    "city": "Abidjan",
    "neighborhood": "Cocody",
    "price": 100_000_000,
    "bedrooms": 4,
    "bathrooms": 3,
    "area_sqm": 400,
    "acd_verified": True,
    "images": ["/IMAGE/Maision_1.jpeg"],
}


def test_create_filter_and_get_property(client, db):
    headers = create_user_and_token(client, db, email="owner1@example.com")
    created = client.post("/api/v1/properties", json=PROPERTY, headers=headers)
    assert created.status_code == 201, created.text
    property_id = created.json()["id"]

    response = client.get("/api/v1/properties", params={"city": "abidjan", "acd_verified": "true"})
    assert response.status_code == 200
    body = response.json()
    assert body["total"] == 1
    assert body["items"][0]["id"] == property_id

    response = client.get("/api/v1/properties", params={"max_price": 50_000_000})
    assert response.json()["total"] == 0

    detail = client.get(f"/api/v1/properties/{property_id}")
    assert detail.status_code == 200
    assert detail.json()["owner"]["email"] == "owner1@example.com"


def test_buyer_cannot_publish_property(client, db):
    headers = create_user_and_token(
        client, db, email="acheteur.non.vendeur@example.com", role="buyer"
    )
    response = client.post("/api/v1/properties", json=PROPERTY, headers=headers)
    assert response.status_code == 403


def test_cannot_edit_someone_elses_property(client, db):
    owner_headers = create_user_and_token(client, db, email="owner2@example.com")
    created = client.post("/api/v1/properties", json=PROPERTY, headers=owner_headers)
    property_id = created.json()["id"]

    other_headers = create_user_and_token(client, db, email="autre@example.com", password="Password123")
    response = client.patch(
        f"/api/v1/properties/{property_id}", json={"price": 1}, headers=other_headers
    )
    assert response.status_code == 403


def test_super_admin_can_edit_any_property(client, db):
    vendeur = create_user_and_token(client, db, email="vendeur.admin.test@example.com")
    created = client.post("/api/v1/properties", json=PROPERTY, headers=vendeur)
    property_id = created.json()["id"]

    admin = create_user_and_token(
        client,
        db,
        email="super.admin.test@example.com",
        password="AdminPass123",
        role="super_admin",
    )
    response = client.patch(
        f"/api/v1/properties/{property_id}", json={"price": 111_000_000}, headers=admin
    )
    assert response.status_code == 200


def test_favorites_require_auth_and_avoid_duplicates(client, db):
    assert client.get("/api/v1/favorites").status_code == 401

    headers = create_user_and_token(client, db, email="favori@example.com")
    created = client.post("/api/v1/properties", json=PROPERTY, headers=headers)
    property_id = created.json()["id"]

    assert client.post(f"/api/v1/favorites/{property_id}", headers=headers).status_code == 201
    assert client.post(f"/api/v1/favorites/{property_id}", headers=headers).status_code == 409
    assert len(client.get("/api/v1/favorites", headers=headers).json()) == 1
    assert client.delete(f"/api/v1/favorites/{property_id}", headers=headers).status_code == 200
