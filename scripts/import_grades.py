from __future__ import annotations

import argparse
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))

from backend.app.db.session import SessionLocal  # noqa: E402
from backend.app.services.grade_importer import import_grade_file  # noqa: E402


def main() -> int:
    parser = argparse.ArgumentParser(description="匯入歷史 GPA CSV / JSON")
    parser.add_argument("--file", required=True)
    args = parser.parse_args()
    with SessionLocal() as db:
        result = import_grade_file(db, args.file)
    print(f"Rows: {result['rows']}  Inserted: {result['inserted']}  Errors: {len(result['errors'])}")
    for error in result["errors"]:
        print(error)
    return 0 if not result["errors"] else 1


if __name__ == "__main__":
    raise SystemExit(main())
