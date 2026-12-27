import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import crypto from 'node:crypto';
import { createApp } from './createApp.js';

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
    if (token === 'token-a') return { id: USER_A, email: 'a@example.com', role: 'authenticated', displayName: 'Alice' };
    if (token === 'token-b') return { id: USER_B, email: 'b@example.com', role: 'authenticated', displayName: 'Bob' };
    throw new Error('Invalid token');
  };
}

function clone(val) {
  return JSON.parse(JSON.stringify(val));
}

/**
 * Realistic in-memory transactional Postgres fake that supports:
 * - Atomic BEGIN / COMMIT / ROLLBACK snapshots
 * - Serialized transaction queue (models SELECT ... FOR UPDATE locking)
 * - UNIQUE (project_id, version_number) enforcement
 * - Strict owner_id scoping on every query
 */
function createMockDb({ failOnQueryMatch = null } = {}) {
  let state = {
    projects: [],
    originalRequests: [],
    analysisResults: [],
    workspaceStates: [],
    projectVersions: [],
  };
  let txChain = Promise.resolve();

  function runQuery(store, text, values = []) {
    const sql = text.replace(/\s+/g, ' ').trim();
    if (failOnQueryMatch && failOnQueryMatch.test(sql)) {
      throw new Error('Injected database failure');
    }

    // COUNT projects
    if (/^SELECT COUNT\(\*\)::int AS total FROM public\.projects WHERE owner_id = \$1/i.test(sql)) {
      const total = store.projects.filter((p) => p.owner_id === values[0]).length;
      return { rows: [{ total }] };
    }

    // LIST projects
    if (/FROM public\.projects WHERE owner_id = \$1 ORDER BY updated_at DESC/i.test(sql)) {
      const rows = store.projects
        .filter((p) => p.owner_id === values[0])
        .sort((a, b) => b.updated_at.localeCompare(a.updated_at))
        .slice(values[2], values[2] + values[1]);
      return { rows: clone(rows) };
    }

    // INSERT project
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
      store.projects.push(row);
      return { rows: [clone(row)] };
    }

    // INSERT original_requests
    if (/^INSERT INTO public\.original_requests/i.test(sql)) {
      const row = {
        id: crypto.randomUUID(),
        project_id: values[0],
        raw_text: values[1],
        detected_lang: values[2],
        created_at: new Date().toISOString(),
      };
      store.originalRequests.push(row);
      return { rows: [clone(row)] };
    }

    // INSERT analysis_results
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
      store.analysisResults.push(row);
      return { rows: [clone(row)] };
    }

    // INSERT workspace_states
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
      store.workspaceStates.push(row);
      return { rows: [clone(row)] };
    }

    // INSERT project_versions (now includes analysis_id)
    if (/^INSERT INTO public\.project_versions/i.test(sql)) {
      const isInitial = /VALUES \(\$1, \$2, 1, \$3/i.test(sql);
      const projectId = values[0];
      const analysisId = values[1];
      const versionNumber = isInitial ? 1 : values[2];
      const duplicate = store.projectVersions.find(
        (v) => v.project_id === projectId && v.version_number === versionNumber
      );
      if (duplicate) {
        throw new Error(`UNIQUE violation for version ${versionNumber}`);
      }
      const row = isInitial
        ? {
            id: crypto.randomUUID(),
            project_id: projectId,
            analysis_id: analysisId,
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
            project_id: projectId,
            analysis_id: analysisId,
            version_number: versionNumber,
            label: values[3],
            change_summary: values[4],
            brief_json: JSON.parse(values[5]),
            checklist_json: JSON.parse(values[6]),
            questions_json: JSON.parse(values[7]),
            created_by: values[8],
            created_at: new Date().toISOString(),
          };
      store.projectVersions.push(row);
      return { rows: [clone(row)] };
    }

    // GET single project joined
    if (/INNER JOIN public\.workspace_states w/i.test(sql)) {
      const p = store.projects.find((item) => item.id === values[0] && item.owner_id === values[1]);
      if (!p) return { rows: [] };
      const w = store.workspaceStates.find((item) => item.project_id === p.id);
      const a = store.analysisResults.find((item) => item.id === w.analysis_id);
      const r = store.originalRequests.find((item) => item.id === a.original_request_id);
      const v = store.projectVersions.find(
        (item) => item.project_id === p.id && item.version_number === p.current_version
      );
      return {
        rows: [
          clone({
            ...p,
            request_id: r.id,
            raw_text: r.raw_text,
            detected_lang: r.detected_lang,
            request_created_at: r.created_at,
            analysis_id: a.id,
            model_used: a.model_used,
            analysis_payload: a.payload_json,
            analysis_meta: a.meta_json,
            analysis_created_at: a.created_at,
            brief_json: w.brief_json,
            checklist_json: w.checklist_json,
            questions_json: w.questions_json,
            workspace_updated_at: w.updated_at,
            version_id: v?.id ?? null,
            version_number: v?.version_number ?? null,
            version_label: v?.label ?? null,
            version_change_summary: v?.change_summary ?? null,
            version_created_at: v?.created_at ?? null,
          }),
        ],
      };
    }

    // SELECT project FOR UPDATE (or ownership check)
    if (/^SELECT .* FROM public\.projects WHERE id = \$1 AND owner_id = \$2/i.test(sql)) {
      const p = store.projects.find((item) => item.id === values[0] && item.owner_id === values[1]);
      return { rows: p ? [clone(p)] : [] };
    }

    // SELECT workspace_states by project_id
    if (/FROM public\.workspace_states WHERE project_id = \$1/i.test(sql)) {
      const w = store.workspaceStates.find((item) => item.project_id === values[0]);
      return { rows: w ? [clone(w)] : [] };
    }

    // UPDATE workspace_states
    if (/^UPDATE public\.workspace_states/i.test(sql)) {
      const w = store.workspaceStates.find((item) => item.project_id === values[0]);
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
        w.updated_at = new Date().toISOString();
      }
      return { rows: w ? [clone(w)] : [] };
    }

    // UPDATE projects current_version
    if (/^UPDATE public\.projects SET current_version = \$2/i.test(sql)) {
      const p = store.projects.find((item) => item.id === values[0] && item.owner_id === values[2]);
      if (!p) return { rows: [] };
      p.current_version = values[1];
      p.updated_at = new Date().toISOString();
      return { rows: [clone(p)] };
    }

    // LIST versions DESC
    if (/FROM public\.project_versions WHERE project_id = \$1 ORDER BY version_number DESC/i.test(sql)) {
      const rows = store.projectVersions
        .filter((v) => v.project_id === values[0])
        .sort((a, b) => b.version_number - a.version_number);
      return { rows: clone(rows) };
    }

    // GET specific version (owner joined)
    if (/FROM public\.project_versions v INNER JOIN public\.projects p/i.test(sql)) {
      const p = store.projects.find((item) => item.id === values[0] && item.owner_id === values[1]);
      if (!p) return { rows: [] };
      const v = store.projectVersions.find(
        (item) => item.project_id === values[0] && item.version_number === values[2]
      );
      return { rows: v ? [clone(v)] : [] };
    }

    // GET specific version inside restore tx
    if (/FROM public\.project_versions WHERE project_id = \$1 AND version_number = \$2/i.test(sql)) {
      const v = store.projectVersions.find(
        (item) => item.project_id === values[0] && item.version_number === values[1]
      );
      return { rows: v ? [clone(v)] : [] };
    }

    // DELETE project (cascading)
    if (/^DELETE FROM public\.projects WHERE id = \$1 AND owner_id = \$2/i.test(sql)) {
      const idx = store.projects.findIndex((p) => p.id === values[0] && p.owner_id === values[1]);
      if (idx === -1) return { rows: [] };
      const [removed] = store.projects.splice(idx, 1);
      store.originalRequests = store.originalRequests.filter((r) => r.project_id !== removed.id);
      store.analysisResults = store.analysisResults.filter((a) => a.project_id !== removed.id);
      store.workspaceStates = store.workspaceStates.filter((w) => w.project_id !== removed.id);
      store.projectVersions = store.projectVersions.filter((v) => v.project_id !== removed.id);
      return { rows: [{ id: removed.id }] };
    }

    throw new Error(`Unhandled mock SQL: ${sql}`);
  }

  return {
    getState: () => clone(state),
    query: async (text, values = []) => runQuery(state, text, values),
    withTransaction: (callback) => {
      const run = txChain.then(async () => {
        const snapshot = clone(state);
        try {
          const result = await callback({
            query: async (text, values = []) => runQuery(snapshot, text, values),
          });
          state = snapshot;
          return result;
        } catch (err) {
          // Roll back automatically by discarding snapshot
          throw err;
        }
      });
      txChain = run.catch(() => {});
      return run;
    },
  };
}

