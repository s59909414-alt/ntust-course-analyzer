from __future__ import annotations

from collections.abc import Mapping
from pathlib import Path
from typing import Any

from sqlalchemy import Engine, MetaData, create_engine, func, inspect, select, text
from sqlalchemy.engine import Connection

from backend.app.db.base import Base


MIGRATION_TABLES = (
    "semesters",
    "import_batches",
    "instructors",
    "course_identities",
    "course_offerings",
    "offering_instructor",
    "grade_records",
    "articles",
    "sync_jobs",
)


class DatabaseMigrationError(RuntimeError):
    pass


def normalize_postgres_url(url: str) -> str:
    value = url.strip()
    if value.startswith("postgres://"):
        return value.replace("postgres://", "postgresql+psycopg://", 1)
    if value.startswith("postgresql://"):
        return value.replace("postgresql://", "postgresql+psycopg://", 1)
    if value.startswith("postgresql+psycopg://"):
        return value
    raise DatabaseMigrationError("Target DATABASE_URL must use PostgreSQL with psycopg")


def sqlite_engine(path: str | Path) -> Engine:
    source = Path(path).expanduser().resolve()
    if not source.is_file():
        raise DatabaseMigrationError(f"SQLite source does not exist: {source}")
    return create_engine(f"sqlite+pysqlite:///{source.as_posix()}")


def _reflect_required_tables(engine: Engine) -> MetaData:
    existing = set(inspect(engine).get_table_names())
    missing = [name for name in MIGRATION_TABLES if name not in existing]
    if missing:
        raise DatabaseMigrationError(
            "Database schema is incomplete; run 'alembic upgrade head' first. Missing: "
            + ", ".join(missing)
        )
    metadata = MetaData()
    metadata.reflect(bind=engine, only=list(MIGRATION_TABLES))
    return metadata


def table_counts(connection: Connection, metadata: MetaData) -> dict[str, int]:
    return {
        name: int(connection.scalar(select(func.count()).select_from(metadata.tables[name])) or 0)
        for name in MIGRATION_TABLES
    }


def _read_rows(connection: Connection, metadata: MetaData, table_name: str) -> list[dict[str, Any]]:
    table = metadata.tables[table_name]
    return [dict(row) for row in connection.execute(select(table)).mappings()]


def _reset_postgres_sequences(connection: Connection, metadata: MetaData) -> None:
    if connection.dialect.name != "postgresql":
        return
    preparer = connection.dialect.identifier_preparer
    for table_name in MIGRATION_TABLES:
        table = metadata.tables[table_name]
        integer_pk = [column for column in table.primary_key.columns if column.name == "id"]
        if not integer_pk:
            continue
        quoted_table = preparer.quote(table_name)
        quoted_column = preparer.quote(integer_pk[0].name)
        connection.execute(
            text(
                "SELECT setval(pg_get_serial_sequence(:table_name, :column_name), "
                f"COALESCE(MAX({quoted_column}), 1), MAX({quoted_column}) IS NOT NULL) "
                f"FROM {quoted_table}"
            ),
            {"table_name": table_name, "column_name": integer_pk[0].name},
        )


def migrate_database(
    source_engine: Engine,
    target_engine: Engine,
    *,
    force: bool = False,
) -> dict[str, Mapping[str, int]]:
    """Copy all application data in one target transaction and verify row counts."""
    source_metadata = _reflect_required_tables(source_engine)
    target_metadata = _reflect_required_tables(target_engine)

    with source_engine.connect() as source_connection:
        source_counts = table_counts(source_connection, source_metadata)
        rows = {
            table_name: _read_rows(source_connection, source_metadata, table_name)
            for table_name in MIGRATION_TABLES
        }

    with target_engine.begin() as target_connection:
        before_counts = table_counts(target_connection, target_metadata)
        nonempty = {name: count for name, count in before_counts.items() if count}
        if nonempty and not force:
            summary = ", ".join(f"{name}={count}" for name, count in nonempty.items())
            raise DatabaseMigrationError(
                f"Target database contains application data ({summary}); rerun with --force to replace it"
            )

        if force:
            for table_name in reversed(MIGRATION_TABLES):
                target_connection.execute(target_metadata.tables[table_name].delete())

        for table_name in MIGRATION_TABLES:
            if rows[table_name]:
                target_connection.execute(target_metadata.tables[table_name].insert(), rows[table_name])

        _reset_postgres_sequences(target_connection, target_metadata)
        target_counts = table_counts(target_connection, target_metadata)
        mismatches = {
            name: (source_counts[name], target_counts[name])
            for name in MIGRATION_TABLES
            if source_counts[name] != target_counts[name]
        }
        if mismatches:
            details = ", ".join(
                f"{name}: SQLite={counts[0]} PostgreSQL={counts[1]}"
                for name, counts in mismatches.items()
            )
            raise DatabaseMigrationError(f"Row-count verification failed: {details}")

    return {"source": source_counts, "target": target_counts}


def model_table_names() -> set[str]:
    return set(Base.metadata.tables)
