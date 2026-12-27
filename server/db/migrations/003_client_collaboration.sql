-- ============================================================
-- Infera Round 3 — Improvement 2, Phase 3A: Client Collaboration
-- File: server/db/migrations/003_client_collaboration.sql
--
-- Prerequisites: 001_init.sql and 002_project_workspaces.sql applied.
-- Migrations 001 and 002 are untouched.
--
-- Design guarantees:
--   - Adds analysis_id to public.project_versions with a composite FK
--     (project_id, analysis_id) REFERENCES public.analysis_results(project_id, id)
--     so a version can NEVER reference an analysis from another project.
--   - Backfill verifies every existing version has a matching analysis belonging
--     to the exact same project before setting NOT NULL / adding the FK.
--   - Direct DELETE of analysis_results is blocked (SQLSTATE 55000); cascading
--     DELETE from public.projects remains permitted.
--   - Every share link is pinned to ONE immutable (project_id, version_number)
--     AND stores its complete sanitized `snapshot_json` captured at share creation.
--     NOTE: projectTitle and status in snapshot_json are share-time metadata
--     from public.projects, not historical version fields.
--   - share_links UPDATE trigger locks all immutable columns (incl. snapshot_json,
--     token_hash, permissions_json, expires_at), allows last_accessed_at updates,
--     and allows revoked_at ONLY to transition NULL -> timestamp (never unrevoke).
--   - Finite expiration is mandatory (expires_at NOT NULL, 1..90 days max).
--   - review_decisions is append-only on BOTH UPDATE (except FK ON DELETE
--     SET NULL on share_link_id) AND direct DELETE (cascade from projects allowed).
--   - Direct anon/authenticated PostgREST privileges are revoked; all access
--     is routed exclusively through Express.
--   - NOTE: Reviewer names/emails on public decisions are self-declared and
--     NOT authenticated.
-- ============================================================

-- 1. Unique composite key on analysis_results for same-project FK integrity
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'uq_analysis_results_project_id'
      AND conrelid = 'public.analysis_results'::regclass
  ) THEN
    ALTER TABLE public.analysis_results
      ADD CONSTRAINT uq_analysis_results_project_id UNIQUE (project_id, id);
  END IF;
END;
$$;

-- 2. Bind every project version to its exact same-project analysis_results row
ALTER TABLE public.project_versions
  ADD COLUMN IF NOT EXISTS analysis_id UUID;

-- Backfill strictly from workspace_states belonging to the SAME project
UPDATE public.project_versions pv
SET analysis_id = ws.analysis_id
FROM public.workspace_states ws
INNER JOIN public.analysis_results ar
  ON ar.id = ws.analysis_id AND ar.project_id = ws.project_id
WHERE ws.project_id = pv.project_id
  AND pv.analysis_id IS NULL;

-- Fail safely if any version is still missing an analysis_id or mismatches project_id
DO $$
DECLARE
  bad_count INTEGER;
BEGIN
  SELECT COUNT(*) INTO bad_count
  FROM public.project_versions pv
  LEFT JOIN public.analysis_results ar
    ON ar.id = pv.analysis_id AND ar.project_id = pv.project_id
  WHERE pv.analysis_id IS NULL OR ar.id IS NULL;

  IF bad_count > 0 THEN
    RAISE EXCEPTION 'Migration 003 aborted: % project_versions row(s) have missing or cross-project analysis_id.', bad_count
      USING ERRCODE = '23503';
  END IF;
END;
$$;

ALTER TABLE public.project_versions
  ALTER COLUMN analysis_id SET NOT NULL;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'fk_project_versions_same_project_analysis'
      AND conrelid = 'public.project_versions'::regclass
  ) THEN
    ALTER TABLE public.project_versions
      ADD CONSTRAINT fk_project_versions_same_project_analysis
      FOREIGN KEY (project_id, analysis_id)
      REFERENCES public.analysis_results (project_id, id)
      ON DELETE CASCADE;
  END IF;
END;
$$;

CREATE INDEX IF NOT EXISTS idx_project_versions_analysis_id
  ON public.project_versions (project_id, analysis_id);

-- Protect analysis_results from direct DELETE while allowing parent project cascades
CREATE OR REPLACE FUNCTION public.prevent_analysis_direct_delete()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = ''
AS $$
BEGIN
  IF pg_trigger_depth() > 1
     AND NOT EXISTS (
       SELECT 1 FROM public.projects WHERE id = OLD.project_id
     )
  THEN
    RETURN OLD;
  END IF;

  RAISE EXCEPTION 'Direct deletes are not allowed on immutable table %.%',
    TG_TABLE_SCHEMA, TG_TABLE_NAME
    USING ERRCODE = '55000';
