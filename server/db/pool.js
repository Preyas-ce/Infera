import pg from 'pg';

const { Pool } = pg;

const STRIPPED_SSL_PARAMS = ['sslmode', 'sslrootcert', 'sslcert', 'sslkey'];
const BASE64_RE = /^[A-Za-z0-9+/]+={0,2}$/;

export class DatabaseConfigError extends Error {
  constructor(message) {
    super(message);
    this.name = 'DatabaseConfigError';
  }
}

export class DatabaseConnectionError extends Error {
  constructor(message) {
    super(message);
    this.name = 'DatabaseConnectionError';
  }
}

let cachedPool = null;
let cachedConfigKey = null;

function readDatabaseUrl() {
  const raw = process.env.DATABASE_URL?.trim();
  if (!raw) {
    throw new DatabaseConfigError('DATABASE_URL is not configured on the server.');
  }
  return raw;
}

/**
 * Strips SSL-related query parameters from DATABASE_URL so node-postgres cannot
 * override the explicit `{ ca, rejectUnauthorized: true }` SSL configuration.
 * Preserves protocol, credentials, host, port, database name, and unrelated params.
 */
export function sanitizeConnectionString(rawUrl) {
  let parsed;
  try {
    parsed = new URL(rawUrl);
  } catch {
    throw new DatabaseConfigError('DATABASE_URL is not a valid connection URL.');
  }

  for (const param of STRIPPED_SSL_PARAMS) {
    parsed.searchParams.delete(param);
  }
  return parsed.toString();
}

/**
 * Decodes and validates a Base64-encoded PEM root CA certificate.
 * Fails safely if missing or malformed — never disables TLS verification.
 */
export function decodeCaCertificate(rawBase64) {
  if (typeof rawBase64 !== 'string' || rawBase64.trim().length === 0) {
    throw new DatabaseConfigError(
      'DATABASE_CA_CERT_BASE64 is not configured on the server. Strict TLS verification requires a valid root CA certificate.'
    );
  }

  const compact = rawBase64.replace(/\s+/g, '');
  if (compact.length % 4 !== 0 || !BASE64_RE.test(compact)) {
    throw new DatabaseConfigError(
      'DATABASE_CA_CERT_BASE64 is not valid Base64.'
    );
  }

  const pem = Buffer.from(compact, 'base64').toString('utf8').trim();
  if (
    !pem.includes('-----BEGIN CERTIFICATE-----') ||
    !pem.includes('-----END CERTIFICATE-----')
  ) {
    throw new DatabaseConfigError(
      'DATABASE_CA_CERT_BASE64 did not decode to a valid PEM certificate.'
    );
  }

  return pem;
}

/**
 * Builds a strict-TLS pg.Pool configuration tuned for Vercel serverless Functions
 * and Supabase Transaction Pooler (max 1 connection per warm instance, strict TLS,
 * no named prepared statements).
 */
export function buildPoolConfig({
  connectionString = readDatabaseUrl(),
  caCertBase64 = process.env.DATABASE_CA_CERT_BASE64,
} = {}) {
  const sanitizedUrl = sanitizeConnectionString(connectionString);
  const ca = decodeCaCertificate(caCertBase64);

  return {
    connectionString: sanitizedUrl,
    max: 1,
    idleTimeoutMillis: 10000,
    connectionTimeoutMillis: 10000,
    ssl: {
      ca,
      rejectUnauthorized: true,
    },
    allowExitOnIdle: true,
  };
}

/**
 * Creates a small pg.Pool using strict CA-verified TLS.
 */
export function createPool(options) {
  const config =
    typeof options === 'string'
      ? buildPoolConfig({ connectionString: options })
      : buildPoolConfig(options);
  return new Pool(config);
}

/**
 * Lazily returns the shared serverless Pool. Never connects on module import.
 */
export function getPool() {
  const connectionString = readDatabaseUrl();
  const caCertBase64 = process.env.DATABASE_CA_CERT_BASE64 || '';
  const configKey = `${connectionString}\0${caCertBase64}`;

  if (!cachedPool || cachedConfigKey !== configKey) {
    cachedPool = createPool({ connectionString, caCertBase64 });
    cachedConfigKey = configKey;
  }
  return cachedPool;
}

/**
 * Executes an unnamed parameterized query (compatible with PgBouncer transaction pooling).
 */
export async function query(text, values = []) {
  const pool = getPool();
  try {
    // Passing { text, values } without a `name` ensures unnamed statements only.
    return await pool.query({ text, values });
  } catch (err) {
    if (err instanceof DatabaseConfigError) throw err;
    throw new DatabaseConnectionError('Database query failed.');
  }
}

/**
 * Runs a callback inside a PostgreSQL transaction using unnamed parameterized queries.
 * Automatically rolls back on any thrown error and always releases the client.
 */
export async function withTransaction(callback) {
  const pool = getPool();
  let client;
  try {
    client = await pool.connect();
  } catch (err) {
    if (err instanceof DatabaseConfigError) throw err;
    throw new DatabaseConnectionError('Database connection failed.');
  }

  const txQuery = async (text, values = []) => {
    try {
      return await client.query({ text, values });
    } catch (err) {
      if (err instanceof DatabaseConfigError) throw err;
      throw new DatabaseConnectionError('Database transaction query failed.');
    }
  };

  try {
    await txQuery('BEGIN');
    const result = await callback({ query: txQuery });
    await txQuery('COMMIT');
    return result;
  } catch (err) {
    try {
      await client.query('ROLLBACK');
    } catch {
      // Preserve original error without leaking secondary rollback failure.
    }
    throw err;
  } finally {
    client.release();
  }
}

/**
 * Lightweight dependency-injectable database wrapper for routes and tests.
 */
export function createDatabaseClient({
  queryFn = query,
  transactionFn = withTransaction,
} = {}) {
  return {
    query: (text, values = []) => queryFn(text, values),
    withTransaction: (callback) => transactionFn(callback),
    async getProfileById(userId) {
      const result = await queryFn(
        'SELECT id, display_name, created_at, updated_at FROM public.profiles WHERE id = $1',
        [userId]
      );
      return result?.rows?.[0] ?? null;
    },
    async upsertProfile({ id, displayName = null }) {
      const result = await queryFn(
        `INSERT INTO public.profiles (id, display_name)
         VALUES ($1, $2)
         ON CONFLICT (id)
         DO UPDATE SET display_name = COALESCE(EXCLUDED.display_name, public.profiles.display_name)
         RETURNING id, display_name, created_at, updated_at`,
        [id, displayName]
      );
      return result?.rows?.[0] ?? null;
    },
  };
}

export async function closePool() {
  if (cachedPool) {
    const pool = cachedPool;
    cachedPool = null;
    cachedConfigKey = null;
    await pool.end();
  }
}
