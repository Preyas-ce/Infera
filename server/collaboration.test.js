import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import crypto from 'node:crypto';
import { createApp } from './createApp.js';
import { buildSanitizedSnapshot } from './repositories/collaborationRepository.js';
import {
  computeExpiresAt,
  DEFAULT_EXPIRES_IN_DAYS,
  generateShareToken,
  hashShareToken,
  isValidTokenFormat,
  MAX_EXPIRES_IN_DAYS,
} from './utils/shareTokens.js';
import { createShareSchema } from './collaborationSchemas.js';

const USER_A = '11111111-1111-4111-8111-111111111111';
const USER_B = '22222222-2222-4222-8222-222222222222';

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

function makeFakeVerifier() {
  return async (token) => {
    if (token === 'token-a') return { id: USER_A, email: 'owner-secret@example.com', role: 'authenticated', displayName: 'Alice' };
    if (token === 'token-b') return { id: USER_B, email: 'bob@example.com', role: 'authenticated', displayName: 'Bob' };
    throw new Error('Invalid token');
  };
}

function clone(v) {
  return JSON.parse(JSON.stringify(v));
}

function createCollabMockDb() {
  const state = {
    projects: [],
    originalRequests: [],
    analysisResults: [],
    workspaceStates: [],
    projectVersions: [],
    shareLinks: [],
    reviewDecisions: [],
    queryCount: 0,
  };

  function runQuery(sqlRaw, values = []) {
    state.queryCount += 1;
    const sql = sqlRaw.replace(/\s+/g, ' ').trim();

    if (/^INSERT INTO public\.projects/i.test(sql)) {
      const now = new Date().toISOString();
      const row = {
        id: crypto.randomUUID(),
        owner_id: values[0],
        title: values[1],
        status: 'draft',
        source_language: values[2],
        output_language: values[3],
        current_version: 1,
        created_at: now,
        updated_at: now,
      };
      state.projects.push(row);
      return { rows: [clone(row)] };
    }

    if (/^INSERT INTO public\.original_requests/i.test(sql)) {
      const row = {
        id: crypto.randomUUID(),
        project_id: values[0],
        raw_text: values[1],
        detected_lang: values[2],
        created_at: new Date().toISOString(),
      };
      state.originalRequests.push(row);
      return { rows: [clone(row)] };
    }

    if (/^INSERT INTO public\.analysis_results/i.test(sql)) {
      const row = {
        id: crypto.randomUUID(),
        project_id: values[0],
        original_request_id: values[1],
        model_used: values[2],
        source_language: values[3],
        output_language: values[4],
        payload_json: JSON.parse(values[5]),
        meta_json: JSON.parse(values[6]),
        created_at: new Date().toISOString(),
      };
      state.analysisResults.push(row);
      return { rows: [clone(row)] };
    }

    if (/^INSERT INTO public\.workspace_states/i.test(sql)) {
      const row = {
        project_id: values[0],
        analysis_id: values[1],
        brief_json: JSON.parse(values[2]),
        checklist_json: JSON.parse(values[3]),
        questions_json: JSON.parse(values[4]),
        updated_by: values[5],
        updated_at: new Date().toISOString(),
      };
      state.workspaceStates.push(row);
      return { rows: [clone(row)] };
    }

    if (/^INSERT INTO public\.project_versions/i.test(sql)) {
      const isInitial = /VALUES \(\$1, \$2, 1, \$3/i.test(sql);
      const row = isInitial
        ? {
            id: crypto.randomUUID(),
            project_id: values[0],
            analysis_id: values[1],
            version_number: 1,
            label: values[2],
            change_summary: values[3],
            brief_json: JSON.parse(values[4]),
            checklist_json: JSON.parse(values[5]),
            questions_json: JSON.parse(values[6]),
            created_by: values[7],
            created_at: new Date().toISOString(),
          }
        : {
            id: crypto.randomUUID(),
            project_id: values[0],
            analysis_id: values[1],
            version_number: values[2],
            label: values[3],
            change_summary: values[4],
            brief_json: JSON.parse(values[5]),
            checklist_json: JSON.parse(values[6]),
            questions_json: JSON.parse(values[7]),
            created_by: values[8],
            created_at: new Date().toISOString(),
          };
      state.projectVersions.push(row);
      return { rows: [clone(row)] };
    }

    if (/^SELECT .* FROM public\.projects WHERE id = \$1 AND owner_id = \$2/i.test(sql)) {
      const p = state.projects.find((item) => item.id === values[0] && item.owner_id === values[1]);
      return { rows: p ? [clone(p)] : [] };
    }

    if (/^SELECT .* FROM public\.workspace_states WHERE project_id = \$1/i.test(sql)) {
      const w = state.workspaceStates.find((item) => item.project_id === values[0]);
      return { rows: w ? [clone(w)] : [] };
    }

    if (/FROM public\.workspace_states w INNER JOIN public\.analysis_results a/i.test(sql)) {
      const w = state.workspaceStates.find((item) => item.project_id === values[0]);
      const a = state.analysisResults.find((item) => item.id === w?.analysis_id);
      return { rows: a ? [clone({ analysis_payload: a.payload_json })] : [] };
    }

    if (/^UPDATE public\.workspace_states/i.test(sql)) {
      const w = state.workspaceStates.find((item) => item.project_id === values[0]);
      if (w) {
        if (/SET analysis_id = \$2/i.test(sql)) {
          w.analysis_id = values[1];
          w.brief_json = JSON.parse(values[2]);
          w.checklist_json = JSON.parse(values[3]);
          w.questions_json = JSON.parse(values[4]);
          w.updated_by = values[5];
        } else {
          w.brief_json = JSON.parse(values[1]);
          w.checklist_json = JSON.parse(values[2]);
          w.questions_json = JSON.parse(values[3]);
          w.updated_by = values[4];
        }
      }
      return { rows: w ? [clone(w)] : [] };
    }

    if (/^UPDATE public\.projects SET current_version = \$2/i.test(sql)) {
      const p = state.projects.find((item) => item.id === values[0] && item.owner_id === values[2]);
      if (p) p.current_version = values[1];
      return { rows: p ? [clone(p)] : [] };
    }

    if (/FROM public\.project_versions v INNER JOIN public\.analysis_results a/i.test(sql)) {
      const v = state.projectVersions.find(
        (item) => item.project_id === values[0] && item.version_number === values[1]
      );
      if (!v) return { rows: [] };
      const a = state.analysisResults.find(
        (item) => item.id === v.analysis_id && item.project_id === v.project_id
      );
      if (!a) return { rows: [] };
      return {
        rows: [
          clone({
            version_number: v.version_number,
            version_label: v.label,
            analysis_id: v.analysis_id,
            brief_json: v.brief_json,
            checklist_json: v.checklist_json,
            questions_json: v.questions_json,
            analysis_payload: a.payload_json,
            analysis_source_language: a.source_language,
            analysis_output_language: a.output_language,
          }),
        ],
      };
    }

    if (/FROM public\.project_versions WHERE project_id = \$1 AND version_number = \$2/i.test(sql)) {
      const v = state.projectVersions.find(
        (item) => item.project_id === values[0] && item.version_number === values[1]
      );
      return { rows: v ? [clone(v)] : [] };
    }

    if (/^INSERT INTO public\.share_links/i.test(sql)) {
      const row = {
        id: crypto.randomUUID(),
        project_id: values[0],
        version_number: values[1],
        token_hash: values[2],
        created_by: values[3],
        permissions_json: JSON.parse(values[4]),
        snapshot_json: JSON.parse(values[5]),
        expires_at: values[6],
        revoked_at: null,
        last_accessed_at: null,
        created_at: new Date().toISOString(),
      };
      state.shareLinks.push(row);
      return { rows: [clone(row)] };
    }

    if (/FROM public\.share_links WHERE project_id = \$1 ORDER BY created_at DESC/i.test(sql)) {
      const rows = state.shareLinks.filter((s) => s.project_id === values[0]);
      return { rows: clone(rows) };
    }

    if (/^UPDATE public\.share_links s SET revoked_at/i.test(sql)) {
      const p = state.projects.find((item) => item.id === values[1] && item.owner_id === values[2]);
      if (!p) return { rows: [] };
      const s = state.shareLinks.find((item) => item.id === values[0] && item.project_id === values[1]);
      if (!s) return { rows: [] };
      s.revoked_at = s.revoked_at || new Date().toISOString();
      return { rows: [clone(s)] };
    }

    if (/FROM public\.share_links WHERE token_hash = \$1/i.test(sql)) {
      const s = state.shareLinks.find((item) => item.token_hash === values[0]);
      if (!s) return { rows: [] };
      return {
        rows: [
          clone({
            share_id: s.id,
            project_id: s.project_id,
            version_number: s.version_number,
            permissions_json: s.permissions_json,
            snapshot_json: s.snapshot_json,
            expires_at: s.expires_at,
            revoked_at: s.revoked_at,
            share_created_at: s.created_at,
          }),
        ],
      };
    }

    if (/^UPDATE public\.share_links SET last_accessed_at/i.test(sql)) {
      const s = state.shareLinks.find((item) => item.id === values[0]);
      if (s) s.last_accessed_at = new Date().toISOString();
      return { rows: [] };
    }

    if (/^INSERT INTO public\.review_decisions/i.test(sql)) {
      const row = {
        id: crypto.randomUUID(),
        project_id: values[0],
        share_link_id: values[1],
        target_type: values[2],
        target_id: values[3],
        decision: values[4],
        comment: values[5],
        reviewer_name: values[6],
        reviewer_email: values[7],
        created_at: new Date().toISOString(),
      };
      state.reviewDecisions.push(row);
      return { rows: [clone(row)] };
    }

    if (/FROM public\.review_decisions d/i.test(sql)) {
      const rows = state.reviewDecisions
        .filter((d) => d.project_id === values[0])
        .map((d) => {
          const s = state.shareLinks.find((link) => link.id === d.share_link_id);
          return { ...d, share_version_number: s?.version_number ?? null };
        });
      return { rows: clone(rows) };
    }

    throw new Error(`Unhandled mock SQL: ${sql}`);
  }

  return {
    rawState: state,
    query: async (sql, values = []) => runQuery(sql, values),
    withTransaction: async (cb) => cb({ query: async (sql, values = []) => runQuery(sql, values) }),
  };
}

async function seedProject(base) {
  const res = await fetch(`${base}/api/projects`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', Authorization: 'Bearer token-a' },
    body: JSON.stringify({
      title: 'Shared Bakery Project',
      requestText: 'We need a 5-page bakery website with online ordering soon.',
      analysis: {
        confirmed: [
          { item: '5-page bakery website', evidence: '5-page bakery website', reason: 'Explicit.' },
        ],
        unclear: [
          { term: 'soon', evidence: 'online ordering soon.', reason: 'No date given.' },
        ],
        missing: [{ category: 'Budget', reason: 'Not specified.' }],
        brief: {
          overview: 'Initial v1 bakery overview.',
          confirmedDeliverables: [
            { text: '5-page bakery website', evidence: '5-page bakery website' },
          ],
          unresolvedNote: 'Timeline TBC.',
        },
        checklist: [
          { id: 'chk-1', task: 'Confirm pages', status: 'confirmed', evidence: '5-page bakery website' },
        ],
        clientQuestions: [
          { priority: 1, question: 'When should we launch?', category: 'Deadline' },
        ],
      },
      questions: [
        { id: 'q-1', priority: 1, question: 'When should we launch?', category: 'Deadline' },
      ],
    }),
  });
  return res.json();
}

