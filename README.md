# Infera — Clarify Before You Commit

Infera extracts structured project briefs from incomplete client requests. Paste a raw email, chat message, or discovery note to separate **confirmed facts**, **unclear/vague language**, and **missing details**—then edit the brief, track the checklist, and copy prioritized clarification questions to send back to your client.

---

## Project Structure

```text
Infera/
├── server/                     # Node.js + Express backend (port 5000)
│   ├── index.js                # Express app (GET /api/health, POST /api/analyze)
│   ├── analyzeService.js       # @google/genai structured output extraction
│   ├── schema.js               # Zod request & response validation schemas
│   ├── .env.example            # Environment variable template
│   └── package.json
├── client/                     # React + Vite + Tailwind CSS frontend (port 5173)
│   ├── src/
│   │   ├── components/
│   │   │   ├── Header.jsx
│   │   │   ├── RequestInput.jsx
│   │   │   ├── OriginalRequestCard.jsx
│   │   │   ├── ClassificationPanel.jsx
│   │   │   ├── EditableBriefCard.jsx
│   │   │   └── NextActionsPanel.jsx
│   │   ├── utils/
│   │   │   └── formatters.js   # Markdown brief & client question formatters
│   │   ├── App.jsx
│   │   ├── main.jsx
│   │   └── index.css
│   ├── index.html
│   ├── tailwind.config.js
│   ├── vite.config.js          # Proxies /api -> http://localhost:5000
│   └── package.json
└── README.md
```

---

## Prerequisites

- **Node.js** 18+ (tested on Node 24)
- A **Gemini API key** from [Google AI Studio](https://aistudio.google.com/apikey)

---

## Setup

### 1. Install dependencies

Install packages in both `/server` and `/client`:

```bash
cd server && npm install
cd ../client && npm install
```

> **Windows PowerShell tip:** If `npm` is blocked by execution policy (`PSSecurityException`), use `npm.cmd` instead:
>
> ```powershell
> npm.cmd --prefix server install
> npm.cmd --prefix client install
> ```

### 2. Configure environment variables

Copy `server/.env.example` to `server/.env`:

```bash
cp server/.env.example server/.env
```

Or in PowerShell:

```powershell
Copy-Item server\.env.example server\.env
```

Add your Gemini API key to `server/.env`:

```env
GEMINI_API_KEY=your_gemini_api_key_here
PORT=5000
# Optional override (defaults to gemini-3.5-flash-lite)
# GEMINI_MODEL=gemini-3.5-flash-lite
```

`server/.env` is ignored by Git—never commit or share your API key.

---

## Running Both Servers

Open two terminals from the repository root:

**Terminal 1 — Backend API (`http://localhost:5000`):**

```bash
cd server
npm run dev
```

*(Or `npm.cmd --prefix server run dev` in PowerShell.)*

**Terminal 2 — Frontend App (`http://localhost:5173`):**

```bash
cd client
npm run dev
```

*(Or `npm.cmd --prefix client run dev` in PowerShell.)*

Open **http://localhost:5173** in your browser. Vite automatically proxies `/api/*` requests to `http://localhost:5000`.

### Production build (client)

```bash
cd client
npm run build
```

---

## API Reference

| Endpoint | Method | Description |
| --- | --- | --- |
| `/api/health` | `GET` | Health check returning `{ status, service, timestamp }` |
| `/api/analyze` | `POST` | Accepts `{ "requestText": "..." }` (5–5000 chars) and returns a Zod-validated JSON analysis with `confirmed`, `unclear`, `missing`, `brief`, `checklist`, and up to 6 `clientQuestions` |

Errors return clean JSON (`{ "error": "..." }`) with `400` for invalid input and `500` for server/API failures—no API keys or stack traces are exposed.