function sampleProjectPayload(overrides = {}) {
  return {
    title: 'Bakery Website Brief',
    requestText: 'We need a 5-page bakery website with online ordering soon.',
    sourceLanguage: 'en',
    outputLanguage: 'en',
    analysis: {
      confirmed: [
        {
          item: '5-page bakery website',
          evidence: '5-page bakery website',
          reason: 'Explicitly stated.',
          // Forged fields that server MUST ignore and re-verify
          evidenceSpan: { start: 0, end: 5, verified: true, status: 'verified' },
        },
        {
          item: 'Forged mobile app',
          evidence: 'native iOS app included',
          reason: 'Client claim to test re-verification.',
          evidenceSpan: { start: 0, end: 10, verified: true, status: 'verified' },
        },
      ],
      unclear: [
        {
          term: 'soon',
          evidence: 'online ordering soon.',
          reason: 'No concrete launch date.',
        },
      ],
      missing: [{ category: 'Budget', reason: 'Not specified.' }],
      brief: {
        overview: '5-page bakery website requested.',
        confirmedDeliverables: [
          { text: '5-page bakery website', evidence: '5-page bakery website' },
          { text: 'Forged deliverable', evidence: 'not in request at all' },
        ],
        unresolvedNote: 'Timeline and budget: To be confirmed.',
      },
      checklist: [
        {
          id: 'chk-1',
          task: 'Confirm page list',
          status: 'confirmed',
          evidence: '5-page bakery website',
        },
      ],
      clientQuestions: [
        { priority: 1, question: 'What is your target launch date?', category: 'Deadline' },
      ],
    },
    ...overrides,
  };
}

