from fastapi.testclient import TestClient

from app.core.security import hash_password
from app.models import User
from app.models.enums import UserRole
from app.services import users as users_service


def create_user_and_token(
    client: TestClient,
    db,
    email: str = "proprietaire@example.com",
    password: str = "Password123",
    role: str = "seller",
) -> dict[str, str]:
    """Crée un utilisateur vérifié et renvoie son en-tête Bearer.

    Le rôle super_admin est injecté directement en base : l'inscription
    publique ne permet volontairement plus de se le déclarer.
    """
    if role == "super_admin":
        user = User(
            email=email,
            full_name="Super admin de test",
            hashed_password=hash_password(password),
            role=UserRole.SUPER_ADMIN,
            is_active=True,
            is_verified=True,
        )
        db.add(user)
        db.commit()
    else:
        response = client.post(
            "/api/v1/auth/register",
            json={"email": email, "full_name": "Test Utilisateur", "password": password, "role": role},
        )
        assert response.status_code == 201, response.text
        # Raccourci de test : la vérification par lien est testée séparément.
        user = users_service.get_by_email(db, email)
        assert user is not None
        user.is_verified = True
        db.commit()

    response = client.post(
        "/api/v1/auth/login", json={"email": email, "password": password}
    )
    assert response.status_code == 200, response.text
    return {"Authorization": "Bearer " + response.json()["access_token"]}
