import {
  computeExpiresAt,
  generateShareToken,
  hashShareToken,
  isValidTokenFormat,
} from '../utils/shareTokens.js';

function mapShareMetadata(row) {
  return {
    id: row.id,
    versionNumber: row.version_number,
    permissions: row.permissions_json || { canComment: true, canDecide: true },
    expiresAt: row.expires_at ?? null,
    revokedAt: row.revoked_at ?? null,
    lastAccessedAt: row.last_accessed_at ?? null,
    createdAt: row.created_at,
  };
}

function mapDecisionRow(row) {
  return {
    id: row.id,
    targetType: row.target_type,
    targetId: row.target_id,
    decision: row.decision,
    comment: row.comment ?? null,
    reviewerName: row.reviewer_name,
    reviewerEmail: row.reviewer_email ?? null,
    shareVersionNumber: row.share_version_number ?? null,
    createdAt: row.created_at,
  };
}

/**
 * Produces a strictly sanitized, self-contained, read-only client review snapshot
 * captured at share creation time. NEVER includes owner email, owner ID, project ID,
 * analysis ID, token hash, share link ID, or unshared project versions.
 *
 * Metadata note:
 * - `projectTitle` and `status` are captured as share-time metadata from `public.projects`
 *   (not historical version fields).
 * - `brief`, `checklist`, `questions`, `confirmed`, `unclear`, `missing`, `sourceLanguage`,
 *   and `outputLanguage` are strictly bound to the pinned version and its `analysis_id`.
 */
export function buildSanitizedSnapshot(row) {
  const briefJson = row.brief_json || {};
  const analysisJson = row.analysis_payload || {};
  const checklistJson = Array.isArray(row.checklist_json) ? row.checklist_json : [];
  const questionsJson = Array.isArray(row.questions_json) ? row.questions_json : [];

  const rawDeliverables = Array.isArray(briefJson.deliverableItems)
    ? briefJson.deliverableItems
    : Array.isArray(briefJson.confirmedDeliverables)
    ? briefJson.confirmedDeliverables.map((entry, idx) =>
        typeof entry === 'string'
          ? { id: `deliverable-${idx + 1}`, text: entry, evidence: '' }
          : { id: entry?.id || `deliverable-${idx + 1}`, ...entry }
      )
    : [];

  // Build authoritative lookup of server-verified deliverables strictly from
  // immutable `analysis_results.payload_json` — NEVER trust editable `brief_json.evidenceSpan.verified`.
  const serverVerifiedDeliverables = new Set();
  const analysisDeliverables = Array.isArray(analysisJson?.brief?.confirmedDeliverableItems)
    ? analysisJson.brief.confirmedDeliverableItems
    : [];
  for (const ad of analysisDeliverables) {
    if (
      ad?.provenanceStatus === 'evidence_backed' &&
      ad?.evidenceSpan?.verified === true &&
      typeof ad?.text === 'string' &&
      typeof ad?.evidence === 'string' &&
      ad.evidence.trim().length > 0
    ) {
      serverVerifiedDeliverables.add(`${ad.text.trim()}\0${ad.evidence}`);
    }
  }

  const deliverables = rawDeliverables
    .filter((d) => typeof d?.text === 'string' && d.text.trim().length > 0)
    .map((d, idx) => {
      const evidence = typeof d.evidence === 'string' ? d.evidence : '';
      const isUserModified =
        d.sourceType === 'user_added' || d.sourceType === 'user_edited';
      const verifiedKey = `${d.text.trim()}\0${evidence}`;
      const evidenceVerified =
        !isUserModified &&
        evidence.trim().length > 0 &&
        serverVerifiedDeliverables.has(verifiedKey);

      return {
        id: d.id || `deliverable-${idx + 1}`,
        text: d.text,
        evidence,
        evidenceVerified,
        provenanceStatus: evidenceVerified
          ? 'evidence_backed'
          : isUserModified
          ? d.sourceType
          : 'unverified_suggestion',
      };
    });

  const normalizeTranslation = (value) =>
    typeof value === 'string' && value.trim().length > 0 ? value.trim() : null;

  const confirmed = (Array.isArray(analysisJson.confirmed) ? analysisJson.confirmed : []).map(
    (c, idx) => ({
      id: c.id || `confirmed-${idx + 1}`,
      item: c.item,
      evidence: c.evidence,
      evidenceTranslation: normalizeTranslation(c.evidenceTranslation),
      reason: c.reason,
      evidenceVerified: Boolean(c.evidenceSpan?.verified),
    })
  );

  const unclear = (Array.isArray(analysisJson.unclear) ? analysisJson.unclear : []).map(
    (u, idx) => ({
      id: u.id || `unclear-${idx + 1}`,
      term: u.term,
      evidence: u.evidence,
      evidenceTranslation: normalizeTranslation(u.evidenceTranslation),
      reason: u.reason,
      evidenceVerified: Boolean(u.evidenceSpan?.verified),
    })
  );

  const missing = (Array.isArray(analysisJson.missing) ? analysisJson.missing : []).map(
    (m, idx) => ({
      id: `missing-${idx + 1}`,
      category: m.category,
      reason: m.reason,
    })
  );

  const checklist = checklistJson.map((item, idx) => ({
    id: item.id || `chk-${idx + 1}`,
    task: item.task,
    status: item.status === 'confirmed' ? 'confirmed' : 'needs_clarification',
    completed: Boolean(item.completed),
    evidence: typeof item.evidence === 'string' ? item.evidence : null,
  }));

  const questions = questionsJson.map((q, idx) => ({
    id: q.id || `q-${idx + 1}`,
    priority: q.priority ?? idx + 1,
    question: q.question,
    category: q.category || 'General',
  }));

  return {
    projectTitle: row.title,
    versionNumber: row.version_number,
    versionLabel: row.version_label ?? null,
    status: row.status,
    sourceLanguage: row.source_language,
    outputLanguage: row.output_language,
    detectedLanguage: row.detected_lang || 'unknown',
    brief: {
      overview: briefJson.overview || 'To be confirmed.',
      unresolvedNote: briefJson.unresolvedNote || 'To be confirmed.',
      deliverables,
    },
    confirmed,
    unclear,
    missing,
    checklist,
    questions,
  };
}