test('Share token generation uses 256-bit entropy and stores only SHA-256 hash', () => {
  const t1 = generateShareToken();
  const t2 = generateShareToken();
  assert.notEqual(t1, t2);
  assert.equal(isValidTokenFormat(t1), true);
  assert.equal(isValidTokenFormat('short'), false);
  const hash = hashShareToken(t1);
  assert.equal(hash.length, 64);
  assert.notEqual(hash, t1);
});

test('Finite expiration strictly enforces 1..90 integer days and rejects null/invalid input', () => {
  // Default when omitted is 14 days
  const parsedDefault = createShareSchema.parse({ versionNumber: 1 });
  assert.equal(parsedDefault.expiresInDays, DEFAULT_EXPIRES_IN_DAYS);

  // Boundaries 1 and 90 succeed
  assert.equal(createShareSchema.safeParse({ versionNumber: 1, expiresInDays: 1 }).success, true);
  assert.equal(
    createShareSchema.safeParse({ versionNumber: 1, expiresInDays: MAX_EXPIRES_IN_DAYS }).success,
    true
  );

  // Reject null, 0, negative, fractional, non-numeric, >90
  for (const bad of [null, 0, -5, 1.5, '7', 91, NaN, Infinity]) {
    assert.equal(
      createShareSchema.safeParse({ versionNumber: 1, expiresInDays: bad }).success,
      false,
      `Expected schema to reject expiresInDays=${String(bad)}`
    );
    assert.throws(
      () => computeExpiresAt(bad),
      RangeError,
      `Expected computeExpiresAt to throw RangeError for ${String(bad)}`
    );
  }

  // Missing (undefined) defaults to 14 days
  const fixedNow = Date.UTC(2026, 0, 1);
  const expected = new Date(fixedNow + 14 * 24 * 60 * 60 * 1000).toISOString();
  assert.equal(computeExpiresAt(undefined, fixedNow), expected);
});

