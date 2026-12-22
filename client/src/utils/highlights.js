/**
 * Validates that a server-computed span is verified and strictly within `textLength`.
 */
export function isValidVerifiedSpan(span, textLength) {
  if (!span || span.verified !== true) return false;
  if (!Number.isInteger(span.start) || !Number.isInteger(span.end)) return false;
  if (!Number.isInteger(textLength) || textLength < 0) return false;
  return span.start >= 0 && span.end > span.start && span.end <= textLength;
}

/**
 * Collects validated highlightable span records from confirmed and unclear items.
 *
 * Strategy:
 * - Confirmed items contribute their verified `evidenceSpan`.
 * - Unclear items contribute their verified `termSpan` when available.
 *   If an unclear item's term position is unverified, its verified `evidenceSpan`
 *   is NOT highlighted by default (only surfaced if the user explicitly selects it).
 * - When `filter` is 'confirmed' or 'unclear', only that kind is included.
 * - Unverified, negative, non-integer, reversed, or out-of-range spans are excluded.
 */
export function collectHighlightSpans(
  text,
  { confirmed = [], unclear = [] } = {},
  { filter = 'all', activeEvidenceId = null } = {}
) {
  if (typeof text !== 'string' || text.length === 0) return [];
  const textLength = text.length;
  const spans = [];

  if (filter === 'all' || filter === 'confirmed') {
    for (let i = 0; i < confirmed.length; i += 1) {
      const entry = confirmed[i];
      if (!isValidVerifiedSpan(entry?.evidenceSpan, textLength)) continue;
      spans.push({
        id: entry.id || `confirmed-${i + 1}`,
        kind: 'confirmed',
        spanRole: 'evidence',
        start: entry.evidenceSpan.start,
        end: entry.evidenceSpan.end,
        label: entry.item || 'Confirmed requirement',
        quote: entry.evidence || '',
        reason: entry.reason || 'Review whether this quote supports the interpretation.',
      });
    }
  }

  if (filter === 'all' || filter === 'unclear') {
    for (let i = 0; i < unclear.length; i += 1) {
      const entry = unclear[i];
      const id = entry?.id || `unclear-${i + 1}`;
      if (isValidVerifiedSpan(entry?.termSpan, textLength)) {
        spans.push({
          id,
          kind: 'unclear',
          spanRole: 'term',
          start: entry.termSpan.start,
          end: entry.termSpan.end,
          label: entry.term || 'Unclear term',
          quote: entry.evidence || '',
          reason: entry.reason || 'Requires clarification.',
        });
      } else if (
        activeEvidenceId === id &&
        isValidVerifiedSpan(entry?.evidenceSpan, textLength)
      ) {
        spans.push({
          id,
          kind: 'unclear',
          spanRole: 'evidence',
          start: entry.evidenceSpan.start,
          end: entry.evidenceSpan.end,
          label: entry.term || 'Unclear term',
          quote: entry.evidence || '',
          reason: `${
            entry.reason || 'Requires clarification.'
          } (Exact term occurrence could not be pinpointed inside this verified quote.)`,
        });
      }
    }
  }

  return spans;
}

/**
 * Deterministic overlap resolution using atomic interval partitioning.
 *
 * Every boundary point from valid spans splits `text` into contiguous non-overlapping
 * segments. When confirmed and unclear ranges overlap, each atomic segment carries ALL
 * covering span records in `segment.spans` so no underlying evidence record is ever lost.
 *
 * Visual precedence (`primaryKind`): 'unclear' takes visual foreground over 'confirmed'
 * while keeping both accessible in the selection popover.
 *
 * Invariant: segments.map((s) => s.content).join('') === text
 */
export function buildHighlightedSegments(text, items = {}, options = {}) {
  if (typeof text !== 'string') {
    return [];
  }
  if (text.length === 0) {
    return [{ type: 'text', start: 0, end: 0, content: '', spans: [] }];
  }

  const validSpans = collectHighlightSpans(text, items, options);
  if (validSpans.length === 0) {
    return [{ type: 'text', start: 0, end: text.length, content: text, spans: [] }];
  }

  const boundarySet = new Set([0, text.length]);
  for (const span of validSpans) {
    boundarySet.add(span.start);
    boundarySet.add(span.end);
  }

  const boundaries = Array.from(boundarySet).sort((a, b) => a - b);
  const segments = [];

  for (let i = 0; i < boundaries.length - 1; i += 1) {
    const start = boundaries[i];
    const end = boundaries[i + 1];
    if (end <= start) continue;

    const covering = validSpans.filter((span) => span.start <= start && span.end >= end);
    const content = text.slice(start, end);

    if (covering.length === 0) {
      segments.push({ type: 'text', start, end, content, spans: [] });
      continue;
    }

    // Deterministic ordering: unclear before confirmed, then by start, then by id
    const ordered = [...covering].sort((a, b) => {
      if (a.kind !== b.kind) return a.kind === 'unclear' ? -1 : 1;
      if (a.start !== b.start) return a.start - b.start;
      return a.id.localeCompare(b.id);
    });

    segments.push({
      type: 'highlight',
      start,
      end,
      content,
      spans: ordered,
      primaryKind: ordered[0].kind,
      hasOverlap: ordered.length > 1,
    });
  }

  return segments;
}
