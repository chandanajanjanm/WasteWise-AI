from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.api.v1.auth import router as auth_router
from app.api.v1.sales import router as sales_router
from app.core.config import APP_ENV, COOKIE_SECURE, FRONTEND_ORIGINS
from app.db.session import initialize_database


app = FastAPI(title="WasteWise API", version="1.0.0")

app.add_middleware(
    CORSMiddleware,
    allow_origins=FRONTEND_ORIGINS,
    allow_credentials=True,
    allow_methods=["GET", "POST", "OPTIONS"],
    allow_headers=["Content-Type"],
)


@app.on_event("startup")
def on_startup() -> None:
    if APP_ENV == "production" and not COOKIE_SECURE:
        raise RuntimeError("AUTH_COOKIE_SECURE must be enabled in production.")
    initialize_database()


@app.get("/health")
def health_check() -> dict[str, str]:
    return {"status": "ok"}


app.include_router(auth_router, prefix="/api/v1")
app.include_router(sales_router, prefix="/api/v1")