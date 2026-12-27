import express from 'express';
import cors from 'cors';
import { analyzeRequestSchema } from './schema.js';
import {
  analyzeClientRequest,
  AnalysisConfigError,
  AnalysisResponseError,
  AnalysisServiceBusyError,
  buildLanguageMeta,
} from './analyzeService.js';
import { detectRequestScript } from './utils/languageDetection.js';
import { createAuthMiddleware, createAuthVerifier } from './middleware/auth.js';
import { createDatabaseClient, DatabaseConfigError, DatabaseConnectionError } from './db/pool.js';
import { createProjectRepository } from './repositories/projectRepository.js';
import { createCollaborationRepository } from './repositories/collaborationRepository.js';
import {
  createProjectSchema,
  listProjectsQuerySchema,
  updateWorkspaceSchema,
  uuidSchema,
  versionNumberSchema,
} from './projectSchemas.js';
import {
  createDecisionSchema,
  createShareSchema,
  shareIdSchema,
} from './collaborationSchemas.js';

function createCorsOptions(rawOrigins = process.env.CORS_ORIGIN) {
  const configured = typeof rawOrigins === 'string'
    ? rawOrigins
        .split(',')
        .map((origin) => origin.trim())
        .filter(Boolean)
    : [];

  return {
    origin(origin, callback) {
      // Allow non-browser requests (no Origin header)
      if (!origin) return callback(null, true);

      if (configured.length > 0) {
        if (configured.includes(origin)) {
          return callback(null, true);
        }
        return callback(null, false);
      }

      // Default safe local dev origins when CORS_ORIGIN is not explicitly configured
      if (/^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(origin)) {
        return callback(null, true);
      }
      return callback(null, false);
    },
    methods: ['GET', 'POST', 'PATCH', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization', 'X-Share-Token'],
  };
}

function handleRouteDbError(res, err, contextLabel) {
  if (err instanceof DatabaseConfigError || err instanceof DatabaseConnectionError) {
    return res.status(503).json({
      error: 'Project storage is temporarily unavailable.',
    });
  }
  console.error(`${contextLabel} error:`, err?.name || 'UnknownError');
  return res.status(500).json({ error: 'An unexpected server error occurred.' });
}

export function createApp({
  analyzeFn = analyzeClientRequest,
  corsOrigin,
  expressApp,
  db = createDatabaseClient(),
  projectRepo = createProjectRepository({ db }),
  collaborationRepo = createCollaborationRepository({ db }),
  verifyToken = createAuthVerifier(),
} = {}) {
  const app = expressApp ?? express();
  const { requireAuth } = createAuthMiddleware({ verifyToken });

  app.disable('x-powered-by');
  app.use((_req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'no-referrer');
    res.setHeader('X-Frame-Options', 'DENY');
    next();
  });

  app.use(cors(createCorsOptions(corsOrigin)));
  // Allow larger JSON bodies strictly on authenticated project persistence routes
  app.use('/api/projects', express.json({ limit: '256kb' }));
  // Preserve strict 32kb body cap on /api/analyze and other routes
  app.use(express.json({ limit: '32kb' }));

  app.get('/api/health', (_req, res) => {
    res.json({
      status: 'ok',
      service: 'infera-server',
      timestamp: new Date().toISOString(),
    });
  });

  // Protected profile endpoint — derives user strictly from verified JWT.
  app.get('/api/auth/me', requireAuth, async (req, res) => {
    try {
      let profile = null;
      if (db?.getProfileById) {
        try {
          profile = await db.getProfileById(req.user.id);
        } catch (dbErr) {
          if (
            dbErr instanceof DatabaseConfigError ||
            dbErr instanceof DatabaseConnectionError
          ) {
            return res.status(503).json({
              error: 'Profile storage is temporarily unavailable.',
            });
          }
          throw dbErr;
        }
      }

      return res.json({
        user: {
          id: req.user.id,
          email: req.user.email,
          displayName: profile?.display_name ?? req.user.displayName ?? null,
          profileCreatedAt: profile?.created_at ?? null,
        },
      });
    } catch (err) {
      console.error('Auth me endpoint error:', err?.name || 'UnknownError');
      return res.status(500).json({ error: 'Unable to load account profile.' });
    }
  });

  app.post('/api/analyze', async (req, res) => {
    if (!req.is('application/json')) {
      return res.status(415).json({
        error: 'Content-Type must be application/json.',
      });
    }

    const parsed = analyzeRequestSchema.safeParse(req.body ?? {});
    if (!parsed.success) {
      const firstIssue = parsed.error.issues[0];
      return res.status(400).json({
        error: firstIssue?.message || 'Invalid request payload.',
      });
    }

    try {
      const { requestText, sourceLanguage, outputLanguage } = parsed.data;
      const detected = detectRequestScript(requestText);
      const languageMeta = buildLanguageMeta({
        sourceLanguage,
        outputLanguage,
        detected,
      });
      const analysis = await analyzeFn(requestText, {
        sourceLanguage,
        outputLanguage,
        detected,
      });
      if (analysis && typeof analysis === 'object' && !Array.isArray(analysis)) {
        return res.json({
          ...analysis,
          languageMeta,
        });
      }
      return res.json(analysis);
    } catch (err) {
      if (err instanceof AnalysisConfigError) {
        return res.status(500).json({
          error: 'Server analysis service is not configured. Please set GEMINI_API_KEY.',
        });
      }
      if (err instanceof AnalysisServiceBusyError) {
        return res.status(503).json({
          error: err.message,
        });
      }
      if (err instanceof AnalysisResponseError) {
        return res.status(500).json({
          error: 'Analysis response failed validation. Please try again.',
        });
      }
      console.error('Analyze endpoint error:', err?.name || 'UnknownError');
      return res.status(500).json({
        error: 'Failed to analyze client request. Please try again later.',
      });
    }
  });

  // ============================================================
  // Protected Project & Version History Routes (Phase 2A)
  // All routes derive ownerId strictly from req.user.id.
  // ============================================================

  app.get('/api/projects', requireAuth, async (req, res) => {
    const parsed = listProjectsQuerySchema.safeParse(req.query);
    if (!parsed.success) {
      return res.status(400).json({ error: 'Invalid pagination parameters.' });
    }
    try {
      const result = await projectRepo.listProjects({
        ownerId: req.user.id,
        limit: parsed.data.limit,
        offset: parsed.data.offset,
      });
      return res.json(result);
    } catch (err) {
      return handleRouteDbError(res, err, 'List projects');
    }
  });

  app.post('/api/projects', requireAuth, async (req, res) => {
    if (!req.is('application/json')) {
      return res.status(415).json({ error: 'Content-Type must be application/json.' });
    }
    const parsed = createProjectSchema.safeParse(req.body ?? {});
    if (!parsed.success) {
      const firstIssue = parsed.error.issues[0];
      return res.status(400).json({ error: firstIssue?.message || 'Invalid project payload.' });
    }
    try {
      const created = await projectRepo.createProject({
        ownerId: req.user.id,
        title: parsed.data.title,
        requestText: parsed.data.requestText,
        analysis: parsed.data.analysis,
        brief: parsed.data.brief ?? null,
        checklist: parsed.data.checklist ?? null,
        questions: parsed.data.questions ?? null,
        sourceLanguage: parsed.data.sourceLanguage,
        outputLanguage: parsed.data.outputLanguage,
        modelUsed: parsed.data.modelUsed ?? null,
        detectedLang: parsed.data.detectedLang ?? null,
      });
      return res.status(201).json(created);
    } catch (err) {
      return handleRouteDbError(res, err, 'Create project');
    }
  });

  app.get('/api/projects/:id', requireAuth, async (req, res) => {
    const idParsed = uuidSchema.safeParse(req.params.id);
    if (!idParsed.success) {
      return res.status(400).json({ error: 'Invalid project identifier.' });
    }
    try {
      const data = await projectRepo.getProjectById({
        projectId: idParsed.data,
        ownerId: req.user.id,
      });
      if (!data) {
        return res.status(404).json({ error: 'Project not found.' });
      }
      return res.json(data);
    } catch (err) {
      return handleRouteDbError(res, err, 'Get project');
    }
  });

  app.patch('/api/projects/:id/workspace', requireAuth, async (req, res) => {
    if (!req.is('application/json')) {
      return res.status(415).json({ error: 'Content-Type must be application/json.' });
    }
    const idParsed = uuidSchema.safeParse(req.params.id);
    if (!idParsed.success) {
      return res.status(400).json({ error: 'Invalid project identifier.' });
    }
    const bodyParsed = updateWorkspaceSchema.safeParse(req.body ?? {});
    if (!bodyParsed.success) {
      const firstIssue = bodyParsed.error.issues[0];
      return res.status(400).json({ error: firstIssue?.message || 'Invalid workspace payload.' });
    }
    try {
      const updated = await projectRepo.updateWorkspace({
        projectId: idParsed.data,
        ownerId: req.user.id,
        brief: bodyParsed.data.brief,
        checklist: bodyParsed.data.checklist,
        questions: bodyParsed.data.questions,
        label: bodyParsed.data.label ?? null,
        changeSummary: bodyParsed.data.changeSummary ?? null,
      });
      if (!updated) {
        return res.status(404).json({ error: 'Project not found.' });
      }
      return res.json(updated);
    } catch (err) {
      return handleRouteDbError(res, err, 'Update workspace');
    }
  });

  app.get('/api/projects/:id/versions', requireAuth, async (req, res) => {
    const idParsed = uuidSchema.safeParse(req.params.id);
    if (!idParsed.success) {
      return res.status(400).json({ error: 'Invalid project identifier.' });
    }
    try {
      const versions = await projectRepo.listVersions({
        projectId: idParsed.data,
        ownerId: req.user.id,
      });
      if (!versions) {
        return res.status(404).json({ error: 'Project not found.' });
      }
      return res.json({ versions });
    } catch (err) {
      return handleRouteDbError(res, err, 'List versions');
    }
  });

  app.get('/api/projects/:id/versions/:versionNumber', requireAuth, async (req, res) => {
    const idParsed = uuidSchema.safeParse(req.params.id);
    if (!idParsed.success) {
      return res.status(400).json({ error: 'Invalid project identifier.' });
    }
    const verParsed = versionNumberSchema.safeParse(req.params.versionNumber);
    if (!verParsed.success) {
      return res.status(400).json({ error: 'Invalid version number.' });
    }
    try {
      const version = await projectRepo.getVersion({
        projectId: idParsed.data,
        ownerId: req.user.id,
        versionNumber: verParsed.data,
      });
      if (!version) {
        return res.status(404).json({ error: 'Version not found.' });
      }
      return res.json({ version });
    } catch (err) {
      return handleRouteDbError(res, err, 'Get version');
    }
  });

  app.post('/api/projects/:id/versions/:versionNumber/restore', requireAuth, async (req, res) => {
    const idParsed = uuidSchema.safeParse(req.params.id);
    if (!idParsed.success) {
      return res.status(400).json({ error: 'Invalid project identifier.' });
    }
    const verParsed = versionNumberSchema.safeParse(req.params.versionNumber);
    if (!verParsed.success) {
      return res.status(400).json({ error: 'Invalid version number.' });
    }
    try {
      const restored = await projectRepo.restoreVersion({
        projectId: idParsed.data,
        ownerId: req.user.id,
        versionNumber: verParsed.data,
      });
      if (restored.status === 'project_not_found') {
        return res.status(404).json({ error: 'Project not found.' });
      }
      if (restored.status === 'version_not_found') {
        return res.status(404).json({ error: 'Version not found.' });
      }
      return res.json(restored);
    } catch (err) {
      return handleRouteDbError(res, err, 'Restore version');
    }
  });

  app.delete('/api/projects/:id', requireAuth, async (req, res) => {
    const idParsed = uuidSchema.safeParse(req.params.id);
    if (!idParsed.success) {
      return res.status(400).json({ error: 'Invalid project identifier.' });
    }
    try {
      const deleted = await projectRepo.deleteProject({
        projectId: idParsed.data,
        ownerId: req.user.id,
      });
      if (!deleted) {
        return res.status(404).json({ error: 'Project not found.' });
      }
      return res.json({ deleted: true, id: idParsed.data });
    } catch (err) {
      return handleRouteDbError(res, err, 'Delete project');
    }
  });

  // ============================================================
  // Client Collaboration — Owner Endpoints (Phase 3A)
  // ============================================================

  app.post('/api/projects/:id/shares', requireAuth, async (req, res) => {
    if (!req.is('application/json')) {
      return res.status(415).json({ error: 'Content-Type must be application/json.' });
    }
    const idParsed = uuidSchema.safeParse(req.params.id);
    if (!idParsed.success) {
      return res.status(400).json({ error: 'Invalid project identifier.' });
    }
    const bodyParsed = createShareSchema.safeParse(req.body ?? {});
    if (!bodyParsed.success) {
      const firstIssue = bodyParsed.error.issues[0];
      return res.status(400).json({ error: firstIssue?.message || 'Invalid share request.' });
    }
    try {
      const result = await collaborationRepo.createShare({
        projectId: idParsed.data,
        ownerId: req.user.id,
        versionNumber: bodyParsed.data.versionNumber,
        expiresInDays: bodyParsed.data.expiresInDays,
        permissions: bodyParsed.data.permissions,
      });
      if (result.status === 'project_not_found') {
        return res.status(404).json({ error: 'Project not found.' });
      }
      if (result.status === 'version_not_found') {
        return res.status(404).json({ error: 'Version not found.' });
      }
      res.setHeader('Cache-Control', 'no-store');
      return res.status(201).json({ share: result.share });
    } catch (err) {
      return handleRouteDbError(res, err, 'Create share');
    }
  });

  app.get('/api/projects/:id/shares', requireAuth, async (req, res) => {
    const idParsed = uuidSchema.safeParse(req.params.id);
    if (!idParsed.success) {
      return res.status(400).json({ error: 'Invalid project identifier.' });
    }
    try {
      const shares = await collaborationRepo.listShares({
        projectId: idParsed.data,
        ownerId: req.user.id,
      });
      if (!shares) {
        return res.status(404).json({ error: 'Project not found.' });
      }
      res.setHeader('Cache-Control', 'no-store');
      return res.json({ shares });
    } catch (err) {
      return handleRouteDbError(res, err, 'List shares');
    }
  });

  app.post('/api/projects/:id/shares/:shareId/revoke', requireAuth, async (req, res) => {
    const idParsed = uuidSchema.safeParse(req.params.id);
    const shareParsed = shareIdSchema.safeParse(req.params.shareId);
    if (!idParsed.success || !shareParsed.success) {
      return res.status(400).json({ error: 'Invalid identifier.' });
    }
    try {
      const revoked = await collaborationRepo.revokeShare({
        projectId: idParsed.data,
        shareId: shareParsed.data,
        ownerId: req.user.id,
      });
      if (!revoked) {
        return res.status(404).json({ error: 'Share link not found.' });
      }
      return res.json({ share: revoked });
    } catch (err) {
      return handleRouteDbError(res, err, 'Revoke share');
    }
  });

  app.get('/api/projects/:id/decisions', requireAuth, async (req, res) => {
    const idParsed = uuidSchema.safeParse(req.params.id);
    if (!idParsed.success) {
      return res.status(400).json({ error: 'Invalid project identifier.' });
    }
    try {
      const decisions = await collaborationRepo.listDecisions({
        projectId: idParsed.data,
        ownerId: req.user.id,
      });
      if (!decisions) {
        return res.status(404).json({ error: 'Project not found.' });
      }
      res.setHeader('Cache-Control', 'no-store');
      return res.json({ decisions });
    } catch (err) {
      return handleRouteDbError(res, err, 'List decisions');
    }
  });

  // ============================================================
  // Client Collaboration — Public Token Endpoints (Phase 3A)
  // Tokens are transported strictly via the X-Share-Token header
  // so raw tokens never appear in API URL paths or access logs.
  // ============================================================

  app.get('/api/share', async (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('Referrer-Policy', 'no-referrer');
    const rawToken = req.get('X-Share-Token');
    if (!rawToken) {
      return res.status(401).json({ error: 'Missing share token header.' });
    }
    try {
      const result = await collaborationRepo.getSharedSnapshotByToken({
        rawToken: rawToken.trim(),
      });
      if (result.status === 'not_found') {
        return res.status(404).json({ error: 'Share link not found or invalid.' });
      }
      if (result.status === 'revoked') {
        return res.status(410).json({ error: 'This share link has been revoked by the owner.' });
      }
      if (result.status === 'expired') {
        return res.status(410).json({ error: 'This share link has expired.' });
      }
      return res.json({ sharedReview: result.snapshot });
    } catch (err) {
      return handleRouteDbError(res, err, 'Get shared snapshot');
    }
  });

  app.post('/api/share/decisions', async (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('Referrer-Policy', 'no-referrer');
    const rawToken = req.get('X-Share-Token');
    if (!rawToken) {
      return res.status(401).json({ error: 'Missing share token header.' });
    }
    if (!req.is('application/json')) {
      return res.status(415).json({ error: 'Content-Type must be application/json.' });
    }
    const parsed = createDecisionSchema.safeParse(req.body ?? {});
    if (!parsed.success) {
      const firstIssue = parsed.error.issues[0];
      return res.status(400).json({ error: firstIssue?.message || 'Invalid decision payload.' });
    }
    try {
      const result = await collaborationRepo.submitDecisionByToken({
        rawToken: rawToken.trim(),
        ...parsed.data,
      });
      if (result.status === 'not_found') {
        return res.status(404).json({ error: 'Share link not found or invalid.' });
      }
      if (result.status === 'revoked') {
        return res.status(410).json({ error: 'This share link has been revoked by the owner.' });
      }
      if (result.status === 'expired') {
        return res.status(410).json({ error: 'This share link has expired.' });
      }
      if (result.status === 'forbidden') {
        return res.status(403).json({ error: result.reason });
      }
      if (result.status === 'invalid_target') {
        return res.status(400).json({ error: 'Referenced item does not exist in this shared version.' });
      }
      return res.status(201).json({ decision: result.decision });
    } catch (err) {
      return handleRouteDbError(res, err, 'Submit decision');
    }
  });

  // Cleanly handle malformed JSON, oversized payloads, and unexpected errors without leaking stack traces
  app.use((err, _req, res, _next) => {
    if (err?.type === 'entity.too.large' || err?.status === 413) {
      return res.status(413).json({ error: 'Request payload is too large.' });
    }
    if (err instanceof SyntaxError && err.status === 400 && 'body' in err) {
      return res.status(400).json({ error: 'Invalid JSON request body.' });
    }
    console.error('Unhandled server error:', err?.name || 'UnknownError');
    return res.status(500).json({ error: 'An unexpected server error occurred.' });
  });

  return app;
}
