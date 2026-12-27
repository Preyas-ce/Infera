import { buildApiUrl } from './api.js';

export class ApiError extends Error {
  constructor(message, status = 0, code = null) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
    this.isAuthError = status === 401;
    this.isNotFound = status === 404;
  }
}

async function requestJson(
  path,
  { method = 'GET', body = undefined, accessToken = null, fetchFn = globalThis.fetch } = {}
) {
  if (!accessToken) {
    throw new ApiError('Your session has expired. Please sign in to continue.', 401, 'NO_TOKEN');
  }

  const headers = {
    Authorization: `Bearer ${accessToken}`,
  };
  if (body !== undefined) {
    headers['Content-Type'] = 'application/json';
  }

  let response;
  try {
    response = await fetchFn(buildApiUrl(path), {
      method,
      headers,
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });
  } catch {
    throw new ApiError(
      'Unable to reach the server. Check your connection and try again.',
      0,
      'NETWORK_ERROR'
    );
  }

  let payload = null;
  const contentType = response.headers?.get?.('content-type') || '';
  if (contentType.includes('application/json')) {
    try {
      payload = await response.json();
    } catch {
      payload = null;
    }
  }

  if (!response.ok) {
    if (response.status === 401) {
      throw new ApiError(
        payload?.error || 'Your session has expired. Please sign in again.',
        401,
        'UNAUTHORIZED'
      );
    }
    throw new ApiError(
      payload?.error || `Request failed with status ${response.status}.`,
      response.status
    );
  }

  return payload;
}

export function createProjectsApi({ fetchFn = globalThis.fetch } = {}) {
  return {
    listProjects({ accessToken, limit = 20, offset = 0 }) {
      const qs = new URLSearchParams({
        limit: String(limit),
        offset: String(offset),
      }).toString();
      return requestJson(`/api/projects?${qs}`, { accessToken, fetchFn });
    },

    createProject({ accessToken, payload }) {
      return requestJson('/api/projects', {
        method: 'POST',
        body: payload,
        accessToken,
        fetchFn,
      });
    },

    getProject({ accessToken, projectId }) {
      return requestJson(`/api/projects/${encodeURIComponent(projectId)}`, {
        accessToken,
        fetchFn,
      });
    },

    updateWorkspace({ accessToken, projectId, payload }) {
      return requestJson(`/api/projects/${encodeURIComponent(projectId)}/workspace`, {
        method: 'PATCH',
        body: payload,
        accessToken,
        fetchFn,
      });
    },

    listVersions({ accessToken, projectId }) {
      return requestJson(`/api/projects/${encodeURIComponent(projectId)}/versions`, {
        accessToken,
        fetchFn,
      });
    },

    getVersion({ accessToken, projectId, versionNumber }) {
      return requestJson(
        `/api/projects/${encodeURIComponent(projectId)}/versions/${encodeURIComponent(
          String(versionNumber)
        )}`,
        { accessToken, fetchFn }
      );
    },

    restoreVersion({ accessToken, projectId, versionNumber }) {
      return requestJson(
        `/api/projects/${encodeURIComponent(projectId)}/versions/${encodeURIComponent(
          String(versionNumber)
        )}/restore`,
        {
          method: 'POST',
          accessToken,
          fetchFn,
        }
      );
    },

    deleteProject({ accessToken, projectId }) {
      return requestJson(`/api/projects/${encodeURIComponent(projectId)}`, {
        method: 'DELETE',
        accessToken,
        fetchFn,
      });
    },
  };
}

export const projectsApi = createProjectsApi();
