from pydantic import BaseModel


class GoogleUrlOut(BaseModel):
    url: str
