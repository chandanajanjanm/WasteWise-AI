# WasteWise AI

WasteWise includes a local FastAPI service with SQLite-backed accounts and
server-side sessions, plus a date-filtered sales history API.

## Run the app locally

Install the backend dependencies and start the API:

```powershell
cd backend
py -m pip install -r requirements.txt
py -m uvicorn app.main:app --reload --host 127.0.0.1 --port 8000
```

In a second terminal, start the frontend:

```powershell
cd frontend
npm install
npm run dev
```

The Vite development server proxies `/api` requests to `http://127.0.0.1:8000`.
Accounts are created with `POST /api/v1/auth/register`, signed in with
`POST /api/v1/auth/login`, checked with `GET /api/v1/auth/me`, and signed out
with `POST /api/v1/auth/logout`. The SQLite database is created at
`backend/data/wastewise.sqlite3` by default and is excluded from version control.

Sales history is available at `GET /api/v1/sales?date=YYYY-MM-DD`. It reads the
daily product sales dataset in `ml/data/raw/perishable_inventory.csv` and
returns product quantities, revenue, and daily totals. The dataset currently
covers April 1 through September 27, 2026; it contains daily product totals,
not individual transaction records.

Run the backend tests with:

```powershell
cd backend
py -m pip install -r requirements-dev.txt
py -m pytest
```

## Authentication deployment settings

Copy `backend/.env.example` to `backend/.env` and set:

- `AUTH_DATABASE_PATH` to a persistent SQLite file location.
- `FRONTEND_ORIGINS` to the exact frontend origins allowed to use the API.
- `AUTH_COOKIE_SECURE=true` when serving over HTTPS.
- `WASTEWISE_ENV=production` for deployment; production startup refuses to run
  with insecure session cookies.

Passwords are stored using salted scrypt hashes. The browser receives only an
HttpOnly, SameSite=Lax session cookie; the database stores a hash of each random
session token. Use HTTPS in production. Password-reset and email-verification
flows are not yet included. If the API is not reverse-proxied under the
frontend’s origin in production, set `VITE_API_BASE_URL` to its API base URL
when building the frontend.