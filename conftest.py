# ==========================================
#  ROOT CONFTEST - Set test env before any imports
# ==========================================

import os

# Must run before any app imports (e.g. from test_schemas importing app.schemas)
# Use file-based SQLite so lifespan and requests share the same DB
os.environ.setdefault("TESTING", "1")
os.environ.setdefault(
    "TEST_DATABASE_URL",
    "sqlite+aiosqlite:///./test.db",
)
