# Contributing to Infera

Thanks for contributing. Infera's core trust principle is:

> AI suggests. Evidence supports. Humans decide.

Contributions should preserve evidence integrity, project ownership, immutable history, and the separation between original source text and AI-generated interpretations.

## 1. Branch workflow

The current Round 3 shared development baseline is:

~~~text
feat/round3-persistent-workspaces
~~~

Create a separate feature branch from the latest shared baseline:

~~~bash
git fetch origin
git switch -c feat/your-feature-name origin/feat/round3-persistent-workspaces
~~~

Do not develop directly on the shared baseline unless the team explicitly agrees. Open a Pull Request targeting feat/round3-persistent-workspaces and request review before merging.

The existing Round 2 branch, feat/infera-product-upgrade, is a separate production baseline. Do not merge Round 3 work into it without an explicit release decision.

## 2. Local setup

Follow the [README](README.md) and [Deployment Guide](docs/DEPLOYMENT.md).

You need:
- Node.js 18 or later and npm.
- A Gemini API key for live analysis.
- A configured Supabase project for authentication and persistent project features.
- Local backend and frontend environment files based on the committed .env.example templates.

Never commit local .env files or paste secrets into issues, pull requests, source files, or logs.

## 3. Tests and build

Run the backend tests:

~~~bash
node --test server/app.test.js server/evidenceResolver.test.js server/analyzeLanguage.test.js server/auth.test.js server/projects.test.js server/pool.test.js server/collaboration.test.js
~~~

Run the client tests:

~~~bash
node --test client/src/utils/collaborationApi.test.js client/src/utils/editingState.test.js client/src/utils/languageLabels.test.js client/src/utils/projectsApi.test.js client/src/utils/supabaseClient.test.js client/src/utils/versionDiff.test.js
~~~

Build the frontend:

~~~bash
cd client
npm run build
~~~

Also run git diff --check before submitting a pull request. Report any tests that require a live Supabase database or Gemini API separately from deterministic tests.

## 4. Data and security rules

- Derive project ownership only from a verified Supabase JWT on the backend.
- Keep owner scoping in every project repository operation.
- Never expose GEMINI_API_KEY, DATABASE_URL, DATABASE_CA_CERT_BASE64, or a Supabase service-role/secret key to the browser.
- Use the Supabase publishable key only for browser-safe Auth configuration.
- Keep PostgreSQL TLS certificate verification enabled.
- Never log raw share tokens or authentication tokens.
- Keep public share snapshots version-pinned and immutable.
- Preserve share permissions, expiry, and revocation checks.
- Do not let a client edit or overwrite historical decision records.
- Keep reviewer identity disclosure accurate: public reviewers' names and emails are self-declared, not authenticated.

## 5. Evidence and multilingual rules

- Always resolve evidence against the original, untouched request text.
- Preserve exact quotation strings and UTF-16 source offsets.
- Never calculate evidence offsets from translated or normalized text.
- Do not trust model-provided offsets or verification booleans.
- Keep AI evidence translations separate and label them **AI translation — not source evidence**.
- Do not let an evidence translation affect verification or provenance.
- Treat Latin-only language detection as unknown; do not claim it distinguishes English from Romanized Hindi/Gujarati.
- Add regression tests for Unicode, mixed-language, ambiguity, and forged-evidence cases when changing this area.

## 6. Database migrations

Database changes require careful review.

- Put new SQL migrations in server/db/migrations with the next sequential filename.
- Document prerequisites, intended effects, constraints, and rollback/recovery considerations.
- Do not edit an already-applied migration to change an existing database.
- Do not run migrations automatically when the Express app starts.
- Test migrations against a disposable or explicitly designated test database before proposing production application.
- Preserve immutable baseline/history guarantees and owner isolation.

## 7. Pull request checklist

Before requesting review, confirm:

- [ ] The change is scoped and explained.
- [ ] Existing Round 2 behavior is not unintentionally altered.
- [ ] Backend tests pass.
- [ ] Client tests pass.
- [ ] Client production build passes.
- [ ] git diff --check passes.
- [ ] New environment variables are documented in both relevant templates and docs.
- [ ] No secrets, local env files, generated build outputs, or temporary test artifacts are included.
- [ ] Database changes include a new migration and tests where needed.
- [ ] Evidence verification and authorization guarantees remain intact.
- [ ] Manual checks and any untested limitations are clearly stated.

