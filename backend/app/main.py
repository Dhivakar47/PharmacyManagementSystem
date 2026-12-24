from contextlib import asynccontextmanager
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.config import settings
from app.database import Base, SessionLocal, engine
from app.models import User
from app.routes import auth, operations, reports, resources
from app.security import hash_password


@asynccontextmanager
async def lifespan(_: FastAPI):
    Base.metadata.create_all(bind=engine)
    if bool(settings.bootstrap_admin_email) != bool(settings.bootstrap_admin_password):
        raise RuntimeError("Set both BOOTSTRAP_ADMIN_EMAIL and BOOTSTRAP_ADMIN_PASSWORD, or leave both unset")
    with SessionLocal() as db:
        if settings.bootstrap_admin_email and settings.bootstrap_admin_password:
            email = settings.bootstrap_admin_email.strip().lower()
            admin = db.query(User).filter(User.email == email).first()
            if admin is None:
                if len(settings.bootstrap_admin_password) < 12:
                    raise RuntimeError("BOOTSTRAP_ADMIN_PASSWORD must contain at least 12 characters")
                db.add(User(
                    full_name=settings.bootstrap_admin_name,
                    email=email,
                    hashed_password=hash_password(settings.bootstrap_admin_password),
                    role="admin",
                ))
                db.commit()
    yield


app = FastAPI(title="PharmacyFlow API", version="1.0.0", lifespan=lifespan)
app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origins,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(auth.router)
app.include_router(resources.router)
app.include_router(operations.router)
app.include_router(reports.router)


@app.get("/api/health", tags=["system"])
def health():
    return {"status": "ok"}


@app.get("/", include_in_schema=False)
def root():
    return {"name": "PharmacyFlow API", "docs": "/docs"}
