import path from 'node:path';
import { fileURLToPath } from 'node:url';
import crypto from 'node:crypto';
import assert from 'node:assert/strict';
import dotenv from 'dotenv';
import { closePool, createDatabaseClient, getPool } from '../db/pool.js';
import { createProjectRepository } from '../repositories/projectRepository.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
dotenv.config({ path: path.resolve(__dirname, '../.env') });

const EXPECTED_TABLES = [
  'profiles',
  'projects',
  'original_requests',
  'analysis_results',
  'workspace_states',
  'project_versions',
];

const EXPECTED_TRIGGERS = [
  { table: 'projects', trigger: 'trg_projects_updated_at' },
  { table: 'workspace_states', trigger: 'trg_workspace_states_updated_at' },
  { table: 'original_requests', trigger: 'trg_original_requests_immutable' },
  { table: 'analysis_results', trigger: 'trg_analysis_results_immutable' },
  { table: 'project_versions', trigger: 'trg_project_versions_immutable' },
];

function sampleFixture(uniqueTag) {
  return {
    title: `[SMOKE-TEST] Bakery Brief ${uniqueTag}`,
    requestText: 'We need a 5-page bakery website with online ordering soon.',
    sourceLanguage: 'en',
    outputLanguage: 'en',
    analysis: {
      confirmed: [
        {
          item: '5-page bakery website',
          evidence: '5-page bakery website',
          reason: 'Explicitly stated in request.',
        },
      ],
      unclear: [
        {
          term: 'soon',
          evidence: 'online ordering soon.',
          reason: 'No concrete launch date provided.',
        },
      ],
      missing: [{ category: 'Budget', reason: 'Not specified.' }],
      brief: {
        overview: '5-page bakery website requested.',
        confirmedDeliverables: [
          { text: '5-page bakery website', evidence: '5-page bakery website' },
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
  };
}

function pass(label, detail = '') {
  console.log(`PASS | ${label}${detail ? ` — ${detail}` : ''}`);
}

async function testImmutableUpdate(pool, tableName, idColumn, idValue, setClause) {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    let caughtCode = null;
    try {
      await client.query(
        `UPDATE public.${tableName} SET ${setClause} WHERE ${idColumn} = $1`,
        [idValue]
      );
    } catch (err) {
      caughtCode = err?.code || null;
    } finally {
      await client.query('ROLLBACK');
    }
    return caughtCode;
  } finally {
    client.release();
  }
}

async function main() {
  const testOwnerId = process.env.TEST_OWNER_ID?.trim();
  if (!testOwnerId) {
    throw new Error('TEST_OWNER_ID is missing from server/.env.');
  }
  if (!process.env.DATABASE_URL?.trim()) {
    throw new Error('DATABASE_URL is missing from server/.env.');
  }

  const pool = getPool();
  const db = createDatabaseClient();
  const repo = createProjectRepository({ db });
  const otherOwnerId = crypto.randomUUID();
  const uniqueTag = crypto.randomUUID().slice(0, 8);
  const fixture = sampleFixture(uniqueTag);

  let createdProjectId = null;
  let deleted = false;

  try {
    // Connection check
    const ping = await pool.query('SELECT current_database() AS db, now() AS server_time');
    pass('PostgreSQL connection', `connected (db=${ping.rows[0].db})`);

    // Part 1 — Verify tables
    const tableRes = await pool.query(
      `SELECT tablename FROM pg_tables WHERE schemaname = 'public' AND tablename = ANY($1::text[])`,
      [EXPECTED_TABLES]
    );
    const foundTables = new Set(tableRes.rows.map((r) => r.tablename));
    const missingTables = EXPECTED_TABLES.filter((t) => !foundTables.has(t));
    assert.equal(
      missingTables.length,
      0,
      `Missing required tables (migration 001/002 incomplete): ${missingTables.join(', ')}`
    );
    pass('Migration tables verified', EXPECTED_TABLES.join(', '));

    // Verify triggers
    const triggerRes = await pool.query(
      `SELECT event_object_table AS table_name, trigger_name
       FROM information_schema.triggers
       WHERE trigger_schema = 'public'`
    );
    const foundTriggers = new Set(
      triggerRes.rows.map((r) => `${r.table_name}:${r.trigger_name}`)
    );
    const missingTriggers = EXPECTED_TRIGGERS.filter(
      (t) => !foundTriggers.has(`${t.table}:${t.trigger}`)
    ).map((t) => `${t.table}:${t.trigger}`);
    assert.equal(
      missingTriggers.length,
      0,
      `Missing required triggers: ${missingTriggers.join(', ')}`
    );
    pass('Triggers verified', `${EXPECTED_TRIGGERS.length}/5 present`);

    // Verify TEST_OWNER_ID exists in public.profiles
    const profileRes = await db.getProfileById(testOwnerId);
    assert.ok(profileRes?.id, 'TEST_OWNER_ID was not found in public.profiles.');
    pass('TEST_OWNER_ID profile verified', 'exists in public.profiles');

    // CHECK 1 — Create synthetic project
    const created = await repo.createProject({
      ownerId: testOwnerId,
      title: fixture.title,
      requestText: fixture.requestText,
      analysis: fixture.analysis,
      sourceLanguage: fixture.sourceLanguage,
      outputLanguage: fixture.outputLanguage,
      modelUsed: 'smoke-test-fixture',
    });
    createdProjectId = created.project.id;
    assert.equal(created.project.currentVersion, 1);
    assert.equal(created.currentVersion.versionNumber, 1);
    assert.equal(created.analysis.meta.verifiedConfirmedCount, 1);
    pass('Check 1: Create project', 'version 1 created');

    // CHECK 2 — Retrieve project
    const fetched = await repo.getProjectById({
      projectId: createdProjectId,
      ownerId: testOwnerId,
    });
    assert.ok(fetched);
    assert.equal(fetched.originalRequest.rawText, fixture.requestText);
    assert.equal(fetched.analysis.confirmed[0].evidenceSpan.verified, true);
    assert.equal(fetched.workspace.brief.overview, fixture.analysis.brief.overview);
    pass('Check 2: Retrieve project', 'original request, analysis baseline & workspace verified');

    // CHECK 3 — List projects
    const list = await repo.listProjects({ ownerId: testOwnerId, limit: 50, offset: 0 });
    assert.ok(list.projects.some((p) => p.id === createdProjectId));
    pass('Check 3: List projects', 'synthetic project appears in owner list');

    // CHECK 4 — Modify brief and checklist -> version 2
    const editedBrief = { ...fetched.workspace.brief, overview: 'Updated bakery scope v2.' };
    const editedChecklist = [
      ...fetched.workspace.checklist,
      { id: 'user-chk-1', task: 'Confirm hosting provider', status: 'needs_clarification' },
    ];
    const updatedV2 = await repo.updateWorkspace({
      projectId: createdProjectId,
      ownerId: testOwnerId,
      brief: editedBrief,
      checklist: editedChecklist,
      questions: fetched.workspace.questions,
      label: 'Smoke edit v2',
      changeSummary: 'Updated overview and added hosting task.',
    });
    assert.equal(updatedV2.unchanged, false);
    assert.equal(updatedV2.project.currentVersion, 2);
    assert.equal(updatedV2.version.versionNumber, 2);
    pass('Check 4: Modify brief & checklist', 'incremented to version 2');

    // CHECK 5 — Save identical content -> no duplicate version
    const unchanged = await repo.updateWorkspace({
      projectId: createdProjectId,
      ownerId: testOwnerId,
      brief: editedBrief,
      checklist: editedChecklist,
      questions: fetched.workspace.questions,
    });
    assert.equal(unchanged.unchanged, true);
    assert.equal(unchanged.project.currentVersion, 2);
    assert.equal(unchanged.version, null);
    pass('Check 5: Save identical content', 'no duplicate version created (still v2)');

    // CHECK 6 — Restore version 1 -> new version 3
    const restored = await repo.restoreVersion({
      projectId: createdProjectId,
      ownerId: testOwnerId,
      versionNumber: 1,
    });
    assert.equal(restored.status, 'restored');
    assert.equal(restored.project.currentVersion, 3);
    assert.equal(restored.version.versionNumber, 3);
    assert.equal(restored.workspace.brief.overview, fixture.analysis.brief.overview);
    pass('Check 6: Restore version 1', 'created new version 3 without overwriting v1');

    // CHECK 7 — Verify version history [3, 2, 1]
    const versions = await repo.listVersions({
      projectId: createdProjectId,
      ownerId: testOwnerId,
    });
    assert.deepEqual(
      versions.map((v) => v.versionNumber),
      [3, 2, 1]
    );
    pass('Check 7: Verify version history', '[3, 2, 1]');

    // CHECK 8 — Original request text unchanged
    const afterRestore = await repo.getProjectById({
      projectId: createdProjectId,
      ownerId: testOwnerId,
    });
    assert.equal(afterRestore.originalRequest.rawText, fixture.requestText);
    pass('Check 8: Original request unchanged', 'verbatim text preserved');

    // CHECK 9 — Owner isolation with different UUID
    const otherRead = await repo.getProjectById({
      projectId: createdProjectId,
      ownerId: otherOwnerId,
    });
    const otherPatch = await repo.updateWorkspace({
      projectId: createdProjectId,
      ownerId: otherOwnerId,
      brief: { overview: 'unauthorized' },
      checklist: [],
      questions: [],
    });
    const otherDelete = await repo.deleteProject({
      projectId: createdProjectId,
      ownerId: otherOwnerId,
    });
    assert.equal(otherRead, null);
    assert.equal(otherPatch, null);
    assert.equal(otherDelete, false);
    pass('Check 9: Owner isolation', 'other UUID blocked on read, update, and delete');

    // CHECK 10 — Immutability triggers reject UPDATE with SQLSTATE 55000
    const reqCode = await testImmutableUpdate(
      pool,
      'original_requests',
      'id',
      afterRestore.originalRequest.id,
      "raw_text = 'tampered text'"
    );
    const analysisCode = await testImmutableUpdate(
      pool,
      'analysis_results',
      'id',
      afterRestore.analysisMeta.id,
      "model_used = 'tampered-model'"
    );
    const versionCode = await testImmutableUpdate(
      pool,
      'project_versions',
      'id',
      versions[0].id,
      "label = 'tampered-label'"
    );
    assert.equal(reqCode, '55000', `Expected 55000 for original_requests, got ${reqCode}`);
    assert.equal(analysisCode, '55000', `Expected 55000 for analysis_results, got ${analysisCode}`);
    assert.equal(versionCode, '55000', `Expected 55000 for project_versions, got ${versionCode}`);
    pass(
      'Check 10: Immutability triggers',
      'all 3 UPDATE attempts rejected with SQLSTATE 55000 and rolled back'
    );

    // CHECK 11 — Delete synthetic project via repository method
    const wasDeleted = await repo.deleteProject({
      projectId: createdProjectId,
      ownerId: testOwnerId,
    });
    assert.equal(wasDeleted, true);
    deleted = true;
    pass('Check 11: Delete synthetic project', 'deleted via repository');

    // CHECK 12 — Verify all dependent records cascaded
    const [pCnt, rCnt, aCnt, wCnt, vCnt] = await Promise.all([
      pool.query('SELECT COUNT(*)::int AS c FROM public.projects WHERE id = $1', [createdProjectId]),
      pool.query('SELECT COUNT(*)::int AS c FROM public.original_requests WHERE project_id = $1', [createdProjectId]),
      pool.query('SELECT COUNT(*)::int AS c FROM public.analysis_results WHERE project_id = $1', [createdProjectId]),
      pool.query('SELECT COUNT(*)::int AS c FROM public.workspace_states WHERE project_id = $1', [createdProjectId]),
      pool.query('SELECT COUNT(*)::int AS c FROM public.project_versions WHERE project_id = $1', [createdProjectId]),
    ]);
    assert.equal(pCnt.rows[0].c, 0);
    assert.equal(rCnt.rows[0].c, 0);
    assert.equal(aCnt.rows[0].c, 0);
    assert.equal(wCnt.rows[0].c, 0);
    assert.equal(vCnt.rows[0].c, 0);
    pass('Check 12: Cascade deletion verified', '0 remaining rows across all 5 tables');

    console.log('\nALL 12 REAL SUPABASE POSTGRESQL CHECKS PASSED.');
  } finally {
    if (createdProjectId && !deleted) {
      try {
        await repo.deleteProject({ projectId: createdProjectId, ownerId: testOwnerId });
        console.log('CLEANUP | Synthetic test project removed in finally block.');
      } catch (cleanupErr) {
        console.error('CLEANUP_ERROR |', cleanupErr?.code || cleanupErr?.name || 'UnknownError');
      }
    }
    await closePool();
  }
}

main().catch((err) => {
  console.error('SMOKE_TEST_FAILED |', err?.code || '', err?.message || err);
  process.exit(1);
});
