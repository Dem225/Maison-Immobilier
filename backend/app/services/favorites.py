from sqlalchemy import select
from sqlalchemy.orm import Session, selectinload

from app.core.errors import ConflictError, NotFoundError
from app.models import Favorite, Property


def list_favorites(db: Session, user_id: int) -> list[Favorite]:
    stmt = (
        select(Favorite)
        .options(selectinload(Favorite.property).selectinload(Property.owner))
        .where(Favorite.user_id == user_id)
        .order_by(Favorite.created_at.desc())
    )
    return list(db.scalars(stmt).all())


def add(db: Session, user_id: int, property_id: int) -> Favorite:
    if db.get(Property, property_id) is None:
        raise NotFoundError("Bien immobilier introuvable")

    existing = db.scalar(
        select(Favorite).where(
            Favorite.user_id == user_id, Favorite.property_id == property_id
        )
    )
    if existing:
        raise ConflictError("Ce bien est déjà dans vos favoris")

    favorite = Favorite(user_id=user_id, property_id=property_id)
    db.add(favorite)
    db.commit()
    db.refresh(favorite)
    return favorite


def remove(db: Session, user_id: int, property_id: int) -> None:
    favorite = db.scalar(
        select(Favorite).where(
            Favorite.user_id == user_id, Favorite.property_id == property_id
        )
    )
    if favorite is None:
        raise NotFoundError("Ce bien n'est pas dans vos favoris")
    db.delete(favorite)
    db.commit()
