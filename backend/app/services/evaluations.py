from sqlalchemy import select
from sqlalchemy.orm import Session

from app.models import EvaluationRequest, User
from app.models.enums import EvaluationStatus, PropertyType
from app.schemas.evaluation import EvaluationCreate, EvaluationStatusUpdate

# Prix indicatifs au m² (FCFA) — à faire évoluer avec les données du marché.
PRICE_PER_SQM: dict[str, int] = {
    "abidjan": 450_000,
    "yamoussoukro": 250_000,
    "bouake": 220_000,
    "san-pedro": 200_000,
    "korhogo": 180_000,
    "grand-bassam": 300_000,
    "dabou": 190_000,
}

TYPE_MULTIPLIER: dict[PropertyType, float] = {
    PropertyType.VILLA: 1.15,
    PropertyType.APARTMENT: 1.0,
    PropertyType.HOUSE: 1.0,
    PropertyType.LAND: 0.45,
    PropertyType.STUDIO: 1.1,
    PropertyType.COMMERCIAL: 1.35,
}

NEIGHBORHOOD_MULTIPLIER: dict[str, float] = {
    "cocody": 1.6,
    "plateau": 1.5,
    "riviera": 1.45,
    "marcory": 1.25,
    "yopougon": 0.9,
    "abobo": 0.85,
    "adjame": 0.95,
}


def estimate(city: str, neighborhood: str | None, property_type: PropertyType, area_sqm: int) -> tuple[int, int, int]:
    base = PRICE_PER_SQM.get(city.strip().lower(), 180_000)
    type_mult = TYPE_MULTIPLIER.get(property_type, 1.0)
    area_mult = NEIGHBORHOOD_MULTIPLIER.get((neighborhood or "").strip().lower(), 1.0)
    value = int(base * type_mult * area_mult * area_sqm)
    # Arrondi au million le plus proche pour une lecture plus simple.
    value = round(value / 1_000_000) * 1_000_000
    return value, int(value * 0.9), int(value * 1.1)


def create(db: Session, data: EvaluationCreate, user: User | None = None) -> EvaluationRequest:
    value, low, high = estimate(
        data.city, data.neighborhood, data.property_type, data.area_sqm
    )
    request = EvaluationRequest(
        user_id=user.id if user else None,
        city=data.city,
        neighborhood=data.neighborhood,
        property_type=data.property_type,
        transaction_type=data.transaction_type,
        area_sqm=data.area_sqm,
        bedrooms=data.bedrooms,
        contact_email=str(data.contact_email) if data.contact_email else (user.email if user else None),
        status=EvaluationStatus.COMPLETED,
        estimated_value=value,
        estimated_min=low,
        estimated_max=high,
    )
    db.add(request)
    db.commit()
    db.refresh(request)
    return request


def get(db: Session, request_id: int) -> EvaluationRequest:
    request = db.get(EvaluationRequest, request_id)
    if request is None:
        from app.core.errors import NotFoundError

        raise NotFoundError("Demande d'estimation introuvable")
    return request


def list_requests(
    db: Session, *, user_id: int | None = None, skip: int = 0, limit: int = 50
) -> list[EvaluationRequest]:
    stmt = select(EvaluationRequest)
    if user_id is not None:
        stmt = stmt.where(EvaluationRequest.user_id == user_id)
    stmt = stmt.order_by(EvaluationRequest.created_at.desc()).offset(skip).limit(limit)
    return list(db.scalars(stmt).all())


def update_status(
    db: Session, request: EvaluationRequest, data: EvaluationStatusUpdate
) -> EvaluationRequest:
    request.status = data.status
    db.commit()
    db.refresh(request)
    return request
