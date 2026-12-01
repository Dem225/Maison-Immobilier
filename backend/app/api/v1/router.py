from fastapi import APIRouter

from app.api.v1 import (
    auth,
    credit,
    evaluations,
    favorites,
    messages,
    properties,
    uploads,
    users,
)

router = APIRouter()

for module in (auth, users, properties, favorites, messages, credit, evaluations, uploads):
    router.include_router(module.router)
