import express from 'express';
import cors from 'cors';
import dotenv from 'dotenv';
import { analyzeRequestSchema } from './schema.js';
import {
  analyzeClientRequest,
  AnalysisConfigError,
  AnalysisResponseError,
  AnalysisServiceBusyError,
} from './analyzeService.js';

dotenv.config();

const app = express();
const PORT = Number(process.env.PORT) || 5000;

app.use(cors());
app.use(express.json({ limit: '32kb' }));

app.get('/api/health', (_req, res) => {
  res.json({
    status: 'ok',
    service: 'infera-server',
    timestamp: new Date().toISOString(),
  });
});

app.post('/api/analyze', async (req, res) => {
  const parsed = analyzeRequestSchema.safeParse(req.body ?? {});
  if (!parsed.success) {
    const firstIssue = parsed.error.issues[0];
    return res.status(400).json({
      error: firstIssue?.message || 'Invalid request payload.',
    });
  }

  try {
    const analysis = await analyzeClientRequest(parsed.data.requestText);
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

// Handle malformed JSON bodies cleanly without leaking stack traces
app.use((err, _req, res, next) => {
  if (err instanceof SyntaxError && err.status === 400 && 'body' in err) {
    return res.status(400).json({ error: 'Invalid JSON request body.' });
  }
  return next(err);
});

app.listen(PORT, () => {
  console.log(`Infera server listening on http://localhost:${PORT}`);
});
