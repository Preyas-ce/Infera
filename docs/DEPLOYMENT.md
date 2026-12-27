# Infera Deployment Guide

This guide covers deployment of the current Round 3 architecture. Infera is a two-service web application backed by Supabase Authentication and Supabase-hosted PostgreSQL:

- **client/** — React 18 + Vite static frontend.
- **server/** — Express API and server-side Gemini integration.
- **Supabase Auth** — account registration, sign-in, and JWT issuance.
- **Supabase PostgreSQL** — persistent profiles, projects, original requests, immutable analyses, workspaces, versions, share links, and client decisions.

The browser does not connect directly to project tables. The frontend uses Supabase Auth; the Express backend verifies access tokens and performs owner-scoped PostgreSQL operations.

## 1. Deployment architecture

A typical split Vercel setup uses two Vercel projects connected to the same Git repository:

| Project | Root directory | Runtime/build | Purpose |
| --- | --- | --- | --- |
| Infera API | server | Vercel Express / Node Function | Gemini analysis, authentication verification, project persistence, versions, and collaboration APIs |
| Infera Web | client | Vite static build | User interface, Supabase Auth client, workspaces, reports, and public client review |

Supabase is a separate managed service. Configure it before deploying the API.

## 2. Supabase project preparation

### 2.1 Authentication

1. Create or select the Supabase project.
2. Enable the authentication provider used by the current application (email/password).
3. Configure the Supabase Auth Site URL and allowed redirect URLs for each intended frontend origin, including local development and the production frontend.
4. Keep the project URL and publishable key available for the backend and frontend environment settings.

The current backend verifies Supabase-issued JWTs. It supports asymmetric signing keys through the project's JWKS endpoint and a legacy HS256 verification fallback through Supabase Auth.

### 2.2 PostgreSQL connection

The server uses node-postgres (pg) and the Supabase **Transaction Pooler**. It uses a small pool suitable for serverless execution, unnamed parameterized statements, and strict CA-verified TLS.

Obtain the Transaction Pooler connection string from the Supabase project. Set it as DATABASE_URL on the backend. URL-encode special characters in the database password when constructing a connection URI.

Download the matching Supabase database root CA certificate in PEM format. Encode the certificate file as Base64 and store the result in DATABASE_CA_CERT_BASE64. Do not set rejectUnauthorized to false or remove the certificate check; the application intentionally fails closed if strict TLS configuration is missing or invalid.

PowerShell example for encoding a downloaded PEM/CRT file:

~~~powershell
[Convert]::ToBase64String([System.IO.File]::ReadAllBytes(".\supabase-root-ca.pem"))
~~~

Copy the command output into the server environment variable DATABASE_CA_CERT_BASE64. Do not commit the certificate or credential-bearing connection string.

### 2.3 Apply database migrations

For a **new Supabase project/database**, open the Supabase SQL Editor and apply the following files in this exact order:

1. server/db/migrations/001_init.sql — creates profiles, signup profile creation, updated-at handling, and profile RLS.
2. server/db/migrations/002_project_workspaces.sql — creates projects, immutable original requests and analysis results, mutable workspace state, immutable project versions, and owner policies.
3. server/db/migrations/003_client_collaboration.sql — binds versions to their same-project analysis, creates immutable share snapshots and append-only review decisions, and revokes direct PostgREST access to collaboration tables.

The application does not run migrations on startup. Migration files are committed for review and reproducibility, not auto-executed.

**For an existing Infera database where these migrations have already been applied, do not run them again just because the application is redeployed.** Confirm the schema state first. Take an appropriate database backup before any future schema change.

## 3. Environment variables

Configure each variable in the environment of the service that uses it. Vercel has separate Production, Preview, and Development scopes; set the values in each scope that you intend to use.

### 3.1 Backend — server project

| Variable | Required | Purpose |
| --- | --- | --- |
| GEMINI_API_KEY | Yes | Google Gemini API key. Server-side only. |
| SUPABASE_URL | Yes | Supabase project URL used for JWT issuer/JWKS verification and Auth fallback. |
| SUPABASE_PUBLISHABLE_KEY | Yes for the current configured verifier | Supabase publishable key used for the legacy HS256 Auth verification fallback. |
| DATABASE_URL | Yes | Supabase PostgreSQL Transaction Pooler connection string. |
| DATABASE_CA_CERT_BASE64 | Yes | Base64-encoded PEM root CA certificate; strict TLS verification depends on it. |
| CORS_ORIGIN | Production | Comma-separated exact browser origins allowed to call the API. |
| PORT | Local/traditional host | Local or traditional Node server port; defaults to 5000. |
| GEMINI_MODEL | Optional | Explicit Gemini model override. |

Do not put any of these server credentials in client environment variables. Never use a Supabase service-role/secret key as a substitute for the publishable key in browser code.

### 3.2 Frontend — client project

| Variable | Required | Purpose |
| --- | --- | --- |
| VITE_SUPABASE_URL | Yes for sign-in | Supabase project URL for the browser Auth client. |
| VITE_SUPABASE_PUBLISHABLE_KEY | Yes for sign-in | Browser-safe Supabase publishable key. |
| VITE_API_BASE_URL | Yes for split deployment | Backend origin, without a trailing slash; for example, https://your-api-domain.example.com. |

Vite variables are embedded into the browser bundle at build time. Only the Supabase publishable key and public service URL belong in VITE_ variables. Never expose GEMINI_API_KEY, DATABASE_URL, DATABASE_CA_CERT_BASE64, a service-role key, or other secrets to the client.

## 4. Local environment files

The repository includes templates:

- server/.env.example
- client/.env.example

For local development, copy them to server/.env and client/.env.local respectively, then fill in the values. These private files are ignored by Git.

When using Vercel, configure the variables in the corresponding Vercel project settings rather than relying on a committed env file.

## 5. Vercel deployment

### 5.1 Backend API project

Create or configure a Vercel project connected to the Infera repository.

- **Root Directory:** server
- **Framework Preset:** Express, when detected by Vercel; otherwise use the compatible Node/Express configuration supported by the project.
- **Entry point:** server/index.js exports the Express app as the default export.
- **Build configuration:** no separate compile step is required by the current JavaScript API.
- **Environment variables:** configure every required backend variable from section 3.1.

The local listener in server/index.js starts only when the file is run directly outside Vercel. On Vercel, the exported Express app is handled by the platform.

After deployment, verify:

~~~text
https://YOUR_API_HOST/api/health
~~~

Expected response includes status "ok" and service "infera-server".

### 5.2 Frontend static project

Create a second Vercel project connected to the same repository.

- **Root Directory:** client
- **Framework Preset:** Vite
- **Build Command:** npm run build
- **Output Directory:** dist
- **Environment variables:** VITE_SUPABASE_URL, VITE_SUPABASE_PUBLISHABLE_KEY, and VITE_API_BASE_URL.

Set VITE_API_BASE_URL to the deployed backend origin without a trailing slash. Rebuild the frontend after changing VITE_ variables because they are embedded at build time.

### 5.3 CORS

Set CORS_ORIGIN on the backend to a comma-separated list of exact frontend origins, for example:

~~~text
https://your-production-frontend.example.com,https://your-preview-frontend.example.com
~~~

Do not use a wildcard origin. Add only the preview origins that should be permitted to call the API. If the frontend is deployed to a new origin, update the backend CORS configuration accordingly.

### 5.4 Production versus Preview deployments

A push to a non-production branch may trigger a Vercel Preview Deployment when Git integration is enabled. A Preview Deployment is separate from Production, but it still uses the Preview environment variables and may connect to services configured in that scope.

Keep the Vercel Production Branch pointed at the branch intended for production releases. Do not change it to a feature branch merely to test a preview. Verify the selected Git branch, environment scope, and connected Supabase database before testing any deployment.

## 6. Edge protection and API safety

The application includes:
- Strict JSON body limits.
- Content-Type validation and Zod request schemas.
- CORS origin allowlisting.
- Security response headers.
- Supabase JWT verification for authenticated routes.
- Explicit owner scoping for project and management operations.
- Strict CA-verified PostgreSQL TLS.
- Hashed share-token storage, finite expiry, permission checks, and revocation.
- Immutable original request/analysis/version records and append-only client decision history.

For public production exposure, configure Vercel Firewall rate limits on the backend. Suggested initial rules to evaluate against actual usage and the available Vercel plan:

| Path | Method | Suggested starting limit | Key |
| --- | --- | --- | --- |
| /api/analyze | POST | 20 requests per minute | IP address |
| /api/share/decisions | POST | 30 requests per minute | IP address |

These are operational starting points, not proof that the rules are already configured. Publish the rules in the Vercel Dashboard and verify the behavior. Do not rely on in-memory Express counters across serverless instances.

## 7. Alternative split hosting

The frontend may be hosted on Vercel, Netlify, or Cloudflare Pages. The backend may run as a Node web service on a platform such as Render or Railway.

Backend:
- Root directory: server
- Install: npm install
- Start: npm start
- Health check: /api/health
- Configure all backend environment variables from section 3.1.

Frontend:
- Root directory: client
- Build: npm run build
- Output: dist
- Configure all frontend environment variables from section 3.2.

Set CORS_ORIGIN to the exact deployed frontend origin.

## 8. Post-deployment verification checklist

1. Confirm the frontend loads and the API health endpoint returns success.
2. Confirm sign-up/sign-in and the Supabase Auth redirect flow work on the deployed domain.
3. Create a test analysis in English, Hindi, or Gujarati.
4. Save it as a project and confirm it appears after reload.
5. Edit and save the workspace; confirm a new version is created.
6. Compare and restore a previous version.
7. Create a version-pinned share link with limited permissions and a finite expiry.
8. Open the public link in an unauthenticated/private browser window.
9. Submit a permitted client comment or decision and confirm it appears in owner history.
10. Revoke the link and confirm it can no longer load the snapshot.
11. Check that original evidence quotations remain unchanged and translations are labelled separately.
12. Review server logs for configuration errors without logging secrets or raw share tokens.

Use a test project and non-sensitive test content for release verification.

## 9. Troubleshooting

| Symptom | Checks |
| --- | --- |
| API returns 503 for project storage | Confirm DATABASE_URL, DATABASE_CA_CERT_BASE64, Supabase availability, pooler mode, and certificate validity. |
| Authentication service not configured | Confirm SUPABASE_URL and SUPABASE_PUBLISHABLE_KEY on the backend, and VITE_SUPABASE_URL / VITE_SUPABASE_PUBLISHABLE_KEY on the frontend. |
| Browser reports a CORS failure | Confirm CORS_ORIGIN contains the exact frontend origin, including scheme and host. |
| Frontend calls the wrong API host | Confirm VITE_API_BASE_URL and rebuild/redeploy the frontend. |
| Gemini analysis is unavailable | Confirm GEMINI_API_KEY, Gemini API availability, quota, and optional model override. |
| Client share link is unavailable | Check expiry, revocation, link token integrity, and the X-Share-Token request header. |

## 10. Known limits and trade-offs

- **Unsaved analysis is temporary:** an analysis is not a durable project until an authenticated user saves it. Saved projects, workspaces, and versions are persisted in Supabase PostgreSQL.
- **Script detection is not full language identification:** Devanagari is treated as likely Hindi within the supported language set, although other languages use Devanagari. Gujarati script is detected separately. Latin-only English, Romanized Hindi, and Romanized Gujarati return unknown and require contextual interpretation or a user-selected output language.
- **AI output is probabilistic:** Gemini may vary its interpretations or translations. Exact source quotation verification is deterministic and independent of translation, but a verified quote does not prove that the model's interpretation is correct.
- **Evidence translations are explanatory only:** they may be absent, imperfect, or redundant. They are not source evidence and never determine verification status.
- **Reviewer identity is self-declared:** public reviewers do not need an Infera account; names and email addresses they submit are not authenticated identities.
- **Platform limits and pricing can change:** Supabase, Vercel, hosting-provider, and Gemini quotas, free tiers, and pricing are subject to their providers' current terms.
- **Backups are operationally important:** configure and verify database backups/retention in Supabase according to the project's recovery needs.

See the [Architecture Guide](ARCHITECTURE.md) for the data model and trust boundaries.
