import {
  AI_TRANSLATION_LABEL,
  formatLanguageSummary,
  normalizeEvidenceTranslation,
} from './languageLabels.js';

export function getBriefDeliverableStrings(brief = {}) {
  if (Array.isArray(brief.deliverableItems)) {
    return brief.deliverableItems
      .map((item) => (item?.text || '').trim())
      .filter(Boolean);
  }
  if (Array.isArray(brief.confirmedDeliverables)) {
    return brief.confirmedDeliverables.map((item) => item.trim()).filter(Boolean);
  }
  return [];
}

export function formatBriefMarkdown(brief = {}) {
  const overview = (brief.overview || '').trim() || 'To be confirmed.';
  const deliverables = Array.isArray(brief.deliverableItems)
    ? brief.deliverableItems
        .filter((item) => (item?.text || '').trim().length > 0)
        .map((item) => {
          const label =
            item.sourceType === 'user_added'
              ? ' [User-added]'
              : item.sourceType === 'user_edited'
              ? ' [User-edited]'
              : item.provenanceStatus === 'evidence_backed'
              ? ' [Evidence-backed]'
              : '';
          return `- ${item.text.trim()}${label}`;
        })
    : getBriefDeliverableStrings(brief).map((item) => `- ${item}`);

  const unresolvedNote = (brief.unresolvedNote || '').trim() || 'To be confirmed.';
  const deliverablesBlock =
    deliverables.length > 0 ? deliverables.join('\n') : '- To be confirmed.';

  return [
    '## Project Brief',
    '',
    '### Project Overview',
    overview,
    '',
    '### Confirmed Deliverables',
    deliverablesBlock,
    '',
    '### Unresolved / To Be Confirmed',
    unresolvedNote,
  ].join('\n');
}

export function formatChecklistMarkdown(checklist = []) {
  const items = Array.isArray(checklist)
    ? checklist.filter((item) => (item?.task || '').trim().length > 0)
    : [];

  if (items.length === 0) {
    return '## Deliverables Checklist\n\n- No checklist items yet.';
  }

  const lines = items.map((item) => {
    const check = item.completed ? '[x]' : '[ ]';
    const statusLabel =
      item.status === 'confirmed'
        ? item.provenanceStatus === 'evidence_backed'
          ? 'Confirmed · quote-backed'
          : 'Confirmed · user-reviewed'
        : item.provenanceStatus === 'unverified_downgraded'
        ? 'Needs clarification · unverified'
        : 'Needs clarification';
    const sourceLabel =
      item.sourceType === 'user_added'
        ? ', user-added'
        : item.sourceType === 'user_edited'
        ? ', user-edited'
        : '';
    return `- ${check} ${item.task.trim()} (${statusLabel}${sourceLabel})`;
  });

  return ['## Deliverables Checklist', '', ...lines].join('\n');
}

export function sortQuestionsByPriority(questions = []) {
  return [...questions].sort((a, b) => (a?.priority ?? 999) - (b?.priority ?? 999));
}

export function formatQuestionsMessage(questions = []) {
  const sorted = sortQuestionsByPriority(questions).filter(
    (item) => (item?.question || '').trim().length > 0
  );
  if (sorted.length === 0) {
    return 'Hi,\n\nThanks for sending over your request. We have no open clarification questions right now.\n\nBest regards,';
  }

  const numberedLines = sorted.map((item, idx) => {
    const num = String(idx + 1).padStart(2, '0');
    const category = item.category ? ` (${item.category})` : '';
    return `${num}. ${item.question.trim()}${category}`;
  });

  return [
    'Hi,',
    '',
    'Thanks for sharing your project request. Before we lock in the scope and timeline, could you please clarify the following points?',
    '',
    ...numberedLines,
    '',
    'Once we have your answers, we will send over a finalized brief and next steps.',
    '',
    'Best regards,',
  ].join('\n');
}

export function formatEvidenceTranslationsMarkdown({ confirmed = [], unclear = [] } = {}) {
  const lines = [];

  for (const item of confirmed) {
    const translation = normalizeEvidenceTranslation(item?.evidenceTranslation);
    if (!translation) continue;
    lines.push(
      `- Original quote: "${item.evidence}"`,
      `  - ${AI_TRANSLATION_LABEL}: ${translation}`
    );
  }

  for (const item of unclear) {
    const translation = normalizeEvidenceTranslation(item?.evidenceTranslation);
    if (!translation) continue;
    lines.push(
      `- Original quote (${item.term}): "${item.evidence}"`,
      `  - ${AI_TRANSLATION_LABEL}: ${translation}`
    );
  }

  if (lines.length === 0) return '';
  return ['## Supplementary Evidence Translations', '', ...lines].join('\n');
}

export function formatBriefAndQuestions(brief, questions, checklist = [], options = {}) {
  const sections = [];

  if (options?.languageMeta) {
    sections.push(`> ${formatLanguageSummary(options.languageMeta)}`, '');
  }

  sections.push(formatBriefMarkdown(brief));

  if (Array.isArray(checklist) && checklist.length > 0) {
    sections.push('', '---', '', formatChecklistMarkdown(checklist));
  }

  const translationsBlock = formatEvidenceTranslationsMarkdown({
    confirmed: options?.confirmed || [],
    unclear: options?.unclear || [],
  });
  if (translationsBlock) {
    sections.push('', '---', '', translationsBlock);
  }

  sections.push(
    '',
    '---',
    '',
    '## Clarification Questions for Client',
    '',
    formatQuestionsMessage(questions)
  );
  return sections.join('\n');
}

export async function copyToClipboard(text) {
  if (navigator?.clipboard?.writeText) {
    await navigator.clipboard.writeText(text);
    return;
  }

  const textarea = document.createElement('textarea');
  textarea.value = text;
  textarea.setAttribute('readonly', '');
  textarea.style.position = 'fixed';
  textarea.style.left = '-9999px';
  document.body.appendChild(textarea);
  textarea.select();
  const ok = document.execCommand('copy');
  document.body.removeChild(textarea);
  if (!ok) {
    throw new Error('Clipboard copy failed.');
  }
}

export function downloadMarkdownFile(filename, content) {
  const safeName = filename || 'infera-project-brief.md';
  const blob = new Blob([content], { type: 'text/markdown;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = safeName;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
