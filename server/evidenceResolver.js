const WORD_CHAR_RE = /[\p{L}\p{M}\p{N}_\u200C\u200D]/u;

function createUnverifiedSpan(status) {
  return {
    start: null,
    end: null,
    verified: false,
    status,
  };
}

function getPreviousCodePoint(text, index) {
  if (index <= 0) return null;
  const prevUnit = text.charCodeAt(index - 1);
  if (prevUnit >= 0xdc00 && prevUnit <= 0xdfff && index >= 2) {
    const highUnit = text.charCodeAt(index - 2);
    if (highUnit >= 0xd800 && highUnit <= 0xdbff) {
      return text.slice(index - 2, index);
    }
  }
  return text[index - 1];
}

function getNextCodePoint(text, index) {
  if (index >= text.length) return null;
  const unit = text.charCodeAt(index);
  if (unit >= 0xd800 && unit <= 0xdbff && index + 1 < text.length) {
    const lowUnit = text.charCodeAt(index + 1);
    if (lowUnit >= 0xdc00 && lowUnit <= 0xdfff) {
      return text.slice(index, index + 2);
    }
  }
  return text[index];
}

function getFirstCodePoint(str) {
  return getNextCodePoint(str, 0);
}

function getLastCodePoint(str) {
  return getPreviousCodePoint(str, str.length);
}

function isWordChar(ch) {
  return ch !== null && WORD_CHAR_RE.test(ch);
}

function hasWordBoundaries(fullText, start, end, term) {
  const firstCp = getFirstCodePoint(term);
  const lastCp = getLastCodePoint(term);

  if (isWordChar(firstCp)) {
    const before = getPreviousCodePoint(fullText, start);
    if (isWordChar(before)) return false;
  }

  if (isWordChar(lastCp)) {
    const after = getNextCodePoint(fullText, end);
    if (isWordChar(after)) return false;
  }

  return true;
}

/**
 * Finds all exact UTF-16 substring occurrences (case-sensitive, no regex).
 * Advances by 1 to detect overlapping duplicate matches as ambiguous.
 */
export function findAllExactOccurrences(haystack, needle) {
  if (typeof haystack !== 'string' || typeof needle !== 'string' || needle.length === 0) {
    return [];
  }

  const matches = [];
  let cursor = 0;

  while (cursor <= haystack.length - needle.length) {
    const idx = haystack.indexOf(needle, cursor);
    if (idx === -1) break;
    matches.push({ start: idx, end: idx + needle.length });
    cursor = idx + 1;
  }

  return matches;
}

/**
 * Resolves a verbatim quote to an unambiguous exact UTF-16 span in `text`.
 * Never guesses when a quote is missing or repeated multiple times.
 */
export function resolveExactSpan(text, quote) {
  if (typeof text !== 'string' || typeof quote !== 'string' || quote.length === 0) {
    return createUnverifiedSpan('invalid');
  }

  const matches = findAllExactOccurrences(text, quote);
  if (matches.length === 0) {
    return createUnverifiedSpan('not_found');
  }
  if (matches.length > 1) {
    return createUnverifiedSpan('ambiguous');
  }

  return {
    start: matches[0].start,
    end: matches[0].end,
    verified: true,
    status: 'verified',
  };
}

/**
 * Resolves an unclear `term` strictly inside an already verified `evidenceSpan`,
 * using Unicode-aware word boundary checks so e.g. "fast" never matches inside "breakfast".
 */
