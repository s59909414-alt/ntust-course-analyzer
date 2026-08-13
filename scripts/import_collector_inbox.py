from __future__ import annotations

import argparse
import sys
from pathlib import Path
from typing import Sequence


ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))

from backend.app.core.config import settings  # noqa: E402
from backend.app.services.collector_inbox import (  # noqa: E402
    CollectorInboxPaths,
    CollectorInboxService,
)


def build_parser() -> argparse.ArgumentParser:
    parser = argparse.ArgumentParser(
        description="Immediately import pending NTUST GPA Collector JSON files in local development."
    )
    parser.add_argument("--inbox-dir", type=Path, default=ROOT / "data" / "collector_inbox")
    parser.add_argument("--processed-dir", type=Path, default=ROOT / "data" / "collector_processed")
    parser.add_argument("--failed-dir", type=Path, default=ROOT / "data" / "collector_failed")
    parser.add_argument("--report-dir", type=Path, default=ROOT / "data" / "import_reports")
    return parser


def main(argv: Sequence[str] | None = None) -> int:
    args = build_parser().parse_args(argv)
    if settings.environment.casefold() != "development":
        print("Collector Inbox CLI is available only when ENVIRONMENT=development.", file=sys.stderr)
        return 2

    service = CollectorInboxService(
        paths=CollectorInboxPaths(
            inbox=args.inbox_dir.resolve(),
            processed=args.processed_dir.resolve(),
            failed=args.failed_dir.resolve(),
            reports=args.report_dir.resolve(),
        )
    )
    results = service.scan_once(force=True)
    if not results:
        print("Collector Inbox: no pending JSON files.")
        return 0

    imported = sum(result["status"] == "success" for result in results)
    duplicates = sum(result["status"] == "already_imported" for result in results)
    failed = sum(result["status"] == "failed" for result in results)
    print(
        f"Collector Inbox complete: imported={imported} "
        f"already_imported={duplicates} failed={failed}"
    )
    return 1 if failed else 0


if __name__ == "__main__":
    raise SystemExit(main())
