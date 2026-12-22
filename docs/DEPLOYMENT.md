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
| `PORT` | No | `5000` | Port Express listens on |
| `GEMINI_MODEL` | No | fallback list | Optional explicit Gemini model override |
| `CORS_ORIGIN` | Production | localhost only | Comma-separated allowed frontend origin(s), e.g. `https://infera.example.com` |

### Frontend (`client/.env.example`)
| Variable | Required | Default | Description |
| --- | --- | --- | --- |
| `VITE_API_BASE_URL` | Split deploy | `""` (relative `/api`) | Backend origin without trailing slash, e.g. `https://infera-api.example.com` |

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

**Backend:**
```bash
cd server
npm install --omit=dev
npm start
```

---

## Free-Tier-Compatible Split Deployment (Recommended)

1. **Frontend (`client/`):** Deploy `client/dist` as a static site (for example **Vercel**, **Netlify**, or **Cloudflare Pages**).
   - Build command: `npm run build`
   - Output directory: `dist`
   - Root directory: `client`
   - Env var: `VITE_API_BASE_URL=https://<your-backend-host>`
2. **Backend (`server/`):** Deploy as a Node web service (for example **Render** or **Railway**).
   - Root directory: `server`
   - Build command: `npm install`
   - Start command: `npm start`
   - Env vars: `GEMINI_API_KEY`, `CORS_ORIGIN=https://<your-frontend-host>`
   - Health check path: `/api/health`

### Known Limits & Trade-offs
- Free tiers on hosted platforms and Gemini API quotas change over time and are **not guaranteed permanently free**.
- Cold starts on free backend instances can cause the first `/api/analyze` request after inactivity to take longer (client request timeout is 30 seconds).
- **No authentication or rate limiting** is built into the public API for this MVP; do not expose the endpoint publicly without considering quota protection if you share a production URL broadly.
- There is no database; all user edits live in browser memory for the current session.
