import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { createApp } from './createApp.js';
import indexApp from './index.js';
import {
  AnalysisConfigError,
  AnalysisResponseError,
  AnalysisServiceBusyError,
} from './analyzeService.js';

async function withServer(app, fn) {
  const server = http.createServer(app);
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address();
  const baseUrl = `http://127.0.0.1:${port}`;
  try {
    await fn(baseUrl);
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
}

test('GET /api/health returns ok status', async () => {
  const app = createApp();
  await withServer(app, async (base) => {
    const res = await fetch(`${base}/api/health`);
    assert.equal(res.status, 200);
    const data = await res.json();
    assert.equal(data.status, 'ok');
    assert.equal(data.service, 'infera-server');
    assert.ok(typeof data.timestamp === 'string');
  });
});

test('POST /api/analyze validates empty, short, oversized, and non-string payloads', async () => {
  let called = false;
  const app = createApp({
    analyzeFn: async () => {
      called = true;
      return {};
    },
  });

  await withServer(app, async (base) => {
    const r1 = await fetch(`${base}/api/analyze`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: '{}',
    });
    assert.equal(r1.status, 400);
    assert.equal((await r1.json()).error, 'requestText is required.');

    const r2 = await fetch(`${base}/api/analyze`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ requestText: '   ab   ' }),
    });
    assert.equal(r2.status, 400);
    assert.equal((await r2.json()).error, 'requestText must be at least 5 characters long.');

    const r3 = await fetch(`${base}/api/analyze`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ requestText: 123 }),
    });
    assert.equal(r3.status, 400);
    assert.equal((await r3.json()).error, 'requestText must be a string.');

    const r4 = await fetch(`${base}/api/analyze`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ requestText: 'a'.repeat(5001) }),
    });
    assert.equal(r4.status, 400);
    assert.equal((await r4.json()).error, 'requestText must be at most 5000 characters long.');

    const r5 = await fetch(`${base}/api/analyze`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: '{invalid json',
    });
    assert.equal(r5.status, 400);
    assert.equal((await r5.json()).error, 'Invalid JSON request body.');

    assert.equal(called, false);
  });
});

test('POST /api/analyze handles oversized JSON body with 413', async () => {
  const app = createApp();
  await withServer(app, async (base) => {
    const huge = JSON.stringify({ requestText: 'a'.repeat(40000) });
    const res = await fetch(`${base}/api/analyze`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: huge,
    });
    assert.equal(res.status, 413);
    assert.equal((await res.json()).error, 'Request payload is too large.');
  });
});

test('POST /api/analyze preserves exact raw whitespace when passing to analyzer', async () => {
  let received = null;
  const app = createApp({
    analyzeFn: async (text) => {
      received = text;
      return { ok: true };
    },
  });

  await withServer(app, async (base) => {
    const raw = '  🚀 Build a site.\n  ';
    const res = await fetch(`${base}/api/analyze`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ requestText: raw }),
    });
    assert.equal(res.status, 200);
    assert.equal(received, raw);
  });
});

test('POST /api/analyze maps backend errors safely without leaking stack traces', async () => {
  const cases = [
    {
      err: new AnalysisConfigError('missing key'),
      status: 500,
      match: /not configured/i,
    },
    {
      err: new AnalysisServiceBusyError('Service busy, retry.'),
      status: 503,
      match: /Service busy/i,
    },
    {
      err: new AnalysisResponseError('bad json'),
      status: 500,
      match: /failed validation/i,
    },
    {
      err: new Error('SECRET_INTERNAL_STACK_DETAIL'),
      status: 500,
      match: /Failed to analyze client request/i,
    },
  ];

  for (const c of cases) {
    const app = createApp({
      analyzeFn: async () => {
        throw c.err;
      },
    });
    await withServer(app, async (base) => {
      const res = await fetch(`${base}/api/analyze`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ requestText: 'Build a landing page.' }),
      });
      assert.equal(res.status, c.status);
      const body = await res.json();
      assert.match(body.error, c.match);
      assert.equal(JSON.stringify(body).includes('SECRET_INTERNAL_STACK_DETAIL'), false);
      assert.equal(JSON.stringify(body).includes('stack'), false);
    });
  }
});

test('CORS allows configured origins and blocks unlisted origins', async () => {
  const app = createApp({ corsOrigin: 'https://infera.example' });
  await withServer(app, async (base) => {
    const allowed = await fetch(`${base}/api/health`, {
      headers: { origin: 'https://infera.example' },
    });
    assert.equal(allowed.headers.get('access-control-allow-origin'), 'https://infera.example');

    const blocked = await fetch(`${base}/api/health`, {
      headers: { origin: 'https://evil.example' },
    });
    assert.equal(blocked.headers.get('access-control-allow-origin'), null);
  });
});

