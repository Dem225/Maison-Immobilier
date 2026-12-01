from pathlib import Path
from uuid import uuid4

from fastapi import APIRouter, File, UploadFile, status

from app.api.deps import CurrentUser
from app.core.errors import BadRequestError
from app.core.config import settings
from app.schemas.upload import UploadOut

router = APIRouter(prefix="/uploads", tags=["Fichiers"])

UPLOAD_DIR = settings.FRONTEND_DIR / "IMAGE" / "uploads"
ALLOWED_EXTENSIONS = {".jpg", ".jpeg", ".png", ".webp", ".pdf"}
MAX_SIZE = 5 * 1024 * 1024  # 5 Mo


@router.post(
    "",
    response_model=UploadOut,
    status_code=status.HTTP_201_CREATED,
    summary="Téléverser une photo ou un document",
)
async def upload_file(current_user: CurrentUser, file: UploadFile = File(...)) -> UploadOut:
    extension = Path(file.filename or "").suffix.lower()
    if extension not in ALLOWED_EXTENSIONS:
        raise BadRequestError("Formats acceptés : JPG, PNG, WEBP, PDF")

    content = await file.read()
    if len(content) > MAX_SIZE:
        raise BadRequestError("Le fichier ne doit pas dépasser 5 Mo")

    UPLOAD_DIR.mkdir(parents=True, exist_ok=True)
    filename = uuid4().hex + extension
    (UPLOAD_DIR / filename).write_bytes(content)

    return UploadOut(url=f"/IMAGE/uploads/{filename}", filename=file.filename or filename)