test('Owner authorization prevents User B or unauthenticated callers from managing shares', async () => {
  const db = createCollabMockDb();
  const app = createApp({ db, verifyToken: makeFakeVerifier() });

  await withServer(app, async (base) => {
    const seeded = await seedProject(base);
    const projectId = seeded.project.id;

    const unauth = await fetch(`${base}/api/projects/${projectId}/shares`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ versionNumber: 1 }),
    });
    assert.equal(unauth.status, 401);

    const createA = await fetch(`${base}/api/projects/${projectId}/shares`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', Authorization: 'Bearer token-a' },
      body: JSON.stringify({ versionNumber: 1, expiresInDays: 7 }),
    });
    assert.equal(createA.status, 201);
    const { share } = await createA.json();
    assert.ok(share.token);
    assert.equal(db.rawState.shareLinks[0].token_hash, hashShareToken(share.token));
    assert.notEqual(db.rawState.shareLinks[0].token_hash, share.token);

    // Listing shares NEVER returns raw token or token_hash
    const listA = await fetch(`${base}/api/projects/${projectId}/shares`, {
      headers: { Authorization: 'Bearer token-a' },
    });
    const listData = await listA.json();
    assert.equal(listData.shares[0].token, undefined);
    assert.equal(listData.shares[0].token_hash, undefined);

    // User B blocked with 404
    for (const [method, path] of [
      ['POST', `/api/projects/${projectId}/shares`],
      ['GET', `/api/projects/${projectId}/shares`],
      ['POST', `/api/projects/${projectId}/shares/${share.id}/revoke`],
    ]) {
      const res = await fetch(`${base}${path}`, {
        method,
        headers: {
          Authorization: 'Bearer token-b',
          ...(method === 'POST' ? { 'content-type': 'application/json' } : {}),
        },
        body: method === 'POST' ? JSON.stringify({ versionNumber: 1 }) : undefined,
      });
      assert.equal(res.status, 404);
    }
  });
});

