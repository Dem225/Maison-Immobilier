"""Initialise le schéma de la base, sans aucune donnée de démonstration.

Usage : `uv run python -m app.seeds`
"""

from app.database import init_db


def main() -> None:
    """Crée les tables manquantes. La base reste vide : aucun compte n'est créé."""
    init_db()
    print("OK - Base de données initialisée. Aucun compte de démonstration.")


if __name__ == "__main__":
    main()
