from __future__ import annotations

import argparse
import os
import sys
from pathlib import Path
from typing import Sequence

from sqlalchemy import create_engine
from sqlalchemy.exc import SQLAlchemyError


ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))

from backend.app.services.database_migration import (  # noqa: E402
    MIGRATION_TABLES,
    DatabaseMigrationError,
    migrate_database,
    normalize_postgres_url,
    sqlite_engine,
)


def build_parser() -> argparse.ArgumentParser:
    parser = argparse.ArgumentParser(
        description="Copy the NTUST Course Analyzer SQLite data into an Alembic-initialized PostgreSQL database."
    )
    parser.add_argument("--source", required=True, type=Path, help="Source SQLite file; it is never modified")
    parser.add_argument(
        "--target-env",
        default="DATABASE_URL",
        help="Environment variable containing the target PostgreSQL URL (default: DATABASE_URL)",
    )
    parser.add_argument(
        "--force",
        action="store_true",
        help="Delete existing target application rows before copying; never changes the SQLite source",
    )
    return parser


def main(argv: Sequence[str] | None = None) -> int:
    args = build_parser().parse_args(argv)
    target_value = os.environ.get(args.target_env, "").strip()
    if not target_value:
        print(f"Migration Failed: environment variable {args.target_env} is empty", file=sys.stderr)
        return 2

    source = target = None
    try:
        target_url = normalize_postgres_url(target_value)
        source = sqlite_engine(args.source)
        target = create_engine(target_url, pool_pre_ping=True)
        result = migrate_database(source, target, force=args.force)
    except (DatabaseMigrationError, SQLAlchemyError) as exc:
        print(f"Migration Failed: {exc}", file=sys.stderr)
        return 1
    finally:
        if source is not None:
            source.dispose()
        if target is not None:
            target.dispose()

    print("SQLite to PostgreSQL Migration Complete")
    print()
    print(f"{'Table':<24} {'SQLite rows':>12} {'PostgreSQL rows':>16}")
    print(f"{'-' * 24} {'-' * 12} {'-' * 16}")
    for table_name in MIGRATION_TABLES:
        print(f"{table_name:<24} {result['source'][table_name]:>12} {result['target'][table_name]:>16}")
    print()
    print("Verification: all table row counts match")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
