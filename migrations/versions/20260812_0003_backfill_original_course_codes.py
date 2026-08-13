"""Backfill original course codes for offerings imported before the column existed."""

from alembic import op


revision = "20260812_0003"
down_revision = "20260811_0002"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.execute(
        "UPDATE course_offerings "
        "SET original_course_code = course_code "
        "WHERE original_course_code IS NULL OR original_course_code = ''"
    )


def downgrade() -> None:
    # The original normalized value is valid source data and should not be erased.
    pass