END;
$$;

DROP TRIGGER IF EXISTS trg_analysis_results_no_delete ON public.analysis_results;
CREATE TRIGGER trg_analysis_results_no_delete
  BEFORE DELETE ON public.analysis_results
  FOR EACH ROW
  EXECUTE FUNCTION public.prevent_analysis_direct_delete();

-- 3. Share Links (pinned to one specific immutable project version + snapshot)
CREATE TABLE IF NOT EXISTS public.share_links (
  id               UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  project_id       UUID NOT NULL REFERENCES public.projects(id) ON DELETE CASCADE,
  version_number   INTEGER NOT NULL CHECK (version_number >= 1),
  token_hash       TEXT UNIQUE NOT NULL CHECK (char_length(token_hash) = 64),
  created_by       UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  permissions_json JSONB NOT NULL DEFAULT '{"canComment":true,"canDecide":true}'::jsonb,
  snapshot_json    JSONB NOT NULL,
  expires_at       TIMESTAMPTZ NOT NULL,
  revoked_at       TIMESTAMPTZ,
  last_accessed_at TIMESTAMPTZ,
  created_at       TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT fk_share_links_project_version
    FOREIGN KEY (project_id, version_number)
    REFERENCES public.project_versions (project_id, version_number)
    ON DELETE CASCADE,
  CONSTRAINT chk_share_links_expiration
    CHECK (
      expires_at > created_at
      AND expires_at <= created_at + interval '90 days'
    )
);

CREATE INDEX IF NOT EXISTS idx_share_links_project_created
  ON public.share_links (project_id, created_at DESC);

-- Dedicated UPDATE trigger for share_links:
-- Locks all immutable columns (snapshot_json, token_hash, permissions_json,
-- expires_at, project_id, version_number, created_by, id, created_at).
-- Allows last_accessed_at updates and revoked_at NULL -> timestamp ONLY.
CREATE OR REPLACE FUNCTION public.prevent_share_link_tampering()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = ''
AS $$
BEGIN
  IF NEW.id IS NOT DISTINCT FROM OLD.id
     AND NEW.project_id IS NOT DISTINCT FROM OLD.project_id
     AND NEW.version_number IS NOT DISTINCT FROM OLD.version_number
     AND NEW.token_hash IS NOT DISTINCT FROM OLD.token_hash
     AND NEW.created_by IS NOT DISTINCT FROM OLD.created_by
     AND NEW.permissions_json IS NOT DISTINCT FROM OLD.permissions_json
     AND NEW.snapshot_json IS NOT DISTINCT FROM OLD.snapshot_json
     AND NEW.expires_at IS NOT DISTINCT FROM OLD.expires_at
     AND NEW.created_at IS NOT DISTINCT FROM OLD.created_at
     AND (
       NEW.revoked_at IS NOT DISTINCT FROM OLD.revoked_at
       OR (OLD.revoked_at IS NULL AND NEW.revoked_at IS NOT NULL)
     )
  THEN
    RETURN NEW;
  END IF;

  RAISE EXCEPTION 'Forbidden mutation on %.%: only last_accessed_at updates and one-way revoked_at (NULL -> timestamp) are allowed',
    TG_TABLE_SCHEMA, TG_TABLE_NAME
    USING ERRCODE = '55000';
END;
$$;

DROP TRIGGER IF EXISTS trg_share_links_immutable ON public.share_links;
CREATE TRIGGER trg_share_links_immutable
  BEFORE UPDATE ON public.share_links
  FOR EACH ROW
  EXECUTE FUNCTION public.prevent_share_link_tampering();

