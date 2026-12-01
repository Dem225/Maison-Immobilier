from sqlalchemy import func, select
from sqlalchemy.orm import Session, selectinload

from app.core.errors import BadRequestError, ForbiddenError, NotFoundError
from app.models import Message, Property, User
from app.schemas.message import MessageCreate


def _with_people():
    return select(Message).options(
        selectinload(Message.sender),
        selectinload(Message.receiver),
        selectinload(Message.property),
    )


def create(db: Session, data: MessageCreate, sender: User) -> Message:
    if data.receiver_id == sender.id:
        raise BadRequestError("Vous ne pouvez pas vous envoyer de message")

    receiver = db.get(User, data.receiver_id)
    if receiver is None:
        raise NotFoundError("Destinataire introuvable")

    if data.property_id is not None and db.get(Property, data.property_id) is None:
        raise NotFoundError("Bien immobilier introuvable")

    message = Message(
        sender_id=sender.id,
        receiver_id=data.receiver_id,
        property_id=data.property_id,
        subject=data.subject,
        body=data.body.strip(),
    )
    db.add(message)
    db.commit()
    db.refresh(message)
    return message


def get(db: Session, message_id: int, current_user: User) -> Message:
    message = db.scalar(_with_people().where(Message.id == message_id))
    if message is None:
        raise NotFoundError("Message introuvable")
    if current_user.id not in (message.sender_id, message.receiver_id):
        raise ForbiddenError("Vous n'avez pas accès à ce message")
    return message


def list_for_user(
    db: Session, current_user: User, *, folder: str = "inbox", unread_only: bool = False
) -> list[Message]:
    stmt = _with_people()
    if folder == "sent":
        stmt = stmt.where(Message.sender_id == current_user.id)
    else:
        stmt = stmt.where(Message.receiver_id == current_user.id)

    if unread_only:
        stmt = stmt.where(Message.is_read.is_(False))

    stmt = stmt.order_by(Message.created_at.desc())
    return list(db.scalars(stmt).all())


def mark_as_read(db: Session, message: Message, current_user: User) -> Message:
    if message.receiver_id != current_user.id:
        raise ForbiddenError("Seul le destinataire peut marquer ce message comme lu")
    message.is_read = True
    db.commit()
    db.refresh(message)
    return message


def unread_count(db: Session, current_user: User) -> int:
    return db.scalar(
        select(func.count(Message.id)).where(
            Message.receiver_id == current_user.id, Message.is_read.is_(False)
        )
    ) or 0
