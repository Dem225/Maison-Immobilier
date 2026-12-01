from fastapi import APIRouter, Depends

from app.api.deps import DbSession, get_current_super_admin, get_current_user
from app.models import User
from app.schemas.user import UserOut, UserUpdate
from app.services import users as users_service

router = APIRouter(prefix="/users", tags=["Utilisateurs"])


@router.get("/me", response_model=UserOut, summary="Mon profil")
def read_me(current_user: User = Depends(get_current_user)) -> User:
    return current_user


@router.patch("/me", response_model=UserOut, summary="Modifier mon profil")
def update_me(
    data: UserUpdate,
    db: DbSession,
    current_user: User = Depends(get_current_user),
) -> User:
    return users_service.update(db, current_user, data)


@router.get("", response_model=list[UserOut], summary="Liste des utilisateurs (super admin)")
def list_users(
    db: DbSession,
    skip: int = 0,
    limit: int = 50,
    _: User = Depends(get_current_super_admin),
) -> list[User]:
    return users_service.list_users(db, skip=skip, limit=limit)


@router.get("/{user_id}", response_model=UserOut, summary="Détail d'un utilisateur (super admin)")
def get_user(
    user_id: int,
    db: DbSession,
    _: User = Depends(get_current_super_admin),
) -> User:
    return users_service.get_or_404(db, user_id)
