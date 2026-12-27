import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildPoolConfig,
  DatabaseConfigError,
  decodeCaCertificate,
  sanitizeConnectionString,
} from './db/pool.js';

const SAMPLE_PEM = [
  '-----BEGIN CERTIFICATE-----',
  'MIIBIjANBgkqhkiG9w0BAQEFAAOCAQ8AMIIBCgKCAQEAtest',
  '-----END CERTIFICATE-----',
].join('\n');

const SAMPLE_PEM_BASE64 = Buffer.from(SAMPLE_PEM, 'utf8').toString('base64');

test('buildPoolConfig configures strict TLS with decoded CA and serverless pool defaults', () => {
  const config = buildPoolConfig({
    connectionString: 'postgres://user:pass@db.example.com:6543/postgres?pgbouncer=true',
    caCertBase64: SAMPLE_PEM_BASE64,
  });

  assert.equal(config.max, 1);
  assert.equal(config.allowExitOnIdle, true);
  assert.deepEqual(config.ssl, {
    ca: SAMPLE_PEM,
    rejectUnauthorized: true,
  });
  assert.equal(
    config.connectionString,
    'postgres://user:pass@db.example.com:6543/postgres?pgbouncer=true'
  );
});

test('sanitizeConnectionString strips sslmode/sslrootcert/sslcert/sslkey while preserving other details', () => {
  const raw =
    'postgresql://appuser:s3cr3t@aws-0-ap-south-1.pooler.supabase.com:6543/postgres?sslmode=disable&sslrootcert=/tmp/a.crt&sslcert=/tmp/c.crt&sslkey=/tmp/k.key&pgbouncer=true&application_name=infera';
  const sanitized = sanitizeConnectionString(raw);
  const parsed = new URL(sanitized);

  assert.equal(parsed.protocol, 'postgresql:');
  assert.equal(parsed.username, 'appuser');
  assert.equal(parsed.password, 's3cr3t');
  assert.equal(parsed.hostname, 'aws-0-ap-south-1.pooler.supabase.com');
  assert.equal(parsed.port, '6543');
  assert.equal(parsed.pathname, '/postgres');
  assert.equal(parsed.searchParams.get('sslmode'), null);
  assert.equal(parsed.searchParams.get('sslrootcert'), null);
  assert.equal(parsed.searchParams.get('sslcert'), null);
  assert.equal(parsed.searchParams.get('sslkey'), null);
  assert.equal(parsed.searchParams.get('pgbouncer'), 'true');
  assert.equal(parsed.searchParams.get('application_name'), 'infera');
});

test('decodeCaCertificate fails safely when missing, invalid Base64, or non-PEM', () => {
  assert.throws(() => decodeCaCertificate(''), DatabaseConfigError);
  assert.throws(() => decodeCaCertificate(undefined), DatabaseConfigError);
  assert.throws(() => decodeCaCertificate('not-valid-base64!!!'), DatabaseConfigError);

  const nonPemBase64 = Buffer.from('just some plain text', 'utf8').toString('base64');
  assert.throws(
    () => decodeCaCertificate(nonPemBase64),
    (err) =>
      err instanceof DatabaseConfigError &&
      /PEM certificate/i.test(err.message) &&
      !err.message.includes('plain text')
  );
});

test('buildPoolConfig fails safely when CA is missing (never disables rejectUnauthorized)', () => {
  assert.throws(
    () =>
      buildPoolConfig({
        connectionString: 'postgres://user:pass@db.example.com:6543/postgres',
        caCertBase64: '',
      }),
    DatabaseConfigError
  );
});