test('POST /api/projects creates project with v1 and re-verifies evidence server-side', async () => {
  const db = createMockDb();
  const app = createApp({ db, verifyToken: makeFakeVerifier() });

  await withServer(app, async (base) => {
    const res = await fetch(`${base}/api/projects`, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        Authorization: 'Bearer token-a',
      },
      body: JSON.stringify(sampleProjectPayload({ ownerId: USER_B })),
    });

    assert.equal(res.status, 201);
    const data = await res.json();
    assert.equal(data.project.title, 'Bakery Website Brief');
    assert.equal(data.project.currentVersion, 1);
    assert.equal(data.currentVersion.versionNumber, 1);
    assert.equal(data.originalRequest.rawText, 'We need a 5-page bakery website with online ordering soon.');

    // Verify forged confirmed item was NOT trusted
    assert.equal(data.analysis.confirmed[0].evidenceSpan.verified, true);
    assert.equal(data.analysis.confirmed[1].evidenceSpan.verified, false);
    assert.equal(data.analysis.confirmed[1].evidenceSpan.status, 'not_found');
    assert.equal(data.analysis.meta.verifiedConfirmedCount, 1);
    assert.equal(data.analysis.meta.unverifiedConfirmedCount, 1);
    assert.equal(data.analysis.meta.unverifiedDeliverableCount, 1);

    // Ensure spoofed ownerId in request body was ignored
    assert.equal(db.getState().projects[0].owner_id, USER_A);
  });
});

