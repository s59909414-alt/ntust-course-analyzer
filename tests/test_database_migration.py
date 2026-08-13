from __future__ import annotations

from datetime import datetime, timezone

import pytest
from sqlalchemy import create_engine, func, select

from backend.app.db.base import Base
from backend.app.services.database_migration import (
    MIGRATION_TABLES,
    DatabaseMigrationError,
    migrate_database,
    model_table_names,
    normalize_postgres_url,
)


def create_database(path):
    engine = create_engine(f"sqlite:///{path}")
    Base.metadata.create_all(engine)
    return engine


def seed_all_tables(engine) -> None:
    now = datetime.now(timezone.utc)
    tables = Base.metadata.tables
    with engine.begin() as connection:
        connection.execute(tables["semesters"].insert(), {
            "id": 1, "code": "1151", "display_name": "115-1", "source_file": "source.xlsx", "imported_at": now,
        })
        connection.execute(tables["import_batches"].insert(), {
            "id": 1, "semester_code": "1151", "source_file": "source.xlsx", "row_count": 1,
            "status": "completed", "errors": [], "report": {"valid": 1}, "created_at": now,
        })
        connection.execute(tables["instructors"].insert(), {
            "id": 1, "name": "Teacher", "normalized_name": "teacher",
        })
        connection.execute(tables["course_identities"].insert(), {
            "id": 1, "source_school": "NTUST", "course_name": "Course",
            "normalized_course_name": "course", "teacher_key": "teacher",
        })
        connection.execute(tables["course_offerings"].insert(), {
            "id": 1, "semester_id": 1, "identity_id": 1, "source_school": "NTUST",
            "source_school_reason": "test", "course_code": "CS1001", "original_course_code": "CS-1001",
            "course_name": "Course", "normalized_course_name": "course", "teacher_string": "Teacher",
            "raw_data": {"source": "test"}, "created_at": now, "updated_at": now,
        })
        connection.execute(tables["offering_instructor"].insert(), {"offering_id": 1, "instructor_id": 1})
        connection.execute(tables["grade_records"].insert(), {
            "id": 1, "semester": "1142", "course_code": "CS1001", "source_school": "NTUST",
            "course_name": "Course", "normalized_course_name": "course", "instructors": "Teacher",
            "teacher_key": "teacher", "gpa": 3.8, "source": "myntust",
            "source_reference": "myntust-browser:CS1001:1142", "raw_data": {"grades": {"A": 1}}, "fetched_at": now,
        })
        connection.execute(tables["articles"].insert(), {
            "id": 1, "source_school": "NTUST", "normalized_course_name": "course", "teacher_key": "teacher",
            "forum_slug": "ntust", "search_query": "course", "title": "Article", "url": "https://example.test/1",
            "source": "Dcard", "relevance_score": 1.0, "fetched_at": now,
        })
        connection.execute(tables["sync_jobs"].insert(), {
            "id": 1, "status": "completed", "total": 1, "processed": 1, "success": 1,
            "inserted": 1, "updated": 0, "requests": 1, "skipped": 0, "no_content": 0,
            "failed": 0, "errors": [], "started_at": now, "finished_at": now,
        })


def test_migration_table_list_covers_every_application_table():
    assert set(MIGRATION_TABLES) == model_table_names()


def test_postgres_url_normalization_accepts_psycopg():
    expected = "postgresql+psycopg://user:pass@host/db"
    assert normalize_postgres_url("postgresql://user:pass@host/db") == expected
    assert normalize_postgres_url("postgres://user:pass@host/db") == expected
    assert normalize_postgres_url(expected) == expected
    with pytest.raises(DatabaseMigrationError):
        normalize_postgres_url("sqlite:///data/app.db")


def test_migrates_all_tables_in_fk_order_and_preserves_source(tmp_path):
    source = create_database(tmp_path / "source.db")
    target = create_database(tmp_path / "target.db")
    seed_all_tables(source)

    result = migrate_database(source, target)

    assert result["source"] == result["target"]
    assert all(result["source"][name] == 1 for name in MIGRATION_TABLES)
    with source.connect() as connection:
        assert connection.scalar(select(func.count()).select_from(Base.metadata.tables["course_offerings"])) == 1
    with target.connect() as connection:
        row = connection.execute(select(Base.metadata.tables["course_offerings"])).mappings().one()
        assert row["semester_id"] == 1 and row["identity_id"] == 1
        grade = connection.execute(select(Base.metadata.tables["grade_records"])).mappings().one()
        assert grade["raw_data"] == {"grades": {"A": 1}}


def test_nonempty_target_is_rejected_unless_force(tmp_path):
    source = create_database(tmp_path / "source.db")
    target = create_database(tmp_path / "target.db")
    seed_all_tables(source)
    migrate_database(source, target)

    with pytest.raises(DatabaseMigrationError, match="contains application data"):
        migrate_database(source, target)

    result = migrate_database(source, target, force=True)
    assert result["source"] == result["target"]
