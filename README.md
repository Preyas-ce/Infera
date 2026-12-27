# Infera — Clarify Before You Commit

Infera helps freelancers, independent developers, and small teams turn informal client requests into clear, evidence-aware project briefs. It helps people identify what was actually requested, what remains ambiguous, and what should be clarified before work begins.

> **Core philosophy:** AI suggests. Evidence supports. Humans decide.

## What Infera does

### Evidence-aware request analysis
- Analyse natural-language requests and identify confirmed information, unclear wording, missing decisions, deliverables, checklists, and clarification questions.
- Preserve the original request text, including whitespace, punctuation, emoji, and non-Latin scripts.
- Resolve evidence against the untouched source text using exact matching and UTF-16 offsets. Ambiguous or missing quotations are not guessed.
- Keep AI interpretations separate from verified source quotations.

### Multilingual clarification
- Supports English, Hindi, Gujarati, and mixed-script/code-switched requests.
- Lets the user choose an input-language preference and an output language.
- Uses server-side script detection for Devanagari, Gujarati, mixed scripts, and unknown/Latin-only input.
- Keeps original evidence in its source language. Optional AI translations are displayed separately as **AI translation — not source evidence** and never establish evidence verification.

### Persistent project workspaces
- Sign in through Supabase Auth.
- Save analyses as projects backed by Supabase PostgreSQL.
- Reopen saved projects across sessions and devices.
- Edit the brief, deliverables checklist, and prioritised client questions.
- Keep an immutable analysis baseline and numbered project versions.
- Compare and restore previous versions without changing their original analysis association.

### Client collaboration and sign-off
- Create expiring share links pinned to a specific saved project version.
- Choose view-only, comment-only, or comment-and-decision permissions.
- Let clients comment, confirm, defer, or request changes without needing an Infera account.
- Review append-only decision history, revoke links, and keep shared snapshots immutable.
- Clearly disclose that reviewer names and email addresses are self-declared, not authenticated.

### Export and review
- Copy or export briefs and clarification questions as Markdown.
- Use the project report and browser print flow for PDF output.
- Keep source quotations and AI translations visually distinct in workspaces, reports, exports, and public client reviews.

## Important data-persistence distinction

An analysis submitted to the public analysis endpoint is not automatically a saved project. Before the user saves it, the current analysis/editing state is held by the active browser application and can be lost on refresh or navigation.

When an authenticated user saves the result as a project, Infera persists the original request, validated analysis baseline, editable workspace, language metadata, and version history in the project's Supabase-hosted PostgreSQL database. Saved projects can be reopened later.

Supabase Auth manages account sessions. Project data is stored in PostgreSQL; it is not merely kept in browser memory.

## Architecture and technology

| Layer | Technology |
| --- | --- |
| Frontend | React 18, Vite 6, JavaScript/JSX, Tailwind CSS 3, React Router, Lucide React |
| Browser authentication | Supabase JavaScript client |
| Backend | Node.js 18+, Express 4, Zod 4 |
| AI analysis | Google Gemini through the server-side @google/genai SDK |
| Authentication verification | Supabase Auth JWTs verified by the Express backend using jose |
| Persistence | Supabase PostgreSQL accessed from the backend with pg |
| Database connectivity | Supabase Transaction Pooler with CA-verified TLS |
| Testing | Node.js built-in test runner and Vite production build |

More detail: [Architecture Guide](docs/ARCHITECTURE.md).

## Prerequisites

