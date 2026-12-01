from datetime import datetime

from pydantic import BaseModel, ConfigDict

from app.schemas.property import PropertyOut


class FavoriteOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    property_id: int
    created_at: datetime
    property: PropertyOut | None = None