export function resolveTermSpanInEvidence(fullText, evidenceSpan, term) {
  if (typeof fullText !== 'string' || typeof term !== 'string' || term.length === 0) {
    return createUnverifiedSpan('invalid');
  }

  if (
    !evidenceSpan ||
    evidenceSpan.verified !== true ||
    !Number.isInteger(evidenceSpan.start) ||
    !Number.isInteger(evidenceSpan.end) ||
    evidenceSpan.start < 0 ||
    evidenceSpan.end > fullText.length ||
    evidenceSpan.end <= evidenceSpan.start
  ) {
    return createUnverifiedSpan(
      evidenceSpan?.status === 'ambiguous' ? 'ambiguous' : 'not_found'
    );
  }

  const evidenceSlice = fullText.slice(evidenceSpan.start, evidenceSpan.end);
  const rawMatches = findAllExactOccurrences(evidenceSlice, term);

  const boundedMatches = rawMatches
    .map((m) => ({
      start: evidenceSpan.start + m.start,
      end: evidenceSpan.start + m.end,
    }))
    .filter((m) => hasWordBoundaries(fullText, m.start, m.end, term));

  if (boundedMatches.length === 0) {
    return createUnverifiedSpan('not_found');
  }
  if (boundedMatches.length > 1) {
    return createUnverifiedSpan('ambiguous');
  }

  return {
    start: boundedMatches[0].start,
    end: boundedMatches[0].end,
    verified: true,
    status: 'verified',
  };
}

function spansMatchOrContain(candidateSpan, confirmedSpan) {
  if (!candidateSpan?.verified || !confirmedSpan?.verified) return false;
  return (
    (candidateSpan.start >= confirmedSpan.start && candidateSpan.end <= confirmedSpan.end) ||
    (confirmedSpan.start >= candidateSpan.start && confirmedSpan.end <= candidateSpan.end)
  );
}

/**
 * Finds IDs of verified `confirmed` requirements whose verified evidence span
 * matches or overlaps with the candidate's verified evidence span.
 */
function findLinkedVerifiedConfirmedIds(evidenceSpan, verifiedConfirmed) {
  if (!evidenceSpan?.verified) return [];
  return verifiedConfirmed
    .filter((item) => spansMatchOrContain(evidenceSpan, item.evidenceSpan))
    .map((item) => item.id);
}

function classifyEvidenceFailure(evidence, evidenceSpan, linkedConfirmedIds) {
  if (typeof evidence !== 'string' || evidence.trim().length === 0) {
    return 'no_supporting_evidence';
  }
  if (!evidenceSpan?.verified) {
    return evidenceSpan?.status === 'ambiguous' ? 'ambiguous_quote' : 'quote_not_found';
  }
  if (linkedConfirmedIds.length === 0) {
    return 'not_linked_to_confirmed';
  }
  return null;
}

function ensureToBeConfirmedNote(note, extraWarnings = []) {
  const base = typeof note === 'string' && note.trim().length > 0 ? note.trim() : 'To be confirmed.';
  const parts = [base];
  if (!/to be confirmed/i.test(base)) {
    parts.push('Unresolved details: To be confirmed.');
  }
  for (const warning of extraWarnings) {
    if (warning) parts.push(warning);
  }
  return parts.join(' ');
}

/**
 * Deterministically enriches and protects Gemini's parsed output using the untouched
 * `rawRequestText`. Unverified records are preserved with explicit verification statuses
 * rather than silently discarded or presented as evidence-backed.
 */
