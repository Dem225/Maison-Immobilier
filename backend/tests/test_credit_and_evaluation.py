from tests.helpers import create_user_and_token


def test_credit_simulation(client):
    response = client.post(
        "/api/v1/credit/simulation",
        json={"price": 100_000_000, "down_payment": 20_000_000, "years": 20, "bank_id": "sgci"},
    )
    assert response.status_code == 200
    body = response.json()
    assert body["results"][0]["amount_financed"] == 80_000_000
    assert body["results"][0]["monthly_payment"] > 0
    assert body["results"][0]["annual_rate"] == 6.2
    assert len(client.get("/api/v1/credit/banks").json()) >= 5


def test_credit_rejects_apport_superieur_au_prix(client):
    response = client.post(
        "/api/v1/credit/simulation",
        json={"price": 100_000_000, "down_payment": 120_000_000, "years": 20},
    )
    assert response.status_code == 400


def test_evaluation_is_public_and_returns_estimate(client):
    response = client.post(
        "/api/v1/evaluations",
        json={
            "city": "abidjan",
            "neighborhood": "Cocody",
            "property_type": "villa",
            "area_sqm": 500,
            "bedrooms": 5,
            "contact_email": "test@example.com",
        },
    )
    assert response.status_code == 201, response.text
    body = response.json()
    assert body["estimated_value"] > 0
    assert body["estimated_min"] < body["estimated_value"] < body["estimated_max"]


def test_admin_only_evaluation_list(client, db):
    assert client.get("/api/v1/evaluations").status_code == 401

    headers_admin = create_user_and_token(
        client, db, email="admin-test@example.com", password="AdminPass123", role="super_admin"
    )
    assert client.get("/api/v1/evaluations", headers=headers_admin).status_code == 200
