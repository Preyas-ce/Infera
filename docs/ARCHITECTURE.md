# Infera — Architecture and Data Guide

This document describes the current Round 3 implementation. It is intended for contributors, reviewers, and anyone setting up or maintaining the project.

## 1. System overview

Infera is composed of a React/Vite browser application, an Express API, Google Gemini, Supabase Auth, and Supabase PostgreSQL.

~~~text
Browser (React + Vite)
  |
  |-- Supabase JavaScript client ----------> Supabase Auth
  |                                           |
  |<----------- Supabase session/JWT ---------|
  |
  |-- /api/analyze --------------------------> Express API
  |                                             |
  |                                             |-- Gemini API
  |                                             |-- evidenceResolver.js
  |                                             |
  |<---------------- analysis JSON ------------|
  |
  |-- Bearer JWT + project API requests ----> Express API
                                                |
                                                |-- jose / Supabase JWT verification
                                                |-- owner-scoped repositories
                                                |
                                                |-- pg + strict TLS
                                                v
                                         Supabase PostgreSQL

Public client review:
Browser -- share token header --> Express API
                                  |
                                  |-- hashed token lookup
                                  |-- immutable share snapshot
                                  |-- permission and expiry checks
                                  v
                           Supabase PostgreSQL
~~~

### Main technologies

- Frontend: React 18, Vite, Tailwind CSS 3, React Router.
- Authentication: Supabase Auth and @supabase/supabase-js.
- Backend: Node.js, Express, Zod, jose.
- AI: Google Gemini through the backend-only @google/genai integration.
- Database: Supabase-hosted PostgreSQL through node-postgres (pg).
- Database connectivity: Supabase Transaction Pooler with strict CA-verified TLS.

## 2. Analysis and persistence lifecycle

### 2.1 Analyse a request

The browser sends the original request to POST /api/analyze. The endpoint accepts the request text and optional source/output language preferences.

The backend:
1. Validates the request with Zod.
2. Detects supported scripts without modifying the original text.
3. Sends the original request, not a translated replacement, to the Gemini analysis service.
4. Validates the model response.
5. Resolves evidence quotes and terms against the untouched original request.
6. Returns the analysis and server-generated language metadata.

The analysis endpoint does not automatically create a durable project. Until the user saves the result, the active analysis/editing state is temporary in the browser application.

### 2.2 Save a project

Saving requires an authenticated user.

The browser sends the Supabase access token as a Bearer token to the Express API. The backend verifies the JWT, derives the owner ID from the verified identity, validates the project payload, and uses owner-scoped repository operations.

The saved project is persisted in Supabase PostgreSQL. Reopening the project in a later session loads the saved database state rather than relying on the original browser memory.

### 2.3 Edit, version, and restore

- The original request is retained as an immutable record.
- The server-validated analysis result is an immutable baseline.
- The current editable brief, checklist, and questions live in workspace state.
- Each saved change creates an immutable numbered project version.
- Each project version is bound to its corresponding analysis.
- Restoring a version restores its workspace content while retaining the correct analysis association.

A user edit does not rewrite the original request or the immutable analysis baseline.

## 3. Database model

The SQL migrations are in server/db/migrations and are applied in sequence to a new database.

| Table | Purpose | Mutability |
| --- | --- | --- |
| public.profiles | Application profile linked to auth.users | Profile fields can be updated under policy |
| public.projects | Owner-scoped project and language/status metadata | Mutable project metadata |
| public.original_requests | Verbatim client request and detected-language metadata | Immutable after insert |
| public.analysis_results | Server-validated model output and evidence metadata | Immutable after insert |
| public.workspace_states | Current editable brief, checklist, and questions | Mutable current state |
| public.project_versions | Numbered snapshots tied to the exact analysis | Immutable after insert |
| public.share_links | Token hash, permissions, expiry, pinned version, and immutable snapshot | Only access time and one-way revocation may change |
| public.review_decisions | Client comments and decisions | Append-only, with narrowly permitted FK nullification on deletion |

Migration order:

1. 001_init.sql — profiles and shared profile helpers.
2. 002_project_workspaces.sql — projects, requests, analyses, workspaces, and versions.
3. 003_client_collaboration.sql — version-to-analysis binding, share links, and review decisions.

The app does not run SQL migrations on startup. See the [Deployment Guide](DEPLOYMENT.md).

## 4. Authentication and authorization

- Supabase Auth handles account registration and sign-in.
- The browser uses only VITE_SUPABASE_URL and VITE_SUPABASE_PUBLISHABLE_KEY.
- The backend verifies Supabase-issued JWTs using jose and the project's signing keys; the legacy HS256 fallback is validated through Supabase Auth.
- The authenticated owner ID is derived from the verified JWT, never trusted from a request body or URL parameter.
- Project repository operations include explicit owner scoping.
- The database schema includes Row Level Security policies for owner-scoped application data. The Express API also enforces ownership in its repository queries.
- Project and owner collaboration-management routes require authentication.
- The browser does not receive the PostgreSQL connection string or database credentials.

