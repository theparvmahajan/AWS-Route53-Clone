import os
from pathlib import Path

from sqlalchemy import create_engine
from sqlalchemy.orm import declarative_base, sessionmaker

Path("data").mkdir(exist_ok=True)
engine = create_engine(
    os.getenv("DATABASE_URL", "sqlite:///./data/app.db"),
    connect_args={"check_same_thread": False},
)
SessionLocal = sessionmaker(bind=engine, autoflush=False)
Base = declarative_base()


def get_db():
    with SessionLocal() as db:
        yield db
