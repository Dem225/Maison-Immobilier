from datetime import datetime

from pydantic import BaseModel, ConfigDict, EmailStr, Field

from app.models.enums import EvaluationStatus, PropertyType, TransactionType


class EvaluationCreate(BaseModel):
    city: str = Field(min_length=2, max_length=80)
    neighborhood: str | None = Field(default=None, max_length=120)
    property_type: PropertyType
    transaction_type: TransactionType = TransactionType.SALE
    area_sqm: int = Field(gt=0)
    bedrooms: int = Field(default=0, ge=0)
    contact_email: EmailStr | None = None


class EvaluationOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    city: str
    neighborhood: str | None
    property_type: PropertyType
    transaction_type: TransactionType
    area_sqm: int
    bedrooms: int
    contact_email: str | None
    status: EvaluationStatus
    estimated_value: int | None
    estimated_min: int | None
    estimated_max: int | None
    created_at: datetime


class EvaluationStatusUpdate(BaseModel):
    status: EvaluationStatus
