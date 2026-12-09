"""baseline: empty starting point; every later migration descends from it.

Revision ID: 21a284638847
Revises:
Create Date: 2026-12-09 21:55:35.335406

"""

from collections.abc import Sequence

# revision identifiers, used by Alembic.
revision: str = "21a284638847"
down_revision: str | Sequence[str] | None = None
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    pass


def downgrade() -> None:
    pass