test('Public snapshot created AFTER analysis rotation still pulls v1 own analysis_id (A vs B) and restore preserves analysis_id', async () => {
  const db = createCollabMockDb();
  const app = createApp({ db, verifyToken: makeFakeVerifier() });

  await withServer(app, async (base) => {
    const seeded = await seedProject(base);
    const projectId = seeded.project.id;
    const analysisAId = db.rawState.analysisResults[0].id;
    assert.equal(db.rawState.projectVersions[0].analysis_id, analysisAId);

    // Create Analysis B and rotate workspace_states.analysis_id to B BEFORE saving v2
    const analysisBId = crypto.randomUUID();
    db.rawState.analysisResults.push({
      id: analysisBId,
      project_id: projectId,
      original_request_id: db.rawState.originalRequests[0].id,
      model_used: 'analysis-b',
      source_language: 'hi',
      output_language: 'hi',
      payload_json: {
        confirmed: [{ id: 'confirmed-b', item: 'ANALYSIS B ITEM', evidence: 'b', reason: 'b' }],
        unclear: [{ id: 'unclear-b', term: 'term-b', evidence: 'b', reason: 'b' }],
        missing: [{ category: 'MISSING B', reason: 'b' }],
      },
      meta_json: {},
      created_at: new Date().toISOString(),
    });
    db.rawState.workspaceStates[0].analysis_id = analysisBId;

    await fetch(`${base}/api/projects/${projectId}/workspace`, {
      method: 'PATCH',
      headers: { 'content-type': 'application/json', Authorization: 'Bearer token-a' },
      body: JSON.stringify({
        brief: { ...seeded.workspace.brief, overview: 'Private v2 overview.' },
        checklist: seeded.workspace.checklist,
        questions: [{ id: 'q-v2-only', priority: 1, question: 'V2 question?', category: 'Scope' }],
      }),
    });
    assert.equal(db.rawState.projectVersions[1].analysis_id, analysisBId);

    // NOW create a brand-new share link pinned to v1 AFTER workspace moved to Analysis B!
    const shareRes = await fetch(`${base}/api/projects/${projectId}/shares`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', Authorization: 'Bearer token-a' },
      body: JSON.stringify({ versionNumber: 1 }),
    });
    assert.equal(shareRes.status, 201);
    const { share } = await shareRes.json();

    const pubRes = await fetch(`${base}/api/share`, {
      headers: { 'X-Share-Token': share.token },
    });
    assert.equal(pubRes.status, 200);
    const pubText = await pubRes.text();
    const pub = JSON.parse(pubText);

    // Must return Analysis A (NOT Analysis B!) and v1 languages ('en'), brief, checklist, questions
    assert.equal(pub.sharedReview.versionNumber, 1);
    assert.equal(pub.sharedReview.sourceLanguage, 'en');
    assert.equal(pub.sharedReview.outputLanguage, 'en');
    assert.equal(pub.sharedReview.brief.overview, 'Initial v1 bakery overview.');
    assert.equal(pub.sharedReview.confirmed[0].item, '5-page bakery website');
    assert.equal(pub.sharedReview.unclear[0].term, 'soon');
    assert.equal(pub.sharedReview.missing[0].category, 'Budget');
    assert.equal(pub.sharedReview.questions[0].id, 'q-1');
    assert.equal(pubText.includes('ANALYSIS B ITEM'), false);
    assert.equal(pubText.includes('term-b'), false);
    assert.equal(pubText.includes('MISSING B'), false);
    assert.equal(pubText.includes('Private v2 overview.'), false);

    // v2-only target MUST be rejected
    const badTarget = await fetch(`${base}/api/share/decisions`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'X-Share-Token': share.token },
      body: JSON.stringify({
        targetType: 'question',
        targetId: 'q-v2-only',
        decision: 'confirm',
        reviewerName: 'Client Jane',
      }),
    });
    assert.equal(badTarget.status, 400);

    // Restoring v1 creates v3 pointing back to Analysis A!
    const restoreRes = await fetch(`${base}/api/projects/${projectId}/versions/1/restore`, {
      method: 'POST',
      headers: { Authorization: 'Bearer token-a' },
    });
    assert.equal(restoreRes.status, 200);
    assert.equal(db.rawState.workspaceStates[0].analysis_id, analysisAId);
    assert.equal(db.rawState.projectVersions[2].version_number, 3);
    assert.equal(db.rawState.projectVersions[2].analysis_id, analysisAId);
  });
});

