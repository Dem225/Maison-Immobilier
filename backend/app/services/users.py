from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.errors import ConflictError, ForbiddenError, NotFoundError
from app.core.security import hash_password
from app.models import User
from app.models.enums import UserRole
from app.schemas.user import UserCreate, UserUpdate


def get_by_email(db: Session, email: str) -> User | None:
    return db.scalar(select(User).where(User.email == email.strip().lower()))


def get_by_id(db: Session, user_id: int) -> User | None:
    return db.get(User, user_id)


def get_or_404(db: Session, user_id: int) -> User:
    user = get_by_id(db, user_id)
    if user is None:
        raise NotFoundError("Utilisateur introuvable")
    return user


def create(db: Session, data: UserCreate) -> User:
    email = data.email.strip().lower()
    if get_by_email(db, email):
        raise ConflictError("Cet email est déjà utilisé")

    # Défense en profondeur : le schéma bloque déjà ce cas, mais on garde
    # la règle ici pour tout appel direct au service.
    if data.role == UserRole.SUPER_ADMIN:
        raise ForbiddenError("Le rôle super_admin ne peut pas être créé à l'inscription")

    user = User(
        email=email,
        full_name=data.full_name.strip(),
        phone=data.phone,
        hashed_password=hash_password(data.password),
        role=data.role,
    )
    db.add(user)
    db.commit()
    db.refresh(user)
    return user


def update(db: Session, user: User, data: UserUpdate) -> User:
    payload = data.model_dump(exclude_unset=True, exclude_none=True)
    password = payload.pop("password", None)
    if password:
        payload["hashed_password"] = hash_password(password)

    if "email" in payload:
        email = payload["email"].strip().lower()
        existing = get_by_email(db, email)
        if existing and existing.id != user.id:
            raise ConflictError("Cet email est déjà utilisé")
        payload["email"] = email

    for field, value in payload.items():
        setattr(user, field, value)

    db.commit()
    db.refresh(user)
    return user


def list_users(db: Session, *, skip: int = 0, limit: int = 50) -> list[User]:
    return list(db.scalars(select(User).order_by(User.id).offset(skip).limit(limit)).all())
