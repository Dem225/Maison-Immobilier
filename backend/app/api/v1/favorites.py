from fastapi import APIRouter, status

from app.api.deps import CurrentUser, DbSession
from app.schemas.common import StatusResponse
from app.schemas.favorite import FavoriteOut
from app.services import favorites as favorites_service

router = APIRouter(prefix="/favorites", tags=["Favoris"])


@router.get("", response_model=list[FavoriteOut], summary="Mes favoris")
def list_favorites(db: DbSession, current_user: CurrentUser):
    return favorites_service.list_favorites(db, current_user.id)


@router.get("/check/{property_id}", response_model=bool, summary="Est-ce un favori ?")
def is_favorite(property_id: int, db: DbSession, current_user: CurrentUser) -> bool:
    return any(f.property_id == property_id for f in favorites_service.list_favorites(db, current_user.id))


@router.post(
    "/{property_id}",
    response_model=FavoriteOut,
    status_code=status.HTTP_201_CREATED,
    summary="Ajouter aux favoris",
)
def add_favorite(property_id: int, db: DbSession, current_user: CurrentUser):
    return favorites_service.add(db, current_user.id, property_id)


@router.delete(
    "/{property_id}",
    response_model=StatusResponse,
    summary="Retirer des favoris",
)
def remove_favorite(property_id: int, db: DbSession, current_user: CurrentUser) -> StatusResponse:
    favorites_service.remove(db, current_user.id, property_id)
    return StatusResponse(detail="Bien retiré des favoris")