test('Missing or malformed X-Share-Token header rejected before DB lookup + CORS allows header', async () => {
  const db = createCollabMockDb();
  const app = createApp({ db, corsOrigin: 'https://infera.example', verifyToken: makeFakeVerifier() });

  await withServer(app, async (base) => {
    const startQueries = db.rawState.queryCount;

    const missing = await fetch(`${base}/api/share`);
    assert.equal(missing.status, 401);

    const malformed = await fetch(`${base}/api/share`, {
      headers: { 'X-Share-Token': 'too-short' },
    });
    assert.equal(malformed.status, 404);

    // Zero database queries executed for missing/malformed tokens
    assert.equal(db.rawState.queryCount, startQueries);

    // CORS preflight permits X-Share-Token
    const preflight = await fetch(`${base}/api/share/decisions`, {
      method: 'OPTIONS',
      headers: {
        Origin: 'https://infera.example',
        'Access-Control-Request-Method': 'POST',
        'Access-Control-Request-Headers': 'Content-Type, X-Share-Token',
      },
    });
    assert.ok(preflight.status === 200 || preflight.status === 204);
    assert.match(preflight.headers.get('access-control-allow-headers') || '', /X-Share-Token/i);
  });
});

test('Expiry, revocation, permissions, target validation, and non-mutating decisions via X-Share-Token', async () => {
  const db = createCollabMockDb();
  const app = createApp({ db, verifyToken: makeFakeVerifier() });

  await withServer(app, async (base) => {
    const seeded = await seedProject(base);
    const projectId = seeded.project.id;

    // Comment-only share link
    const commentOnlyRes = await fetch(`${base}/api/projects/${projectId}/shares`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', Authorization: 'Bearer token-a' },
      body: JSON.stringify({
        versionNumber: 1,
        permissions: { canComment: true, canDecide: false },
      }),
    });
    const { share: commentShare } = await commentOnlyRes.json();

    const okComment = await fetch(`${base}/api/share/decisions`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'X-Share-Token': commentShare.token },
      body: JSON.stringify({
        targetType: 'question',
        targetId: 'q-1',
        decision: 'comment',
        comment: 'Targeting next month.',
        reviewerName: 'Client Jane',
      }),
    });
    assert.equal(okComment.status, 201);

    const blockedDecide = await fetch(`${base}/api/share/decisions`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'X-Share-Token': commentShare.token },
      body: JSON.stringify({
        targetType: 'question',
        targetId: 'q-1',
        decision: 'confirm',
        reviewerName: 'Client Jane',
      }),
    });
    assert.equal(blockedDecide.status, 403);

    // Decide-only share link
    const decideOnlyRes = await fetch(`${base}/api/projects/${projectId}/shares`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', Authorization: 'Bearer token-a' },
      body: JSON.stringify({
        versionNumber: 1,
        permissions: { canComment: false, canDecide: true },
      }),
    });
    const { share: decideShare } = await decideOnlyRes.json();

    const blockedComment = await fetch(`${base}/api/share/decisions`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'X-Share-Token': decideShare.token },
      body: JSON.stringify({
        targetType: 'brief',
        targetId: 'overview',
        decision: 'comment',
        comment: 'Should fail.',
        reviewerName: 'Client Jane',
      }),
    });
    assert.equal(blockedComment.status, 403);

    for (const d of ['confirm', 'defer', 'request_change']) {
      const r = await fetch(`${base}/api/share/decisions`, {
        method: 'POST',
        headers: { 'content-type': 'application/json', 'X-Share-Token': decideShare.token },
        body: JSON.stringify({
          targetType: 'brief',
          targetId: 'overview',
          decision: d,
          reviewerName: 'Client Jane',
        }),
      });
      assert.equal(r.status, 201);
    }

    // Revoke immediately blocks access with 410
    await fetch(`${base}/api/projects/${projectId}/shares/${decideShare.id}/revoke`, {
      method: 'POST',
      headers: { Authorization: 'Bearer token-a' },
    });
    const afterRevoke = await fetch(`${base}/api/share`, {
      headers: { 'X-Share-Token': decideShare.token },
    });
    assert.equal(afterRevoke.status, 410);

    // Expired link returns 410
    db.rawState.shareLinks.find((s) => s.id === commentShare.id).expires_at = new Date(
      Date.now() - 60_000
    ).toISOString();
    const afterExpiry = await fetch(`${base}/api/share`, {
      headers: { 'X-Share-Token': commentShare.token },
    });
    assert.equal(afterExpiry.status, 410);

    // Decisions never modified workspace or version
    assert.equal(db.rawState.projects[0].current_version, 1);
    assert.equal(
      db.rawState.workspaceStates[0].brief_json.overview,
      'Initial v1 bakery overview.'
    );
  });
});

