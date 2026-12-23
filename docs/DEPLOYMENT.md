# Infera Deployment Guide

Infera is a two-service application:
- **`client/`** — React 18 + Vite static frontend
- **`server/`** — Express API (Node.js 18+) calling Google Gemini with `GEMINI_API_KEY`

> **Security note:** `GEMINI_API_KEY` must live **only** in the backend environment. Never put it in `VITE_*` variables or frontend code.

---

## Environment Variables

### Backend (`server/.env.example`)
| Variable | Required | Default | Description |
| --- | --- | --- | --- |
| `GEMINI_API_KEY` | Yes | — | Google Gemini API key (server-side only) |
| `PORT` | No | `5000` | Port Express listens on (local/traditional Node hosts only) |
| `GEMINI_MODEL` | No | fallback list | Optional explicit Gemini model override |
| `CORS_ORIGIN` | Production | localhost only | Comma-separated allowed frontend origin(s), e.g. `https://infera.example.com` |

### Frontend (`client/.env.example`)
| Variable | Required | Default | Description |
| --- | --- | --- | --- |
| `VITE_API_BASE_URL` | Split deploy | `""` (relative `/api`) | Backend origin without trailing slash, e.g. `https://infera-api.vercel.app` |

---

## Local Development

```bash
# Terminal 1 — Backend (http://localhost:5000)
cd server && npm install && npm run dev

# Terminal 2 — Frontend (http://localhost:5173)
cd client && npm install && npm run dev
```

Vite proxies `/api/*` to `http://localhost:5000`.

---

## Production Build & Start

**Frontend:**
```bash
cd client
npm install
npm run build
# Output directory: client/dist
```

**Backend (traditional Node host):**
```bash
cd server
npm install --omit=dev
npm start
```

---

## Option A: Vercel Deployment (Zero-Config Express Function + Static Frontend)

Both `client/` and `server/` can be deployed as separate Vercel projects from the same repository.

### 1. Backend (`server/` as a Vercel Express Function)
- **Root Directory:** `server`
- **Framework Preset:** Express (auto-detected by Vercel via the single `export default app` entrypoint in `server/index.js`; `server/createApp.js` only exports the named `createApp()` factory)
- **Config file (`vercel.json`):** **Not required** — Vercel supports zero-configuration Express deployments when the entrypoint exports the Express app as default.
- **Environment Variables:**
  - `GEMINI_API_KEY` — your server-side Gemini API key
  - `CORS_ORIGIN` — comma-separated exact frontend origin(s), e.g. `https://your-infera-client.vercel.app`
- **Local listener safety:** `server/index.js` only calls `app.listen(...)` when executed directly outside Vercel (`!process.env.VERCEL && isDirectRun`).
- **Verify after deploy:**
  - `GET https://<your-backend-host>/api/health` → returns `{ "status": "ok", "service": "infera-server", ... }`

### 2. Frontend (`client/` as a Vercel Static Site)
- **Root Directory:** `client`
- **Build Command:** `npm run build`
- **Output Directory:** `dist`
- **Environment Variable:**
  - `VITE_API_BASE_URL=https://<your-backend-host>` (no trailing slash)

### 3. API Protection — Vercel Firewall Rate Limiting (Recommended)
Application-level protections already in place:
- JSON body size cap (`32kb`)
- Strict `Content-Type: application/json` enforcement on `POST /api/analyze` (`415` otherwise)
- Strict `zod` payload validation (`requestText` string, 5–5000 chars)
- CORS allowlisting via `CORS_ORIGIN`
- Security response headers (`X-Content-Type-Options: nosniff`, `Referrer-Policy: no-referrer`, `X-Frame-Options: DENY`, `x-powered-by` disabled)
- Safe error responses without leaking stack traces

> **Important:** Do **not** rely on an in-memory Express rate limiter on Vercel Functions. Serverless instances are ephemeral and do not share memory, so process-memory counters are not production-safe.

Configure edge-level rate limiting in the **Vercel Dashboard** on the backend project:
1. Open the backend project → **Firewall** → **Rules** → **New Rule**.
2. Name: `Rate limit POST /api/analyze`
3. Condition (`IF`):
   - **Request Path** equals `/api/analyze`
   - **AND Request Method** equals `POST`
4. Action (`THEN`): **Rate Limit**
   - **Limit:** `20` requests
   - **Window:** `1 minute` (60 seconds)
   - **Key:** `IP Address`
   - **Exceed Action:** `429 Too Many Requests` (or Challenge)
5. Save and **Publish** the Firewall rule.

This protects your `GEMINI_API_KEY` quota at the edge before requests invoke the Express Function. Adjust the threshold based on actual usage and plan limits (also verify your Vercel plan's Firewall rate-limiting quota).

---

## Option B: Split Deployment (Static Frontend + Node Web Service)

1. **Frontend (`client/`):** Deploy `client/dist` on Vercel, Netlify, or Cloudflare Pages.
   - Root directory: `client` · Build: `npm run build` · Output: `dist`
   - Env var: `VITE_API_BASE_URL=https://<your-backend-host>`
2. **Backend (`server/`):** Deploy as a Node web service on Render or Railway.
   - Root directory: `server` · Build: `npm install` · Start: `npm start`
   - Env vars: `GEMINI_API_KEY`, `CORS_ORIGIN=https://<your-frontend-host>`
   - Health check path: `/api/health`

### Known Limits & Trade-offs
- Free tiers on hosted platforms and Gemini API quotas change over time and are **not guaranteed permanently free**.
- Cold starts on serverless or free backend instances can cause the first `/api/analyze` request after inactivity to take longer (client request timeout is 30 seconds).
- No authentication is built into this MVP; rely on edge rate limiting (Vercel Firewall above) and Gemini quota alerts if exposing the URL publicly.
- There is no database; all user edits live in browser memory for the current session.
