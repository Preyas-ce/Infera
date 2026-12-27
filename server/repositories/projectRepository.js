import { resolveAnalysisEvidence } from '../evidenceResolver.js';

/**
 * Deterministic JSON serialization (sorted object keys) for comparing
 * workspace state equality without false positives from key ordering.
 */
function canonicalJson(value) {
  if (value === null || typeof value !== 'object') {
    return JSON.stringify(value);
  }
  if (Array.isArray(value)) {
    return `[${value.map((item) => canonicalJson(item)).join(',')}]`;
  }
  const keys = Object.keys(value).sort();
  return `{${keys.map((k) => `${JSON.stringify(k)}:${canonicalJson(value[k])}`).join(',')}}`;
}

/**
 * Strips any client-supplied verification/span/provenance claims and re-runs
 * the server's deterministic evidence resolver against the untouched raw request.
 */
export function reverifyIncomingAnalysis(rawRequestText, incomingAnalysis) {
  const normalizeTranslation = (val) =>
    typeof val === 'string' && val.trim().length > 0 ? val : null;

  const rawConfirmed = (incomingAnalysis.confirmed || []).map((entry) => ({
    item: entry.item,
    evidence: entry.evidence,
    evidenceTranslation: normalizeTranslation(entry.evidenceTranslation),
    reason: entry.reason,
  }));

  const rawUnclear = (incomingAnalysis.unclear || []).map((entry) => ({
    term: entry.term,
    evidence: entry.evidence,
    evidenceTranslation: normalizeTranslation(entry.evidenceTranslation),
    reason: entry.reason,
  }));

  const rawMissing = (incomingAnalysis.missing || []).map((entry) => ({
    category: entry.category,
    reason: entry.reason,
  }));

  const incomingBrief = incomingAnalysis.brief || {};
  const deliverableSource =
    Array.isArray(incomingBrief.confirmedDeliverableItems) ||
    Array.isArray(incomingBrief.unverifiedDeliverableItems)
      ? [
          ...(incomingBrief.confirmedDeliverableItems || []),
          ...(incomingBrief.unverifiedDeliverableItems || []),
        ]
      : incomingBrief.confirmedDeliverables || [];

  const rawDeliverables = deliverableSource.map((entry) =>
    typeof entry === 'string'
      ? { text: entry, evidence: '' }
      : { text: entry.text, evidence: entry.evidence || '' }
  );

  const rawChecklist = (incomingAnalysis.checklist || []).map((entry, index) => ({
    id: entry.id || `chk-${index + 1}`,
    task: entry.task,
    status: entry.status === 'confirmed' ? 'confirmed' : 'needs_clarification',
    evidence: typeof entry.evidence === 'string' ? entry.evidence : null,
  }));

  const rawQuestions = (incomingAnalysis.clientQuestions || []).slice(0, 6).map((q) => ({
    priority: q.priority,
    question: q.question,
    category: q.category,
  }));

  return resolveAnalysisEvidence(rawRequestText, {
    confirmed: rawConfirmed,
    unclear: rawUnclear,
    missing: rawMissing,
    brief: {
      overview: incomingBrief.overview,
      confirmedDeliverables: rawDeliverables,
      unresolvedNote: incomingBrief.unresolvedNote,
    },
    checklist: rawChecklist,
    clientQuestions: rawQuestions,
  });
}

