"""add email verification

Revision ID: aa2e96beccdb
Revises: 01794e6aefbb
Create Date: 2026-11-26 20:06:39.612652

Écrite à la main : les comptes déjà présents sont marqués vérifiés pour ne
pas bloquer les utilisateurs existants (et les comptes de démonstration).
"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


revision: str = "aa2e96beccdb"
down_revision: Union[str, Sequence[str], None] = "01794e6aefbb"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    with op.batch_alter_table("users") as batch_op:
        batch_op.add_column(
            sa.Column("is_verified", sa.Boolean(), nullable=False, server_default=sa.false())
        )

    # Les comptes créés avant cette migration sont considérés comme vérifiés.
    op.execute("UPDATE users SET is_verified = 1")

    with op.batch_alter_table("users") as batch_op:
        batch_op.alter_column("is_verified", server_default=None)


def downgrade() -> None:
    with op.batch_alter_table("users") as batch_op:
        batch_op.drop_column("is_verified")
