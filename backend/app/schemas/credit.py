from pydantic import BaseModel, Field


class BankOut(BaseModel):
    id: str
    name: str
    annual_rate: float
    note: str


class CreditSimulationIn(BaseModel):
    price: int = Field(gt=0, description="Prix du bien en FCFA")
    down_payment: int = Field(default=0, ge=0, description="Apport personnel en FCFA")
    years: int = Field(default=20, ge=1, le=30)
    bank_id: str | None = None
    annual_rate: float | None = Field(default=None, ge=0, le=30, description="Taux annuel en %")
    insurance_rate: float = Field(default=0.35, ge=0, le=5, description="Assurance annuelle en % du capital")


class CreditResult(BaseModel):
    bank_id: str
    bank_name: str
    annual_rate: float
    amount_financed: int
    monthly_payment: float
    monthly_insurance: float
    monthly_total: float
    total_paid: float
    total_interest: float


class CreditSimulationOut(BaseModel):
    price: int
    down_payment: int
    years: int
    results: list[CreditResult]
    disclaimer: str
