from contextlib import asynccontextmanager

from fastapi import FastAPI

from . import auth, records, zones
from .database import Base, SessionLocal, engine
from .seed import seed


@asynccontextmanager
async def lifespan(_: FastAPI):
    Base.metadata.create_all(engine)
    with SessionLocal() as db:
        seed(db)
    yield


app = FastAPI(title="AWS Route 53 Clone API", lifespan=lifespan)
for module in (auth, zones, records):
    app.include_router(module.router)


@app.get("/health")
def health():
    return {"status": "ok"}
