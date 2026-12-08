import re
import sqlite3
from datetime import datetime, timedelta, timezone

from fastapi import APIRouter, HTTPException, Request, Response, status
from pydantic import BaseModel, EmailStr, Field

from app.core.config import (
    COOKIE_SECURE,
    SESSION_COOKIE_NAME,
    SESSION_TTL_SECONDS,
)
from app.core.security import (
    create_session_token,
    hash_password,
    hash_session_token,
    verify_password,
)
from app.db.session import connect, utc_now


router = APIRouter(prefix="/auth", tags=["authentication"])
USERNAME_PATTERN = re.compile(r"^[A-Za-z0-9._-]{3,24}$")
_DUMMY_PASSWORD_HASH = hash_password("not-a-real-wastewise-password")


class RegisterRequest(BaseModel):
    email: EmailStr
    username: str = Field(min_length=3, max_length=24)
    password: str = Field(min_length=8, max_length=128)


class LoginRequest(BaseModel):
    email: EmailStr
    password: str = Field(min_length=1, max_length=128)


class UserResponse(BaseModel):
    id: int
    email: str
    username: str
    created_at: str


class AuthResponse(BaseModel):
    user: UserResponse


def _user_response(row: sqlite3.Row) -> UserResponse:
    return UserResponse(
        id=row["id"],
        email=row["email"],
        username=row["username"],
        created_at=row["created_at"],
    )


def _set_session_cookie(response: Response, token: str) -> None:
    response.set_cookie(
        key=SESSION_COOKIE_NAME,
        value=token,
        max_age=SESSION_TTL_SECONDS,
        httponly=True,
        secure=COOKIE_SECURE,
        samesite="lax",
        path="/",
    )


def _issue_session(connection: sqlite3.Connection, user_id: int) -> str:
    now = datetime.now(timezone.utc)
    connection.execute(
        "DELETE FROM auth_sessions WHERE expires_at <= ?",
        (now.isoformat(timespec="seconds"),),
    )
    token = create_session_token()
    connection.execute(
        """
        INSERT INTO auth_sessions (token_hash, user_id, expires_at, created_at)
        VALUES (?, ?, ?, ?)
        """,
        (
            hash_session_token(token),
            user_id,
            (now + timedelta(seconds=SESSION_TTL_SECONDS)).isoformat(timespec="seconds"),
            now.isoformat(timespec="seconds"),
        ),
    )
    return token


def _revoke_request_session(connection: sqlite3.Connection, request: Request) -> None:
    token = request.cookies.get(SESSION_COOKIE_NAME)
    if token:
        connection.execute(
            "DELETE FROM auth_sessions WHERE token_hash = ?",
            (hash_session_token(token),),
        )


@router.post("/register", response_model=AuthResponse, status_code=status.HTTP_201_CREATED)
def register(payload: RegisterRequest, response: Response) -> AuthResponse:
    username = payload.username.strip()
    if not USERNAME_PATTERN.fullmatch(username):
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail="Username must be 3–24 characters using letters, numbers, periods, underscores, or hyphens.",
        )

    normalized_email = str(payload.email).strip().lower()
    connection = connect()
    try:
        connection.execute("BEGIN IMMEDIATE")
        existing = connection.execute(
            "SELECT 1 FROM users WHERE email = ? OR username = ? LIMIT 1",
            (normalized_email, username),
        ).fetchone()
        if existing:
            connection.rollback()
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail="That email address or username is already registered.",
            )

        now = utc_now()
        cursor = connection.execute(
            """
            INSERT INTO users (email, username, password_hash, created_at)
            VALUES (?, ?, ?, ?)
            """,
            (normalized_email, username, hash_password(payload.password), now),
        )
        user_id = int(cursor.lastrowid)
        token = _issue_session(connection, user_id)
        row = connection.execute(
            "SELECT id, email, username, created_at FROM users WHERE id = ?",
            (user_id,),
        ).fetchone()
        if row is None:
            raise RuntimeError("Registered account could not be loaded.")
        connection.commit()
    except sqlite3.IntegrityError as error:
        connection.rollback()
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="That email address or username is already registered.",
        ) from error
    finally:
        connection.close()

    _set_session_cookie(response, token)
    return AuthResponse(user=_user_response(row))


@router.post("/login", response_model=AuthResponse)
def login(payload: LoginRequest, request: Request, response: Response) -> AuthResponse:
    normalized_email = str(payload.email).strip().lower()
    connection = connect()
    try:
        row = connection.execute(
            "SELECT id, email, username, password_hash, created_at FROM users WHERE email = ?",
            (normalized_email,),
        ).fetchone()
        stored_hash = row["password_hash"] if row else _DUMMY_PASSWORD_HASH
        if not verify_password(payload.password, stored_hash) or row is None:
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail="Email or password is incorrect.",
            )

        _revoke_request_session(connection, request)
        token = _issue_session(connection, int(row["id"]))
        connection.commit()
        user = _user_response(row)
    finally:
        connection.close()

    _set_session_cookie(response, token)
    return AuthResponse(user=user)


@router.get("/me", response_model=AuthResponse)
def current_user(request: Request) -> AuthResponse:
    token = request.cookies.get(SESSION_COOKIE_NAME)
    if not token:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Not signed in.",
        )

    connection = connect()
    try:
        row = connection.execute(
            """
            SELECT users.id, users.email, users.username, users.created_at
            FROM auth_sessions
            JOIN users ON users.id = auth_sessions.user_id
            WHERE auth_sessions.token_hash = ? AND auth_sessions.expires_at > ?
            """,
            (hash_session_token(token), utc_now()),
        ).fetchone()
    finally:
        connection.close()

    if row is None:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Session is invalid or expired.",
        )
    return AuthResponse(user=_user_response(row))


@router.post("/logout", status_code=status.HTTP_204_NO_CONTENT)
def logout(request: Request, response: Response) -> Response:
    token = request.cookies.get(SESSION_COOKIE_NAME)
    if token:
        connection = connect()
        try:
            connection.execute(
                "DELETE FROM auth_sessions WHERE token_hash = ?",
                (hash_session_token(token),),
            )
            connection.commit()
        finally:
            connection.close()

    response.delete_cookie(
        key=SESSION_COOKIE_NAME,
        path="/",
        httponly=True,
        secure=COOKIE_SECURE,
        samesite="lax",
    )
    response.status_code = status.HTTP_204_NO_CONTENT
    return response