from sqlalchemy import create_engine, event
from sqlalchemy.orm import DeclarativeBase, sessionmaker
from app.core.config import settings

# Normalizes legacy `postgres://` URLs (used by some PaaS providers) to `postgresql://`
# so SQLAlchemy 2.x can initialize the PostgreSQL driver cleanly.
db_url = settings.DATABASE_URL
if db_url.startswith("postgres://"):
    db_url = db_url.replace("postgres://", "postgresql://", 1)

# SQLite requires `check_same_thread=False` when accessed across FastAPI worker threads.
connect_args = {"check_same_thread": False} if db_url.startswith("sqlite") else {}

# Shared SQLAlchemy engine used for all database queries and migrations.
engine = create_engine(db_url, connect_args=connect_args)

# Enables SQLite foreign key constraints and Write-Ahead Logging (WAL) mode
# for safer concurrent reads and writes during appointment booking.
if db_url.startswith("sqlite"):
    @event.listens_for(engine, "connect")
    def set_sqlite_pragma(dbapi_connection, connection_record):
        cursor = dbapi_connection.cursor()
        cursor.execute("PRAGMA foreign_keys=ON")
        cursor.execute("PRAGMA journal_mode=WAL")
        cursor.close()

# Session factory used to create per-request database sessions.
SessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine)


# Declarative base class inherited by all SQLAlchemy ORM models in app/models/.
class Base(DeclarativeBase):
    pass


# FastAPI dependency that yields a database session for the duration of a request
# and guarantees the session is closed afterward, even if an exception occurs.
def get_db():
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()
