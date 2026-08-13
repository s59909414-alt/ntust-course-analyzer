"""Initial web deployment schema with admin import and sync job fields."""

from alembic import op
import sqlalchemy as sa


revision = "20260811_0001"
down_revision = None
branch_labels = None
depends_on = None


def _tables() -> set[str]:
    return set(sa.inspect(op.get_bind()).get_table_names())


def _columns(table: str) -> set[str]:
    return {column["name"] for column in sa.inspect(op.get_bind()).get_columns(table)}


def upgrade() -> None:
    tables = _tables()
    if "semesters" not in tables:
        op.create_table(
            "semesters",
            sa.Column("id", sa.Integer(), primary_key=True),
            sa.Column("code", sa.String(16), nullable=False),
            sa.Column("display_name", sa.String(16), nullable=False),
            sa.Column("source_file", sa.String(255)),
            sa.Column("imported_at", sa.DateTime(timezone=True), nullable=False),
            sa.UniqueConstraint("code"),
        )
        op.create_index("ix_semesters_code", "semesters", ["code"], unique=True)

    if "import_batches" not in tables:
        op.create_table(
            "import_batches",
            sa.Column("id", sa.Integer(), primary_key=True),
            sa.Column("semester_code", sa.String(16), nullable=False),
            sa.Column("source_file", sa.String(255), nullable=False),
            sa.Column("row_count", sa.Integer(), nullable=False, server_default="0"),
            sa.Column("status", sa.String(20), nullable=False, server_default="completed"),
            sa.Column("errors", sa.JSON(), nullable=False, server_default=sa.text("'[]'")),
            sa.Column("report", sa.JSON(), nullable=False),
            sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        )
        op.create_index("ix_import_batches_semester_code", "import_batches", ["semester_code"])
        op.create_index("ix_import_batches_status", "import_batches", ["status"])
    else:
        columns = _columns("import_batches")
        if "row_count" not in columns:
            op.add_column("import_batches", sa.Column("row_count", sa.Integer(), nullable=False, server_default="0"))
        if "status" not in columns:
            op.add_column("import_batches", sa.Column("status", sa.String(20), nullable=False, server_default="completed"))
            op.create_index("ix_import_batches_status", "import_batches", ["status"])
        if "errors" not in columns:
            op.add_column("import_batches", sa.Column("errors", sa.JSON(), nullable=False, server_default=sa.text("'[]'")))

    if "instructors" not in tables:
        op.create_table(
            "instructors",
            sa.Column("id", sa.Integer(), primary_key=True),
            sa.Column("name", sa.String(120), nullable=False),
            sa.Column("normalized_name", sa.String(120), nullable=False),
            sa.UniqueConstraint("normalized_name"),
        )
        op.create_index("ix_instructors_normalized_name", "instructors", ["normalized_name"], unique=True)

    if "course_identities" not in tables:
        op.create_table(
            "course_identities",
            sa.Column("id", sa.Integer(), primary_key=True),
            sa.Column("source_school", sa.String(16), nullable=False),
            sa.Column("course_name", sa.String(255), nullable=False),
            sa.Column("normalized_course_name", sa.String(255), nullable=False),
            sa.Column("teacher_key", sa.String(500), nullable=False, server_default=""),
            sa.UniqueConstraint("source_school", "normalized_course_name", "teacher_key", name="uq_course_identity"),
        )
        op.create_index("ix_course_identities_source_school", "course_identities", ["source_school"])
        op.create_index("ix_course_identities_normalized_course_name", "course_identities", ["normalized_course_name"])
        op.create_index("ix_identity_name_school", "course_identities", ["normalized_course_name", "source_school"])

    if "course_offerings" not in tables:
        op.create_table(
            "course_offerings",
            sa.Column("id", sa.Integer(), primary_key=True),
            sa.Column("semester_id", sa.Integer(), sa.ForeignKey("semesters.id", ondelete="CASCADE"), nullable=False),
            sa.Column("identity_id", sa.Integer(), sa.ForeignKey("course_identities.id"), nullable=False),
            sa.Column("source_school", sa.String(16), nullable=False),
            sa.Column("source_school_reason", sa.String(40), nullable=False),
            sa.Column("course_code", sa.String(80), nullable=False),
            sa.Column("course_name", sa.String(255), nullable=False),
            sa.Column("normalized_course_name", sa.String(255), nullable=False),
            sa.Column("teacher_string", sa.String(500)),
            sa.Column("credits", sa.Float()),
            sa.Column("required_elective", sa.String(40)),
            sa.Column("dimension", sa.String(80)),
            sa.Column("classroom", sa.String(200)),
            sa.Column("schedule", sa.String(200)),
            sa.Column("notes", sa.Text()),
            sa.Column("student_count", sa.Integer()),
            sa.Column("capacity", sa.Integer()),
            sa.Column("raw_data", sa.JSON(), nullable=False),
            sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
            sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False),
            sa.UniqueConstraint("semester_id", "course_code", name="uq_semester_course_code"),
        )
        for name, cols in [
            ("ix_course_offerings_semester_id", ["semester_id"]), ("ix_course_offerings_identity_id", ["identity_id"]),
            ("ix_course_offerings_source_school", ["source_school"]), ("ix_course_offerings_course_code", ["course_code"]),
            ("ix_course_offerings_normalized_course_name", ["normalized_course_name"]),
            ("ix_offering_semester_school", ["semester_id", "source_school"]),
        ]:
            op.create_index(name, "course_offerings", cols)

    if "offering_instructor" not in tables:
        op.create_table(
            "offering_instructor",
            sa.Column("offering_id", sa.Integer(), sa.ForeignKey("course_offerings.id", ondelete="CASCADE"), primary_key=True),
            sa.Column("instructor_id", sa.Integer(), sa.ForeignKey("instructors.id", ondelete="CASCADE"), primary_key=True),
        )

    if "grade_records" not in tables:
        op.create_table(
            "grade_records",
            sa.Column("id", sa.Integer(), primary_key=True),
            sa.Column("semester", sa.String(16), nullable=False),
            sa.Column("source_school", sa.String(16), nullable=False),
            sa.Column("course_name", sa.String(255), nullable=False),
            sa.Column("normalized_course_name", sa.String(255), nullable=False),
            sa.Column("instructors", sa.String(500)),
            sa.Column("teacher_key", sa.String(500), nullable=False),
            sa.Column("gpa", sa.Float(), nullable=False),
            sa.Column("student_count", sa.Integer()),
            *[sa.Column(name, sa.Integer()) for name in ("a_plus", "a", "a_minus", "b_plus", "b", "b_minus", "c_plus", "c", "c_minus", "d", "e", "fail", "withdraw")],
            sa.Column("source", sa.String(32), nullable=False),
            sa.Column("source_reference", sa.String(500), nullable=False),
            sa.Column("raw_data", sa.JSON(), nullable=False),
            sa.Column("fetched_at", sa.DateTime(timezone=True), nullable=False),
            sa.UniqueConstraint("source", "source_reference", "semester", "source_school", "normalized_course_name", "teacher_key", name="uq_grade_record_source"),
        )
        for name, cols in [
            ("ix_grade_records_semester", ["semester"]), ("ix_grade_records_source_school", ["source_school"]),
            ("ix_grade_records_normalized_course_name", ["normalized_course_name"]), ("ix_grade_records_teacher_key", ["teacher_key"]),
            ("ix_grade_match", ["source_school", "normalized_course_name", "teacher_key", "semester"]),
        ]:
            op.create_index(name, "grade_records", cols)

    if "articles" not in tables:
        op.create_table(
            "articles",
            sa.Column("id", sa.Integer(), primary_key=True),
            sa.Column("source_school", sa.String(16), nullable=False),
            sa.Column("normalized_course_name", sa.String(255), nullable=False),
            sa.Column("teacher_key", sa.String(500), nullable=False),
            sa.Column("forum_slug", sa.String(40)),
            sa.Column("search_query", sa.Text(), nullable=False),
            sa.Column("title", sa.Text(), nullable=False),
            sa.Column("url", sa.Text(), nullable=False),
            sa.Column("snippet", sa.Text()),
            sa.Column("published_at", sa.DateTime(timezone=True)),
            sa.Column("source", sa.String(40), nullable=False),
            sa.Column("relevance_score", sa.Float(), nullable=False),
            sa.Column("fetched_at", sa.DateTime(timezone=True), nullable=False),
            sa.UniqueConstraint("source_school", "url", name="uq_article_school_url"),
        )
        op.create_index("ix_articles_source_school", "articles", ["source_school"])
        op.create_index("ix_articles_normalized_course_name", "articles", ["normalized_course_name"])

    if "sync_jobs" not in tables:
        op.create_table(
            "sync_jobs",
            sa.Column("id", sa.Integer(), primary_key=True),
            sa.Column("status", sa.String(20), nullable=False, server_default="pending"),
            sa.Column("total", sa.Integer(), nullable=False, server_default="0"),
            sa.Column("processed", sa.Integer(), nullable=False, server_default="0"),
            sa.Column("success", sa.Integer(), nullable=False, server_default="0"),
            sa.Column("inserted", sa.Integer(), nullable=False, server_default="0"),
            sa.Column("skipped", sa.Integer(), nullable=False, server_default="0"),
            sa.Column("no_content", sa.Integer(), nullable=False, server_default="0"),
            sa.Column("failed", sa.Integer(), nullable=False, server_default="0"),
            sa.Column("errors", sa.JSON(), nullable=False, server_default=sa.text("'[]'")),
            sa.Column("current_course", sa.String(255)),
            sa.Column("started_at", sa.DateTime(timezone=True)),
            sa.Column("finished_at", sa.DateTime(timezone=True)),
        )
        op.create_index("ix_sync_jobs_status", "sync_jobs", ["status"])
    else:
        columns = _columns("sync_jobs")
        for name in ("inserted", "skipped", "no_content"):
            if name not in columns:
                op.add_column("sync_jobs", sa.Column(name, sa.Integer(), nullable=False, server_default="0"))
        if "errors" not in columns:
            op.add_column("sync_jobs", sa.Column("errors", sa.JSON(), nullable=False, server_default=sa.text("'[]'")))


def downgrade() -> None:
    for table in ("offering_instructor", "sync_jobs", "articles", "grade_records", "course_offerings", "course_identities", "instructors", "import_batches", "semesters"):
        if table in _tables():
            op.drop_table(table)
