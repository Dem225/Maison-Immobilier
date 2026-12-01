from fastapi import APIRouter, status

from app.api.deps import CurrentUser, DbSession
from app.models import Message
from app.schemas.common import StatusResponse
from app.schemas.message import MessageCreate, MessageOut, MessageReadResponse
from app.services import messages as messages_service

router = APIRouter(prefix="/messages", tags=["Messages"])


@router.post(
    "",
    response_model=MessageOut,
    status_code=status.HTTP_201_CREATED,
    summary="Envoyer un message",
)
def send_message(data: MessageCreate, db: DbSession, current_user: CurrentUser) -> Message:
    return messages_service.create(db, data, current_user)


@router.get("", response_model=list[MessageOut], summary="Boîte de réception")
def list_messages(
    db: DbSession,
    current_user: CurrentUser,
    folder: str = "inbox",
    unread_only: bool = False,
) -> list[Message]:
    return messages_service.list_for_user(
        db, current_user, folder=folder, unread_only=unread_only
    )


@router.get("/unread-count", response_model=int, summary="Nombre de messages non lus")
def unread_count(db: DbSession, current_user: CurrentUser) -> int:
    return messages_service.unread_count(db, current_user)


@router.get("/{message_id}", response_model=MessageOut, summary="Détail d'un message")
def get_message(message_id: int, db: DbSession, current_user: CurrentUser) -> Message:
    return messages_service.get(db, message_id, current_user)


@router.patch("/{message_id}/read", response_model=MessageReadResponse, summary="Marquer comme lu")
def mark_as_read(
    message_id: int, db: DbSession, current_user: CurrentUser
) -> MessageReadResponse:
    message = messages_service.get(db, message_id, current_user)
    message = messages_service.mark_as_read(db, message, current_user)
    return MessageReadResponse(detail="Message marqué comme lu", message=message)
