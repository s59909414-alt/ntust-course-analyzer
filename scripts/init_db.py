from pathlib import Path
import sys

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))

from alembic import command  # noqa: E402
from alembic.config import Config  # noqa: E402

config = Config(str(ROOT / "alembic.ini"))
command.upgrade(config, "head")
print("Database migrations are up to date.")
