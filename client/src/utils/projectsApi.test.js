import test from 'node:test';
import assert from 'node:assert/strict';
import { ApiError, createProjectsApi } from './projectsApi.js';

function mockFetch(handler) {
  const calls = [];
  const fn = async (url, init = {}) => {
    calls.push({ url, init });
    return handler(url, init);
  };
  return { fn, calls };
}

function jsonResponse(status, body) {
  return {
    ok: status >= 200 && status < 300,
    status,
    headers: { get: (k) => (k.toLowerCase() === 'content-type' ? 'application/json' : null) },
    json: async () => body,
  };
}

test('createProjectsApi attaches Bearer token and handles CRUD & version endpoints', async () => {
  const { fn, calls } = mockFetch((url) => {
    if (url.includes('/versions/1/restore')) {
      return jsonResponse(200, { status: 'restored', project: { id: 'p1', currentVersion: 4 } });
    }
    if (url.includes('/versions/1')) {
      return jsonResponse(200, { version: { versionNumber: 1 } });
    }
    if (url.includes('/versions')) {
      return jsonResponse(200, { versions: [{ versionNumber: 3 }, { versionNumber: 1 }] });
    }
    if (url.includes('/workspace')) {
      return jsonResponse(200, { unchanged: false, project: { id: 'p1', currentVersion: 2 } });
    }
    if (url.includes('/api/projects?')) {
      return jsonResponse(200, { projects: [{ id: 'p1' }], pagination: { total: 1 } });
    }
    return jsonResponse(200, { project: { id: 'p1' } });
  });

  const api = createProjectsApi({ fetchFn: fn });
  const token = 'test-jwt-token';

  const list = await api.listProjects({ accessToken: token, limit: 12, offset: 0 });
  assert.equal(list.projects.length, 1);
  assert.equal(calls[0].init.headers.Authorization, `Bearer ${token}`);

  await api.createProject({ accessToken: token, payload: { title: 'Demo' } });
  assert.equal(calls[1].init.method, 'POST');
  assert.equal(calls[1].init.headers['Content-Type'], 'application/json');

  await api.updateWorkspace({ accessToken: token, projectId: 'p1', payload: { brief: {} } });
  assert.equal(calls[2].init.method, 'PATCH');

  const restored = await api.restoreVersion({
    accessToken: token,
    projectId: 'p1',
    versionNumber: 1,
  });
  assert.equal(restored.project.currentVersion, 4);
  assert.equal(calls[3].init.method, 'POST');

  await api.deleteProject({ accessToken: token, projectId: 'p1' });
  assert.equal(calls[4].init.method, 'DELETE');
});

test('createProjectsApi handles missing token, 401 expiry, and network failures cleanly', async () => {
  const { fn } = mockFetch(() => jsonResponse(401, { error: 'Expired session.' }));
  const api = createProjectsApi({ fetchFn: fn });

  await assert.rejects(
    () => api.listProjects({ accessToken: null }),
    (err) => err instanceof ApiError && err.isAuthError && err.status === 401
  );

  await assert.rejects(
    () => api.listProjects({ accessToken: 'expired-jwt' }),
    (err) => err instanceof ApiError && err.isAuthError && /Expired session/i.test(err.message)
  );

  const offlineApi = createProjectsApi({
    fetchFn: async () => {
      throw new TypeError('Failed to fetch');
    },
  });
  await assert.rejects(
    () => offlineApi.getProject({ accessToken: 'tok', projectId: 'p1' }),
    (err) => err instanceof ApiError && err.code === 'NETWORK_ERROR'
  );
});
