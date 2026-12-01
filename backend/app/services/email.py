"""Envoi des liens et codes de vérification / réinitialisation.

Sans SMTP_HOST (développement), le lien et le code sont affichés dans la
console du serveur et renvoyés à la page : aucun compte Gmail n'est nécessaire.
"""

import logging
import smtplib
from email.message import EmailMessage

from app.core.config import settings
from app.core.errors import BadRequestError
from app.core.security import create_email_token, format_verification_code

logger = logging.getLogger(__name__)


def lien_dev(valeur: str) -> str | None:
    """Renvoie un élément au frontend uniquement en dev sans SMTP configuré.

    En production (SMTP configuré ou DEBUG désactivé), ni le lien ni le code
    ne doivent être exposés dans une réponse API : seul l'email peut les transporter.
    """
    if settings.DEBUG and not settings.SMTP_HOST:
        return valeur
    return None


def build_link(user, purpose: str) -> str:
    """Construit l'URL du lien signé envoyé à l'utilisateur."""
    token = create_email_token(user, purpose)
    page = "VERIFIER_EMAIL.html" if purpose == "verify" else "MOT_DE_PASSE_OUBLIE.html"
    return f"{settings.FRONTEND_BASE_URL.rstrip('/')}/{page}?token={token}"


def _envoyer(user, objet: str, texte: str, apercu_dev: str) -> None:
    """Envoie l'email, ou affiche un aperçu en console en développement."""
    if not settings.SMTP_HOST:
        print(f"[IVOIRE TOIT / EMAIL] {objet} -> {apercu_dev}", flush=True)
        return

    message = EmailMessage()
    message["Subject"] = objet
    message["From"] = settings.SMTP_FROM
    message["To"] = user.email
    message.set_content(texte)

    try:
        with smtplib.SMTP(settings.SMTP_HOST, settings.SMTP_PORT) as serveur:
            if settings.SMTP_TLS:
                serveur.starttls()
            if settings.SMTP_USER and settings.SMTP_PASSWORD:
                serveur.login(settings.SMTP_USER, settings.SMTP_PASSWORD)
            serveur.send_message(message)
    except (smtplib.SMTPException, OSError) as exc:
        logger.exception("Envoi d'email impossible")
        raise BadRequestError("Impossible d'envoyer l'email, reessayez plus tard") from exc


def send_verification(user, code: str) -> str:
    """Envoie le code à 6 chiffres + le lien de secours, et renvoie le lien."""
    link = build_link(user, "verify")
    code_lisible = format_verification_code(code)
    objet = "IVOIRE TOIT - votre code de verification"
    texte = (
        "Bonjour,\n\n"
        "Votre code de verification est :\n"
        f"{code_lisible}\n\n"
        "Saisissez-le sur la page de verification pour activer votre compte.\n"
        "Vous pouvez aussi ouvrir directement ce lien :\n"
        f"{link}\n\n"
        f"Ce code expire dans {settings.VERIFICATION_CODE_EXPIRE_MINUTES} minutes "
        f"et le lien dans {settings.EMAIL_TOKEN_EXPIRE_HOURS} heures.\n\n"
        "L'equipe IVOIRE TOIT"
    )
    _envoyer(user, objet, texte, f"code={code_lisible} | lien={link}")
    return link


def send_password_reset(user) -> str:
    """Envoie le lien de réinitialisation et le renvoie."""
    link = build_link(user, "reset")
    objet = "IVOIRE TOIT - reinitialisation du mot de passe"
    texte = (
        "Bonjour,\n\n"
        "Reinitialisez votre mot de passe en ouvrant ce lien :\n"
        + link
        + "\n\nCe lien expire dans "
        + str(settings.EMAIL_TOKEN_EXPIRE_HOURS)
        + " heures.\n\nL'equipe IVOIRE TOIT"
    )
    _envoyer(user, objet, texte, link)
    return link
