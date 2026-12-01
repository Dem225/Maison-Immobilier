from fastapi import APIRouter, Depends, status

from app.api.deps import CurrentUser, DbSession, get_current_super_admin, get_optional_user
from app.models import EvaluationRequest, User
from app.schemas.evaluation import (
    EvaluationCreate,
    EvaluationOut,
    EvaluationStatusUpdate,
)
from app.services import evaluations as evaluations_service

router = APIRouter(prefix="/evaluations", tags=["Estimation de biens"])


@router.post(
    "",
    response_model=EvaluationOut,
    status_code=status.HTTP_201_CREATED,
    summary="Demander une estimation",
)
def create_evaluation(
    data: EvaluationCreate,
    db: DbSession,
    current_user: User | None = Depends(get_optional_user),
) -> EvaluationRequest:
    return evaluations_service.create(db, data, current_user)


@router.get("/me", response_model=list[EvaluationOut], summary="Mes demandes d'estimation")
def my_evaluations(db: DbSession, current_user: CurrentUser) -> list[EvaluationRequest]:
    return evaluations_service.list_requests(db, user_id=current_user.id)


@router.get("", response_model=list[EvaluationOut], summary="Toutes les demandes (super admin)")
def list_evaluations(
    db: DbSession,
    skip: int = 0,
    limit: int = 50,
    _: User = Depends(get_current_super_admin),
) -> list[EvaluationRequest]:
    return evaluations_service.list_requests(db, skip=skip, limit=limit)


@router.get("/{request_id}", response_model=EvaluationOut, summary="Détail d'une estimation (super admin)")
def get_evaluation(
    request_id: int,
    db: DbSession,
    _: User = Depends(get_current_super_admin),
) -> EvaluationRequest:
    return evaluations_service.get(db, request_id)


@router.patch(
    "/{request_id}/status",
    response_model=EvaluationOut,
    summary="Changer le statut d'une estimation (super admin)",
)
def update_status(
    request_id: int,
    data: EvaluationStatusUpdate,
    db: DbSession,
    _: User = Depends(get_current_super_admin),
) -> EvaluationRequest:
    request = evaluations_service.get(db, request_id)
    return evaluations_service.update_status(db, request, data)
