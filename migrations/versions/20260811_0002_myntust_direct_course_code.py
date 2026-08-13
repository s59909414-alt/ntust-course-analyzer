"""Add direct myNTUST course-code identity and sync counters."""

from alembic import op
import sqlalchemy as sa


revision = "20260811_0002"
down_revision = "20260811_0001"
branch_labels = None
depends_on = None


def _columns(table: str) -> set[str]:
    return {column["name"] for column in sa.inspect(op.get_bind()).get_columns(table)}


def _indexes(table: str) -> set[str]:
    return {index["name"] for index in sa.inspect(op.get_bind()).get_indexes(table)}


def upgrade() -> None:
    if "original_course_code" not in _columns("course_offerings"):
        op.add_column("course_offerings", sa.Column("original_course_code", sa.String(80)))
    grade_columns = _columns("grade_records")
    if "course_code" not in grade_columns:
        op.add_column("grade_records", sa.Column("course_code", sa.String(80)))
        op.create_index("ix_grade_records_course_code", "grade_records", ["course_code"])
    if "x" not in grade_columns:
        op.add_column("grade_records", sa.Column("x", sa.Integer()))
    if "uq_grade_myntust_code_semester" not in _indexes("grade_records"):
        op.create_index(
            "uq_grade_myntust_code_semester", "grade_records", ["source", "course_code", "semester"], unique=True
        )
    sync_columns = _columns("sync_jobs")
    for name in ("updated", "requests"):
        if name not in sync_columns:
            op.add_column("sync_jobs", sa.Column(name, sa.Integer(), nullable=False, server_default="0"))
    if "last_error" not in sync_columns:
        op.add_column("sync_jobs", sa.Column("last_error", sa.Text()))


def downgrade() -> None:
    op.drop_column("sync_jobs", "last_error")
    op.drop_column("sync_jobs", "requests")
    op.drop_column("sync_jobs", "updated")
    op.drop_index("uq_grade_myntust_code_semester", table_name="grade_records")
    op.drop_column("grade_records", "x")
    op.drop_index("ix_grade_records_course_code", table_name="grade_records")
    op.drop_column("grade_records", "course_code")
    op.drop_column("course_offerings", "original_course_code")