test('POST /api/projects rolls back transaction completely on failure', async () => {
  const db = createMockDb({ failOnQueryMatch: /INSERT INTO public\.project_versions/i });
  const app = createApp({ db, verifyToken: makeFakeVerifier() });

  await withServer(app, async (base) => {
    const res = await fetch(`${base}/api/projects`, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        Authorization: 'Bearer token-a',
      },
      body: JSON.stringify(sampleProjectPayload()),
    });
    assert.equal(res.status, 500);
    const state = db.getState();
    assert.equal(state.projects.length, 0);
    assert.equal(state.originalRequests.length, 0);
    assert.equal(state.analysisResults.length, 0);
    assert.equal(state.workspaceStates.length, 0);
    assert.equal(state.projectVersions.length, 0);
  });
});

test('Project ownership isolation and unauthenticated 401 enforcement', async () => {
  const db = createMockDb();
  const app = createApp({ db, verifyToken: makeFakeVerifier() });

  await withServer(app, async (base) => {
    // Unauthenticated
    const unauth = await fetch(`${base}/api/projects`);
    assert.equal(unauth.status, 401);

    // User A creates project
    const createRes = await fetch(`${base}/api/projects`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', Authorization: 'Bearer token-a' },
      body: JSON.stringify(sampleProjectPayload()),
    });
    const { project } = await createRes.json();

    // User A can read it
    const readA = await fetch(`${base}/api/projects/${project.id}`, {
      headers: { Authorization: 'Bearer token-a' },
    });
    assert.equal(readA.status, 200);

    // User B gets 404 on read, update, versions, restore, and delete
    const readB = await fetch(`${base}/api/projects/${project.id}`, {
      headers: { Authorization: 'Bearer token-b' },
    });
    assert.equal(readB.status, 404);

    const patchB = await fetch(`${base}/api/projects/${project.id}/workspace`, {
      method: 'PATCH',
      headers: { 'content-type': 'application/json', Authorization: 'Bearer token-b' },
      body: JSON.stringify({ brief: { overview: 'hacked' }, checklist: [], questions: [] }),
    });
    assert.equal(patchB.status, 404);

    const listVersionsB = await fetch(`${base}/api/projects/${project.id}/versions`, {
      headers: { Authorization: 'Bearer token-b' },
    });
    assert.equal(listVersionsB.status, 404);

    const restoreB = await fetch(`${base}/api/projects/${project.id}/versions/1/restore`, {
      method: 'POST',
      headers: { Authorization: 'Bearer token-b' },
    });
    assert.equal(restoreB.status, 404);

    const delB = await fetch(`${base}/api/projects/${project.id}`, {
      method: 'DELETE',
      headers: { Authorization: 'Bearer token-b' },
    });
    assert.equal(delB.status, 404);

    // Invalid UUID returns 400
    const badId = await fetch(`${base}/api/projects/not-a-uuid`, {
      headers: { Authorization: 'Bearer token-a' },
    });
    assert.equal(badId.status, 400);

    // User A deletes own project cleanly
    const delA = await fetch(`${base}/api/projects/${project.id}`, {
      method: 'DELETE',
      headers: { Authorization: 'Bearer token-a' },
    });
    assert.equal(delA.status, 200);
    assert.equal((await delA.json()).deleted, true);
    assert.equal(db.getState().projects.length, 0);
  });
});