-- 4. Review Decisions (append-only client comments & decision sign-offs)
CREATE TABLE IF NOT EXISTS public.review_decisions (
  id             UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  project_id     UUID NOT NULL REFERENCES public.projects(id) ON DELETE CASCADE,
  share_link_id  UUID REFERENCES public.share_links(id) ON DELETE SET NULL,
  target_type    TEXT NOT NULL CHECK (
                   target_type IN ('brief', 'deliverable', 'checklist', 'question', 'missing', 'unclear')
                 ),
  target_id      TEXT NOT NULL CHECK (char_length(btrim(target_id)) BETWEEN 1 AND 128),
  decision       TEXT NOT NULL CHECK (
                   decision IN ('comment', 'confirm', 'defer', 'request_change')
                 ),
  comment        TEXT CHECK (comment IS NULL OR char_length(comment) <= 2000),
  reviewer_name  TEXT NOT NULL CHECK (char_length(btrim(reviewer_name)) BETWEEN 1 AND 120),
  reviewer_email TEXT CHECK (reviewer_email IS NULL OR char_length(reviewer_email) <= 254),
  created_at     TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_review_decisions_project_created
  ON public.review_decisions (project_id, created_at ASC);

CREATE INDEX IF NOT EXISTS idx_review_decisions_share_link
  ON public.review_decisions (share_link_id, created_at DESC);

-- Dedicated UPDATE trigger: rejects all tampering with SQLSTATE 55000,
-- while permitting ONLY the FK ON DELETE SET NULL transition on share_link_id.
CREATE OR REPLACE FUNCTION public.prevent_review_decision_tampering()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = ''
AS $$
BEGIN
  IF OLD.share_link_id IS NOT NULL
     AND NEW.share_link_id IS NULL
     AND NEW.id IS NOT DISTINCT FROM OLD.id
     AND NEW.project_id IS NOT DISTINCT FROM OLD.project_id
     AND NEW.target_type IS NOT DISTINCT FROM OLD.target_type
     AND NEW.target_id IS NOT DISTINCT FROM OLD.target_id
     AND NEW.decision IS NOT DISTINCT FROM OLD.decision
     AND NEW.comment IS NOT DISTINCT FROM OLD.comment
     AND NEW.reviewer_name IS NOT DISTINCT FROM OLD.reviewer_name
     AND NEW.reviewer_email IS NOT DISTINCT FROM OLD.reviewer_email
     AND NEW.created_at IS NOT DISTINCT FROM OLD.created_at
  THEN
    RETURN NEW;
  END IF;

  RAISE EXCEPTION 'Updates are not allowed on append-only table %.% (except FK share_link_id nullification)',
    TG_TABLE_SCHEMA, TG_TABLE_NAME
    USING ERRCODE = '55000';
END;
$$;

DROP TRIGGER IF EXISTS trg_review_decisions_immutable ON public.review_decisions;
CREATE TRIGGER trg_review_decisions_immutable
  BEFORE UPDATE ON public.review_decisions
  FOR EACH ROW
  EXECUTE FUNCTION public.prevent_review_decision_tampering();

-- Dedicated DELETE trigger: rejects direct DELETE with SQLSTATE 55000,
-- while permitting cascading DELETE when the parent project row is deleted.
CREATE OR REPLACE FUNCTION public.prevent_review_decision_direct_delete()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = ''
AS $$
BEGIN
  IF pg_trigger_depth() > 1
     AND NOT EXISTS (
       SELECT 1 FROM public.projects WHERE id = OLD.project_id
     )
  THEN
    RETURN OLD;
  END IF;

  RAISE EXCEPTION 'Direct deletes are not allowed on append-only table %.%',
    TG_TABLE_SCHEMA, TG_TABLE_NAME
    USING ERRCODE = '55000';
END;
$$;

DROP TRIGGER IF EXISTS trg_review_decisions_no_delete ON public.review_decisions;
CREATE TRIGGER trg_review_decisions_no_delete
  BEFORE DELETE ON public.review_decisions
  FOR EACH ROW
  EXECUTE FUNCTION public.prevent_review_decision_direct_delete();

-- ============================================================
-- Security — Route ALL collaboration access through Express
-- Revoke direct PostgREST access from anon & authenticated roles.
-- (Does NOT revoke privileges from the backend DATABASE_URL role.)
-- ============================================================

ALTER TABLE public.share_links ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.review_decisions ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "share_links_insert_own" ON public.share_links;
DROP POLICY IF EXISTS "share_links_update_own" ON public.share_links;
DROP POLICY IF EXISTS "share_links_delete_own" ON public.share_links;
DROP POLICY IF EXISTS "review_decisions_insert_own" ON public.review_decisions;
DROP POLICY IF EXISTS "share_links_select_own" ON public.share_links;
DROP POLICY IF EXISTS "review_decisions_select_own" ON public.review_decisions;

REVOKE ALL ON TABLE public.share_links FROM anon, authenticated;
REVOKE ALL ON TABLE public.review_decisions FROM anon, authenticated;
