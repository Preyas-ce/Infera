let localIdCounter = 0;

export function createLocalId(prefix = 'item') {
  localIdCounter += 1;
  return `${prefix}-${Date.now().toString(36)}-${localIdCounter}`;
}

export function createEditableBriefFromBaseline(baselineBrief = null) {
  const brief = baselineBrief || {};
  const rawProvenanceItems = Array.isArray(brief.confirmedDeliverableItems)
    ? brief.confirmedDeliverableItems
    : [];

  let deliverableItems;
  if (rawProvenanceItems.length > 0) {
    deliverableItems = rawProvenanceItems.map((item, index) => ({
      id: item.id || `deliverable-${index + 1}`,
      text: item.text ?? '',
      originalText: item.text ?? '',
      sourceType:
        item.provenanceStatus === 'evidence_backed' ? 'evidence_backed' : 'unverified_suggestion',
      evidence: item.evidence ?? '',
      evidenceSpan: item.evidenceSpan ? { ...item.evidenceSpan } : null,
      linkedConfirmedIds: Array.isArray(item.linkedConfirmedIds)
        ? [...item.linkedConfirmedIds]
        : [],
      provenanceStatus: item.provenanceStatus || 'evidence_backed',
    }));
  } else if (Array.isArray(brief.confirmedDeliverables)) {
    deliverableItems = brief.confirmedDeliverables
      .filter((text) => typeof text === 'string' && text.trim().length > 0)
      .map((text, index) => ({
        id: `deliverable-${index + 1}`,
        text,
        originalText: text,
        sourceType: 'unverified_suggestion',
        evidence: '',
        evidenceSpan: null,
        linkedConfirmedIds: [],
        provenanceStatus: 'unverified_suggestion',
      }));
  } else {
    deliverableItems = [];
  }

  return {
    overview: brief.overview ?? '',
    originalOverview: brief.overview ?? '',
    overviewEdited: false,
    overviewStatus: brief.overviewStatus ?? 'ai_draft_needs_review',
    overviewNote: brief.overviewNote ?? '',
    overviewDraft: brief.overviewDraft ?? null,
    unresolvedNote: brief.unresolvedNote ?? '',
    originalUnresolvedNote: brief.unresolvedNote ?? '',
    unresolvedNoteEdited: false,
    deliverableItems,
    confirmedDeliverables: deliverableItems.map((d) => d.text),
    unverifiedDeliverableItems: Array.isArray(brief.unverifiedDeliverableItems)
      ? brief.unverifiedDeliverableItems.map((item) => ({
          ...item,
          evidenceSpan: item.evidenceSpan ? { ...item.evidenceSpan } : null,
          linkedConfirmedIds: Array.isArray(item.linkedConfirmedIds)
            ? [...item.linkedConfirmedIds]
            : [],
        }))
      : [],
    unverifiedSuggestions: Array.isArray(brief.unverifiedSuggestions)
      ? [...brief.unverifiedSuggestions]
      : [],
  };
}

export function cloneEditableBrief(brief) {
  if (!brief) return createEditableBriefFromBaseline(null);
  return {
    ...brief,
    deliverableItems: Array.isArray(brief.deliverableItems)
      ? brief.deliverableItems.map((item) => ({
          ...item,
          evidenceSpan: item.evidenceSpan ? { ...item.evidenceSpan } : null,
          linkedConfirmedIds: Array.isArray(item.linkedConfirmedIds)
            ? [...item.linkedConfirmedIds]
            : [],
        }))
      : [],
    confirmedDeliverables: Array.isArray(brief.deliverableItems)
      ? brief.deliverableItems.map((d) => d.text)
      : Array.isArray(brief.confirmedDeliverables)
      ? [...brief.confirmedDeliverables]
      : [],
    unverifiedDeliverableItems: Array.isArray(brief.unverifiedDeliverableItems)
      ? brief.unverifiedDeliverableItems.map((item) => ({ ...item }))
      : [],
    unverifiedSuggestions: Array.isArray(brief.unverifiedSuggestions)
      ? [...brief.unverifiedSuggestions]
      : [],
  };
}

export function applyDeliverableTextEdit(item, nextText) {
  const isUnchangedFromOriginal =
    item.originalText !== null &&
    item.originalText !== undefined &&
    nextText.trim() === item.originalText.trim();

  if (item.sourceType === 'user_added' || item.originalText === null) {
    return {
      ...item,
      text: nextText,
      sourceType: 'user_added',
      provenanceStatus: 'user_added',
    };
  }

  if (isUnchangedFromOriginal) {
    const hadEvidence =
      Array.isArray(item.linkedConfirmedIds) &&
      item.linkedConfirmedIds.length > 0 &&
      Boolean(item.evidenceSpan?.verified);
    return {
      ...item,
      text: nextText,
      sourceType: hadEvidence ? 'evidence_backed' : 'unverified_suggestion',
      provenanceStatus: hadEvidence ? 'evidence_backed' : 'unverified_suggestion',
    };
  }

  return {
    ...item,
    text: nextText,
    sourceType: 'user_edited',
    provenanceStatus: 'user_edited',
  };
}

export function createUserDeliverable(text = '') {
  return {
    id: createLocalId('user-deliv'),
    text,
    originalText: null,
    sourceType: 'user_added',
    evidence: '',
    evidenceSpan: null,
    linkedConfirmedIds: [],
    provenanceStatus: 'user_added',
  };
}

export function isBriefDirty(brief) {
  if (!brief) return false;
  if (brief.overview !== brief.originalOverview) return true;
  if (brief.unresolvedNote !== brief.originalUnresolvedNote) return true;
  const items = Array.isArray(brief.deliverableItems) ? brief.deliverableItems : [];
  if (items.some((item) => item.sourceType === 'user_added' || item.sourceType === 'user_edited')) {
    return true;
  }
  return false;
}

