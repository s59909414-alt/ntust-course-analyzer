from __future__ import annotations

import argparse
import json
import sys
from pathlib import Path
from typing import Sequence


ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))

from backend.app.core.config import settings  # noqa: E402
from backend.app.db.session import SessionLocal  # noqa: E402
from backend.app.services.collector_queue import generate_collector_queue  # noqa: E402
from backend.app.utils.semester import display_semester, parse_semester  # noqa: E402


def build_parser() -> argparse.ArgumentParser:
    parser = argparse.ArgumentParser(
        description="Generate an NTUST GPA Collector Queue from the development database."
    )
    parser.add_argument("--semester", required=True, help="Semester, for example 115-1 or 1151")
    parser.add_argument(
        "--output-dir",
        type=Path,
        default=ROOT / "data" / "collector_queues",
        help=argparse.SUPPRESS,
    )
    return parser


def main(argv: Sequence[str] | None = None) -> int:
    args = build_parser().parse_args(argv)
    if settings.environment.casefold() != "development":
        print("Collector Queue CLI is available only when ENVIRONMENT=development.", file=sys.stderr)
        return 2

    try:
        canonical = parse_semester(args.semester)
        with SessionLocal() as db:
            queue = generate_collector_queue(db, canonical)
    except ValueError as exc:
        print(f"Collector Queue Failed: {exc}", file=sys.stderr)
        return 1

    output_dir = args.output_dir.resolve()
    output_dir.mkdir(parents=True, exist_ok=True)
    output_path = output_dir / f"ntust-collector-queue-{canonical}.json"
    output_path.write_text(json.dumps(queue, ensure_ascii=False, indent=2), encoding="utf-8")

    try:
        display_path = output_path.relative_to(ROOT).as_posix()
    except ValueError:
        display_path = str(output_path)
    print("Collector Queue Generated")
    print()
    print(f"Semester: {display_semester(canonical)}")
    print(f"Course Offerings: {queue['course_offerings']}")
    print(f"NTUST Offerings: {queue['ntust_offerings']}")
    print(f"Unique NTUST Course Codes: {queue['unique_ntust_course_codes']}")
    print()
    print("Output:")
    print(display_path)
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
