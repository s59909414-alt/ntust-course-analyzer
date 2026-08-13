from __future__ import annotations

import argparse
import asyncio
import json
import sys
from dataclasses import asdict
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))

from backend.app.core.config import settings  # noqa: E402
from backend.app.db.models import SyncJob  # noqa: E402
from backend.app.db.session import SessionLocal  # noqa: E402
from backend.app.providers.grades.myntust import MyNTUSTAccessDenied  # noqa: E402
from backend.app.services.grade_sync import build_sync_plan, sync_myntust  # noqa: E402


def parse_args() -> argparse.Namespace:
    parser = argparse.ArgumentParser(description="Synchronize NTUST GPA history from the public myNTUST API.")
    parser.add_argument("--semester", help="Imported target semester whose NTUST course codes will be scanned.")
    parser.add_argument("--course-code", help="Limit the run to one exact NTUST course code.")
    parser.add_argument("--min-semester", default=str(settings.myntust_min_semester))
    parser.add_argument("--max-semester")
    parser.add_argument("--force", action="store_true", help="Fetch and update records that already exist.")
    parser.add_argument("--dry-run", action="store_true", help="Print the request plan without calling myNTUST.")
    args = parser.parse_args()
    if not args.semester and not args.course_code:
        parser.error("provide --semester or --course-code")
    if not args.max_semester:
        if args.semester:
            args.max_semester = args.semester
        else:
            parser.error("--max-semester is required when --semester is omitted")
    return args


async def main() -> int:
    args = parse_args()
    with SessionLocal() as db:
        plan = build_sync_plan(
            db,
            target_semester=args.semester,
            min_semester=args.min_semester,
            max_semester=args.max_semester,
            course_code=args.course_code,
            force=args.force,
        )
        print(json.dumps({"plan": asdict(plan)}, ensure_ascii=False, indent=2))
        if plan.course_count == 0:
            print("No matching NTUST course codes were found in the imported offerings.")
            return 2
        if args.dry_run:
            return 0

        job = SyncJob(status="pending", errors=[])
        db.add(job)
        db.commit()
        db.refresh(job)
        print(f"SyncJob #{job.id}")
        try:
            summary = await sync_myntust(
                db,
                target_semester=args.semester,
                min_semester=args.min_semester,
                max_semester=args.max_semester,
                course_code=args.course_code,
                force=args.force,
                job=job,
                progress=print,
            )
        except MyNTUSTAccessDenied as exc:
            print(f"Fatal access error; synchronization stopped: {exc}", file=sys.stderr)
            return 3
        print(json.dumps(asdict(summary), ensure_ascii=False, indent=2))
        return 1 if summary.failed else 0


if __name__ == "__main__":
    raise SystemExit(asyncio.run(main()))
