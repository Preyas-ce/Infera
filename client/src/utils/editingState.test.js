import test from 'node:test';
import assert from 'node:assert/strict';
import {
  createEditableBriefFromBaseline,
  cloneEditableBrief,
  applyDeliverableTextEdit,
  createUserDeliverable,
  isBriefDirty,
  createEditableChecklistFromBaseline,
  createUserChecklistItem,
  updateChecklistTaskText,
  updateChecklistStatus,
  createEditableQuestionsFromBaseline,
  createUserQuestion,
  moveQuestionItem,
  updateQuestionField,
} from './editingState.js';
import {
  formatBriefMarkdown,
  formatChecklistMarkdown,
  formatQuestionsMessage,
  formatBriefAndQuestions,
} from './formatters.js';

const baselineBrief = {
  overview: 'Original overview',
  confirmedDeliverables: ['Landing page'],
  confirmedDeliverableItems: [
    {
      id: 'deliverable-1',
      text: 'Landing page',
      evidence: 'landing page',
      evidenceSpan: { start: 8, end: 20, verified: true, status: 'verified' },
      linkedConfirmedIds: ['confirmed-1'],
      provenanceStatus: 'evidence_backed',
      unverifiedReason: null,
    },
  ],
  unverifiedSuggestions: ['Blog CMS'],
  unverifiedDeliverableItems: [
    {
      id: 'deliverable-2',
      text: 'Blog CMS',
      evidence: '',
      evidenceSpan: { start: null, end: null, verified: false, status: 'invalid' },
      linkedConfirmedIds: [],
      provenanceStatus: 'unverified_suggestion',
      unverifiedReason: 'no_supporting_evidence',
    },
  ],
  overviewStatus: 'ai_draft_from_verified_quotes',
  overviewNote: 'Note',
  overviewDraft: null,
  unresolvedNote: 'Timeline to be confirmed.',
};

test('Brief editing preserves immutability, cancel semantics, provenance, and reset', () => {
  const editable = createEditableBriefFromBaseline(baselineBrief);
  assert.equal(isBriefDirty(editable), false);
  assert.equal(editable.deliverableItems[0].sourceType, 'evidence_backed');

  // Clone draft for edit/cancel semantics
  const draft = cloneEditableBrief(editable);
  draft.overview = 'Edited overview';
  draft.deliverableItems[0] = applyDeliverableTextEdit(
    draft.deliverableItems[0],
    'Edited landing page'
  );
  assert.equal(draft.deliverableItems[0].sourceType, 'user_edited');
  assert.equal(draft.deliverableItems[0].provenanceStatus, 'user_edited');

  // Original saved state and baseline remain untouched
  assert.equal(editable.overview, 'Original overview');
  assert.equal(editable.deliverableItems[0].sourceType, 'evidence_backed');
  assert.equal(baselineBrief.overview, 'Original overview');

  // Reverting verbatim restores evidence-backed provenance
  const reverted = applyDeliverableTextEdit(draft.deliverableItems[0], 'Landing page');
  assert.equal(reverted.sourceType, 'evidence_backed');
  assert.equal(reverted.provenanceStatus, 'evidence_backed');

  // User-added deliverable is unverified
  const added = createUserDeliverable('Custom analytics');
  assert.equal(added.sourceType, 'user_added');
  assert.equal(added.provenanceStatus, 'user_added');
  assert.deepEqual(added.linkedConfirmedIds, []);
  draft.deliverableItems.push(added);

  assert.equal(isBriefDirty(draft), true);
  assert.deepEqual(draft.unverifiedSuggestions, ['Blog CMS']);

  // Formatter exports edited values with provenance markers
  const md = formatBriefMarkdown(draft);
  assert.match(md, /Edited overview/);
  assert.match(md, /Edited landing page \[User-edited\]/);
  assert.match(md, /Custom analytics \[User-added\]/);

  // Restore to AI draft restores baseline provenance
  const restored = createEditableBriefFromBaseline(baselineBrief);
  assert.equal(isBriefDirty(restored), false);
  assert.equal(restored.deliverableItems.length, 1);
  assert.equal(restored.deliverableItems[0].sourceType, 'evidence_backed');
});

