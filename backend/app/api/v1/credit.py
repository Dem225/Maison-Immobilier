from fastapi import APIRouter

from app.schemas.credit import BankOut, CreditSimulationIn, CreditSimulationOut
from app.services import credit as credit_service

router = APIRouter(prefix="/credit", tags=["Crédit & estimation"])


@router.get("/banks", response_model=list[BankOut], summary="Banques et taux indicatifs")
def list_banks() -> list[BankOut]:
    return credit_service.list_banks()


@router.post("/simulation", response_model=CreditSimulationOut, summary="Simuler un crédit")
def simulate(data: CreditSimulationIn) -> CreditSimulationOut:
    return credit_service.simulate(data)
