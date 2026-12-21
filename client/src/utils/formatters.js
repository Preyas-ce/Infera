export function formatBriefMarkdown(brief = {}) {
  const overview = (brief.overview || '').trim() || 'To be confirmed.';
  const deliverables = Array.isArray(brief.confirmedDeliverables)
    ? brief.confirmedDeliverables.map((item) => item.trim()).filter(Boolean)
    : [];
  const unresolvedNote = (brief.unresolvedNote || '').trim() || 'To be confirmed.';

  const deliverablesBlock =
    deliverables.length > 0
      ? deliverables.map((item) => `- ${item}`).join('\n')
      : '- To be confirmed.';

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

export function sortQuestionsByPriority(questions = []) {
  return [...questions].sort((a, b) => (a?.priority ?? 999) - (b?.priority ?? 999));
}

export function formatQuestionsMessage(questions = []) {
  const sorted = sortQuestionsByPriority(questions);
  if (sorted.length === 0) {
    return 'Hi,\n\nThanks for sending over your request. We have no open clarification questions right now.\n\nBest regards,';
  }

  const numberedLines = sorted.map((item, idx) => {
    const num = String(idx + 1).padStart(2, '0');
    const category = item.category ? ` (${item.category})` : '';
    return `${num}. ${item.question}${category}`;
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

export function formatBriefAndQuestions(brief, questions) {
  return [
    formatBriefMarkdown(brief),
    '',
    '---',
    '',
    '## Clarification Questions for Client',
    '',
    formatQuestionsMessage(questions),
  ].join('\n');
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