test('Checklist completion stays independent from verification status', () => {
  const baseline = [
    {
      id: 'chk-1',
      task: 'Build landing page',
      status: 'confirmed',
      originalStatus: 'confirmed',
      evidence: 'landing page',
      evidenceSpan: { start: 8, end: 20, verified: true, status: 'verified' },
      linkedConfirmedIds: ['confirmed-1'],
      provenanceStatus: 'evidence_backed',
      unverifiedReason: null,
    },
  ];

  let list = createEditableChecklistFromBaseline(baseline);
  assert.equal(list[0].completed, false);
  assert.equal(list[0].provenanceStatus, 'evidence_backed');

  // Toggle completed without changing verification status
  list = list.map((item) => (item.id === 'chk-1' ? { ...item, completed: true } : item));
  assert.equal(list[0].completed, true);
  assert.equal(list[0].status, 'confirmed');
  assert.equal(list[0].provenanceStatus, 'evidence_backed');

  // Editing task marks user_edited without resetting completion
  list = list.map((item) =>
    item.id === 'chk-1' ? updateChecklistTaskText(item, 'Build responsive landing page') : item
  );
  assert.equal(list[0].completed, true);
  assert.equal(list[0].sourceType, 'user_edited');
  assert.equal(list[0].provenanceStatus, 'user_edited');

  // User-added task never becomes quote-backed automatically
  const added = createUserChecklistItem('Confirm domain DNS');
  assert.equal(added.status, 'needs_clarification');
  assert.equal(added.provenanceStatus, 'user_added');
  const manuallyConfirmed = updateChecklistStatus(added, 'confirmed');
  assert.equal(manuallyConfirmed.status, 'confirmed');
  assert.equal(manuallyConfirmed.provenanceStatus, 'user_confirmed');

  list = [...list, manuallyConfirmed];
  const md = formatChecklistMarkdown(list);
  assert.match(md, /\[x\] Build responsive landing page/);
  assert.match(md, /\[ \] Confirm domain DNS \(Confirmed · user-reviewed, user-added\)/);

  // Baseline untouched
  assert.equal(baseline[0].task, 'Build landing page');
});

test('Questions support sorting, reordering, category/priority edits, and export', () => {
  let qs = createEditableQuestionsFromBaseline([
    { priority: 2, question: 'What is the budget?', category: 'Budget' },
    { priority: 1, question: 'What is the deadline?', category: 'Deadline' },
  ]);

  assert.equal(qs[0].question, 'What is the deadline?');
  assert.equal(qs[1].question, 'What is the budget?');

  qs = moveQuestionItem(qs, 1, -1);
  assert.equal(qs[0].question, 'What is the budget?');
  assert.equal(qs[0].priority, 1);
  assert.equal(qs[1].priority, 2);

  qs[0] = updateQuestionField(qs[0], 'category', 'Pricing');
  assert.equal(qs[0].sourceType, 'user_edited');

  const added = createUserQuestion(3, 'Scope/Pages');
  added.question = 'How many pages are needed?';
  qs = [...qs, added];

  const message = formatQuestionsMessage(qs);
  assert.match(message, /01\. What is the budget\? \(Pricing\)/);
  assert.match(message, /02\. What is the deadline\? \(Deadline\)/);
  assert.match(message, /03\. How many pages are needed\? \(Scope\/Pages\)/);

  const combined = formatBriefAndQuestions(
    createEditableBriefFromBaseline(baselineBrief),
    qs,
    createEditableChecklistFromBaseline([])
  );
  assert.match(combined, /## Project Brief/);
  assert.match(combined, /## Clarification Questions for Client/);
});
