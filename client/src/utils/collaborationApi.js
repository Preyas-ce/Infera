import { buildApiUrl } from './api.js';
import { ApiError } from './projectsApi.js';

export const MIN_SHARE_DAYS = 1;
export const MAX_SHARE_DAYS = 90;
export const DEFAULT_SHARE_DAYS = 14;

/**
 * Extracts the raw share token strictly from a URL fragment (`#token=...`).
 * Never reads tokens from pathname or query parameters.
 */
export function extractShareTokenFromHash(hash = '') {
  if (typeof hash !== 'string' || hash.length === 0) return null;
  const cleaned = hash.startsWith('#') ? hash.slice(1) : hash;
  if (!cleaned) return null;
  const params = new URLSearchParams(cleaned);
  const token = params.get('token');
  if (!token || token.trim().length === 0) return null;
  return token.trim();
}

/**
 * Constructs a client-facing share URL placing the raw token strictly in the URL fragment.
 */
export function buildClientShareUrl(origin, rawToken) {
  const cleanOrigin = String(origin || '').replace(/\/+$/, '');
  return `${cleanOrigin}/share#token=${encodeURIComponent(String(rawToken || ''))}`;
}

async function parseJsonSafe(response) {
  const contentType = response.headers?.get?.('content-type') || '';
  if (!contentType.includes('application/json')) return null;
  try {
    return await response.json();
  } catch {
    return null;
  }
}

async function ownerRequest(path, { method = 'GET', body, accessToken, fetchFn }) {
  if (!accessToken) {
    throw new ApiError('Your session has expired. Please sign in to continue.', 401, 'NO_TOKEN');
  }

  const headers = { Authorization: `Bearer ${accessToken}` };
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

  const payload = await parseJsonSafe(response);
  if (!response.ok) {
    throw new ApiError(
      payload?.error || `Request failed with status ${response.status}.`,
      response.status
    );
  }
  return payload;
}

async function publicShareRequest(path, { method = 'GET', body, shareToken, fetchFn }) {
  if (!shareToken || typeof shareToken !== 'string' || !shareToken.trim()) {
    throw new ApiError('Missing share link token.', 401, 'MISSING_TOKEN');
  }

  // Raw token is sent STRICTLY in X-Share-Token header — never in URL or logs
  const headers = { 'X-Share-Token': shareToken.trim() };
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
      'Unable to reach the review service. Please check your connection and try again.',
      0,
      'NETWORK_ERROR'
    );
  }

  const payload = await parseJsonSafe(response);
  if (!response.ok) {
    const code =
      response.status === 410
        ? 'LINK_UNAVAILABLE'
        : response.status === 404
        ? 'INVALID_TOKEN'
        : response.status === 403
        ? 'PERMISSION_DENIED'
        : null;
    throw new ApiError(
      payload?.error || `Request failed with status ${response.status}.`,
      response.status,
      code
    );
  }
  return payload;
}

export function createCollaborationApi({ fetchFn = globalThis.fetch } = {}) {
  return {
    createShare({ accessToken, projectId, versionNumber, expiresInDays = DEFAULT_SHARE_DAYS, permissions }) {
      return ownerRequest(`/api/projects/${encodeURIComponent(projectId)}/shares`, {
        method: 'POST',
        accessToken,
        fetchFn,
        body: {
          versionNumber,
          expiresInDays,
          permissions,
        },
      });
    },

    listShares({ accessToken, projectId }) {
      return ownerRequest(`/api/projects/${encodeURIComponent(projectId)}/shares`, {
        accessToken,
        fetchFn,
      });
    },

    revokeShare({ accessToken, projectId, shareId }) {
      return ownerRequest(
        `/api/projects/${encodeURIComponent(projectId)}/shares/${encodeURIComponent(shareId)}/revoke`,
        {
          method: 'POST',
          accessToken,
          fetchFn,
        }
      );
    },

    listProjectDecisions({ accessToken, projectId }) {
      return ownerRequest(`/api/projects/${encodeURIComponent(projectId)}/decisions`, {
        accessToken,
        fetchFn,
      });
    },

    getSharedSnapshot({ shareToken }) {
      return publicShareRequest('/api/share', {
        method: 'GET',
        shareToken,
        fetchFn,
      });
    },

    submitShareDecision({ shareToken, payload }) {
      return publicShareRequest('/api/share/decisions', {
        method: 'POST',
        shareToken,
        body: payload,
        fetchFn,
      });
    },
  };
}

export const collaborationApi = createCollaborationApi();