export function resolveAnalysisEvidence(rawRequestText, parsedAnalysis) {
  const confirmed = (parsedAnalysis.confirmed || []).map((entry, index) => {
    const evidenceSpan = resolveExactSpan(rawRequestText, entry.evidence);
    return {
      ...entry,
      id: `confirmed-${index + 1}`,
      evidenceSpan,
      verificationStatus: evidenceSpan.verified ? 'verified_quote' : 'unverified_quote',
    };
  });

  const verifiedConfirmed = confirmed.filter((c) => c.evidenceSpan.verified);

  const unclear = (parsedAnalysis.unclear || []).map((entry, index) => {
    const evidenceSpan = resolveExactSpan(rawRequestText, entry.evidence);
    const termSpan = resolveTermSpanInEvidence(rawRequestText, evidenceSpan, entry.term);
    let verificationStatus = 'unverified_quote';
    if (evidenceSpan.verified && termSpan.verified) {
      verificationStatus = 'verified_term';
    } else if (evidenceSpan.verified) {
      verificationStatus = 'verified_evidence_only';
    }

    return {
      ...entry,
      id: `unclear-${index + 1}`,
      evidenceSpan,
      termSpan,
      verificationStatus,
    };
  });

  const verifiedConfirmedCount = verifiedConfirmed.length;
  const unverifiedConfirmedCount = confirmed.length - verifiedConfirmedCount;
  const verifiedUnclearTermCount = unclear.filter((u) => u.termSpan.verified).length;
  const unverifiedUnclearCount = unclear.filter((u) => !u.evidenceSpan.verified).length;

  const originalBrief = parsedAnalysis.brief || {
    overview: 'To be confirmed.',
    confirmedDeliverables: [],
    unresolvedNote: 'To be confirmed.',
  };

  // Resolve explicit provenance for every AI-proposed deliverable.
  // Supports `{ text, evidence }` objects and safely treats legacy bare strings as unverified.
  const rawDeliverables = Array.isArray(originalBrief.confirmedDeliverables)
    ? originalBrief.confirmedDeliverables
    : [];

  const confirmedDeliverableItems = [];
  const unverifiedDeliverableItems = [];

  rawDeliverables.forEach((entry, index) => {
    const text =
      typeof entry === 'string'
        ? entry.trim()
        : typeof entry?.text === 'string'
        ? entry.text.trim()
        : '';
    if (!text) return;

    const evidence = typeof entry === 'object' && typeof entry?.evidence === 'string' ? entry.evidence : '';
    const evidenceSpan =
      evidence.trim().length > 0
        ? resolveExactSpan(rawRequestText, evidence)
        : createUnverifiedSpan('invalid');

    const linkedConfirmedIds = findLinkedVerifiedConfirmedIds(evidenceSpan, verifiedConfirmed);
    const unverifiedReason = classifyEvidenceFailure(evidence, evidenceSpan, linkedConfirmedIds);
    const isEvidenceBacked = unverifiedReason === null;

    const record = {
      id: `deliverable-${index + 1}`,
      text,
      evidence,
      evidenceSpan,
      linkedConfirmedIds,
      provenanceStatus: isEvidenceBacked ? 'evidence_backed' : 'unverified_suggestion',
      unverifiedReason,
    };

    if (isEvidenceBacked) {
      confirmedDeliverableItems.push(record);
    } else {
      unverifiedDeliverableItems.push(record);
    }
  });

  // Resolve explicit provenance for every checklist item.
  // Any item marked `confirmed` without verified linked evidence is downgraded to `needs_clarification`.
  let downgradedChecklistCount = 0;
  const checklist = (parsedAnalysis.checklist || []).map((entry, index) => {
    const originalStatus = entry.status === 'confirmed' ? 'confirmed' : 'needs_clarification';
    const evidence = typeof entry.evidence === 'string' ? entry.evidence : null;
    const evidenceSpan =
      evidence && evidence.trim().length > 0
        ? resolveExactSpan(rawRequestText, evidence)
        : null;

    const linkedConfirmedIds = evidenceSpan
      ? findLinkedVerifiedConfirmedIds(evidenceSpan, verifiedConfirmed)
      : [];

    if (originalStatus === 'confirmed') {
      const unverifiedReason = classifyEvidenceFailure(evidence, evidenceSpan, linkedConfirmedIds);
      if (unverifiedReason === null) {
        return {
          id: entry.id || `chk-${index + 1}`,
          task: entry.task,
          status: 'confirmed',
          originalStatus,
          evidence,
          evidenceSpan,
          linkedConfirmedIds,
          provenanceStatus: 'evidence_backed',
          unverifiedReason: null,
        };
      }

      downgradedChecklistCount += 1;
      return {
        id: entry.id || `chk-${index + 1}`,
        task: entry.task,
        status: 'needs_clarification',
        originalStatus,
        evidence,
        evidenceSpan,
        linkedConfirmedIds: [],
        provenanceStatus: 'unverified_downgraded',
        unverifiedReason,
      };
    }

    return {
      id: entry.id || `chk-${index + 1}`,
      task: entry.task,
      status: 'needs_clarification',
      originalStatus,
      evidence,
      evidenceSpan,
      linkedConfirmedIds,
      provenanceStatus: 'needs_clarification',
      unverifiedReason: null,
    };
  });

  // Brief overview provenance protection
  const extraWarnings = [];
  if (unverifiedConfirmedCount > 0) {
    extraWarnings.push(
      `${unverifiedConfirmedCount} proposed confirmed ${
        unverifiedConfirmedCount === 1 ? 'item has' : 'items have'
      } unverified source evidence and require human review.`
    );
  }
  if (unverifiedDeliverableItems.length > 0) {
    extraWarnings.push(
      `${unverifiedDeliverableItems.length} proposed ${
        unverifiedDeliverableItems.length === 1 ? 'deliverable was' : 'deliverables were'
      } moved to unverified suggestions due to missing or unverified supporting evidence.`
    );
  }
  if (downgradedChecklistCount > 0) {
    extraWarnings.push(
      `${downgradedChecklistCount} checklist ${
        downgradedChecklistCount === 1 ? 'item was' : 'items were'
      } downgraded to needs clarification because supporting evidence could not be verified.`
    );
  }

  let overview;
  let overviewStatus;
  let overviewNote;
  let overviewDraft = null;

  if (verifiedConfirmedCount === 0) {
    overview =
      'To be confirmed — no requirements were verified against exact quotes in the original request.';
    overviewStatus = 'unverified_no_confirmed_evidence';
    overviewNote =
      'AI-generated overview withheld from confirmed brief because no supporting source quotes could be verified.';
    overviewDraft =
      typeof originalBrief.overview === 'string' && originalBrief.overview.trim().length > 0
        ? originalBrief.overview.trim()
        : null;
  } else if (
    unverifiedConfirmedCount > 0 ||
    unverifiedDeliverableItems.length > 0 ||
    downgradedChecklistCount > 0
  ) {
    overview = originalBrief.overview;
    overviewStatus = 'ai_draft_needs_review';
    overviewNote =
      'AI-generated draft requiring human review — some proposed requirements, deliverables, or checklist items could not be verified against source quotes.';
  } else {
    overview = originalBrief.overview;
    overviewStatus = 'ai_draft_from_verified_quotes';
    overviewNote =
      'AI-generated draft derived from verified quotes. Quote matching confirms the wording exists, not that the interpretation is complete or correct.';
  }

  const needsTbc =
    (parsedAnalysis.missing?.length || 0) > 0 ||
    unclear.length > 0 ||
    verifiedConfirmedCount === 0 ||
    extraWarnings.length > 0;

  const brief = {
    overview,
    confirmedDeliverables: confirmedDeliverableItems.map((d) => d.text),
    confirmedDeliverableItems,
    unverifiedSuggestions: unverifiedDeliverableItems.map((d) => d.text),
    unverifiedDeliverableItems,
    overviewStatus,
    overviewNote,
    overviewDraft,
    unresolvedNote: needsTbc
      ? ensureToBeConfirmedNote(originalBrief.unresolvedNote, extraWarnings)
      : originalBrief.unresolvedNote,
  };

  return {
    confirmed,
    unclear,
    missing: parsedAnalysis.missing || [],
    brief,
    checklist,
    clientQuestions: parsedAnalysis.clientQuestions || [],
    meta: {
      totalConfirmedCount: confirmed.length,
      verifiedConfirmedCount,
      unverifiedConfirmedCount,
      totalUnclearCount: unclear.length,
      verifiedUnclearTermCount,
      unverifiedUnclearCount,
      verifiedDeliverableCount: confirmedDeliverableItems.length,
      unverifiedDeliverableCount: unverifiedDeliverableItems.length,
      downgradedChecklistCount,
    },
  };
}
