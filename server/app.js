import express from 'express';
import cors from 'cors';
import { analyzeRequestSchema } from './schema.js';
import {
  analyzeClientRequest,
  AnalysisConfigError,
  AnalysisResponseError,
  AnalysisServiceBusyError,
} from './analyzeService.js';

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
        if (configured.includes('*') || configured.includes(origin)) {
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
    methods: ['GET', 'POST', 'OPTIONS'],
  };
}

export function createApp({ analyzeFn = analyzeClientRequest, corsOrigin } = {}) {
  const app = express();

  app.disable('x-powered-by');
  app.use((_req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'no-referrer');
    res.setHeader('X-Frame-Options', 'DENY');
    next();
  });

  app.use(cors(createCorsOptions(corsOrigin)));
  app.use(express.json({ limit: '32kb' }));

  app.get('/api/health', (_req, res) => {
    res.json({
      status: 'ok',
      service: 'infera-server',
      timestamp: new Date().toISOString(),
    });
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
      const analysis = await analyzeFn(parsed.data.requestText);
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

const app = createApp();
export default app;