export function createEditableChecklistFromBaseline(baselineChecklist = []) {
  if (!Array.isArray(baselineChecklist)) return [];
  return baselineChecklist.map((item, index) => ({
    id: item.id || `chk-${index + 1}`,
    task: item.task ?? '',
    originalTask: item.task ?? '',
    status: item.status === 'confirmed' ? 'confirmed' : 'needs_clarification',
    originalStatus: item.originalStatus || (item.status === 'confirmed' ? 'confirmed' : 'needs_clarification'),
    completed: false,
    evidence: item.evidence ?? null,
    evidenceSpan: item.evidenceSpan ? { ...item.evidenceSpan } : null,
    linkedConfirmedIds: Array.isArray(item.linkedConfirmedIds) ? [...item.linkedConfirmedIds] : [],
    provenanceStatus: item.provenanceStatus || 'needs_clarification',
    unverifiedReason: item.unverifiedReason ?? null,
    sourceType: 'ai',
  }));
}

export function createUserChecklistItem(task = '') {
  return {
    id: createLocalId('user-chk'),
    task,
    originalTask: null,
    status: 'needs_clarification',
    originalStatus: 'needs_clarification',
    completed: false,
    evidence: null,
    evidenceSpan: null,
    linkedConfirmedIds: [],
    provenanceStatus: 'user_added',
    unverifiedReason: null,
    sourceType: 'user_added',
  };
}

export function updateChecklistTaskText(item, nextTask) {
  if (item.sourceType === 'user_added' || item.originalTask === null) {
    return {
      ...item,
      task: nextTask,
      sourceType: 'user_added',
      provenanceStatus: 'user_added',
    };
  }

  const matchesOriginal = nextTask.trim() === item.originalTask.trim();
  const hasVerifiedEvidence =
    Boolean(item.evidenceSpan?.verified) &&
    Array.isArray(item.linkedConfirmedIds) &&
    item.linkedConfirmedIds.length > 0;

  if (matchesOriginal) {
    return {
      ...item,
      task: nextTask,
      sourceType: 'ai',
      provenanceStatus:
        item.status === 'confirmed'
          ? hasVerifiedEvidence
            ? 'evidence_backed'
            : 'user_confirmed'
          : item.originalStatus === 'confirmed' && !hasVerifiedEvidence
          ? 'unverified_downgraded'
          : 'needs_clarification',
    };
  }

  return {
    ...item,
    task: nextTask,
    sourceType: 'user_edited',
    provenanceStatus: 'user_edited',
  };
}

export function updateChecklistStatus(item, nextStatus) {
  const status = nextStatus === 'confirmed' ? 'confirmed' : 'needs_clarification';
  const hasVerifiedEvidence =
    Boolean(item.evidenceSpan?.verified) &&
    Array.isArray(item.linkedConfirmedIds) &&
    item.linkedConfirmedIds.length > 0;

  if (item.sourceType === 'user_added') {
    return {
      ...item,
      status,
      provenanceStatus: status === 'confirmed' ? 'user_confirmed' : 'user_added',
    };
  }

  if (status === 'confirmed') {
    return {
      ...item,
      status,
      provenanceStatus:
        item.sourceType === 'user_edited'
          ? 'user_edited'
          : hasVerifiedEvidence
          ? 'evidence_backed'
          : 'user_confirmed',
    };
  }

  return {
    ...item,
    status,
    provenanceStatus:
      item.sourceType === 'user_edited'
        ? 'user_edited'
        : item.originalStatus === 'confirmed' && !hasVerifiedEvidence
        ? 'unverified_downgraded'
        : 'needs_clarification',
  };
}

export function createEditableQuestionsFromBaseline(baselineQuestions = []) {
  if (!Array.isArray(baselineQuestions)) return [];
  const sorted = [...baselineQuestions].sort(
    (a, b) => (a?.priority ?? 999) - (b?.priority ?? 999)
  );
  return sorted.map((item, index) => ({
    id: item.id || `q-ai-${index + 1}`,
    priority:
      Number.isInteger(item.priority) && item.priority >= 1 ? item.priority : index + 1,
    question: item.question ?? '',
    originalQuestion: item.question ?? '',
    category: item.category || 'General',
    originalCategory: item.category || 'General',
    sourceType: 'ai',
  }));
}

export function createUserQuestion(priority = 1, category = 'Scope/Pages') {
  return {
    id: createLocalId('user-q'),
    priority: Math.max(1, Number.isInteger(priority) ? priority : 1),
    question: '',
    originalQuestion: null,
    category: category || 'General',
    originalCategory: null,
    sourceType: 'user_added',
  };
}

export function moveQuestionItem(questions, index, direction) {
  const targetIndex = index + direction;
  if (targetIndex < 0 || targetIndex >= questions.length) return questions;
  const next = [...questions];
  const [moved] = next.splice(index, 1);
  next.splice(targetIndex, 0, moved);
  return next.map((q, i) => ({
    ...q,
    priority: i + 1,
  }));
}

export function updateQuestionField(item, field, value) {
  const next = { ...item, [field]: value };
  if (item.sourceType === 'user_added' || item.originalQuestion === null) {
    return { ...next, sourceType: 'user_added' };
  }
  const isModified =
    next.question.trim() !== (item.originalQuestion || '').trim() ||
    next.category.trim() !== (item.originalCategory || '').trim();
  return { ...next, sourceType: isModified ? 'user_edited' : 'ai' };
}
