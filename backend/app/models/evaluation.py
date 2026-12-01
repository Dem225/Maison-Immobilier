from datetime import datetime

from sqlalchemy import DateTime, Enum, ForeignKey, Integer, String, func
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.database.base import Base
from app.models.enums import EvaluationStatus, PropertyType, TransactionType
from app.models.user import _enum_values


class EvaluationRequest(Base):
    __tablename__ = "evaluation_requests"

    id: Mapped[int] = mapped_column(primary_key=True, index=True)
    user_id: Mapped[int | None] = mapped_column(
        ForeignKey("users.id", ondelete="SET NULL"), index=True, nullable=True
    )
    city: Mapped[str] = mapped_column(String(80), nullable=False)
    neighborhood: Mapped[str | None] = mapped_column(String(120), nullable=True)
    property_type: Mapped[PropertyType] = mapped_column(
        Enum(PropertyType, native_enum=False, values_callable=_enum_values, length=20),
        nullable=False,
    )
    transaction_type: Mapped[TransactionType] = mapped_column(
        Enum(TransactionType, native_enum=False, values_callable=_enum_values, length=20),
        nullable=False,
    )
    area_sqm: Mapped[int] = mapped_column(Integer, nullable=False)
    bedrooms: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    contact_email: Mapped[str | None] = mapped_column(String(255), nullable=True)
    status: Mapped[EvaluationStatus] = mapped_column(
        Enum(EvaluationStatus, native_enum=False, values_callable=_enum_values, length=20),
        default=EvaluationStatus.PENDING,
        nullable=False,
    )
    estimated_value: Mapped[int | None] = mapped_column(Integer, nullable=True)
    estimated_min: Mapped[int | None] = mapped_column(Integer, nullable=True)
    estimated_max: Mapped[int | None] = mapped_column(Integer, nullable=True)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), nullable=False
    )

    user: Mapped["User | None"] = relationship(back_populates="evaluations")  # noqa: F821
