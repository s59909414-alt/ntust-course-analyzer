from __future__ import annotations

import argparse
import json
import sys
from pathlib import Path


ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))

from backend.app.db.session import SessionLocal  # noqa: E402
from backend.app.services.excel_importer import import_semester  # noqa: E402


def main() -> int:
    parser = argparse.ArgumentParser(description="匯入一個學期的課程 Excel")
    parser.add_argument("--file", required=True, help="Excel 檔案路徑")
    parser.add_argument("--semester", required=True, help="學期，例如 115-1")
    parser.add_argument("--replace", action="store_true", help="取代同學期 Course Offering")
    args = parser.parse_args()
    with SessionLocal() as db:
        try:
            report = import_semester(db, args.file, args.semester, args.replace)
        except Exception as exc:
            db.rollback()
            print(f"Semester Import Failed: {exc}", file=sys.stderr)
            return 1
    schools = report["schools"]
    print("Semester Import Complete")
    print(f"Semester: {report['semester']}")
    print(f"Source file: {report['source_file']}")
    print(f"Rows read: {report['rows_read']}")
    print(f"Valid offerings: {report['valid_offerings']}")
    print(f"Invalid rows: {report['invalid_rows']}")
    print(f"NTUST: {schools['NTUST']}")
    print(f"NTU: {schools['NTU']}")
    print(f"NTNU: {schools['NTNU']}")
    print(f"Other / Unknown: {schools['OTHER'] + schools['UNKNOWN']}")
    print(f"Unique instructors: {report['unique_instructors']}")
    print(f"Unique course identities: {report['unique_course_identities']}")
    print(f"Inserted: {report['inserted']}  Updated: {report['updated']}  Skipped: {report['skipped']}")
    print(f"Errors: {report['errors']}")
    print(f"Report: {report['report_path']}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
