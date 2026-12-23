# Infera — Clarify Before You Commit

Infera helps freelancers, independent developers, and small teams turn informal project requests into clear, reviewable project briefs.

> **Core philosophy:** AI suggests. Evidence supports. Humans decide.

---

## Key Capabilities

- **The Clarity Engine (3D Hero Preview):** Pure CSS 3D layered preview with interactive **Raw Request ↔ Structured Brief** toggle, zero-rerender pointer tilt (disabled on touch devices), viewport-aware animation pausing, and full `prefers-reduced-motion` support.
- **Exact Source Preservation:** Leading/trailing whitespace, line breaks, and emoji are preserved verbatim before evidence indexing.
- **Deterministic Evidence Verification:** Server-side UTF-16 exact-match span resolution with Unicode word-boundary checks (`fast` never matches inside `breakfast`). Ambiguous or missing quotes are never guessed.
- **Brief & Checklist Provenance:** Deliverables and checklist items link explicitly to verified confirmed quotes. Unverified suggestions are isolated separately; unbacked checklist items marked `confirmed` are downgraded to `needs_clarification`.
- **Full User Control:** Immutable AI baseline with Save/Cancel/Reset editing for **Project Brief**, **Deliverables Checklist** (independent completion vs verification), and **Prioritised Client Questions** (edit, reorder, priority, categories).
- **Safe Export & Navigation:** Markdown copy with provenance markers, visible clipboard errors, request timeout/cancellation protection, and unsaved-edit warning on **New Request**.

---

## Tech Stack

- **Frontend (`client/`):** React 18, Vite, JavaScript/JSX, Tailwind CSS 3 (`Violet Clarity` design system), Lucide React
- **Backend (`server/`):** Express 4, Node.js 18+, `@google/genai`, Zod 4

---

## Prerequisites

- **Node.js** 18+ (tested on Node 24)
- A **Gemini API key** from [Google AI Studio](https://aistudio.google.com/apikey)

---

## Setup

### 1. Install dependencies

```bash
cd server && npm install
cd ../client && npm install
```

> **Windows PowerShell tip:** If `npm` is blocked by execution policy, use `npm.cmd`.

### 2. Configure environment variables

```bash
cp server/.env.example server/.env
# Optionally for split deployments:
cp client/.env.example client/.env
```

Set `GEMINI_API_KEY` inside `server/.env`. Never expose it in `client/` or commit `.env`.

---

## Running Locally

**Terminal 1 — Backend (`http://localhost:5000`):**
```bash
cd server && npm run dev
```

**Terminal 2 — Frontend (`http://localhost:5173`):**
```bash
cd client && npm run dev
```

Vite automatically proxies `/api/*` to `http://localhost:5000`.

---

## Testing & Verification

```bash
# Backend evidence, provenance, and mocked API integration tests
node --test server/evidenceResolver.test.js server/app.test.js

# Frontend editing state and formatter tests
node --test client/src/utils/editingState.test.js

# Frontend production build
cd client && npm run build
```

---

## Documentation

- [Deployment Guide](docs/DEPLOYMENT.md) — production build, CORS/env vars, and free-tier-compatible hosting options
- [Demo Guide](docs/DEMO.md) — step-by-step product demonstration and edge cases

---

## API Reference

| Endpoint | Method | Description |
| --- | --- | --- |
| `/api/health` | `GET` | Health check returning `{ status, service, timestamp }` |
| `/api/analyze` | `POST` | Accepts `{ "requestText": "..." }` (≥5 trimmed chars, ≤5000 raw chars) and returns Zod-validated JSON with verified source spans, provenance metadata, `brief`, `checklist`, and `clientQuestions` |
