import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { createLocalJWKSet, exportJWK, generateKeyPair, SignJWT } from 'jose';
import { createApp } from './createApp.js';
import { createAuthVerifier } from './middleware/auth.js';
import { createDatabaseClient, DatabaseConnectionError } from './db/pool.js';

const SUPABASE_URL = 'https://example-project.supabase.co';
const ISSUER = `${SUPABASE_URL}/auth/v1`;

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

async function createEs256Fixture() {
  const { publicKey, privateKey } = await generateKeyPair('ES256');
  const publicJwk = await exportJWK(publicKey);
  publicJwk.kid = 'test-es256-kid';
  publicJwk.alg = 'ES256';
  publicJwk.use = 'sig';
  const jwks = createLocalJWKSet({ keys: [publicJwk] });

  const signToken = (payload = {}, options = {}) => {
    const jwt = new SignJWT({
      email: 'alex@example.com',
      role: 'authenticated',
      user_metadata: { display_name: 'Alex' },
      ...payload,
    })
      .setProtectedHeader({ alg: 'ES256', kid: 'test-es256-kid' })
      .setSubject(options.sub ?? 'user-uuid-123')
      .setIssuer(options.issuer ?? ISSUER)
      .setAudience(options.audience ?? 'authenticated')
      .setIssuedAt()
      .setExpirationTime(options.exp ?? '1h');
    return jwt.sign(privateKey);
  };

  return { jwks, signToken };
}

test('ES256 JWT verification succeeds and GET /api/auth/me returns verified user + profile', async () => {
  const { jwks, signToken } = await createEs256Fixture();
  const verifyToken = createAuthVerifier({ supabaseUrl: SUPABASE_URL, jwks });
  const dbCalls = [];
  const db = createDatabaseClient({
    queryFn: async (text, values) => {
      dbCalls.push({ text, values });
      return {
        rows: [
          {
            id: 'user-uuid-123',
            display_name: 'Alex Rivera',
            created_at: '2026-12-26T00:00:00.000Z',
            updated_at: '2026-12-26T00:00:00.000Z',
          },
        ],
      };
    },
  });

  const app = createApp({ verifyToken, db });
  const token = await signToken();

  await withServer(app, async (base) => {
    // Attempt to spoof a different user ID via query and header — must be ignored
    const res = await fetch(`${base}/api/auth/me?userId=attacker-id`, {
      headers: {
        Authorization: `Bearer ${token}`,
        'x-user-id': 'attacker-id',
      },
    });
    assert.equal(res.status, 200);
    const data = await res.json();
    assert.equal(data.user.id, 'user-uuid-123');
    assert.equal(data.user.email, 'alex@example.com');
    assert.equal(data.user.displayName, 'Alex Rivera');
    assert.deepEqual(dbCalls[0].values, ['user-uuid-123']);
  });
});

test('GET /api/auth/me rejects missing, malformed, expired, and wrong-issuer tokens', async () => {
  const { jwks, signToken } = await createEs256Fixture();
  const verifyToken = createAuthVerifier({ supabaseUrl: SUPABASE_URL, jwks });
  const db = createDatabaseClient({ queryFn: async () => ({ rows: [] }) });
  const app = createApp({ verifyToken, db });

  const expiredToken = await signToken({}, { exp: Math.floor(Date.now() / 1000) - 60 });
  const wrongIssuerToken = await signToken({}, { issuer: 'https://evil.example/auth/v1' });

  await withServer(app, async (base) => {
    const missing = await fetch(`${base}/api/auth/me`);
    assert.equal(missing.status, 401);

    const malformed = await fetch(`${base}/api/auth/me`, {
      headers: { Authorization: 'Bearer not-a-jwt' },
    });
    assert.equal(malformed.status, 401);

    const expired = await fetch(`${base}/api/auth/me`, {
      headers: { Authorization: `Bearer ${expiredToken}` },
    });
    assert.equal(expired.status, 401);

    const wrongIssuer = await fetch(`${base}/api/auth/me`, {
      headers: { Authorization: `Bearer ${wrongIssuerToken}` },
    });
    assert.equal(wrongIssuer.status, 401);
  });
});

test('HS256 token verification delegates to Supabase /auth/v1/user endpoint', async () => {
  const fakeHs256Header = Buffer.from(JSON.stringify({ alg: 'HS256', typ: 'JWT' })).toString(
    'base64url'
  );
  const fakeToken = `${fakeHs256Header}.e30.sig`;

  let calledUrl = null;
  const verifyToken = createAuthVerifier({
    supabaseUrl: SUPABASE_URL,
    publishableKey: 'sb_publishable_test',
    fetchFn: async (url) => {
      calledUrl = url;
      return {
        ok: true,
        json: async () => ({
          id: 'hs-user-1',
          email: 'hs@example.com',
          role: 'authenticated',
          user_metadata: { display_name: 'HS User' },
        }),
      };
    },
  });

  const user = await verifyToken(fakeToken);
  assert.equal(calledUrl, `${SUPABASE_URL}/auth/v1/user`);
  assert.equal(user.id, 'hs-user-1');
  assert.equal(user.displayName, 'HS User');

  const failingVerifier = createAuthVerifier({
    supabaseUrl: SUPABASE_URL,
    publishableKey: 'sb_publishable_test',
    fetchFn: async () => ({ ok: false, json: async () => ({}) }),
  });

  await assert.rejects(() => failingVerifier(fakeToken), /Invalid or expired/i);
});

test('Profile upsert creates/updates profile with unnamed parameterized SQL', async () => {
  const queries = [];
  const db = createDatabaseClient({
    queryFn: async (text, values) => {
      queries.push({ text, values });
      return {
        rows: [{ id: values[0], display_name: values[1], created_at: 'now', updated_at: 'now' }],
      };
    },
  });

  const profile = await db.upsertProfile({ id: 'u-1', displayName: 'Nitin' });
  assert.equal(profile.id, 'u-1');
  assert.equal(profile.display_name, 'Nitin');
  assert.match(queries[0].text, /INSERT INTO public\.profiles/i);
  assert.deepEqual(queries[0].values, ['u-1', 'Nitin']);
});

test('Database connection failure on GET /api/auth/me returns 503 safely', async () => {
  const { jwks, signToken } = await createEs256Fixture();
  const verifyToken = createAuthVerifier({ supabaseUrl: SUPABASE_URL, jwks });
  const db = createDatabaseClient({
    queryFn: async () => {
      throw new DatabaseConnectionError('postgres://secret-credentials');
    },
  });

  const app = createApp({ verifyToken, db });
  const token = await signToken();

  await withServer(app, async (base) => {
    const res = await fetch(`${base}/api/auth/me`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    assert.equal(res.status, 503);
    const body = await res.json();
    assert.equal(body.error, 'Profile storage is temporarily unavailable.');
    assert.equal(JSON.stringify(body).includes('secret-credentials'), false);
  });
});

test('Anonymous GET /api/health and POST /api/analyze remain compatible without auth', async () => {
  const app = createApp({
    analyzeFn: async (text) => ({ ok: true, echoed: text }),
  });

  await withServer(app, async (base) => {
    const health = await fetch(`${base}/api/health`);
    assert.equal(health.status, 200);

    const analyze = await fetch(`${base}/api/analyze`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ requestText: 'Build a simple website.' }),
    });
    assert.equal(analyze.status, 200);
    const data = await analyze.json();
    assert.equal(data.ok, true);
    assert.equal(data.echoed, 'Build a simple website.');
  });
});
