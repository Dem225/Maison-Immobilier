from datetime import datetime
from typing import Any

from sqlalchemy import (
    JSON,
    Boolean,
    DateTime,
    Enum,
    Float,
    ForeignKey,
    Index,
    Integer,
    String,
    Text,
    func,
)
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.database.base import Base
from app.models.enums import PropertyStatus, PropertyType, TransactionType
from app.models.user import _enum_values


class Property(Base):
    __tablename__ = "properties"
    __table_args__ = (
        Index("ix_properties_city_type_status", "city", "transaction_type", "status"),
        Index("ix_properties_price", "price"),
    )

    id: Mapped[int] = mapped_column(primary_key=True, index=True)
    title: Mapped[str] = mapped_column(String(180), nullable=False)
    description: Mapped[str | None] = mapped_column(Text, nullable=True)

    transaction_type: Mapped[TransactionType] = mapped_column(
        Enum(TransactionType, native_enum=False, values_callable=_enum_values, length=20),
        nullable=False,
    )
    property_type: Mapped[PropertyType] = mapped_column(
        Enum(PropertyType, native_enum=False, values_callable=_enum_values, length=20),
        nullable=False,
    )
    status: Mapped[PropertyStatus] = mapped_column(
        Enum(PropertyStatus, native_enum=False, values_callable=_enum_values, length=20),
        default=PropertyStatus.PUBLISHED,
        nullable=False,
    )

    city: Mapped[str] = mapped_column(String(80), nullable=False, index=True)
    neighborhood: Mapped[str | None] = mapped_column(String(120), nullable=True)
    address: Mapped[str | None] = mapped_column(String(255), nullable=True)
    latitude: Mapped[float | None] = mapped_column(Float, nullable=True)
    longitude: Mapped[float | None] = mapped_column(Float, nullable=True)

    price: Mapped[int] = mapped_column(Integer, nullable=False)
    bedrooms: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    bathrooms: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    area_sqm: Mapped[int | None] = mapped_column(Integer, nullable=True)

    acd_verified: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    acd_number: Mapped[str | None] = mapped_column(String(80), nullable=True)
    is_featured: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    images: Mapped[list[Any]] = mapped_column(JSON, default=list, nullable=False)
    amenities: Mapped[list[Any]] = mapped_column(JSON, default=list, nullable=False)

    owner_id: Mapped[int] = mapped_column(
        ForeignKey("users.id", ondelete="CASCADE"), index=True, nullable=False
    )
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), nullable=False
    )
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), onupdate=func.now(), nullable=False
    )

    owner: Mapped["User"] = relationship(back_populates="properties")  # noqa: F821
    favorites: Mapped[list["Favorite"]] = relationship(  # noqa: F821
        back_populates="property", cascade="all, delete-orphan"
    )
    messages: Mapped[list["Message"]] = relationship(  # noqa: F821
        back_populates="property", cascade="all, delete-orphan"
    )

    def __repr__(self) -> str:
        return f"<Property {self.id} {self.title}>"
