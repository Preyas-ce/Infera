-- ============================================================
-- Infera Round 3 — Phase 2A: Persistent Project Workspaces
-- File: server/db/migrations/002_project_workspaces.sql
--
-- Prerequisites: 001_init.sql must already be applied (public.profiles,
-- public.set_updated_at()).
--
-- Design guarantees:
--   - original_requests and analysis_results are immutable baselines.
--   - workspace_states holds the current editable state (1 row per project).
--   - project_versions holds immutable numbered snapshots (UNIQUE per project).
--   - Row Level Security enforces strict owner-only access on every table.
--   - Backend queries additionally enforce WHERE owner_id = $userId on every op.
-- ============================================================

-- 1. Projects (private, owner-scoped)
CREATE TABLE IF NOT EXISTS public.projects (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id        UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  title           TEXT NOT NULL CHECK (char_length(btrim(title)) BETWEEN 1 AND 160),
  status          TEXT NOT NULL DEFAULT 'draft'
                  CHECK (status IN ('draft', 'in_review', 'confirmed', 'archived')),
  source_language TEXT NOT NULL DEFAULT 'en'
                  CHECK (source_language IN ('auto', 'en', 'hi', 'gu')),
  output_language TEXT NOT NULL DEFAULT 'en'
                  CHECK (output_language IN ('en', 'hi', 'gu')),
  current_version INTEGER NOT NULL DEFAULT 1 CHECK (current_version >= 1),
  created_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at      TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_projects_owner_updated
  ON public.projects (owner_id, updated_at DESC);

DROP TRIGGER IF EXISTS trg_projects_updated_at ON public.projects;
CREATE TRIGGER trg_projects_updated_at
  BEFORE UPDATE ON public.projects
  FOR EACH ROW
  EXECUTE FUNCTION public.set_updated_at();

-- 2. Original Requests (IMMUTABLE verbatim client request)
CREATE TABLE IF NOT EXISTS public.original_requests (
  id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  project_id    UUID NOT NULL REFERENCES public.projects(id) ON DELETE CASCADE,
  raw_text      TEXT NOT NULL CHECK (char_length(btrim(raw_text)) >= 5 AND char_length(raw_text) <= 5000),
  detected_lang TEXT CHECK (detected_lang IS NULL OR char_length(detected_lang) <= 16),
  created_at    TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_original_requests_project
  ON public.original_requests (project_id);

-- 3. Analysis Results (IMMUTABLE server-validated AI baseline)
CREATE TABLE IF NOT EXISTS public.analysis_results (
  id                  UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  project_id          UUID NOT NULL REFERENCES public.projects(id) ON DELETE CASCADE,
  original_request_id UUID NOT NULL REFERENCES public.original_requests(id) ON DELETE CASCADE,
  model_used          TEXT CHECK (model_used IS NULL OR char_length(model_used) <= 120),
  source_language     TEXT NOT NULL DEFAULT 'en'
                      CHECK (source_language IN ('auto', 'en', 'hi', 'gu')),
  output_language     TEXT NOT NULL DEFAULT 'en'
                      CHECK (output_language IN ('en', 'hi', 'gu')),
  payload_json        JSONB NOT NULL,
  meta_json           JSONB NOT NULL,
  created_at          TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_analysis_results_project
  ON public.analysis_results (project_id, created_at DESC);

-- 4. Workspace States (mutable current editable brief, checklist, questions)
CREATE TABLE IF NOT EXISTS public.workspace_states (
  project_id     UUID PRIMARY KEY REFERENCES public.projects(id) ON DELETE CASCADE,
  analysis_id    UUID NOT NULL REFERENCES public.analysis_results(id) ON DELETE CASCADE,
  brief_json     JSONB NOT NULL,
  checklist_json JSONB NOT NULL,
  questions_json JSONB NOT NULL,
  updated_at     TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_by     UUID REFERENCES public.profiles(id) ON DELETE SET NULL
);

DROP TRIGGER IF EXISTS trg_workspace_states_updated_at ON public.workspace_states;
CREATE TRIGGER trg_workspace_states_updated_at
  BEFORE UPDATE ON public.workspace_states
  FOR EACH ROW
  EXECUTE FUNCTION public.set_updated_at();

-- 5. Project Versions (IMMUTABLE numbered snapshots for history & restore)
CREATE TABLE IF NOT EXISTS public.project_versions (
  id             UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  project_id     UUID NOT NULL REFERENCES public.projects(id) ON DELETE CASCADE,
  version_number INTEGER NOT NULL CHECK (version_number >= 1),
  label          TEXT CHECK (label IS NULL OR char_length(label) <= 120),
  change_summary TEXT CHECK (change_summary IS NULL OR char_length(change_summary) <= 500),
  brief_json     JSONB NOT NULL,
  checklist_json JSONB NOT NULL,
  questions_json JSONB NOT NULL,
  created_by     UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at     TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (project_id, version_number)
);

CREATE INDEX IF NOT EXISTS idx_project_versions_project_desc
  ON public.project_versions (project_id, version_number DESC);

-- ============================================================
-- Immutability Hardening Triggers
-- Blocks accidental UPDATE on immutable baseline & history tables.
-- Does NOT block INSERT or cascading DELETE from public.projects.
-- ============================================================

CREATE OR REPLACE FUNCTION public.prevent_immutable_row_update()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = ''
AS $$
BEGIN
  RAISE EXCEPTION 'Updates are not allowed on immutable table %.%', TG_TABLE_SCHEMA, TG_TABLE_NAME
    USING ERRCODE = '55000';
END;
$$;

DROP TRIGGER IF EXISTS trg_original_requests_immutable ON public.original_requests;
CREATE TRIGGER trg_original_requests_immutable
  BEFORE UPDATE ON public.original_requests
  FOR EACH ROW
  EXECUTE FUNCTION public.prevent_immutable_row_update();

DROP TRIGGER IF EXISTS trg_analysis_results_immutable ON public.analysis_results;
CREATE TRIGGER trg_analysis_results_immutable
  BEFORE UPDATE ON public.analysis_results
  FOR EACH ROW
  EXECUTE FUNCTION public.prevent_immutable_row_update();

DROP TRIGGER IF EXISTS trg_project_versions_immutable ON public.project_versions;
CREATE TRIGGER trg_project_versions_immutable
  BEFORE UPDATE ON public.project_versions
  FOR EACH ROW
  EXECUTE FUNCTION public.prevent_immutable_row_update();

-- ============================================================
-- Row Level Security — strictly owner-only access
-- ============================================================

ALTER TABLE public.projects ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.original_requests ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.analysis_results ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.workspace_states ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.project_versions ENABLE ROW LEVEL SECURITY;

-- projects
DROP POLICY IF EXISTS "projects_select_own" ON public.projects;
CREATE POLICY "projects_select_own"
  ON public.projects FOR SELECT
  USING (auth.uid() = owner_id);

DROP POLICY IF EXISTS "projects_insert_own" ON public.projects;
CREATE POLICY "projects_insert_own"
  ON public.projects FOR INSERT
  WITH CHECK (auth.uid() = owner_id);

DROP POLICY IF EXISTS "projects_update_own" ON public.projects;
CREATE POLICY "projects_update_own"
  ON public.projects FOR UPDATE
  USING (auth.uid() = owner_id)
  WITH CHECK (auth.uid() = owner_id);

DROP POLICY IF EXISTS "projects_delete_own" ON public.projects;
CREATE POLICY "projects_delete_own"
  ON public.projects FOR DELETE
  USING (auth.uid() = owner_id);

-- original_requests (SELECT + INSERT only; immutable)
DROP POLICY IF EXISTS "original_requests_select_own" ON public.original_requests;
CREATE POLICY "original_requests_select_own"
  ON public.original_requests FOR SELECT
  USING (
    EXISTS (
      SELECT 1 FROM public.projects p
      WHERE p.id = original_requests.project_id AND p.owner_id = auth.uid()
    )
  );

DROP POLICY IF EXISTS "original_requests_insert_own" ON public.original_requests;
CREATE POLICY "original_requests_insert_own"
  ON public.original_requests FOR INSERT
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.projects p
      WHERE p.id = original_requests.project_id AND p.owner_id = auth.uid()
    )
  );

-- analysis_results (SELECT + INSERT only; immutable)
DROP POLICY IF EXISTS "analysis_results_select_own" ON public.analysis_results;
CREATE POLICY "analysis_results_select_own"
  ON public.analysis_results FOR SELECT
  USING (
    EXISTS (
      SELECT 1 FROM public.projects p
      WHERE p.id = analysis_results.project_id AND p.owner_id = auth.uid()
    )
  );

DROP POLICY IF EXISTS "analysis_results_insert_own" ON public.analysis_results;
CREATE POLICY "analysis_results_insert_own"
  ON public.analysis_results FOR INSERT
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.projects p
      WHERE p.id = analysis_results.project_id AND p.owner_id = auth.uid()
    )
  );

