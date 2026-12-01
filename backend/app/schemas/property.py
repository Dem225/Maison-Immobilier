from datetime import datetime

from pydantic import BaseModel, ConfigDict, Field

from app.models.enums import PropertyStatus, PropertyType, TransactionType
from app.schemas.user import UserOut


class PropertyBase(BaseModel):
    title: str = Field(min_length=3, max_length=180)
    description: str | None = None
    transaction_type: TransactionType
    property_type: PropertyType
    city: str = Field(min_length=2, max_length=80)
    neighborhood: str | None = Field(default=None, max_length=120)
    address: str | None = Field(default=None, max_length=255)
    latitude: float | None = None
    longitude: float | None = None
    price: int = Field(gt=0)
    bedrooms: int = Field(default=0, ge=0)
    bathrooms: int = Field(default=0, ge=0)
    area_sqm: int | None = Field(default=None, ge=1)
    acd_verified: bool = False
    acd_number: str | None = Field(default=None, max_length=80)
    is_featured: bool = False
    images: list[str] = Field(default_factory=list)
    amenities: list[str] = Field(default_factory=list)
    status: PropertyStatus = PropertyStatus.PUBLISHED


class PropertyCreate(PropertyBase):
    pass


class PropertyUpdate(BaseModel):
    title: str | None = Field(default=None, min_length=3, max_length=180)
    description: str | None = None
    transaction_type: TransactionType | None = None
    property_type: PropertyType | None = None
    city: str | None = Field(default=None, min_length=2, max_length=80)
    neighborhood: str | None = None
    address: str | None = None
    latitude: float | None = None
    longitude: float | None = None
    price: int | None = Field(default=None, gt=0)
    bedrooms: int | None = Field(default=None, ge=0)
    bathrooms: int | None = Field(default=None, ge=0)
    area_sqm: int | None = Field(default=None, ge=1)
    acd_verified: bool | None = None
    acd_number: str | None = None
    is_featured: bool | None = None
    images: list[str] | None = None
    amenities: list[str] | None = None
    status: PropertyStatus | None = None


class PropertyOut(PropertyBase):
    model_config = ConfigDict(from_attributes=True)

    id: int
    owner_id: int
    owner: UserOut | None = None
    created_at: datetime
    updated_at: datetime
