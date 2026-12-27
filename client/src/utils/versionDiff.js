function normalizeText(value) {
  return typeof value === 'string' ? value.trim() : '';
}

function getDeliverableLabels(brief = {}) {
  if (Array.isArray(brief?.deliverableItems)) {
    return brief.deliverableItems
      .map((item) => normalizeText(item?.text))
      .filter(Boolean);
  }
  if (Array.isArray(brief?.confirmedDeliverables)) {
    return brief.confirmedDeliverables
      .map((item) => (typeof item === 'string' ? item.trim() : normalizeText(item?.text)))
      .filter(Boolean);
  }
  return [];
}

function diffStringList(baseList = [], targetList = []) {
  const baseCounts = new Map();
  for (const item of baseList) {
    baseCounts.set(item, (baseCounts.get(item) || 0) + 1);
  }

  const targetCounts = new Map();
  for (const item of targetList) {
    targetCounts.set(item, (targetCounts.get(item) || 0) + 1);
  }

  const added = [];
  const removed = [];
  const unchanged = [];

  for (const [text, count] of targetCounts.entries()) {
    const prev = baseCounts.get(text) || 0;
    const common = Math.min(count, prev);
    for (let i = 0; i < common; i += 1) unchanged.push(text);
    for (let i = 0; i < count - common; i += 1) added.push(text);
  }

  for (const [text, count] of baseCounts.entries()) {
    const next = targetCounts.get(text) || 0;
    for (let i = 0; i < count - next; i += 1) removed.push(text);
  }

  return { added, removed, unchanged };
}

function diffById(baseItems = [], targetItems = [], getKey, compareFields) {
  const baseMap = new Map();
  baseItems.forEach((item, idx) => baseMap.set(getKey(item, idx), item));

  const targetMap = new Map();
  targetItems.forEach((item, idx) => targetMap.set(getKey(item, idx), item));

  const added = [];
  const removed = [];
  const modified = [];

  for (const [id, nextItem] of targetMap.entries()) {
    if (!baseMap.has(id)) {
      added.push(nextItem);
      continue;
    }
    const prevItem = baseMap.get(id);
    if (compareFields(prevItem, nextItem)) {
      modified.push({ before: prevItem, after: nextItem });
    }
  }

  for (const [id, prevItem] of baseMap.entries()) {
    if (!targetMap.has(id)) {
      removed.push(prevItem);
    }
  }

  return { added, removed, modified };
}

/**
 * Pure structured diff between two project version snapshots (`base` -> `target`).
 */
export function computeVersionDiff(baseVersion = {}, targetVersion = {}) {
  const baseBrief = baseVersion?.brief || {};
  const targetBrief = targetVersion?.brief || {};

  const overviewChanged =
    normalizeText(baseBrief.overview) !== normalizeText(targetBrief.overview);
  const unresolvedChanged =
    normalizeText(baseBrief.unresolvedNote) !== normalizeText(targetBrief.unresolvedNote);

  const deliverables = diffStringList(
    getDeliverableLabels(baseBrief),
    getDeliverableLabels(targetBrief)
  );

  const checklist = diffById(
    Array.isArray(baseVersion?.checklist) ? baseVersion.checklist : [],
    Array.isArray(targetVersion?.checklist) ? targetVersion.checklist : [],
    (item, idx) => item?.id || `chk-${idx}`,
    (a, b) =>
      normalizeText(a?.task) !== normalizeText(b?.task) ||
      (a?.status || '') !== (b?.status || '') ||
      Boolean(a?.completed) !== Boolean(b?.completed)
  );

  const questions = diffById(
    Array.isArray(baseVersion?.questions) ? baseVersion.questions : [],
    Array.isArray(targetVersion?.questions) ? targetVersion.questions : [],
    (item, idx) => item?.id || `q-${idx}`,
    (a, b) =>
      normalizeText(a?.question) !== normalizeText(b?.question) ||
      normalizeText(a?.category) !== normalizeText(b?.category) ||
      (a?.priority ?? 0) !== (b?.priority ?? 0)
  );

  const hasChanges =
    overviewChanged ||
    unresolvedChanged ||
    deliverables.added.length > 0 ||
    deliverables.removed.length > 0 ||
    checklist.added.length > 0 ||
    checklist.removed.length > 0 ||
    checklist.modified.length > 0 ||
    questions.added.length > 0 ||
    questions.removed.length > 0 ||
    questions.modified.length > 0;

  return {
    hasChanges,
    overview: {
      changed: overviewChanged,
      before: normalizeText(baseBrief.overview),
      after: normalizeText(targetBrief.overview),
    },
    unresolvedNote: {
      changed: unresolvedChanged,
      before: normalizeText(baseBrief.unresolvedNote),
      after: normalizeText(targetBrief.unresolvedNote),
    },
    deliverables,
    checklist,
    questions,
  };
}

/**
 * Deterministic canonical JSON helper for dirty/unsaved state comparisons.
 */
export function canonicalJson(value) {
  if (value === null || typeof value !== 'object') {
    return JSON.stringify(value);
  }
  if (Array.isArray(value)) {
    return `[${value.map((item) => canonicalJson(item)).join(',')}]`;
  }
  const keys = Object.keys(value).sort();
  return `{${keys.map((k) => `${JSON.stringify(k)}:${canonicalJson(value[k])}`).join(',')}}`;
}

export function isWorkspaceSnapshotEqual(a, b) {
  if (!a || !b) return false;
  return (
    canonicalJson(a.brief) === canonicalJson(b.brief) &&
    canonicalJson(a.checklist) === canonicalJson(b.checklist) &&
    canonicalJson(a.questions) === canonicalJson(b.questions)
  );
}
