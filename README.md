# PharmacyFlow — Pharmacy Management System

A working pharmacy operations app with a FastAPI REST API, SQLAlchemy 2, PostgreSQL, and a responsive React + TypeScript frontend. Pharmacy records begin empty: add your own suppliers, customers, and medicine batches in the app. No demo records are inserted at startup.

## What’s included

- Staff registration and JWT sign-in; new public accounts are always Staff. The initial Admin is provisioned from backend environment settings.
- Medicine, supplier, and customer create/read/update/delete workflows with search, sorting, filters, validation, and paginated lists.
- Purchases that add stock atomically, and multi-item sales that check expiry and stock, apply discounts/tax, save invoices, and deduct stock atomically.
- Customer purchase history, inventory/low-stock/expiry views, dashboard metrics and charts, date-filtered revenue and purchasing reports, and CSV downloads.
- Print-ready sales invoices, responsive pharmacy-themed screens, clear success/error feedback, and role-based Team access management.
- PostgreSQL relational schema with foreign keys, unique batch/barcode/invoice identifiers, and SQLAlchemy relationships.

## Requirements

- Python 3.11 or later
- Node.js 20 or later and npm
- PostgreSQL 14 or later

## 1. Create a PostgreSQL database

Start PostgreSQL, then create an application user and an empty database. In `psql` as a PostgreSQL administrator:

```sql
CREATE USER pharmacy_app WITH PASSWORD 'use-a-unique-local-password';
CREATE DATABASE pharmacyflow OWNER pharmacy_app;
```

Keep the password private and use the same credentials in the backend `DATABASE_URL`. The API creates its tables when it starts; it does not add pharmacy records.

## 2. Configure and run the backend

From the repository root in PowerShell:

```powershell
cd backend
python -m venv .venv
.\.venv\Scripts\Activate.ps1
python -m pip install --upgrade pip
python -m pip install -r requirements.txt
Copy-Item .env.example .env
```

Edit `backend/.env` before starting the API:

```dotenv
DATABASE_URL=postgresql+psycopg://pharmacy_app:YOUR_DATABASE_PASSWORD@localhost:5432/pharmacyflow
JWT_SECRET_KEY=YOUR_RANDOM_SECRET
ACCESS_TOKEN_EXPIRE_MINUTES=60
FRONTEND_ORIGINS=http://localhost:5173,http://127.0.0.1:5173
BOOTSTRAP_ADMIN_EMAIL=owner@example.com
BOOTSTRAP_ADMIN_PASSWORD=use-a-unique-password-of-at-least-12-characters
BOOTSTRAP_ADMIN_NAME=Pharmacy Administrator
```

Generate a signing secret (run from `backend`):

```powershell
python -c "import secrets; print(secrets.token_urlsafe(48))"
```

Use a unique, long JWT secret and a strong bootstrap password; do not commit `.env`. On first startup, the API creates the configured Admin if that email is not already present. Bootstrap settings do not reset an existing account's password. Leave both `BOOTSTRAP_ADMIN_EMAIL` and `BOOTSTRAP_ADMIN_PASSWORD` unset only if an Admin already exists; setting just one is an error.

Start the backend from the `backend` directory:

```powershell
python -m uvicorn app.main:app --reload
```

The API is at `http://localhost:8000`; interactive API documentation is at `http://localhost:8000/docs`. Configure `FRONTEND_ORIGINS` as a comma-separated allowlist if the frontend uses a different origin.

## 3. Run the frontend

In another terminal, from the repository root:

```powershell
cd frontend
Copy-Item .env.example .env
npm install
npm run dev
```

Open the Vite URL (normally `http://localhost:5173`). `frontend/.env` may set `VITE_API_URL` if the backend is hosted elsewhere; its default is `http://localhost:8000/api`.

Sign in with the bootstrap Admin email/password. Staff can create accounts from the sign-in screen; registrations cannot grant Admin permissions. Admins can promote, deactivate, or restore accounts in **Team access**.

## Entering pharmacy data

The application starts with no medicines, suppliers, customers, purchases, or sales. Sign in as Admin or Staff and add a supplier and medicine batch from their management screens. Record incoming stock in **Purchases**; a completed purchase increases inventory. Record customer sales in **Sales & invoices**; each successful sale checks stock/expiry and reduces inventory in the same database transaction. Medicines can also be entered with an opening quantity when setting up the catalog.

Discounts are amounts in the configured currency and cannot exceed the subtotal. Tax defaults to 0%; the operator can enter the invoice tax rate. Sale line prices are taken from the saved medicine catalog, not trusted from the browser. The interface displays amounts in USD; change `currency` in `frontend/src/components.tsx` if the pharmacy operates in another currency.

## Tests and production build

Backend API tests use an isolated in-memory SQLite database and create their own fixtures; they do not seed or modify a PostgreSQL database:

```powershell
cd backend
.\.venv\Scripts\python.exe -m pytest
```

Build and type-check the frontend:

```powershell
cd frontend
npm run build
```

For production, set strong secrets and a production PostgreSQL URL, serve the frontend build over HTTPS, restrict CORS to the deployed frontend origin, and use managed migrations/backups and least-privilege database credentials. Do not expose the development bootstrap credentials or debug API configuration.

## Project layout

```text
backend/
  app/
    routes/       Authentication, records, transactions, dashboard, reports
    config.py     Environment-backed settings
    database.py   SQLAlchemy engine and session
    models.py     PostgreSQL relational models
    schemas.py    Validated request/response contracts
    security.py   Password hashing and JWT authorization
  tests/          Isolated API behavior tests
frontend/
  src/
    pages/        Dashboard, CRUD, sales, purchases, inventory, reports, team
    api.ts        Axios client and API error messages
    auth.tsx      Session auth context
    styles.css    Responsive PharmacyFlow design system
```
