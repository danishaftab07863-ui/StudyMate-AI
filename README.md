# StudyMate AI

StudyMate AI is a browser-based study planner with an optional Node.js backend for account, sync, and AI features.

## Run locally

Start the backend from the project root:

```powershell
cd backend
npm start
```

Open `http://127.0.0.1:5000`. To serve the frontend separately during development, use a local static server on port 5500 or 5173; the backend allows those local origins by default.

## Optional AI configuration

Copy `backend/.env.example` to `backend/.env` and set `AI_API_KEY`. Keep provider credentials on the server and never put them in frontend files. AI provider usage may incur charges.

## Render deployment

The backend serves the frontend and API from one Node web service. Set `NODE_ENV=production` and `DATA_DIR` to the mounted persistent disk path (for example, `/var/data`) so account and sync data survive restarts. Store `AI_API_KEY` as a Render secret only if you want to enable AI.

Render's free web service does not provide a persistent disk; account and cloud-sync data stored on its local filesystem can be lost when the service restarts or redeploys. Use a paid service with a persistent disk for durable account storage. Never commit `.env` files or `backend/data/`.

## Project layout

- `index.html`, `css/`, and `js/` contain the frontend.
- `backend/server.js` is the built-in Node.js HTTP server for static files and API routes.
- `backend/.env.example` documents optional environment variables.