function hydrateSharedResponse(row) {
  const stored = row.snapshot_json || {};
  return {
    ...stored,
    permissions: row.permissions_json || { canComment: true, canDecide: true },
    expiresAt: row.expires_at,
    sharedAt: row.share_created_at,
  };
}

/**
 * Validates that a client decision's targetType + targetId actually exist
 * inside the pinned shared snapshot.
 */
export function isValidTargetInSnapshot(snapshot, targetType, targetId) {
  switch (targetType) {
    case 'brief':
      return targetId === 'brief' || targetId === 'overview' || targetId === 'unresolved';
    case 'deliverable':
      return (snapshot?.brief?.deliverables || []).some((d) => d.id === targetId);
    case 'checklist':
      return (snapshot?.checklist || []).some((c) => c.id === targetId);
    case 'question':
      return (snapshot?.questions || []).some((q) => q.id === targetId);
    case 'missing':
      return (snapshot?.missing || []).some(
        (m) => m.id === targetId || m.category === targetId
      );
    case 'unclear':
      return (snapshot?.unclear || []).some((u) => u.id === targetId);
    default:
      return false;
  }
}

function classifyShareStatus(row, nowMs = Date.now()) {
  if (!row) return 'not_found';
  if (row.revoked_at) return 'revoked';
  if (!row.expires_at || new Date(row.expires_at).getTime() <= nowMs) return 'expired';
  return 'active';
}

