from sqlalchemy import func, select
from sqlalchemy.orm import Session, selectinload

from app.core.errors import ForbiddenError, NotFoundError
from app.models import Property, User
from app.models.enums import PropertyStatus, PropertyType, TransactionType, UserRole
from app.schemas.property import PropertyCreate, PropertyUpdate


def _query_with_owner():
    return select(Property).options(selectinload(Property.owner))


def list_properties(
    db: Session,
    *,
    city: str | None = None,
    neighborhood: str | None = None,
    transaction_type: TransactionType | None = None,
    property_type: PropertyType | None = None,
    min_price: int | None = None,
    max_price: int | None = None,
    min_bedrooms: int | None = None,
    acd_verified: bool | None = None,
    featured: bool | None = None,
    status: PropertyStatus | None = PropertyStatus.PUBLISHED,
    sort: str = "recent",
    page: int = 1,
    page_size: int = 12,
) -> tuple[list[Property], int]:
    conditions = []
    if city:
        conditions.append(func.lower(Property.city) == city.strip().lower())
    if neighborhood:
        conditions.append(Property.neighborhood.ilike(f"%{neighborhood.strip()}%"))
    if transaction_type:
        conditions.append(Property.transaction_type == transaction_type)
    if property_type:
        conditions.append(Property.property_type == property_type)
    if min_price is not None:
        conditions.append(Property.price >= min_price)
    if max_price is not None:
        conditions.append(Property.price <= max_price)
    if min_bedrooms is not None:
        conditions.append(Property.bedrooms >= min_bedrooms)
    if acd_verified is not None:
        conditions.append(Property.acd_verified.is_(acd_verified))
    if featured is not None:
        conditions.append(Property.is_featured.is_(featured))
    if status is not None:
        conditions.append(Property.status == status)

    total = db.scalar(select(func.count(Property.id)).where(*conditions)) or 0

    order_by = {
        "recent": Property.created_at.desc(),
        "price_asc": Property.price.asc(),
        "price_desc": Property.price.desc(),
        "area_desc": Property.area_sqm.desc(),
    }.get(sort, Property.created_at.desc())

    stmt = (
        _query_with_owner()
        .where(*conditions)
        .order_by(order_by, Property.id.desc())
        .offset((page - 1) * page_size)
        .limit(page_size)
    )
    return list(db.scalars(stmt).all()), total


def get(db: Session, property_id: int) -> Property:
    property_ = db.scalar(
        _query_with_owner().where(Property.id == property_id)
    )
    if property_ is None:
        raise NotFoundError("Bien immobilier introuvable")
    return property_


def create(db: Session, data: PropertyCreate, owner: User) -> Property:
    payload = data.model_dump()
    if "status" not in data.model_fields_set:
        payload["status"] = PropertyStatus.PUBLISHED
    property_ = Property(**payload, owner_id=owner.id)
    db.add(property_)
    db.commit()
    db.refresh(property_)
    return property_


def update(db: Session, property_: Property, data: PropertyUpdate, current_user: User) -> Property:
    ensure_can_manage(property_, current_user)

    payload = data.model_dump(exclude_unset=True, exclude_none=True)
    for field, value in payload.items():
        setattr(property_, field, value)

    db.commit()
    db.refresh(property_)
    return property_


def delete(db: Session, property_: Property, current_user: User) -> None:
    ensure_can_manage(property_, current_user)
    db.delete(property_)
    db.commit()


def ensure_can_manage(property_: Property, current_user: User) -> None:
    if current_user.role != UserRole.SUPER_ADMIN and property_.owner_id != current_user.id:
        raise ForbiddenError("Vous n'êtes pas autorisé à modifier ce bien")


def similar(db: Session, property_: Property, limit: int = 4) -> list[Property]:
    stmt = (
        _query_with_owner()
        .where(
            Property.id != property_.id,
            Property.status == PropertyStatus.PUBLISHED,
            Property.transaction_type == property_.transaction_type,
        )
        .order_by(func.random() if db.bind and db.bind.dialect.name != "mssql" else Property.id)
        .limit(limit)
    )
    return list(db.scalars(stmt).all())
