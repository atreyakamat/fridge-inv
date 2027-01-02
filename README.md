# LabVault — Laboratory Fridge & Sample Storage Management System

A clean, modular, local-first web application for tracking laboratory fridges, fixed physical storage hierarchies (`Fridge → Unit → Tray → Box`), sample batches, responsible users, occupancy status, search, reports, and append-only audit activity.

> **The app now runs on Supabase, with no server.** Setup is in [`supabase/README.md`](supabase/README.md). The FastAPI and Docker sections below describe the previous self-hosted version.

## Technology Stack

- **Frontend:** React 19 + TypeScript + Vite + Tailwind CSS v4 + Lucide React
- **Backend:** Python 3.12 + FastAPI + SQLAlchemy 2.0 + Pydantic v2 + Alembic
- **Database:** PostgreSQL 16
- **Authentication:** JWT bearer tokens + `bcrypt` password hashing + Role-Based Access Control (`ADMIN`, `LAB_USER`, `VIEWER`)
- **Deployment:** Docker Compose (local server, zero cloud or paid dependencies)

## Fixed Physical Storage Architecture

Every fridge automatically generates the following fixed hierarchy inside a database transaction:

- **25 Units** arranged in a 5 × 5 grid (`A1`–`E5`)
- **4 Trays** per unit (`T1`–`T4`)
- **4 Sample Boxes** per tray (`B1`–`B4`)

Capacity per fridge: **25 units · 100 trays · 400 boxes**  
Initial 3 fridges (`F01`, `F02`, `F03`): **75 units · 300 trays · 1,200 boxes**

Every location has a globally unique identifier, e.g. `F01-A3-T2-B4` (`Fridge 01 → Unit A3 → Tray 2 → Box 4`).

## Occupancy & Accountability

Box statuses are strictly calculated from active sample batches and manual reservation/service states:

- **Grey (`EMPTY`):** No active sample batches.
- **Green (`OCCUPIED`):** Contains one or more active sample batches (regardless of who is logged in).
- **Blue (`RESERVED`):** Set aside for future use.
- **Red (`UNAVAILABLE`):** Temporarily out of service.

Accountability maintains two distinct concepts:
1. **Box Responsible User(s):** One or more users assigned to the physical box (`box_responsibilities`).
2. **Sample Batch Added By / Responsible:** The user who registered each sample batch (`sample_batches.added_by_id`) and optional batch owner (`sample_batches.responsible_user_id`).

## First-Time Setup Wizard & Safe Reset

On a fresh database with no administrator account (`AUTO_BOOTSTRAP_ADMIN=false` by default in production), opening LabVault launches an **8-stage First-Time Setup Wizard**:

1. **Welcome to LabVault**
2. **Create First Administrator** (password strength meter, visibility toggle, locked atomically on the backend with a PostgreSQL advisory lock)
3. **Configure Laboratory** (name, code, department, institution, physical location, contact email, description)
4. **Create Laboratory Users** (stage multiple `ADMIN`, `MEMBER`, `LAB_USER`, or `VIEWER` accounts; edit/remove or skip)
5. **Register Fridges** (custom or 1-click `F01`–`F03` preset; unlimited future fridges supported)
6. **Generate Storage Structure** (transactional auto-generation of 25 units, 100 trays, and 400 `EMPTY` boxes per fridge)
7. **Review Configuration**
8. **Complete Setup** → redirects straight to the redesigned Dashboard with live 3D storage preview

### Interactive 3D Storage Experience (Three.js + React Three Fiber)

- **Dashboard right-hand 3D preview panel** showing the selected real fridge, occupancy indicators, and **Open 3D Storage Explorer**.
- **Dedicated 3D Storage Explorer (`/storage-3d`)**: two-column layout with synchronized 2D grid navigation + selected object details on the left and a large interactive WebGL 3D freezer on the right (`Fridge → 25 Units → 4 Trays → 4 Boxes`, orbit/zoom/pan/reset, door animation, fullscreen toggle, and automatic 2D fallback if WebGL is unavailable).
- **Right-corner docked 3D viewer** across secondary pages (Boxes, Samples, Users, etc.) synced to the current route.

### Safe Reset Back to Fresh Setup State

`scripts/reset-to-fresh-setup.sh` **always creates a gzipped PostgreSQL backup first** inside `./backups/` and requires typing `RESET LABVAULT` before truncating tables:

```bash
./scripts/reset-to-fresh-setup.sh
```

Never run a reset on a production database without verifying the backup archive first.

## Production Docker Deployment (Recommended)

`docker-compose.yml` is hardened for local-server production use:

- **Internal-only database & API:** PostgreSQL (`db`) and FastAPI (`backend`) are NOT exposed to the host network — only the Nginx reverse proxy (`frontend`) publishes `APP_PORT` (default `8080`).
- **Non-root backend container:** Multi-stage Python 3.12 build running as user `labvault` (`uid 10001`) with configurable `UVICORN_WORKERS` (default `2`).
- **Hardened Nginx proxy:** Security headers, gzip compression, immutable asset caching, `no-store` SPA entry HTML, `server_tokens off`, and `/healthz` check.
- **Secret validation:** Production mode refuses to boot with a placeholder or short `SECRET_KEY`.
- **Log rotation & healthchecks:** Configured on all three containers with `restart: unless-stopped`.
- **API docs & demo login hints:** Disabled by default in production (`ENABLE_API_DOCS=false`, `SHOW_DEMO_LOGIN_HINTS=false`).

