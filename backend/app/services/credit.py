from app.core.errors import BadRequestError, NotFoundError
from app.schemas.credit import BankOut, CreditResult, CreditSimulationIn, CreditSimulationOut

# Taux indicatifs communiqués à titre de simulation, NON contractuels.
BANKS: list[BankOut] = [
    BankOut(id="sgci", name="SGCI — Société Générale Côte d'Ivoire", annual_rate=6.2, note="Taux indicatif"),
    BankOut(id="bicici", name="BICICI — Bank International pour Côte d'Ivoire", annual_rate=6.5, note="Taux indicatif"),
    BankOut(id="bnb", name="BNB — Banque Nationale d'Investissement", annual_rate=6.8, note="Taux indicatif"),
    BankOut(id="boa", name="BOA Côte d'Ivoire", annual_rate=7.0, note="Taux indicatif"),
    BankOut(id="ecobank", name="Ecobank Côte d'Ivoire", annual_rate=6.9, note="Taux indicatif"),
    BankOut(id="uba", name="UBA Côte d'Ivoire", annual_rate=7.2, note="Taux indicatif"),
]

DISCLAIMER = (
    "Simulations indicatives basées sur des taux moyens observés. "
    "Les conditions réelles (taux, assurance, frais de dossier) sont déterminées par la banque."
)


def list_banks() -> list[BankOut]:
    return BANKS


def _compute(amount: int, years: int, annual_rate: float, insurance_rate: float) -> tuple[float, float]:
    months = years * 12
    monthly_rate = annual_rate / 100 / 12
    if monthly_rate == 0:
        monthly_payment = amount / months
    else:
        monthly_payment = amount * monthly_rate / (1 - (1 + monthly_rate) ** -months)
    monthly_insurance = amount * (insurance_rate / 100) / 12
    return round(monthly_payment, 2), round(monthly_insurance, 2)


def simulate(data: CreditSimulationIn) -> CreditSimulationOut:
    if data.down_payment >= data.price:
        raise BadRequestError("L'apport doit être inférieur au prix du bien")
    amount = data.price - data.down_payment

    if data.bank_id:
        bank = next((b for b in BANKS if b.id == data.bank_id), None)
        if bank is None:
            raise NotFoundError("Banque introuvable")
        banks = [bank]
    else:
        banks = BANKS

    results: list[CreditResult] = []
    for bank in banks:
        rate = data.annual_rate if data.annual_rate is not None else bank.annual_rate
        monthly, insurance = _compute(amount, data.years, rate, data.insurance_rate)
        total_paid = (monthly + insurance) * data.years * 12
        results.append(
            CreditResult(
                bank_id=bank.id,
                bank_name=bank.name,
                annual_rate=rate,
                amount_financed=amount,
                monthly_payment=monthly,
                monthly_insurance=insurance,
                monthly_total=round(monthly + insurance, 2),
                total_paid=round(total_paid, 2),
                total_interest=round(total_paid - amount, 2),
            )
        )

    return CreditSimulationOut(
        price=data.price,
        down_payment=data.down_payment,
        years=data.years,
        results=results,
        disclaimer=DISCLAIMER,
    )