The backend connects with DATABASE_URL and DATABASE_CA_CERT_BASE64. The database pool is configured for the Supabase Transaction Pooler, uses unnamed parameterized queries, and rejects untrusted TLS certificates.

## 5. Client collaboration and public shares

A share link is pinned to a specific saved project version and stores a sanitized snapshot captured at share creation.

- Tokens are generated using cryptographically secure randomness.
- Only a SHA-256 hash is stored in the database.
- The raw token is returned at creation and placed in the URL fragment. The client sends it to the API in the X-Share-Token header.
- Links have a finite expiry between 1 and 90 days and can be revoked.
- Share permissions independently control commenting and decision actions.
- Public review reads the stored immutable snapshot, not the owner's subsequently edited workspace.
- Client comments and decisions are stored as append-only history.
- Public reviewers do not need an Infera account. Their submitted name and email are self-declared and are not authenticated.

Treat a share URL as a confidential access link. Revoke it when access should end.

## 6. Evidence and provenance trust boundary

The original request text is the evidence source.

- Gemini may propose facts, terms, interpretations, and quotations.
- The backend evidence resolver checks quotations against the untouched request text using exact matching.
- Offsets use JavaScript UTF-16 indexing so the original source can be reconstructed exactly.
- Unicode letters, combining marks, numbers, underscores, ZWJ, and ZWNJ are considered in word-boundary decisions.
- Missing or paraphrased quotations are not marked as verified.
- Repeated identical matches remain ambiguous rather than choosing an arbitrary location.
- Model-supplied offsets or verification booleans are not authoritative.
- User-edited workspace content cannot forge the immutable evidence baseline.

A verified quote means the quotation exists at the recorded source location. It does not prove that the AI's interpretation is correct.

### AI translations

An optional evidenceTranslation can help explain a source-language quotation. It is not a quote from the client, is not used to calculate source offsets, and never grants evidence verification. The UI and exports label it:

**AI translation — not source evidence**

Translations can be imperfect or redundant. The original quote remains authoritative.

## 7. Multilingual behavior

Supported output languages are English, Hindi, and Gujarati.

- sourceLanguage represents the user's selected input-language preference (auto, en, hi, gu).
- outputLanguage represents the requested language for generated explanations.
- detectedLanguage and isMixed are computed by the server's deterministic script detector.
- Devanagari is treated as likely Hindi within the supported language set.
- Gujarati script is detected separately.
- Latin-only text is reported as unknown because English, Romanized Hindi, and Romanized Gujarati cannot be distinguished reliably using script detection alone.
- Mixed supported scripts are reported as mixed.
- The selected output language directs generated explanations and clarification questions.
- Original evidence is kept in the exact script and code-unit sequence supplied by the user.

## 8. API surface

The main API groups are:

| Group | Routes | Access |
| --- | --- | --- |
| Health | GET /api/health | Public |
| Analysis | POST /api/analyze | Public analysis endpoint |
| Profile | GET /api/auth/me | Authenticated |
| Projects | /api/projects and /api/projects/:id | Authenticated and owner-scoped |
| Workspace | PATCH /api/projects/:id/workspace | Authenticated and owner-scoped |
| Versions | /api/projects/:id/versions and restore routes | Authenticated and owner-scoped |
| Share management | /api/projects/:id/shares and revoke route | Authenticated and owner-scoped |
| Client history | GET /api/projects/:id/decisions | Authenticated and owner-scoped |
| Public review | GET /api/share and POST /api/share/decisions | Share-token and permission protected |

See server/createApp.js and the schemas in server/schema.js, server/projectSchemas.js, and server/collaborationSchemas.js for request details.

## 9. Environment and secret boundaries

Backend-only:
- GEMINI_API_KEY
- DATABASE_URL
- DATABASE_CA_CERT_BASE64
- SUPABASE_URL
- SUPABASE_PUBLISHABLE_KEY
- CORS_ORIGIN and optional server configuration

Browser-visible:
- VITE_SUPABASE_URL
- VITE_SUPABASE_PUBLISHABLE_KEY
- VITE_API_BASE_URL

The Supabase publishable key is intended for browser use. Do not expose a service-role/secret key, Gemini key, database connection URL, or CA material in VITE_ variables or committed files.

Use server/.env.example and client/.env.example as templates. See the [Deployment Guide](DEPLOYMENT.md).

## 10. Known limitations

1. **Unsaved work is temporary.** A request analysis becomes durable only after an authenticated user saves it as a project.
2. **Script detection is heuristic.** Devanagari does not uniquely identify Hindi; other languages use that script. Latin-only English and Romanized Hindi/Gujarati remain unknown.
3. **Gemini output is probabilistic.** Prompt instructions guide the selected output language but do not make every interpretation or translation infallible.
4. **Evidence translation is explanatory.** It may be absent, redundant, or inaccurate and is never a source of verification.
5. **Client identity is self-declared.** Public reviewers are not authenticated as the named individual.
6. **Hosting limits and pricing vary.** Platform quotas, free tiers, cold starts, and Gemini limits depend on provider plans and can change.
7. **Database recovery needs operational planning.** Configure and test Supabase backups and retention appropriate to the data.

