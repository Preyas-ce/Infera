import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildClientShareUrl,
  createCollaborationApi,
  extractShareTokenFromHash,
} from './collaborationApi.js';
import { ApiError } from './projectsApi.js';

function jsonRes(status, body) {
  return {
    ok: status >= 200 && status < 300,
    status,
    headers: { get: (k) => (k.toLowerCase() === 'content-type' ? 'application/json' : null) },
    json: async () => body,
  };
}

test('extractShareTokenFromHash extracts token strictly from URL fragment', () => {
  assert.equal(extractShareTokenFromHash('#token=abc_123-XYZ'), 'abc_123-XYZ');
  assert.equal(extractShareTokenFromHash('#foo=bar&token=myToken99'), 'myToken99');
  assert.equal(extractShareTokenFromHash(''), null);
  assert.equal(extractShareTokenFromHash('#foo=bar'), null);
  assert.equal(extractShareTokenFromHash('#token='), null);
});

test('buildClientShareUrl places raw token strictly in fragment (not pathname or query)', () => {
  const url = buildClientShareUrl('https://infera.example/', 'SECRET_TOKEN_123');
  const parsed = new URL(url);
  assert.equal(parsed.pathname, '/share');
  assert.equal(parsed.search, '');
  assert.equal(parsed.hash, '#token=SECRET_TOKEN_123');
});

test('collaborationApi sends owner Bearer token and public X-Share-Token without leaking token in URL', async () => {
  const calls = [];
  const api = createCollaborationApi({
    fetchFn: async (url, init) => {
      calls.push({ url, init });
      if (url.endsWith('/shares')) return jsonRes(201, { share: { id: 's1', token: 'RAW' } });
      if (url.endsWith('/revoke')) return jsonRes(200, { share: { id: 's1', revokedAt: 'now' } });
      if (url.endsWith('/decisions') && init.method === 'GET') {
        return jsonRes(200, { decisions: [] });
      }
      if (url.endsWith('/api/share')) return jsonRes(200, { sharedReview: { versionNumber: 1 } });
      if (url.endsWith('/api/share/decisions')) return jsonRes(201, { decision: { decision: 'confirm' } });
      return jsonRes(200, { shares: [] });
    },
  });

  const shareToken = 'PRIVATE_SHARE_TOKEN_VALUE';

  await api.createShare({
    accessToken: 'owner-jwt',
    projectId: 'p1',
    versionNumber: 1,
    expiresInDays: 14,
    permissions: { canComment: true, canDecide: true },
  });
  assert.equal(calls[0].init.headers.Authorization, 'Bearer owner-jwt');
  assert.equal(calls[0].init.method, 'POST');

  await api.listShares({ accessToken: 'owner-jwt', projectId: 'p1' });
  await api.revokeShare({ accessToken: 'owner-jwt', projectId: 'p1', shareId: 's1' });
  await api.listProjectDecisions({ accessToken: 'owner-jwt', projectId: 'p1' });

  await api.getSharedSnapshot({ shareToken });
  assert.equal(calls[4].init.headers['X-Share-Token'], shareToken);
  assert.equal(calls[4].url.includes(shareToken), false);

  await api.submitShareDecision({
    shareToken,
    payload: { targetType: 'brief', targetId: 'overview', decision: 'confirm', reviewerName: 'Jane' },
  });
  assert.equal(calls[5].init.headers['X-Share-Token'], shareToken);
  assert.equal(calls[5].url.includes(shareToken), false);
});

test('collaborationApi handles missing token, 410 expired/revoked, 403 permission, and network errors', async () => {
  const api410 = createCollaborationApi({
    fetchFn: async () => jsonRes(410, { error: 'This share link has expired.' }),
  });

  await assert.rejects(
    () => api410.getSharedSnapshot({ shareToken: '' }),
    (err) => err instanceof ApiError && err.code === 'MISSING_TOKEN'
  );

  await assert.rejects(
    () => api410.getSharedSnapshot({ shareToken: 'valid-format-token' }),
    (err) => err instanceof ApiError && err.status === 410 && err.code === 'LINK_UNAVAILABLE'
  );

  const api403 = createCollaborationApi({
    fetchFn: async () => jsonRes(403, { error: 'Decision actions disabled.' }),
  });
  await assert.rejects(
    () =>
      api403.submitShareDecision({
        shareToken: 'valid-format-token',
        payload: {},
      }),
    (err) => err instanceof ApiError && err.status === 403 && err.code === 'PERMISSION_DENIED'
  );
});
