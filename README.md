# cohort-10-mern-17006-muhammad

Cohort 10 — MERN (NodeJS+ReactJS) assignment for Muhammad Sufyan Siddiqui.

A MERN notes app with account registration and login, a rich-text note editor, search, JSON import/export, and per-user note isolation.

## Backend notes API

Imports are limited to 500 notes per request, and exports stream results rather
than loading every note into memory. Import `batchId` values are idempotent for
90 days; MongoDB removes expired replay records asynchronously. Authentication
routes retain rate limiting to help protect login and registration.

Before deploying the notes API over a database that has the legacy unique note
import-batch index, take a database backup. Startup replaces that index with a
non-unique lookup index; rolling back to code that expects the old index may
require restoring the backup.

## Run locally

1. Install Node.js and make MongoDB available.
2. Configure `backend/.env` with `MONGODB_URI` and a random 64-character hexadecimal `JWT_SECRET`.
3. In one terminal:

   ```powershell
   cd backend
   npm install
   npm run dev
   ```

4. In another terminal:

   ```powershell
   cd frontend
   npm install
   npm run dev
   ```

5. Open <http://localhost:5173>. The Vite dev server proxies `/api` requests to the backend on port 5000.

The backend build can be checked with `npm run build` from `backend`; the frontend build and lint commands are `npm run build` and `npm run lint` from `frontend`.
