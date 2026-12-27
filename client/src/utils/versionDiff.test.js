import test from 'node:test';
import assert from 'node:assert/strict';
import { computeVersionDiff, isWorkspaceSnapshotEqual } from './versionDiff.js';

test('computeVersionDiff detects overview, deliverable, checklist, and question changes', () => {
  const v1 = {
    brief: {
      overview: 'Original bakery site.',
      deliverableItems: [{ text: 'Home page' }, { text: 'Menu page' }],
      unresolvedNote: 'Budget TBC.',
    },
    checklist: [
      { id: 'c1', task: 'Design home', status: 'confirmed', completed: false },
      { id: 'c2', task: 'Old task', status: 'needs_clarification', completed: false },
    ],
    questions: [
      { id: 'q1', priority: 1, question: 'When do you launch?', category: 'Deadline' },
    ],
  };

  const v2 = {
    brief: {
      overview: 'Updated bakery site with ordering.',
      deliverableItems: [{ text: 'Home page' }, { text: 'Order checkout' }],
      unresolvedNote: 'Budget TBC.',
    },
    checklist: [
      { id: 'c1', task: 'Design home', status: 'confirmed', completed: true },
      { id: 'c3', task: 'Setup Stripe', status: 'needs_clarification', completed: false },
    ],
    questions: [
      { id: 'q1', priority: 2, question: 'When do you launch?', category: 'Deadline' },
      { id: 'q2', priority: 1, question: 'Which payment gateway?', category: 'Features' },
    ],
  };

  const diff = computeVersionDiff(v1, v2);
  assert.equal(diff.hasChanges, true);
  assert.equal(diff.overview.changed, true);
  assert.equal(diff.unresolvedNote.changed, false);
  assert.deepEqual(diff.deliverables.added, ['Order checkout']);
  assert.deepEqual(diff.deliverables.removed, ['Menu page']);
  assert.equal(diff.checklist.added.length, 1);
  assert.equal(diff.checklist.removed.length, 1);
  assert.equal(diff.checklist.modified.length, 1);
  assert.equal(diff.questions.added.length, 1);
  assert.equal(diff.questions.modified.length, 1);
});

test('computeVersionDiff returns hasChanges=false for identical snapshots', () => {
  const snap = {
    brief: { overview: 'Same', deliverableItems: [{ text: 'A' }], unresolvedNote: 'TBC' },
    checklist: [{ id: 'c1', task: 'Task', status: 'confirmed', completed: false }],
    questions: [{ id: 'q1', priority: 1, question: 'Q?', category: 'General' }],
  };
  const diff = computeVersionDiff(snap, snap);
  assert.equal(diff.hasChanges, false);
});

test('isWorkspaceSnapshotEqual ignores object key ordering for dirty state detection', () => {
  const a = {
    brief: { a: 1, b: 2 },
    checklist: [{ id: '1', task: 'x' }],
    questions: [{ id: 'q1', priority: 1 }],
  };
  const b = {
    brief: { b: 2, a: 1 },
    checklist: [{ task: 'x', id: '1' }],
    questions: [{ priority: 1, id: 'q1' }],
  };
  assert.equal(isWorkspaceSnapshotEqual(a, b), true);
  assert.equal(isWorkspaceSnapshotEqual(a, { ...b, brief: { a: 1, b: 3 } }), false);
});