test('buildSanitizedSnapshot never trusts forged evidenceSpan.verified in editable brief_json', () => {
  const snapshot = buildSanitizedSnapshot({
    title: 'Integrity Test',
    status: 'draft',
    source_language: 'en',
    output_language: 'en',
    version_number: 1,
    version_label: 'v1',
    brief_json: {
      overview: 'Test',
      unresolvedNote: 'TBC',
      deliverableItems: [
        {
          id: 'd-real',
          text: 'Verified site',
          evidence: 'Verified site',
          evidenceSpan: { verified: true },
        },
        {
          id: 'd-forged',
          text: 'Forged mobile app',
          evidence: 'Verified site',
          evidenceSpan: { verified: true }, // forged!
        },
        {
          id: 'd-edited',
          text: 'Verified site',
          evidence: 'Verified site',
          sourceType: 'user_edited',
          evidenceSpan: { verified: true }, // edited!
        },
      ],
    },
    checklist_json: [],
    questions_json: [],
    analysis_payload: {
      brief: {
        confirmedDeliverableItems: [
          {
            id: 'd-real',
            text: 'Verified site',
            evidence: 'Verified site',
            provenanceStatus: 'evidence_backed',
            evidenceSpan: { verified: true },
          },
        ],
      },
    },
  });

  const byId = Object.fromEntries(snapshot.brief.deliverables.map((d) => [d.id, d]));
  assert.equal(byId['d-real'].evidenceVerified, true);
  assert.equal(byId['d-forged'].evidenceVerified, false);
  assert.equal(byId['d-edited'].evidenceVerified, false);
});