export function createCollaborationRepository({ db }) {
  return {
    async createShare({
      projectId,
      ownerId,
      versionNumber,
      expiresInDays = 14,
      permissions = { canComment: true, canDecide: true },
    }) {
      return db.withTransaction(async (tx) => {
        const ownerRes = await tx.query(
          `SELECT id, title, status, source_language, output_language
           FROM public.projects
           WHERE id = $1 AND owner_id = $2
           FOR UPDATE`,
          [projectId, ownerId]
        );
        const project = ownerRes?.rows?.[0];
        if (!project) {
          return { status: 'project_not_found' };
        }

        // Obtain analysis_payload strictly from the selected version's own analysis_id
        // (verified to belong to the same project) — NEVER from mutable workspace_states.
        const versionRes = await tx.query(
          `SELECT
             v.version_number, v.label AS version_label, v.analysis_id,
             v.brief_json, v.checklist_json, v.questions_json,
             a.payload_json AS analysis_payload,
             a.source_language AS analysis_source_language,
             a.output_language AS analysis_output_language,
             r.detected_lang AS request_detected_lang
           FROM public.project_versions v
           INNER JOIN public.analysis_results a
             ON a.id = v.analysis_id AND a.project_id = v.project_id
           LEFT JOIN public.original_requests r
             ON r.id = a.original_request_id
           WHERE v.project_id = $1 AND v.version_number = $2`,
          [projectId, versionNumber]
        );
        const version = versionRes?.rows?.[0];
        if (!version) {
          return { status: 'version_not_found' };
        }

        const snapshot = buildSanitizedSnapshot({
          title: project.title,
          status: project.status,
          source_language: version.analysis_source_language || project.source_language,
          output_language: version.analysis_output_language || project.output_language,
          detected_lang: version.request_detected_lang || 'unknown',
          version_number: version.version_number,
          version_label: version.version_label,
          brief_json: version.brief_json,
          checklist_json: version.checklist_json,
          questions_json: version.questions_json,
          analysis_payload: version.analysis_payload || {},
        });

        const rawToken = generateShareToken();
        const tokenHash = hashShareToken(rawToken);
        const expiresAt = computeExpiresAt(expiresInDays);
        const safePermissions = {
          canComment: Boolean(permissions.canComment),
          canDecide: Boolean(permissions.canDecide),
        };

        const insertRes = await tx.query(
          `INSERT INTO public.share_links
             (project_id, version_number, token_hash, created_by, permissions_json, snapshot_json, expires_at)
           VALUES ($1, $2, $3, $4, $5::jsonb, $6::jsonb, $7)
           RETURNING id, version_number, permissions_json, expires_at, revoked_at, last_accessed_at, created_at`,
          [
            projectId,
            versionNumber,
            tokenHash,
            ownerId,
            JSON.stringify(safePermissions),
            JSON.stringify(snapshot),
            expiresAt,
          ]
        );

        const row = insertRes.rows[0];
        return {
          status: 'created',
          share: {
            ...mapShareMetadata(row),
            // Raw token returned ONLY ONCE at creation
            token: rawToken,
          },
        };
      });
    },

    async listShares({ projectId, ownerId }) {
      const ownerRes = await db.query(
        'SELECT id FROM public.projects WHERE id = $1 AND owner_id = $2',
        [projectId, ownerId]
      );
      if (!ownerRes?.rows?.[0]) return null;

      const res = await db.query(
        `SELECT id, version_number, permissions_json, expires_at, revoked_at, last_accessed_at, created_at
         FROM public.share_links
         WHERE project_id = $1
         ORDER BY created_at DESC`,
        [projectId]
      );
      return (res?.rows || []).map(mapShareMetadata);
    },

    async revokeShare({ projectId, shareId, ownerId }) {
      const res = await db.query(
        `UPDATE public.share_links s
         SET revoked_at = COALESCE(s.revoked_at, now())
         FROM public.projects p
         WHERE s.id = $1
           AND s.project_id = $2
           AND p.id = s.project_id
           AND p.owner_id = $3
         RETURNING s.id, s.version_number, s.permissions_json, s.expires_at, s.revoked_at, s.last_accessed_at, s.created_at`,
        [shareId, projectId, ownerId]
      );
      const row = res?.rows?.[0];
      return row ? mapShareMetadata(row) : null;
    },

    async listDecisions({ projectId, ownerId }) {
      const ownerRes = await db.query(
        'SELECT id FROM public.projects WHERE id = $1 AND owner_id = $2',
        [projectId, ownerId]
      );
      if (!ownerRes?.rows?.[0]) return null;

      const res = await db.query(
        `SELECT d.id, d.target_type, d.target_id, d.decision, d.comment,
                d.reviewer_name, d.reviewer_email, d.created_at,
                s.version_number AS share_version_number
         FROM public.review_decisions d
         LEFT JOIN public.share_links s ON s.id = d.share_link_id
         WHERE d.project_id = $1
         ORDER BY d.created_at ASC, d.id ASC`,
        [projectId]
      );
      return (res?.rows || []).map(mapDecisionRow);
    },

    async getSharedSnapshotByToken({ rawToken }) {
      if (!isValidTokenFormat(rawToken)) {
        return { status: 'not_found' };
      }

      const tokenHash = hashShareToken(rawToken);
      // Reads EXCLUSIVELY from share_links.snapshot_json — never joins mutable workspace_states
      const res = await db.query(
        `SELECT id AS share_id, version_number, permissions_json, snapshot_json,
                expires_at, revoked_at, created_at AS share_created_at
         FROM public.share_links
         WHERE token_hash = $1`,
        [tokenHash]
      );

      const row = res?.rows?.[0];
      const status = classifyShareStatus(row);
      if (status !== 'active') {
        return { status };
      }

      await db.query(
        'UPDATE public.share_links SET last_accessed_at = now() WHERE id = $1',
        [row.share_id]
      );

      return {
        status: 'active',
        snapshot: hydrateSharedResponse(row),
      };
    },

    async submitDecisionByToken({
      rawToken,
      targetType,
      targetId,
      decision,
      comment = null,
      reviewerName,
      reviewerEmail = null,
    }) {
      if (!isValidTokenFormat(rawToken)) {
        return { status: 'not_found' };
      }

      const tokenHash = hashShareToken(rawToken);
      // Validates target strictly against the immutable share_links.snapshot_json
      const res = await db.query(
        `SELECT id AS share_id, project_id, version_number, permissions_json, snapshot_json,
                expires_at, revoked_at, created_at AS share_created_at
         FROM public.share_links
         WHERE token_hash = $1`,
        [tokenHash]
      );

      const row = res?.rows?.[0];
      const status = classifyShareStatus(row);
      if (status !== 'active') {
        return { status };
      }

      const permissions = row.permissions_json || { canComment: false, canDecide: false };
      if (decision === 'comment' && !permissions.canComment) {
        return { status: 'forbidden', reason: 'Commenting is disabled for this share link.' };
      }
      if (decision !== 'comment' && !permissions.canDecide) {
        return { status: 'forbidden', reason: 'Decision actions are disabled for this share link.' };
      }

      const snapshot = hydrateSharedResponse(row);
      if (!isValidTargetInSnapshot(snapshot, targetType, targetId)) {
        return { status: 'invalid_target' };
      }

      const insertRes = await db.query(
        `INSERT INTO public.review_decisions
           (project_id, share_link_id, target_type, target_id, decision, comment, reviewer_name, reviewer_email)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
         RETURNING id, target_type, target_id, decision, comment, reviewer_name, created_at`,
        [
          row.project_id,
          row.share_id,
          targetType,
          targetId,
          decision,
          comment,
          reviewerName,
          reviewerEmail,
        ]
      );

      const recorded = insertRes.rows[0];
      return {
        status: 'recorded',
        decision: {
          targetType: recorded.target_type,
          targetId: recorded.target_id,
          decision: recorded.decision,
          comment: recorded.comment ?? null,
          reviewerName: recorded.reviewer_name,
          shareVersionNumber: row.version_number,
          createdAt: recorded.created_at,
        },
      };
    },
  };
}