function mapProjectRow(row) {
  return {
    id: row.id,
    title: row.title,
    status: row.status,
    sourceLanguage: row.source_language,
    outputLanguage: row.output_language,
    currentVersion: row.current_version,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function mapVersionSummary(row) {
  return {
    id: row.id,
    projectId: row.project_id,
    versionNumber: row.version_number,
    label: row.label ?? null,
    changeSummary: row.change_summary ?? null,
    createdBy: row.created_by ?? null,
    createdAt: row.created_at,
  };
}

/**
 * Dependency-injectable repository for projects, immutable requests/analyses,
 * mutable workspace states, and immutable version snapshots.
 */
export function createProjectRepository({ db }) {
  return {
    async listProjects({ ownerId, limit = 20, offset = 0 }) {
      const countResult = await db.query(
        'SELECT COUNT(*)::int AS total FROM public.projects WHERE owner_id = $1',
        [ownerId]
      );
      const total = countResult?.rows?.[0]?.total ?? 0;

      const listResult = await db.query(
        `SELECT id, title, status, source_language, output_language, current_version, created_at, updated_at
         FROM public.projects
         WHERE owner_id = $1
         ORDER BY updated_at DESC, id DESC
         LIMIT $2 OFFSET $3`,
        [ownerId, limit, offset]
      );

      return {
        projects: (listResult?.rows || []).map(mapProjectRow),
        pagination: { total, limit, offset },
      };
    },

    async createProject({
      ownerId,
      title,
      requestText,
      analysis,
      brief = null,
      checklist = null,
      questions = null,
      sourceLanguage = 'en',
      outputLanguage = 'en',
      modelUsed = null,
      detectedLang = null,
    }) {
      // Server-side evidence re-verification against exact raw request text
      const verifiedAnalysis = reverifyIncomingAnalysis(requestText, analysis);
      const initialBrief = brief ?? verifiedAnalysis.brief;
      const initialChecklist = checklist ?? verifiedAnalysis.checklist;
      const initialQuestions = questions ?? verifiedAnalysis.clientQuestions;

      return db.withTransaction(async (tx) => {
        const projectRes = await tx.query(
          `INSERT INTO public.projects
             (owner_id, title, status, source_language, output_language, current_version)
           VALUES ($1, $2, 'draft', $3, $4, 1)
           RETURNING id, title, status, source_language, output_language, current_version, created_at, updated_at`,
          [ownerId, title, sourceLanguage, outputLanguage]
        );
        const project = projectRes.rows[0];

        const requestRes = await tx.query(
          `INSERT INTO public.original_requests (project_id, raw_text, detected_lang)
           VALUES ($1, $2, $3)
           RETURNING id, raw_text, detected_lang, created_at`,
          [project.id, requestText, detectedLang]
        );
        const originalRequest = requestRes.rows[0];

        const analysisRes = await tx.query(
          `INSERT INTO public.analysis_results
             (project_id, original_request_id, model_used, source_language, output_language, payload_json, meta_json)
           VALUES ($1, $2, $3, $4, $5, $6::jsonb, $7::jsonb)
           RETURNING id, model_used, source_language, output_language, payload_json, meta_json, created_at`,
          [
            project.id,
            originalRequest.id,
            modelUsed,
            sourceLanguage,
            outputLanguage,
            JSON.stringify(verifiedAnalysis),
            JSON.stringify(verifiedAnalysis.meta),
          ]
        );
        const analysisRow = analysisRes.rows[0];

        await tx.query(
          `INSERT INTO public.workspace_states
             (project_id, analysis_id, brief_json, checklist_json, questions_json, updated_by)
           VALUES ($1, $2, $3::jsonb, $4::jsonb, $5::jsonb, $6)`,
          [
            project.id,
            analysisRow.id,
            JSON.stringify(initialBrief),
            JSON.stringify(initialChecklist),
            JSON.stringify(initialQuestions),
            ownerId,
          ]
        );

        const versionRes = await tx.query(
          `INSERT INTO public.project_versions
             (project_id, analysis_id, version_number, label, change_summary, brief_json, checklist_json, questions_json, created_by)
           VALUES ($1, $2, 1, $3, $4, $5::jsonb, $6::jsonb, $7::jsonb, $8)
           RETURNING id, project_id, analysis_id, version_number, label, change_summary, created_by, created_at`,
          [
            project.id,
            analysisRow.id,
            'Initial draft',
            'Saved initial analysis and workspace baseline.',
            JSON.stringify(initialBrief),
            JSON.stringify(initialChecklist),
            JSON.stringify(initialQuestions),
            ownerId,
          ]
        );

        return {
          project: mapProjectRow(project),
          currentVersion: mapVersionSummary(versionRes.rows[0]),
          originalRequest: {
            id: originalRequest.id,
            rawText: originalRequest.raw_text,
            detectedLang: originalRequest.detected_lang,
            createdAt: originalRequest.created_at,
          },
          analysis: analysisRow.payload_json,
          workspace: {
            brief: initialBrief,
            checklist: initialChecklist,
            questions: initialQuestions,
          },
        };
      });
    },

    async getProjectById({ projectId, ownerId }) {
      const result = await db.query(
        `SELECT
           p.id, p.title, p.status, p.source_language, p.output_language,
           p.current_version, p.created_at, p.updated_at,
           r.id AS request_id, r.raw_text, r.detected_lang, r.created_at AS request_created_at,
           a.id AS analysis_id, a.model_used, a.payload_json AS analysis_payload,
           a.meta_json AS analysis_meta, a.created_at AS analysis_created_at,
           w.brief_json, w.checklist_json, w.questions_json,
           w.updated_at AS workspace_updated_at,
           v.id AS version_id, v.version_number, v.label AS version_label,
           v.change_summary AS version_change_summary, v.created_at AS version_created_at
         FROM public.projects p
         INNER JOIN public.workspace_states w ON w.project_id = p.id
         INNER JOIN public.analysis_results a ON a.id = w.analysis_id
         INNER JOIN public.original_requests r ON r.id = a.original_request_id
         LEFT JOIN public.project_versions v
           ON v.project_id = p.id AND v.version_number = p.current_version
         WHERE p.id = $1 AND p.owner_id = $2`,
        [projectId, ownerId]
      );

      const row = result?.rows?.[0];
      if (!row) return null;

      return {
        project: mapProjectRow(row),
        originalRequest: {
          id: row.request_id,
          rawText: row.raw_text,
          detectedLang: row.detected_lang,
          createdAt: row.request_created_at,
        },
        analysis: row.analysis_payload,
        analysisMeta: {
          id: row.analysis_id,
          modelUsed: row.model_used,
          createdAt: row.analysis_created_at,
        },
        workspace: {
          brief: row.brief_json,
          checklist: row.checklist_json,
          questions: row.questions_json,
          updatedAt: row.workspace_updated_at,
        },
        currentVersion: row.version_id
          ? {
              id: row.version_id,
              versionNumber: row.version_number,
              label: row.version_label ?? null,
              changeSummary: row.version_change_summary ?? null,
              createdAt: row.version_created_at,
            }
          : null,
      };
    },

    async updateWorkspace({
      projectId,
      ownerId,
      brief,
      checklist,
      questions,
      label = null,
      changeSummary = null,
    }) {
      return db.withTransaction(async (tx) => {
        // Lock the project row to serialize concurrent version numbering
        const lockRes = await tx.query(
          `SELECT id, current_version, title, status, source_language, output_language, created_at, updated_at
           FROM public.projects
           WHERE id = $1 AND owner_id = $2
           FOR UPDATE`,
          [projectId, ownerId]
        );
        const project = lockRes?.rows?.[0];
        if (!project) return null;

        const stateRes = await tx.query(
          `SELECT analysis_id, brief_json, checklist_json, questions_json
           FROM public.workspace_states
           WHERE project_id = $1`,
          [projectId]
        );
        const currentState = stateRes?.rows?.[0];
        if (!currentState) return null;

        const unchanged =
          canonicalJson(currentState.brief_json) === canonicalJson(brief) &&
          canonicalJson(currentState.checklist_json) === canonicalJson(checklist) &&
          canonicalJson(currentState.questions_json) === canonicalJson(questions);

        if (unchanged) {
          return {
            unchanged: true,
            project: mapProjectRow(project),
            version: null,
          };
        }

        const nextVersion = project.current_version + 1;

        await tx.query(
          `UPDATE public.workspace_states
           SET brief_json = $2::jsonb,
               checklist_json = $3::jsonb,
               questions_json = $4::jsonb,
               updated_by = $5
           WHERE project_id = $1`,
          [
            projectId,
            JSON.stringify(brief),
            JSON.stringify(checklist),
            JSON.stringify(questions),
            ownerId,
          ]
        );

        const updatedProjectRes = await tx.query(
          `UPDATE public.projects
           SET current_version = $2
           WHERE id = $1 AND owner_id = $3
           RETURNING id, title, status, source_language, output_language, current_version, created_at, updated_at`,
          [projectId, nextVersion, ownerId]
        );

        const versionRes = await tx.query(
          `INSERT INTO public.project_versions
             (project_id, analysis_id, version_number, label, change_summary, brief_json, checklist_json, questions_json, created_by)
           VALUES ($1, $2, $3, $4, $5, $6::jsonb, $7::jsonb, $8::jsonb, $9)
           RETURNING id, project_id, analysis_id, version_number, label, change_summary, created_by, created_at`,
          [
            projectId,
            currentState.analysis_id,
            nextVersion,
            label || `Version ${nextVersion}`,
            changeSummary || 'Saved workspace edits.',
            JSON.stringify(brief),
            JSON.stringify(checklist),
            JSON.stringify(questions),
            ownerId,
          ]
        );

        return {
          unchanged: false,
          project: mapProjectRow(updatedProjectRes.rows[0]),
          version: mapVersionSummary(versionRes.rows[0]),
        };
      });
    },

    async listVersions({ projectId, ownerId }) {
      const ownerRes = await db.query(
        'SELECT id FROM public.projects WHERE id = $1 AND owner_id = $2',
        [projectId, ownerId]
      );
      if (!ownerRes?.rows?.[0]) return null;

      const versionsRes = await db.query(
        `SELECT id, project_id, version_number, label, change_summary, created_by, created_at
         FROM public.project_versions
         WHERE project_id = $1
         ORDER BY version_number DESC`,
        [projectId]
      );

      return (versionsRes?.rows || []).map(mapVersionSummary);
    },

    async getVersion({ projectId, ownerId, versionNumber }) {
      const result = await db.query(
        `SELECT v.id, v.project_id, v.version_number, v.label, v.change_summary,
                v.brief_json, v.checklist_json, v.questions_json, v.created_by, v.created_at
         FROM public.project_versions v
         INNER JOIN public.projects p ON p.id = v.project_id
         WHERE v.project_id = $1 AND p.owner_id = $2 AND v.version_number = $3`,
        [projectId, ownerId, versionNumber]
      );

      const row = result?.rows?.[0];
      if (!row) return null;

      return {
        ...mapVersionSummary(row),
        brief: row.brief_json,
        checklist: row.checklist_json,
        questions: row.questions_json,
      };
    },

    async restoreVersion({ projectId, ownerId, versionNumber }) {
      return db.withTransaction(async (tx) => {
        // Lock project row to serialize version numbering
        const lockRes = await tx.query(
          `SELECT id, current_version, title, status, source_language, output_language, created_at, updated_at
           FROM public.projects
           WHERE id = $1 AND owner_id = $2
           FOR UPDATE`,
          [projectId, ownerId]
        );
        const project = lockRes?.rows?.[0];
        if (!project) return { status: 'project_not_found' };

        const targetRes = await tx.query(
          `SELECT version_number, analysis_id, brief_json, checklist_json, questions_json
           FROM public.project_versions
           WHERE project_id = $1 AND version_number = $2`,
          [projectId, versionNumber]
        );
        const target = targetRes?.rows?.[0];
        if (!target) return { status: 'version_not_found' };

        const nextVersion = project.current_version + 1;

        await tx.query(
          `UPDATE public.workspace_states
           SET analysis_id = $2,
               brief_json = $3::jsonb,
               checklist_json = $4::jsonb,
               questions_json = $5::jsonb,
               updated_by = $6
           WHERE project_id = $1`,
          [
            projectId,
            target.analysis_id,
            JSON.stringify(target.brief_json),
            JSON.stringify(target.checklist_json),
            JSON.stringify(target.questions_json),
            ownerId,
          ]
        );

        const updatedProjectRes = await tx.query(
          `UPDATE public.projects
           SET current_version = $2
           WHERE id = $1 AND owner_id = $3
           RETURNING id, title, status, source_language, output_language, current_version, created_at, updated_at`,
          [projectId, nextVersion, ownerId]
        );

        const versionRes = await tx.query(
          `INSERT INTO public.project_versions
             (project_id, analysis_id, version_number, label, change_summary, brief_json, checklist_json, questions_json, created_by)
           VALUES ($1, $2, $3, $4, $5, $6::jsonb, $7::jsonb, $8::jsonb, $9)
           RETURNING id, project_id, analysis_id, version_number, label, change_summary, created_by, created_at`,
          [
            projectId,
            target.analysis_id,
            nextVersion,
            `Restored from v${versionNumber}`,
            `Created new version by restoring snapshot v${versionNumber}.`,
            JSON.stringify(target.brief_json),
            JSON.stringify(target.checklist_json),
            JSON.stringify(target.questions_json),
            ownerId,
          ]
        );

        return {
          status: 'restored',
          project: mapProjectRow(updatedProjectRes.rows[0]),
          version: mapVersionSummary(versionRes.rows[0]),
          workspace: {
            brief: target.brief_json,
            checklist: target.checklist_json,
            questions: target.questions_json,
          },
        };
      });
    },

    async deleteProject({ projectId, ownerId }) {
      const result = await db.query(
        'DELETE FROM public.projects WHERE id = $1 AND owner_id = $2 RETURNING id',
        [projectId, ownerId]
      );
      return Boolean(result?.rows?.[0]?.id);
    },
  };
}
