from contextlib import asynccontextmanager

from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles

from app.api.v1.router import router as api_router
from app.core.config import settings
from app.core.errors import install_exception_handlers
from app.database import init_db
from app.schemas.common import StatusResponse


@asynccontextmanager
async def lifespan(_: FastAPI):
    if settings.AUTO_CREATE_TABLES:
        init_db()
    yield


app = FastAPI(
    title=settings.APP_NAME,
    version=settings.VERSION,
    description=(
        "API de la plateforme immobilière certifiée IVOIRE TOIT. "
        "Annonces, authentification, favoris, messages, crédit et estimations."
    ),
    debug=settings.DEBUG,
    lifespan=lifespan,
)

install_exception_handlers(app)


@app.middleware("http")
async def pas_de_cache_en_dev(request: Request, call_next):
    """Évite les 304 Not Modified pendant le développement du frontend."""
    chemin = request.url.path
    statique = chemin == "/" or chemin.startswith(("/html/", "/css/", "/js/", "/IMAGE/"))
    if settings.DEBUG and statique:
        # Ignore les en-têtes conditionnels du navigateur : il reçoit toujours le fichier courant.
        request.scope["headers"] = [
            (cle, valeur)
            for cle, valeur in request.scope["headers"]
            if cle.lower() not in (b"if-modified-since", b"if-none-match")
        ]
    response = await call_next(request)
    if settings.DEBUG and statique:
        response.headers["Cache-Control"] = "no-store, no-cache, must-revalidate, max-age=0"
        response.headers["Pragma"] = "no-cache"
        response.headers["Expires"] = "0"
    return response


app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.CORS_ORIGINS,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(api_router, prefix=settings.API_PREFIX)


@app.get("/health", response_model=StatusResponse, tags=["Santé"], include_in_schema=False)
def health() -> StatusResponse:
    return StatusResponse(detail="OK")


# Le frontend est servi par le même serveur quand le dossier existe.
# En développement séparé (Live Server), garder CORS_ORIGINS et SERVE_FRONTEND=false.
if settings.SERVE_FRONTEND and settings.FRONTEND_DIR.is_dir():
    app.mount("/", StaticFiles(directory=settings.FRONTEND_DIR, html=True), name="frontend")