### 1. Generate production environment file

```bash
./scripts/generate-env.sh
```

This creates `.env` (chmod `600`, gitignored) with cryptographically random `POSTGRES_PASSWORD`, `SECRET_KEY`, and initial `ADMIN_PASSWORD` (printed once to your terminal). Or copy `.env.example` to `.env` and fill in your own secrets.

### 2. Build and start

```bash
docker compose up --build -d
```

- **Web App:** `http://localhost:8080` (or `http://<server-ip>:${APP_PORT}`)
- **Check status:** `docker compose ps`
- **View logs:** `docker compose logs -f`

### 3. Back up PostgreSQL

```bash
./scripts/backup-db.sh
```

Saves a timestamped gzipped dump to `./backups/labvault_YYYYMMDD_HHMMSS.sql.gz`.

### 4. Stop services

```bash
docker compose down
```

### Optional: Development Mode with Docker

To expose Postgres (`127.0.0.1:5432`) and FastAPI (`127.0.0.1:8000`), enable `/api/docs`, seed demo data, and show demo login quick-fill buttons:

```bash
docker compose -f docker-compose.yml -f docker-compose.dev.yml up --build
```

## Default Credentials (Synthetic Demo Data)

> Change these passwords immediately before using in a real laboratory environment. To start with a blank database without demo records, set `SEED_DEMO_DATA=false` in `.env`.

| Role | Username | Password |
| :--- | :--- | :--- |
| Administrator | `admin` | `AdminLab@2026` |
| Lab User | `dr.maya` | `LabUser@2026` |
| Lab User | `liam.chen` | `LabUser@2026` |
| Lab User | `sofia.rivera` | `LabUser@2026` |
| Viewer (Read-only) | `viewer` | `Viewer@2026` |

## Initial Administrator Bootstrap Instructions

When running outside Docker Compose (or manually re-running bootstrap):

```bash
cd backend
alembic upgrade head
python -m app.scripts.bootstrap_admin
```

The script reads `ADMIN_USERNAME`, `ADMIN_EMAIL`, `ADMIN_FULL_NAME`, and `ADMIN_PASSWORD` from the environment (or `.env`) and creates the administrator account idempotently if no admin exists yet.

To seed synthetic demonstration data manually:

```bash
python -m app.scripts.seed_demo
```

Administrators can safely reset demonstration data (`is_demo=true`) from **Settings → Demonstration Data Controls** by typing `RESET`. Non-demo users, fridges, and sample records are preserved.

## Local Development (Without Docker for App Servers)

### Backend
```bash
cd backend
uv venv --python 3.12 .venv
source .venv/bin/activate
uv pip install -r requirements.txt
export DATABASE_URL=postgresql+psycopg://labvault:labvault_local_dev_password@localhost:5432/labvault
alembic upgrade head
python -m app.scripts.bootstrap_admin
python -m app.scripts.seed_demo
uvicorn app.main:app --reload --port 8000
```

### Frontend
```bash
cd frontend
npm install
npm run dev
```
Open http://localhost:5173 (Vite proxies `/api` requests to `http://127.0.0.1:8000`).

## Automated Tests

Run the backend test suite with `pytest`:

```bash
cd backend
.venv/bin/pytest -v
```

Covered scenarios:
- Automatic fridge structure generation (25 units, 100 trays, 400 boxes; 3 fridges = 75/300/1,200)
- Database uniqueness constraints on fridge codes and location identifiers
- Empty vs. occupied status transitions and occupancy recalculation
- Multiple sample batches per box and overlapping serial range detection
- Responsible user vs. `added_by` separation and multi-user box assignment
- Atomic box content movement and single batch transfers
- Role-based permission enforcement (`ADMIN` vs. `LAB_USER` vs. `VIEWER`)
- Preventing archiving of fridges containing active samples
- Global search (including text-based serial range matching) and append-only activity log

## Project Structure

```
.
├── backend/
│   ├── alembic/               # Schema migrations
│   ├── app/
│   │   ├── api/routes/        # Modular FastAPI routers
│   │   ├── core/              # Settings, security (bcrypt/JWT), RBAC deps
│   │   ├── db/                # SQLAlchemy base & session
│   │   ├── models/            # Relational ORM models
│   │   ├── schemas/           # Pydantic v2 request/response schemas
│   │   ├── scripts/           # Admin bootstrap & demo seeding CLI
│   │   └── services/          # Storage hierarchy, serial overlap, audit log, seed
│   └── tests/                 # Automated pytest suite
├── frontend/
│   └── src/
│       ├── api/               # Fetch API client & CSV downloads
│       ├── components/        # Sidebar, TopBar, Global Search, UI primitives
│       ├── context/           # AuthContext & ToastContext
│       ├── pages/             # Route-level pages for all 9 modules
│       └── types/             # Shared TypeScript interfaces
├── docker-compose.yml
└── .env.example
```

## App updates

The Android app has its own screens; the browser and PWA keep the web layout. Add `?app=1` to the web address to preview the app screens.

Every build of `main` is published under Releases. An installed app downloads the new screens and applies them the next time it is closed. A new APK is needed only when `NATIVE_VERSION` in `frontend/src/updates.ts` goes up.

Optional: `node scripts/make-signing-key.mjs` (needs Java and the GitHub CLI) gives every APK the same key, so a new APK installs over the old one. Back up the `labvault-signing` folder it creates.
