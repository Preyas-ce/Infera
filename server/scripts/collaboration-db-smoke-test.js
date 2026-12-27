import path from 'node:path';
import { fileURLToPath } from 'node:url';
import crypto from 'node:crypto';
import assert from 'node:assert/strict';
import dotenv from 'dotenv';
import { closePool, createDatabaseClient, getPool } from '../db/pool.js';
import { createProjectRepository } from '../repositories/projectRepository.js';
import { createCollaborationRepository } from '../repositories/collaborationRepository.js';
import { hashShareToken } from '../utils/shareTokens.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
dotenv.config({ path: path.resolve(__dirname, '../.env') });

async function expectSqlErrorCode(pool, sql, values, expectedCode) {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    let code = null;
    try {
      await client.query(sql, values);
    } catch (err) {
      code = err?.code || null;
    } finally {
      await client.query('ROLLBACK');
    }
    assert.equal(code, expectedCode, `Expected SQLSTATE ${expectedCode}, got ${code}`);
  } finally {
    client.release();
  }
}

async function main() {
  const testOwnerId = process.env.TEST_OWNER_ID?.trim();
  if (!testOwnerId) throw new Error('TEST_OWNER_ID is missing from server/.env.');
  if (!process.env.DATABASE_URL?.trim()) throw new Error('DATABASE_URL is missing from server/.env.');

  const pool = getPool();
  const db = createDatabaseClient();
  const projectRepo = createProjectRepository({ db });
  const collabRepo = createCollaborationRepository({ db });

  let createdProjectId = null;
  let deleted = false;

  try {
    // 1. Verify tables
    const tableRes = await pool.query(
      `SELECT tablename FROM pg_tables
       WHERE schemaname = 'public' AND tablename = ANY($1::text[])`,
      [['share_links', 'review_decisions']]
    );
    assert.equal(tableRes.rows.length, 2, 'Migration 003 incomplete.');
    console.log('PASS | Migration 003 tables verified');

    // 2. Create synthetic project (v1)
    const created = await projectRepo.createProject({
      ownerId: testOwnerId,
      title: `[COLLAB-SMOKE] ${crypto.randomUUID().slice(0, 8)}`,
      requestText: 'We need a simple 3-page portfolio website soon.',
      analysis: {
        confirmed: [{ item: '3-page portfolio website', evidence: '3-page portfolio website', reason: 'Explicit.' }],
        unclear: [{ term: 'soon', evidence: 'website soon.', reason: 'No launch date.' }],
        missing: [{ category: 'Budget', reason: 'Not specified.' }],
        brief: {
          overview: 'Synthetic v1 overview.',
          confirmedDeliverables: [{ text: '3-page portfolio website', evidence: '3-page portfolio website' }],
          unresolvedNote: 'To be confirmed.',
        },
        checklist: [{ id: 'chk-1', task: 'Confirm bio text', status: 'needs_clarification' }],
        clientQuestions: [{ priority: 1, question: 'What is the target launch date?', category: 'Deadline' }],
      },
      questions: [{ id: 'q-1', priority: 1, question: 'What is the target launch date?', category: 'Deadline' }],
    });
    createdProjectId = created.project.id;

    // Verify v1 analysis_id matches project
    const v1Row = await pool.query(
      `SELECT v.analysis_id, a.project_id
       FROM public.project_versions v
       INNER JOIN public.analysis_results a ON a.id = v.analysis_id
       WHERE v.project_id = $1 AND v.version_number = 1`,
      [createdProjectId]
    );
    assert.equal(v1Row.rows.length, 1);
    assert.equal(v1Row.rows[0].project_id, createdProjectId);
    console.log('PASS | v1 analysis_id matches same project via composite FK');

    // Save v2 & restore v1 -> v3, verify analysis_id retained
    await projectRepo.updateWorkspace({
      projectId: createdProjectId,
      ownerId: testOwnerId,
      brief: { ...created.workspace.brief, overview: 'Synthetic v2 overview.' },
      checklist: created.workspace.checklist,
      questions: created.workspace.questions,
    });
    const restored = await projectRepo.restoreVersion({
      projectId: createdProjectId,
      ownerId: testOwnerId,
      versionNumber: 1,
    });
    assert.equal(restored.project.currentVersion, 3);
    const v3Row = await pool.query(
      'SELECT analysis_id FROM public.project_versions WHERE project_id = $1 AND version_number = 3',
      [createdProjectId]
    );
    assert.equal(v3Row.rows[0].analysis_id, v1Row.rows[0].analysis_id);
    console.log('PASS | Version restore preserves analysis_id association (v3)');

    // 3. Direct DELETE on analysis_results must be rejected with SQLSTATE 55000
    await expectSqlErrorCode(
      pool,
      'DELETE FROM public.analysis_results WHERE id = $1',
      [v1Row.rows[0].analysis_id],
      '55000'
    );
    console.log('PASS | Direct DELETE on analysis_results rejected with SQLSTATE 55000');

    // 4. Create share link #1 pinned to v1
    const share1Res = await collabRepo.createShare({
      projectId: createdProjectId,
      ownerId: testOwnerId,
      versionNumber: 1,
      expiresInDays: 7,
      permissions: { canComment: true, canDecide: true },
    });
    assert.equal(share1Res.status, 'created');
    const token1 = share1Res.share.token;
    const share1Id = share1Res.share.id;

    const dbLink = await pool.query(
      'SELECT token_hash, expires_at, snapshot_json FROM public.share_links WHERE id = $1',
      [share1Id]
    );
    assert.equal(dbLink.rows[0].token_hash, hashShareToken(token1));
    assert.ok(dbLink.rows[0].expires_at);
    assert.equal(dbLink.rows[0].snapshot_json.versionNumber, 1);
    console.log('PASS | Share link #1 created (hash, finite expiry, snapshot_json)');

    // 5. Verify share_links UPDATE immutability trigger
    await expectSqlErrorCode(
      pool,
      `UPDATE public.share_links SET snapshot_json = '{}'::jsonb WHERE id = $1`,
      [share1Id],
      '55000'
    );
    await expectSqlErrorCode(
      pool,
      `UPDATE public.share_links SET token_hash = $2 WHERE id = $1`,
      [share1Id, 'a'.repeat(64)],
      '55000'
    );
    await expectSqlErrorCode(
      pool,
      `UPDATE public.share_links SET permissions_json = '{"canComment":false,"canDecide":false}'::jsonb WHERE id = $1`,
      [share1Id],
      '55000'
    );
    await expectSqlErrorCode(
      pool,
      `UPDATE public.share_links SET expires_at = expires_at + interval '1 day' WHERE id = $1`,
      [share1Id],
      '55000'
    );
    // Allowed: last_accessed_at update
    await pool.query('UPDATE public.share_links SET last_accessed_at = now() WHERE id = $1', [share1Id]);
    // Allowed: revoked_at NULL -> timestamp
    await collabRepo.revokeShare({ projectId: createdProjectId, shareId: share1Id, ownerId: testOwnerId });
    // Forbidden: unrevoking an already revoked share
    await expectSqlErrorCode(
      pool,
      'UPDATE public.share_links SET revoked_at = NULL WHERE id = $1',
      [share1Id],
      '55000'
    );
    console.log('PASS | share_links immutability trigger (forbidden mutations blocked, last_accessed_at & one-way revoke allowed)');

    // 6. Record decision on a live share link, test tampering UPDATE & direct DELETE rejection
    const share2Res = await collabRepo.createShare({
      projectId: createdProjectId,
      ownerId: testOwnerId,
      versionNumber: 1,
      expiresInDays: 7,
      permissions: { canComment: true, canDecide: true },
    });
    const share2Id = share2Res.share.id;
    const token2 = share2Res.share.token;

    const decision2 = await collabRepo.submitDecisionByToken({
      rawToken: token2,
      targetType: 'question',
      targetId: 'q-1',
      decision: 'confirm',
      comment: 'Kept alive for full cascade delete test.',
      reviewerName: 'Smoke Reviewer 2',
    });
    assert.equal(decision2.status, 'recorded');

    await expectSqlErrorCode(
      pool,
      `UPDATE public.review_decisions SET comment = 'tampered' WHERE project_id = $1`,
      [createdProjectId],
      '55000'
    );
    await expectSqlErrorCode(
      pool,
      `DELETE FROM public.review_decisions WHERE project_id = $1`,
      [createdProjectId],
      '55000'
    );
    console.log('PASS | review_decisions UPDATE & direct DELETE rejected with SQLSTATE 55000');

    // 7. Create share link #3 + decision, delete share link #3 independently -> ON DELETE SET NULL preserves decision
    const share3Res = await collabRepo.createShare({
      projectId: createdProjectId,
      ownerId: testOwnerId,
      versionNumber: 1,
      expiresInDays: 7,
      permissions: { canComment: true, canDecide: true },
    });
    await collabRepo.submitDecisionByToken({
      rawToken: share3Res.share.token,
      targetType: 'brief',
      targetId: 'overview',
      decision: 'comment',
      comment: 'Testing FK SET NULL preservation.',
      reviewerName: 'Smoke Reviewer 3',
    });
    await pool.query('DELETE FROM public.share_links WHERE id = $1', [share3Res.share.id]);
    const preserved = await pool.query(
      `SELECT share_link_id FROM public.review_decisions WHERE project_id = $1 AND reviewer_name = 'Smoke Reviewer 3'`,
      [createdProjectId]
    );
    assert.equal(preserved.rows.length, 1);
    assert.equal(preserved.rows[0].share_link_id, null);
    console.log('PASS | Independent share_link delete nullifies FK & preserves historical decision');

    // 8. Delete synthetic project while share #2 (with live decision) is still INTACT
    const del = await projectRepo.deleteProject({ projectId: createdProjectId, ownerId: testOwnerId });
    assert.equal(del, true);
    deleted = true;
    const [linksLeft, decisionsLeft, versionsLeft, analysesLeft] = await Promise.all([
      pool.query('SELECT COUNT(*)::int AS c FROM public.share_links WHERE project_id = $1', [createdProjectId]),
      pool.query('SELECT COUNT(*)::int AS c FROM public.review_decisions WHERE project_id = $1', [createdProjectId]),
      pool.query('SELECT COUNT(*)::int AS c FROM public.project_versions WHERE project_id = $1', [createdProjectId]),
      pool.query('SELECT COUNT(*)::int AS c FROM public.analysis_results WHERE project_id = $1', [createdProjectId]),
    ]);
    assert.equal(linksLeft.rows[0].c, 0);
    assert.equal(decisionsLeft.rows[0].c, 0);
    assert.equal(versionsLeft.rows[0].c, 0);
    assert.equal(analysesLeft.rows[0].c, 0);
    console.log('PASS | Full project delete cascade succeeded with live share & decision (0 remaining rows)');

    console.log('\nALL FINAL DB INTEGRITY SMOKE CHECKS PASSED.');
  } finally {
    if (createdProjectId && !deleted) {
      try {
        await projectRepo.deleteProject({ projectId: createdProjectId, ownerId: testOwnerId });
        console.log('CLEANUP | Synthetic collaboration test project removed in finally block.');
      } catch (cleanupErr) {
        console.error(
          'CLEANUP_ERROR | Failed to remove synthetic test project:',
          cleanupErr?.code || cleanupErr?.name || 'UnknownError'
        );
      }
    }
    await closePool();
  }
}

main().catch((err) => {
  console.error('COLLAB_SMOKE_FAILED |', err?.code || '', err?.message || err);
  process.exit(1);
});