test('Workspace edits skip duplicate versions, create sequential versions, and restore non-destructively', async () => {
  const db = createMockDb();
  const app = createApp({ db, verifyToken: makeFakeVerifier() });

  await withServer(app, async (base) => {
    const createRes = await fetch(`${base}/api/projects`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', Authorization: 'Bearer token-a' },
      body: JSON.stringify(sampleProjectPayload()),
    });
    const created = await createRes.json();
    const id = created.project.id;

    // Unchanged save with reordered keys MUST NOT create v2
    const unchangedRes = await fetch(`${base}/api/projects/${id}/workspace`, {
      method: 'PATCH',
      headers: { 'content-type': 'application/json', Authorization: 'Bearer token-a' },
      body: JSON.stringify({
        brief: created.workspace.brief,
        checklist: created.workspace.checklist,
        questions: created.workspace.questions,
      }),
    });
    const unchangedData = await unchangedRes.json();
    assert.equal(unchangedRes.status, 200);
    assert.equal(unchangedData.unchanged, true);
    assert.equal(unchangedData.project.currentVersion, 1);

    // Changed save creates v2
    const editRes = await fetch(`${base}/api/projects/${id}/workspace`, {
      method: 'PATCH',
      headers: { 'content-type': 'application/json', Authorization: 'Bearer token-a' },
      body: JSON.stringify({
        brief: { ...created.workspace.brief, overview: 'Updated bakery scope.' },
        checklist: [...created.workspace.checklist, { id: 'user-1', task: 'Confirm hosting', status: 'needs_clarification' }],
        questions: [{ priority: 1, question: 'Do you already have a domain?', category: 'General' }],
        label: 'Scope refinement',
        changeSummary: 'Added hosting task and updated overview.',
      }),
    });
    const edited = await editRes.json();
    assert.equal(editRes.status, 200);
    assert.equal(edited.unchanged, false);
    assert.equal(edited.project.currentVersion, 2);
    assert.equal(edited.version.label, 'Scope refinement');

    // Restore v1 creates v3 WITHOUT deleting v1 or v2
    const restoreRes = await fetch(`${base}/api/projects/${id}/versions/1/restore`, {
      method: 'POST',
      headers: { Authorization: 'Bearer token-a' },
    });
    const restored = await restoreRes.json();
    assert.equal(restoreRes.status, 200);
    assert.equal(restored.project.currentVersion, 3);
    assert.equal(restored.version.versionNumber, 3);
    assert.equal(restored.workspace.brief.overview, '5-page bakery website requested.');

    // List versions returns descending [3, 2, 1]
    const listRes = await fetch(`${base}/api/projects/${id}/versions`, {
      headers: { Authorization: 'Bearer token-a' },
    });
    const listData = await listRes.json();
    assert.deepEqual(
      listData.versions.map((v) => v.versionNumber),
      [3, 2, 1]
    );

    // Historical v2 remains intact & immutable
    const v2Res = await fetch(`${base}/api/projects/${id}/versions/2`, {
      headers: { Authorization: 'Bearer token-a' },
    });
    const v2Data = await v2Res.json();
    assert.equal(v2Data.version.brief.overview, 'Updated bakery scope.');
  });
});

test('Concurrent workspace saves serialize under lock and never duplicate version numbers', async () => {
  const db = createMockDb();
  const app = createApp({ db, verifyToken: makeFakeVerifier() });

  await withServer(app, async (base) => {
    const createRes = await fetch(`${base}/api/projects`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', Authorization: 'Bearer token-a' },
      body: JSON.stringify(sampleProjectPayload()),
    });
    const created = await createRes.json();
    const id = created.project.id;

    // Fire 3 distinct edits concurrently
    const results = await Promise.all(
      [1, 2, 3].map((n) =>
        fetch(`${base}/api/projects/${id}/workspace`, {
          method: 'PATCH',
          headers: { 'content-type': 'application/json', Authorization: 'Bearer token-a' },
          body: JSON.stringify({
            brief: { ...created.workspace.brief, overview: `Concurrent edit ${n}` },
            checklist: created.workspace.checklist,
            questions: created.workspace.questions,
          }),
        }).then((r) => r.json())
      )
    );

    const versionNumbers = results.map((r) => r.version.versionNumber).sort((a, b) => a - b);
    assert.deepEqual(versionNumbers, [2, 3, 4]);
  });
});

