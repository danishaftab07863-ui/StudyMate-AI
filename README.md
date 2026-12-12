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

The repository includes a Render Blueprint (`render.yaml`) for a free demo. It serves the frontend and API from one Node web service and uses `/tmp/studymate-data` for account and sync storage.

Render's free service may sleep, and its filesystem is ephemeral; account and cloud-sync data can be lost on restart or redeploy. For durable account storage, use a paid service with a persistent disk and set `DATA_DIR` to that disk's mount path (for example, `/var/data`). Store `AI_API_KEY` as a Render secret only if you want to enable AI. Never commit `.env` files or `backend/data/`.

## Project layout

- `index.html`, `css/`, and `js/` contain the frontend.
- `backend/server.js` is the built-in Node.js HTTP server for static files and API routes.
- `backend/.env.example` documents optional environment variables.