-- workspace_states (owner SELECT + INSERT + UPDATE)
DROP POLICY IF EXISTS "workspace_states_select_own" ON public.workspace_states;
CREATE POLICY "workspace_states_select_own"
  ON public.workspace_states FOR SELECT
  USING (
    EXISTS (
      SELECT 1 FROM public.projects p
      WHERE p.id = workspace_states.project_id AND p.owner_id = auth.uid()
    )
  );

DROP POLICY IF EXISTS "workspace_states_insert_own" ON public.workspace_states;
CREATE POLICY "workspace_states_insert_own"
  ON public.workspace_states FOR INSERT
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.projects p
      WHERE p.id = workspace_states.project_id AND p.owner_id = auth.uid()
    )
  );

DROP POLICY IF EXISTS "workspace_states_update_own" ON public.workspace_states;
CREATE POLICY "workspace_states_update_own"
  ON public.workspace_states FOR UPDATE
  USING (
    EXISTS (
      SELECT 1 FROM public.projects p
      WHERE p.id = workspace_states.project_id AND p.owner_id = auth.uid()
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.projects p
      WHERE p.id = workspace_states.project_id AND p.owner_id = auth.uid()
    )
  );

-- project_versions (SELECT + INSERT only; immutable snapshots)
DROP POLICY IF EXISTS "project_versions_select_own" ON public.project_versions;
CREATE POLICY "project_versions_select_own"
  ON public.project_versions FOR SELECT
  USING (
    EXISTS (
      SELECT 1 FROM public.projects p
      WHERE p.id = project_versions.project_id AND p.owner_id = auth.uid()
    )
  );

DROP POLICY IF EXISTS "project_versions_insert_own" ON public.project_versions;
CREATE POLICY "project_versions_insert_own"
  ON public.project_versions FOR INSERT
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.projects p
      WHERE p.id = project_versions.project_id AND p.owner_id = auth.uid()
    )
  );
