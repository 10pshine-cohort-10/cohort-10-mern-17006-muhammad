# Notes

A MERN notes app with account registration and login, a rich-text note editor, search, JSON import/export, and per-user note isolation.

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