- Node.js 18 or later.
- npm.
- A Supabase project with Authentication and PostgreSQL enabled.
- A Gemini API key from [Google AI Studio](https://aistudio.google.com/apikey).

## Local setup

### 1. Install dependencies

From the repository root:

~~~bash
cd server
npm install

cd ../client
npm install
~~~

On Windows PowerShell, use npm.cmd if the PowerShell execution policy blocks npm:

~~~powershell
cd server
npm.cmd install

cd ..\client
npm.cmd install
~~~

### 2. Create local environment files

From the repository root:

~~~powershell
Copy-Item server/.env.example server/.env
Copy-Item client/.env.example client/.env.local
~~~

Fill in the variables in both files. The backend template documents Gemini, Supabase Auth, PostgreSQL, and strict TLS settings. The frontend template contains only browser-safe Supabase publishable configuration and the optional API base URL.

Never commit .env files, database credentials, Gemini keys, Supabase secret keys, or service-role keys.

### 3. Configure Supabase

1. Create or select the Supabase project used by the application.
2. Enable the authentication provider used by the app (email/password in the current sign-in flow) and configure the allowed site and redirect URLs for local development and your deployed frontend.
3. Obtain the project URL and publishable key.
4. Obtain the PostgreSQL **Transaction Pooler** connection string for the backend.
5. Download the appropriate Supabase database root CA certificate. Encode the PEM certificate as Base64 and set it as DATABASE_CA_CERT_BASE64 on the backend. Strict certificate verification is required; do not disable TLS verification.
6. For a new database only, apply the SQL migrations in order using the Supabase SQL Editor:
   - server/db/migrations/001_init.sql
   - server/db/migrations/002_project_workspaces.sql
   - server/db/migrations/003_client_collaboration.sql

The migrations are not automatically applied by the application. Do not re-run them blindly on an already configured project. See the [Deployment Guide](docs/DEPLOYMENT.md) for details.

### 4. Configure environment variables

Backend variables in server/.env:

- GEMINI_API_KEY — required; server-side only.
- SUPABASE_URL — Supabase project URL used for JWT verification.
- SUPABASE_PUBLISHABLE_KEY — Supabase publishable key used by the backend's legacy-token verification fallback.
- DATABASE_URL — PostgreSQL Transaction Pooler connection string.
- DATABASE_CA_CERT_BASE64 — Base64-encoded PEM root CA certificate for strict TLS verification.
- PORT — optional local port; defaults to 5000.
- CORS_ORIGIN — optional comma-separated list of exact frontend origins for split deployments.
- GEMINI_MODEL — optional Gemini model override.

Frontend variables in client/.env.local:

- VITE_SUPABASE_URL — Supabase project URL.
- VITE_SUPABASE_PUBLISHABLE_KEY — browser-safe Supabase publishable key.
- VITE_API_BASE_URL — optional backend origin; leave unset locally to use the Vite /api proxy.

A Supabase publishable key is intended for browser use. Never put a Supabase service-role/secret key, DATABASE_URL, DATABASE_CA_CERT_BASE64, or GEMINI_API_KEY in a VITE_ variable.

### 5. Start the application

Terminal 1 — backend:

~~~bash
cd server
npm run dev
~~~

The API listens at http://localhost:5000 by default.

Terminal 2 — frontend:

~~~bash
cd client
npm run dev
~~~

The frontend is served at http://localhost:5173. Vite proxies /api requests to the local backend.

## Tests and production build

Run the complete backend test suite from the repository root:

~~~bash
node --test server/app.test.js server/evidenceResolver.test.js server/analyzeLanguage.test.js server/auth.test.js server/projects.test.js server/pool.test.js server/collaboration.test.js
~~~

Run the client test suite:

~~~bash
node --test client/src/utils/collaborationApi.test.js client/src/utils/editingState.test.js client/src/utils/languageLabels.test.js client/src/utils/projectsApi.test.js client/src/utils/supabaseClient.test.js client/src/utils/versionDiff.test.js
~~~

Build the frontend:

~~~bash
cd client
npm run build
~~~

The production frontend build is written to client/dist.

## API overview

| Endpoint | Method | Purpose |
| --- | --- | --- |
| /api/health | GET | Backend health check |
| /api/analyze | POST | Analyse a request; accepts requestText and optional sourceLanguage/outputLanguage |
| /api/auth/me | GET | Return the verified signed-in user's profile |
| /api/projects | GET / POST | List or create the authenticated user's projects |
| /api/projects/:id | GET / DELETE | Read or delete an owned project |
| /api/projects/:id/workspace | PATCH | Save the editable workspace and create a version |
| /api/projects/:id/versions | GET | List project versions |
| /api/projects/:id/versions/:versionNumber | GET | Read a specific version |
| /api/projects/:id/versions/:versionNumber/restore | POST | Restore a previous version as the current workspace |
| /api/projects/:id/shares | GET / POST | List or create version-pinned share links |
| /api/projects/:id/shares/:shareId/revoke | POST | Revoke an owner's share link |
| /api/share | GET | Read a public snapshot using the X-Share-Token header |
| /api/share/decisions | POST | Submit a permitted client comment or decision |
| /api/projects/:id/decisions | GET | Read the owner's project decision history |

Project, version, share-management, and decision-history endpoints require a valid Supabase session. Public share endpoints require a valid share token and enforce the permissions attached to that link.

## Documentation

- [Architecture Guide](docs/ARCHITECTURE.md) — components, data model, evidence trust boundary, persistence, and known limitations.
- [Deployment Guide](docs/DEPLOYMENT.md) — Supabase setup, environment variables, migrations, Vercel, and split hosting.
- [Product Demo Guide](docs/DEMO.md) — demo flow for workspaces, collaboration, evidence, and multilingual analysis.
- [Contributing Guide](CONTRIBUTING.md) — branch workflow, tests, secrets, and pull-request expectations.