test('CORS rejects wildcard "*" configuration and arbitrary origins', async () => {
  const app = createApp({ corsOrigin: '*' });
  await withServer(app, async (base) => {
    const res = await fetch(`${base}/api/health`, {
      headers: { origin: 'https://arbitrary.example' },
    });
    assert.equal(res.headers.get('access-control-allow-origin'), null);
  });
});

test('Default Express entrypoint export (index.js) serves /api/health without starting a separate listener', async () => {
  await withServer(indexApp, async (base) => {
    const res = await fetch(`${base}/api/health`);
    assert.equal(res.status, 200);
    assert.equal(res.headers.get('x-powered-by'), null);
    assert.equal(res.headers.get('x-content-type-options'), 'nosniff');
    const data = await res.json();
    assert.equal(data.status, 'ok');
    assert.equal(data.service, 'infera-server');
  });
});

test('POST /api/analyze rejects non-JSON Content-Type with 415', async () => {
  let called = false;
  const app = createApp({
    analyzeFn: async () => {
      called = true;
      return {};
    },
  });

  await withServer(app, async (base) => {
    const res = await fetch(`${base}/api/analyze`, {
      method: 'POST',
      headers: { 'content-type': 'text/plain' },
      body: 'Build a website please.',
    });
    assert.equal(res.status, 415);
    assert.equal((await res.json()).error, 'Content-Type must be application/json.');
    assert.equal(called, false);
  });
});

test('POST /api/analyze applies language defaults and returns server-computed languageMeta for legacy request', async () => {
  let receivedOptions = null;
  const app = createApp({
    analyzeFn: async (_text, options) => {
      receivedOptions = options;
      return {
        ok: true,
        // Forged metadata must be overwritten by the server
        languageMeta: {
          sourceLanguage: 'gu',
          outputLanguage: 'hi',
          detectedLanguage: 'gu',
          isMixed: true,
        },
      };
    },
  });

  await withServer(app, async (base) => {
    const res = await fetch(`${base}/api/analyze`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ requestText: 'Build a modern website for my company.' }),
    });
    assert.equal(res.status, 200);
    const body = await res.json();

    assert.equal(receivedOptions.sourceLanguage, 'auto');
    assert.equal(receivedOptions.outputLanguage, 'en');
    assert.equal(receivedOptions.detected.detectedLanguage, 'unknown');
    assert.deepEqual(body.languageMeta, {
      sourceLanguage: 'auto',
      outputLanguage: 'en',
      detectedLanguage: 'unknown',
      isMixed: false,
    });
  });
});

test('POST /api/analyze supports explicit sourceLanguage and outputLanguage and rejects invalid values', async () => {
  let lastOptions = null;
  const app = createApp({
    analyzeFn: async (_text, options) => {
      lastOptions = options;
      return { ok: true };
    },
  });

  await withServer(app, async (base) => {
    const cases = [
      {
        payload: {
          requestText: 'हमें एक आधुनिक वेबसाइट चाहिए।',
          sourceLanguage: 'hi',
          outputLanguage: 'hi',
        },
        expectedMeta: {
          sourceLanguage: 'hi',
          outputLanguage: 'hi',
          detectedLanguage: 'hi',
          isMixed: false,
        },
      },
      {
        payload: {
          requestText: 'અમને એક સરળ વેબસાઇટ જોઈએ છે.',
          sourceLanguage: 'gu',
          outputLanguage: 'en',
        },
        expectedMeta: {
          sourceLanguage: 'gu',
          outputLanguage: 'en',
          detectedLanguage: 'gu',
          isMixed: false,
        },
      },
      {
        payload: {
          requestText: 'हमें booking portal चाहिए with SMS।',
          sourceLanguage: 'auto',
          outputLanguage: 'gu',
        },
        expectedMeta: {
          sourceLanguage: 'auto',
          outputLanguage: 'gu',
          detectedLanguage: 'mixed',
          isMixed: true,
        },
      },
      {
        payload: {
          requestText: 'Hume ek website chahiye.',
          sourceLanguage: 'en',
          outputLanguage: 'en',
        },
        expectedMeta: {
          sourceLanguage: 'en',
          outputLanguage: 'en',
          detectedLanguage: 'unknown',
          isMixed: false,
        },
      },
    ];

    for (const c of cases) {
      const res = await fetch(`${base}/api/analyze`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(c.payload),
      });
      assert.equal(res.status, 200);
      const body = await res.json();
      assert.deepEqual(body.languageMeta, c.expectedMeta);
      assert.equal(lastOptions.sourceLanguage, c.expectedMeta.sourceLanguage);
      assert.equal(lastOptions.outputLanguage, c.expectedMeta.outputLanguage);
    }

    const badSource = await fetch(`${base}/api/analyze`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ requestText: 'Build a site.', sourceLanguage: 'fr' }),
    });
    assert.equal(badSource.status, 400);

    const badOutput = await fetch(`${base}/api/analyze`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ requestText: 'Build a site.', outputLanguage: 'de' }),
    });
    assert.equal(badOutput.status, 400);
  });
});