test('buildSanitizedSnapshot maps confirmed and unclear evidenceVerified safely across valid, invalid, and malformed spans', () => {
  const snapshot = buildSanitizedSnapshot({
    title: 'Evidence Test',
    status: 'draft',
    source_language: 'en',
    output_language: 'en',
    version_number: 1,
    version_label: 'v1',
    brief_json: { overview: 'Test', unresolvedNote: 'TBC', deliverableItems: [] },
    checklist_json: [],
    questions_json: [],
    analysis_payload: {
      confirmed: [
        {
          id: 'c-valid',
          item: 'Valid req',
          evidence: 'exact quote',
          reason: 'Explicit',
          evidenceSpan: { start: 0, end: 11, verified: true, status: 'verified' },
        },
        {
          id: 'c-invalid',
          item: 'Invalid req',
          evidence: 'missing quote',
          reason: 'Not found',
          evidenceSpan: { start: null, end: null, verified: false, status: 'not_found' },
        },
        {
          id: 'c-malformed',
          item: 'Malformed req',
          evidence: 'weird quote',
          reason: 'No span',
          evidenceSpan: 'not-an-object',
        },
      ],
      unclear: [
        {
          id: 'u-valid',
          term: 'soon',
          evidence: 'deliver soon',
          reason: 'Vague',
          evidenceSpan: { start: 0, end: 12, verified: true, status: 'verified' },
        },
        {
          id: 'u-invalid',
          term: 'modern',
          evidence: 'modern look',
          reason: 'Vague',
          evidenceSpan: { start: null, end: null, verified: false, status: 'ambiguous' },
        },
        {
          id: 'u-missing',
          term: 'fast',
          evidence: 'fast site',
          reason: 'Vague',
        },
      ],
    },
  });

  const confirmedById = Object.fromEntries(snapshot.confirmed.map((c) => [c.id, c]));
  assert.equal(confirmedById['c-valid'].evidenceVerified, true);
  assert.equal(confirmedById['c-invalid'].evidenceVerified, false);
  assert.equal(confirmedById['c-malformed'].evidenceVerified, false);

  const unclearById = Object.fromEntries(snapshot.unclear.map((u) => [u.id, u]));
  assert.equal(unclearById['u-valid'].evidenceVerified, true);
  assert.equal(unclearById['u-invalid'].evidenceVerified, false);
  assert.equal(unclearById['u-missing'].evidenceVerified, false);

  const emptySnapshot = buildSanitizedSnapshot({
    title: 'Empty Analysis',
    status: 'draft',
    source_language: 'en',
    output_language: 'en',
    version_number: 1,
    brief_json: {},
    checklist_json: [],
    questions_json: [],
    analysis_payload: null,
  });
  assert.deepEqual(emptySnapshot.confirmed, []);
  assert.deepEqual(emptySnapshot.unclear, []);
  assert.deepEqual(emptySnapshot.brief.deliverables, []);
});

