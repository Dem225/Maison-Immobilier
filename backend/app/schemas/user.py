from datetime import datetime

from pydantic import BaseModel, ConfigDict, EmailStr, Field, field_validator

from app.models.enums import UserRole


class UserBase(BaseModel):
    email: EmailStr
    full_name: str = Field(min_length=2, max_length=120)
    phone: str | None = Field(default=None, max_length=30)


class UserCreate(UserBase):
    password: str = Field(min_length=8, max_length=128)
    role: UserRole = UserRole.BUYER

    @field_validator("role")
    @classmethod
    def role_inscription_publique(cls, valeur: UserRole) -> UserRole:
        """Le super administrateur ne peut pas être créé depuis l'inscription."""
        if valeur == UserRole.SUPER_ADMIN:
            raise ValueError("Ce rôle ne peut pas être attribué à l'inscription")
        return valeur


class UserLogin(BaseModel):
    email: EmailStr
    password: str


class UserUpdate(BaseModel):
    email: EmailStr | None = None
    full_name: str | None = Field(default=None, min_length=2, max_length=120)
    phone: str | None = Field(default=None, max_length=30)
    password: str | None = Field(default=None, min_length=8, max_length=128)


class UserOut(UserBase):
    model_config = ConfigDict(from_attributes=True)

    id: int
    role: UserRole
    is_active: bool
    is_verified: bool
    created_at: datetime


class RegisterOut(UserOut):
    """Compte créé + lien/code affichés seulement en développement."""

    dev_link: str | None = None
    dev_code: str | None = None
