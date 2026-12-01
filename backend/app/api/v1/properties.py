import math
from typing import Literal

from fastapi import APIRouter, Depends, Query, status

from app.api.deps import CurrentUser, DbSession, get_seller_or_admin, pagination
from app.models import Property, User
from app.models.enums import PropertyStatus, PropertyType, TransactionType
from app.schemas.common import Paginated
from app.schemas.property import PropertyCreate, PropertyOut, PropertyUpdate
from app.services import properties as properties_service

router = APIRouter(prefix="/properties", tags=["Annonces"])


@router.get("", response_model=Paginated[PropertyOut], summary="Rechercher des biens")
def list_properties(
    db: DbSession,
    city: str | None = None,
    neighborhood: str | None = None,
    transaction_type: TransactionType | None = None,
    property_type: PropertyType | None = None,
    min_price: int | None = Query(default=None, ge=0),
    max_price: int | None = Query(default=None, ge=0),
    min_bedrooms: int | None = Query(default=None, ge=0),
    acd_verified: bool | None = None,
    featured: bool | None = None,
    status: PropertyStatus | None = PropertyStatus.PUBLISHED,
    sort: Literal["recent", "price_asc", "price_desc", "area_desc"] = "recent",
    page_info: tuple[int, int] = Depends(pagination),
) -> Paginated[PropertyOut]:
    page, page_size = page_info
    items, total = properties_service.list_properties(
        db,
        city=city,
        neighborhood=neighborhood,
        transaction_type=transaction_type,
        property_type=property_type,
        min_price=min_price,
        max_price=max_price,
        min_bedrooms=min_bedrooms,
        acd_verified=acd_verified,
        featured=featured,
        status=status,
        sort=sort,
        page=page,
        page_size=page_size,
    )
    return Paginated(
        items=items,
        total=total,
        page=page,
        page_size=page_size,
        pages=math.ceil(total / page_size) if total else 0,
    )


@router.get("/{property_id}/similar", response_model=list[PropertyOut], summary="Biens similaires")
def similar_properties(property_id: int, db: DbSession) -> list[Property]:
    property_ = properties_service.get(db, property_id)
    return properties_service.similar(db, property_, limit=4)


@router.get("/{property_id}", response_model=PropertyOut, summary="Détail d'un bien")
def get_property(property_id: int, db: DbSession) -> Property:
    return properties_service.get(db, property_id)


@router.post(
    "",
    response_model=PropertyOut,
    status_code=status.HTTP_201_CREATED,
    summary="Publier une annonce",
)
def create_property(
    data: PropertyCreate,
    db: DbSession,
    current_user: User = Depends(get_seller_or_admin),
) -> Property:
    return properties_service.create(db, data, current_user)


@router.patch("/{property_id}", response_model=PropertyOut, summary="Modifier une annonce")
def update_property(
    property_id: int,
    data: PropertyUpdate,
    db: DbSession,
    current_user: CurrentUser,
) -> Property:
    property_ = properties_service.get(db, property_id)
    return properties_service.update(db, property_, data, current_user)


@router.delete(
    "/{property_id}",
    status_code=status.HTTP_204_NO_CONTENT,
    summary="Supprimer une annonce",
)
def delete_property(
    property_id: int,
    db: DbSession,
    current_user: CurrentUser,
) -> None:
    property_ = properties_service.get(db, property_id)
    properties_service.delete(db, property_, current_user)
