# Notes App (`cohort-10-mern-17006-muhammad`)

Cohort 10 — MERN (TypeScript, MongoDB, Express, React, Node.js) assignment for Muhammad Sufyan Siddiqui.

A full-stack notes application with JWT authentication, a TipTap rich-text editor, debounced search, paginated note loading, JSON export/import with idempotent batch tracking, HTML sanitization, and per-user note isolation.

## Tech stack

- **Backend:** Node.js, TypeScript, Express 5, Mongoose 9 (MongoDB), `jsonwebtoken`, `bcryptjs`, Joi, `sanitize-html`, Helmet, CORS, `express-rate-limit`, Pino
- **Frontend:** React 19, TypeScript, Vite 8, React Router DOM 7, Axios, TipTap 3, DOMPurify, Lucide React
- **Testing & Quality:** Mocha, Chai, Sinon, Supertest, `c8` (backend); Jest, React Testing Library, `oxlint` (frontend); SonarCloud (`sonar-project.properties`)

## Setup steps

1. Install Node.js and npm, and have a MongoDB **replica set or sharded cluster** available (MongoDB Atlas or a local replica set; standalone MongoDB does not support the transactions used by JSON import). For a local single-node replica set, start `mongod` with `--replSet rs0` and run `rs.initiate()` once in `mongosh`.
2. Install dependencies for both packages:

   ```powershell
   cd backend
   npm ci
   cd ../frontend
   npm ci
   ```

3. Create `backend/.env` from `backend/.env.example` (`.env` is gitignored; `backend/.env.example` is tracked):

   ```powershell
   Copy-Item backend/.env.example backend/.env
   ```

4. Update `backend/.env` with your `MONGODB_URI` and a unique 64-character hexadecimal `JWT_SECRET`:

   ```powershell
   node -e "console.log(require('node:crypto').randomBytes(32).toString('hex'))"
   ```

No frontend `.env` file is required for local development; Vite proxies `/api` requests to `http://localhost:5000`.

## Environment variables (`backend/.env`)

| Variable | Required | Default | Description |
| --- | --- | --- | --- |
| `PORT` | No | `5000` | Port the Express server listens on |
| `NODE_ENV` | No | — | Set to `development` for pretty-printed Pino logs |
| `LOG_LEVEL` | No | `info` | Pino log level (`fatal`, `error`, `warn`, `info`, `debug`, `trace`) |
| `CORS_ORIGIN` | No | `http://localhost:5173` | Allowed frontend origin for CORS |
| `MONGODB_URI` | Yes | — | MongoDB connection string |
| `JWT_SECRET` | Yes | — | 32 random bytes encoded as 64 hex characters (must not be the example placeholder) |
| `JWT_EXPIRES_IN` | No | `1d` | JWT token lifetime accepted by `jsonwebtoken` |

## Run commands

### Backend (`cd backend`)

- `npm run dev` — Start the development server with `tsx watch src/server.ts` on port `5000`
- `npm run typecheck` — Run strict TypeScript typechecking (`tsc --noEmit`)
- `npm run build` — Compile TypeScript output to `backend/dist`
- `npm run start` — Start the compiled production server (`node dist/server.js`)

### Frontend (`cd frontend`)

- `npm run dev` — Start the Vite dev server (open the local URL printed by Vite)
- `npm run build` — Run `tsc -b && vite build`
- `npm run lint` — Run `oxlint`
- `npm run preview` — Preview the production Vite build locally

Open the URL printed by Vite after starting both dev servers.

## API endpoints

All `/api/notes` endpoints and `GET /api/auth/me` require `Authorization: Bearer <token>`.

| Method & Path | Auth | Description |
| --- | --- | --- |
| `GET /api/health` | Public | Health check (`{ "status": "ok" }`) |
| `POST /api/auth/register` | Public (rate-limited) | Register an account (`name`, `email`, `password`) |
| `POST /api/auth/login` | Public (rate-limited) | Authenticate and receive `{ user, token }` |
| `GET /api/auth/me` | Bearer JWT (rate-limited) | Return the authenticated user's profile |
| `GET /api/notes` | Bearer JWT | List/search user notes (`?q=`, `?page=`, `?limit=` up to 500, default 100) |
| `POST /api/notes` | Bearer JWT | Create a note (`title`, `content`; HTML sanitized server-side) |
| `GET /api/notes/:id` | Bearer JWT | Get a single note owned by the authenticated user |
| `PUT /api/notes/:id` | Bearer JWT | Update a note owned by the authenticated user |
| `DELETE /api/notes/:id` | Bearer JWT | Delete a note owned by the authenticated user (`204 No Content`) |
| `GET /api/notes/export` | Bearer JWT | Stream all user notes as JSON (`complete: true` on completion) |
| `POST /api/notes/import` | Bearer JWT | Bulk import up to 500 notes per request (`notes`, optional `batchId`) |

### Backend notes API safeguards & deployment note

Imports are limited to 500 notes per request (with a 1 MiB Express JSON body limit), and exports stream results rather than loading every note into memory. Import `batchId` values are idempotent for 90 days; MongoDB removes expired replay records asynchronously. Authentication routes retain rate limiting (100 requests per 15 minutes) to help protect login, registration, and profile lookups.

Before deploying the notes API over a database that has the legacy unique note import-batch index, take a database backup. Startup replaces that index with a non-unique lookup index (`note_user_import_batch_lookup`); rolling back to code that expects the old index may require restoring the backup.

## Testing and SonarQube

### Run tests & coverage

Backend (`cd backend`):

```powershell
npm test
npm run coverage
```

Frontend (`cd frontend`):

```powershell
npm test
npm run test:coverage
```

Both coverage scripts generate `lcov.info` files (`backend/coverage/lcov.info` and `frontend/coverage/lcov.info`) with repository-root-relative POSIX `SF:` paths ready for SonarCloud.

### Run SonarQube / SonarCloud scan

SonarCloud configuration lives in [sonar-project.properties](sonar-project.properties). Generate both coverage reports first, then run the scanner from the repository root:

```powershell
$env:SONAR_TOKEN="YOUR_TOKEN"
npx --yes sonarqube-scanner
```

## SonarQube / SonarCloud Results

Public project dashboard: [SonarCloud — Notes App](https://sonarcloud.io/project/overview?id=sufyan005_cohort-10-mern-17006-muhammad)

- **Quality Gate:** Passed (`OK`)
- **Issues:** `0` open issues (`0` bugs, `0` vulnerabilities, `0` code smells, `0` security hotspots)
- **Coverage:** `75.3%` overall (`80.0%` on new code)
- **Duplications:** `0.0%` across `4,901` lines of code

### Project Overview

![SonarCloud Project Overview](.github/screenshots/sonarqube-overview.png)

### Quality Gate & Overall Summary

![SonarCloud Quality Gate Summary](.github/screenshots/sonarqube-quality-gate.png)

### Issues

![SonarCloud Zero Open Issues](.github/screenshots/sonarqube-issues.png)

### Coverage Measures

![SonarCloud Code Coverage Measures](.github/screenshots/sonarqube-coverage.png)
