"""Tous les modèles SQLAlchemy, importés ici pour enregistrer les métadonnées."""

from app.models.enums import (
    EvaluationStatus,
    PropertyStatus,
    PropertyType,
    TransactionType,
    UserRole,
)
from app.models.evaluation import EvaluationRequest
from app.models.favorite import Favorite
from app.models.message import Message
from app.models.property import Property
from app.models.user import User

__all__ = [
    "EvaluationRequest",
    "EvaluationStatus",
    "Favorite",
    "Message",
    "Property",
    "PropertyStatus",
    "PropertyType",
    "TransactionType",
    "User",
    "UserRole",
]
