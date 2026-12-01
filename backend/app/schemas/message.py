from datetime import datetime

from pydantic import BaseModel, ConfigDict, Field

from app.schemas.common import StatusResponse


class MessageUserOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    full_name: str


class MessageCreate(BaseModel):
    receiver_id: int
    property_id: int | None = None
    subject: str | None = Field(default=None, max_length=180)
    body: str = Field(min_length=5, max_length=5000)


class MessageOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    sender_id: int
    receiver_id: int
    property_id: int | None
    subject: str | None
    body: str
    is_read: bool
    created_at: datetime
    sender: MessageUserOut | None = None
    receiver: MessageUserOut | None = None


class MessageReadResponse(StatusResponse):
    message: MessageOut
