import { createRemoteJWKSet, decodeProtectedHeader, jwtVerify } from 'jose';

const ASYMMETRIC_ALGS = new Set(['ES256', 'ES384', 'ES512', 'RS256', 'RS384', 'RS512', 'EdDSA']);

export class AuthError extends Error {
  constructor(message, status = 401) {
    super(message);
    this.name = 'AuthError';
    this.status = status;
  }
}

function extractBearerToken(headerValue) {
  if (typeof headerValue !== 'string') return null;
  const trimmed = headerValue.trim();
  const match = /^Bearer\s+(\S+)$/i.exec(trimmed);
  return match ? match[1] : null;
}

function normalizeSupabaseUrl(rawUrl) {
  if (typeof rawUrl !== 'string') return '';
  return rawUrl.trim().replace(/\/+$/, '');
}

/**
 * Creates a reusable Supabase JWT verifier.
 *
 * - For asymmetric signing algorithms (e.g. ES256, as confirmed on this project's
 *   /.well-known/jwks.json endpoint), verifies signature, issuer, audience, and
 *   expiration locally using jose + Remote JWKS.
 * - For legacy HS256 tokens, delegates verification to Supabase Auth's /auth/v1/user
 *   endpoint with the publishable key instead of inventing a custom HMAC verifier.
 */
export function createAuthVerifier({
  supabaseUrl = process.env.SUPABASE_URL,
  publishableKey = process.env.SUPABASE_PUBLISHABLE_KEY,
  jwks = null,
  fetchFn = globalThis.fetch,
} = {}) {
  const baseUrl = normalizeSupabaseUrl(supabaseUrl);
  let remoteJwks = jwks;

  function getJwks() {
    if (remoteJwks) return remoteJwks;
    if (!baseUrl) {
      throw new AuthError('Authentication service is not configured.', 500);
    }
    remoteJwks = createRemoteJWKSet(new URL(`${baseUrl}/auth/v1/.well-known/jwks.json`));
    return remoteJwks;
  }

  async function verifyHs256ViaSupabase(token) {
    if (!baseUrl || !publishableKey) {
      throw new AuthError('Authentication service is not configured.', 500);
    }

    const response = await fetchFn(`${baseUrl}/auth/v1/user`, {
      method: 'GET',
      headers: {
        Authorization: `Bearer ${token}`,
        apikey: publishableKey,
      },
    });

    if (!response.ok) {
      throw new AuthError('Invalid or expired authentication token.', 401);
    }

    const user = await response.json();
    if (!user?.id) {
      throw new AuthError('Invalid authentication user payload.', 401);
    }

    return {
      id: user.id,
      email: typeof user.email === 'string' ? user.email : null,
      role: typeof user.role === 'string' ? user.role : 'authenticated',
      displayName:
        typeof user.user_metadata?.display_name === 'string'
          ? user.user_metadata.display_name.trim() || null
          : null,
    };
  }

  return async function verifyAccessToken(token) {
    if (!token || typeof token !== 'string') {
      throw new AuthError('Missing authentication token.', 401);
    }

    let header;
    try {
      header = decodeProtectedHeader(token);
    } catch {
      throw new AuthError('Malformed authentication token.', 401);
    }

    const alg = header?.alg;
    if (alg === 'HS256') {
      return verifyHs256ViaSupabase(token);
    }

    if (!ASYMMETRIC_ALGS.has(alg)) {
      throw new AuthError('Unsupported token signing algorithm.', 401);
    }

    if (!baseUrl) {
      throw new AuthError('Authentication service is not configured.', 500);
    }

    try {
      const { payload } = await jwtVerify(token, getJwks(), {
        algorithms: [alg],
        issuer: `${baseUrl}/auth/v1`,
        audience: 'authenticated',
      });

      if (!payload?.sub || typeof payload.sub !== 'string') {
        throw new AuthError('Token is missing a valid subject claim.', 401);
      }

      const displayName =
        typeof payload.user_metadata?.display_name === 'string'
          ? payload.user_metadata.display_name.trim() || null
          : null;

      return {
        id: payload.sub,
        email: typeof payload.email === 'string' ? payload.email : null,
        role: typeof payload.role === 'string' ? payload.role : 'authenticated',
        displayName,
      };
    } catch (err) {
      if (err instanceof AuthError) throw err;
      throw new AuthError('Invalid or expired authentication token.', 401);
    }
  };
}

/**
 * Returns Express authentication middlewares (`requireAuth` and `optionalAuth`).
 * Always derives `req.user` strictly from verified authentication — never from request body/params.
 */
export function createAuthMiddleware({ verifyToken = createAuthVerifier() } = {}) {
  async function requireAuth(req, res, next) {
    const token = extractBearerToken(req.headers.authorization);
    if (!token) {
      return res.status(401).json({
        error: 'Authentication required. Please sign in.',
      });
    }

    try {
      req.user = await verifyToken(token);
      return next();
    } catch (err) {
      const status = err instanceof AuthError ? err.status : 401;
      const message =
        err instanceof AuthError && status === 500
          ? 'Authentication service is not configured.'
          : 'Invalid or expired authentication token.';
      return res.status(status).json({ error: message });
    }
  }

  async function optionalAuth(req, _res, next) {
    const token = extractBearerToken(req.headers.authorization);
    if (!token) {
      req.user = null;
      return next();
    }

    try {
      req.user = await verifyToken(token);
    } catch {
      req.user = null;
    }
    return next();
  }

  return { requireAuth, optionalAuth };
}
