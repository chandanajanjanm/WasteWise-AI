import hashlib
import sqlite3

import pytest
from fastapi.testclient import TestClient

from app.db import session as db_session
from app.main import app


@pytest.fixture
def client(tmp_path, monkeypatch):
    monkeypatch.setattr(db_session, "DATABASE_PATH", tmp_path / "test-auth.sqlite3")
    with TestClient(app) as test_client:
        yield test_client


def test_register_login_current_user_and_logout(client):
    registration = client.post(
        "/api/v1/auth/register",
        json={
            "email": "Fresh.Manager@example.com",
            "username": "fresh-manager",
            "password": "safe-password-123",
        },
    )

    assert registration.status_code == 201
    assert registration.json()["user"]["email"] == "fresh.manager@example.com"
    assert "httponly" in registration.headers["set-cookie"].lower()
    assert "password" not in registration.json()["user"]
    assert client.get("/api/v1/auth/me").json()["user"]["username"] == "fresh-manager"

    client.post("/api/v1/auth/logout")
    assert client.get("/api/v1/auth/me").status_code == 401

    login = client.post(
        "/api/v1/auth/login",
        json={"email": "FRESH.MANAGER@example.com", "password": "safe-password-123"},
    )
    assert login.status_code == 200
    assert client.get("/api/v1/auth/me").json()["user"]["email"] == "fresh.manager@example.com"

    client.post("/api/v1/auth/logout")
    assert client.get("/api/v1/auth/me").status_code == 401


def test_register_rejects_duplicate_email_or_username(client):
    payload = {
        "email": "duplicate@example.com",
        "username": "produce-team",
        "password": "safe-password-123",
    }
    assert client.post("/api/v1/auth/register", json=payload).status_code == 201

    duplicate_email = {**payload, "email": "DUPLICATE@example.com", "username": "another-team"}
    duplicate_username = {**payload, "email": "another@example.com"}
    assert client.post("/api/v1/auth/register", json=duplicate_email).status_code == 409
    assert client.post("/api/v1/auth/register", json=duplicate_username).status_code == 409


def test_login_rejects_wrong_password(client):
    client.post(
        "/api/v1/auth/register",
        json={
            "email": "login@example.com",
            "username": "login-user",
            "password": "safe-password-123",
        },
    )
    client.post("/api/v1/auth/logout")

    response = client.post(
        "/api/v1/auth/login",
        json={"email": "login@example.com", "password": "wrong-password"},
    )

    assert response.status_code == 401
    assert response.json()["detail"] == "Email or password is incorrect."


def test_database_stores_password_and_session_hashes(client):
    client.post(
        "/api/v1/auth/register",
        json={
            "email": "hashes@example.com",
            "username": "hash-check",
            "password": "safe-password-123",
        },
    )
    database_path = db_session.DATABASE_PATH
    connection = sqlite3.connect(database_path)
    try:
        password_hash = connection.execute(
            "SELECT password_hash FROM users WHERE email = ?",
            ("hashes@example.com",),
        ).fetchone()[0]
        stored_session_token = connection.execute(
            "SELECT token_hash FROM auth_sessions LIMIT 1",
        ).fetchone()[0]
    finally:
        connection.close()

    assert password_hash.startswith("scrypt$")
    assert "safe-password-123" not in password_hash
    assert len(stored_session_token) == 64
    raw_session_token = client.cookies.get("wastewise_session")
    assert raw_session_token is not None
    assert hashlib.sha256(raw_session_token.encode("utf-8")).hexdigest() == stored_session_token