test('buildSanitizedSnapshot passes immutable evidenceTranslation safely and ignores editable overrides', () => {
  const snapshot = buildSanitizedSnapshot({
    title: 'Multilingual Review',
    status: 'draft',
    source_language: 'auto',
    output_language: 'en',
    detected_lang: 'gu',
    version_number: 1,
    version_label: 'v1',
    brief_json: {
      overview: 'Build a website.',
      unresolvedNote: 'Timeline TBC.',
      // Attempted forged translation/verification data inside editable brief_json must be ignored
      confirmed: [
        {
          id: 'c-gu-1',
          evidenceTranslation: 'FORGED EDITABLE TRANSLATION',
          evidenceVerified: true,
        },
      ],
      deliverableItems: [],
    },
    checklist_json: [],
    questions_json: [],
    analysis_payload: {
      confirmed: [
        {
          id: 'c-gu-1',
          item: 'Build a website',
          evidence: 'વેબસાઇટ બનાવો',
          evidenceTranslation: 'Build a website',
          reason: 'Explicitly stated.',
          evidenceSpan: { start: 0, end: 13, verified: true, status: 'verified' },
        },
        {
          id: 'c-translated-quote',
          item: 'Translated attempt',
          evidence: 'Build a website quickly',
          evidenceTranslation: 'Build a website quickly',
          reason: 'Translated quote must not be verified.',
          evidenceSpan: { start: null, end: null, verified: false, status: 'not_found' },
        },
      ],
      unclear: [
        {
          id: 'u-gu-1',
          term: 'ઝડપથી',
          evidence: 'ઝડપથી વેબસાઇટ બનાવો',
          evidenceTranslation: 'Build the website quickly',
          reason: 'Vague timeline.',
          evidenceSpan: { start: 0, end: 20, verified: true, status: 'verified' },
        },
        {
          id: 'u-empty-trans',
          term: 'fast',
          evidence: 'fast site',
          evidenceTranslation: '   ',
          reason: 'Vague speed.',
          evidenceSpan: { start: 0, end: 9, verified: true, status: 'verified' },
        },
      ],
    },
  });

  assert.equal(snapshot.sourceLanguage, 'auto');
  assert.equal(snapshot.outputLanguage, 'en');
  assert.equal(snapshot.detectedLanguage, 'gu');
  assert.equal(snapshot.confirmed[0].evidence, 'વેબસાઇટ બનાવો');
  assert.equal(snapshot.confirmed[0].evidenceTranslation, 'Build a website');
  assert.equal(snapshot.confirmed[0].evidenceVerified, true);
  assert.equal(snapshot.confirmed[1].evidenceTranslation, 'Build a website quickly');
  assert.equal(snapshot.confirmed[1].evidenceVerified, false);
  assert.equal(snapshot.unclear[0].evidenceTranslation, 'Build the website quickly');
  assert.equal(snapshot.unclear[1].evidenceTranslation, null);
});
