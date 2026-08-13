from __future__ import annotations

import getpass
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))

from backend.app.core.admin_security import hash_admin_password  # noqa: E402


password = getpass.getpass("Admin password (12+ characters): ")
confirmation = getpass.getpass("Confirm password: ")
if password != confirmation:
    raise SystemExit("Passwords do not match.")
print(hash_admin_password(password))