test('CORS preflight allows PATCH, DELETE, and Authorization headers', async () => {
  const app = createApp({ corsOrigin: 'https://infera.example' });

  await withServer(app, async (base) => {
    const res = await fetch(`${base}/api/projects/${USER_A}/workspace`, {
      method: 'OPTIONS',
      headers: {
        Origin: 'https://infera.example',
        'Access-Control-Request-Method': 'PATCH',
        'Access-Control-Request-Headers': 'Content-Type, Authorization',
      },
    });
    assert.ok(res.status === 200 || res.status === 204);
    const allowMethods = res.headers.get('access-control-allow-methods') || '';
    const allowHeaders = res.headers.get('access-control-allow-headers') || '';
    assert.match(allowMethods, /PATCH/);
    assert.match(allowMethods, /DELETE/);
    assert.match(allowHeaders, /Authorization/i);
  });
});

test('POST /api/projects persists auto sourceLanguage, outputLanguage, detectedLang, and evidenceTranslation separately', async () => {
  const db = createMockDb();
  const app = createApp({ db, verifyToken: makeFakeVerifier() });

  await withServer(app, async (base) => {
    const res = await fetch(`${base}/api/projects`, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        Authorization: 'Bearer token-a',
      },
      body: JSON.stringify({
        title: 'Gujarati Website Request',
        requestText: 'અમને ઝડપથી વેબસાઇટ બનાવો.',
        sourceLanguage: 'auto',
        outputLanguage: 'en',
        detectedLang: 'gu',
        analysis: {
          confirmed: [
            {
              item: 'Build a website',
              evidence: 'વેબસાઇટ બનાવો',
              evidenceTranslation: 'Build a website',
              reason: 'Explicitly requested.',
            },
            {
              item: 'Translated quote attempt',
              evidence: 'Build a website quickly',
              evidenceTranslation: 'Build a website quickly',
              reason: 'Must stay unverified.',
            },
          ],
          unclear: [
            {
              term: 'ઝડપથી',
              evidence: 'ઝડપથી વેબસાઇટ બનાવો',
              evidenceTranslation: 'Build the website quickly',
              reason: 'Timeline is vague.',
            },
          ],
          missing: [{ category: 'Deadline', reason: 'Missing launch date.' }],
          brief: {
            overview: 'Build a website.',
            confirmedDeliverables: [
              { text: 'Website', evidence: 'વેબસાઇટ બનાવો' },
            ],
            unresolvedNote: 'Timeline to be confirmed.',
          },
          checklist: [
            { id: 'chk-1', task: 'Build website', status: 'confirmed', evidence: 'વેબસાઇટ બનાવો' },
          ],
          clientQuestions: [
            { priority: 1, question: 'What is your target launch date?', category: 'Deadline' },
          ],
        },
      }),
    });

    assert.equal(res.status, 201);
    const created = await res.json();

    assert.equal(created.project.sourceLanguage, 'auto');
    assert.equal(created.project.outputLanguage, 'en');
    assert.equal(created.originalRequest.detectedLang, 'gu');
    assert.equal(created.analysis.confirmed[0].evidence, 'વેબસાઇટ બનાવો');
    assert.equal(created.analysis.confirmed[0].evidenceTranslation, 'Build a website');
    assert.equal(created.analysis.confirmed[0].evidenceSpan.verified, true);
    assert.equal(created.analysis.confirmed[1].evidenceSpan.verified, false);
    assert.equal(created.analysis.unclear[0].evidenceTranslation, 'Build the website quickly');
  });
});
