import os
from pathlib import Path

from dotenv import load_dotenv

BACKEND_DIR = Path(__file__).resolve().parents[2]
load_dotenv(BACKEND_DIR / ".env")


def _as_bool(value: str | None, default: bool = False) -> bool:
    if value is None:
        return default
    return value.strip().lower() in {"1", "true", "yes", "on"}


APP_ENV = os.getenv("WASTEWISE_ENV", "development").strip().lower()
DATABASE_PATH = Path(
    os.getenv("AUTH_DATABASE_PATH", str(BACKEND_DIR / "data" / "wastewise.sqlite3"))
).expanduser()
if not DATABASE_PATH.is_absolute():
    DATABASE_PATH = BACKEND_DIR / DATABASE_PATH
COOKIE_SECURE = _as_bool(os.getenv("AUTH_COOKIE_SECURE"))
SESSION_COOKIE_NAME = "wastewise_session"
SESSION_TTL_SECONDS = 60 * 60 * 24 * 7
FRONTEND_ORIGINS = [
    origin.strip()
    for origin in os.getenv(
        "FRONTEND_ORIGINS",
        "http://localhost:5173,http://127.0.0.1:5173",
    ).split(",")
    if origin.strip()
]