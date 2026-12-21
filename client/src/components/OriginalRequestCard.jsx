import { useMemo } from 'react';
import { Lock } from 'lucide-react';

function escapeRegExp(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

export function buildHighlightedSegments(text, unclearItems = []) {
  if (!text || !Array.isArray(unclearItems) || unclearItems.length === 0) {
    return [{ type: 'text', content: text }];
  }

  // Deduplicate terms case-insensitively (keeping first non-empty reason) and match longest first
  const termMap = new Map();
  for (const item of unclearItems) {
    const term = item?.term;
    if (typeof term !== 'string' || term.trim().length === 0) continue;
    const key = term.toLowerCase();
    if (!termMap.has(key)) {
      termMap.set(key, {
        term,
        reason: item.reason || 'Requires clarification.',
      });
    }
  }

  const entries = Array.from(termMap.values()).sort((a, b) => b.term.length - a.term.length);
  if (entries.length === 0) {
    return [{ type: 'text', content: text }];
  }

  // Collect all non-overlapping case-insensitive matches safely using escaped regexes
  const matches = [];
  for (const { term, reason } of entries) {
    const pattern = new RegExp(escapeRegExp(term), 'gi');
    let match;
    while ((match = pattern.exec(text)) !== null) {
      const start = match.index;
      const end = start + match[0].length;
      if (end === start) {
        pattern.lastIndex += 1;
        continue;
      }
      const overlaps = matches.some((m) => start < m.end && end > m.start);
      if (!overlaps) {
        matches.push({ start, end, reason });
      }
    }
  }

  if (matches.length === 0) {
    return [{ type: 'text', content: text }];
  }

  matches.sort((a, b) => a.start - b.start);

  const segments = [];
  let cursor = 0;
  for (const match of matches) {
    if (match.start > cursor) {
      segments.push({ type: 'text', content: text.slice(cursor, match.start) });
    }
    segments.push({
      type: 'highlight',
      content: text.slice(match.start, match.end),
      reason: match.reason,
    });
    cursor = match.end;
  }
  if (cursor < text.length) {
    segments.push({ type: 'text', content: text.slice(cursor) });
  }

  return segments;
}

export default function OriginalRequestCard({ requestText, unclear = [] }) {
  const segments = useMemo(
    () => buildHighlightedSegments(requestText, unclear),
    [requestText, unclear]
  );

  const highlightCount = segments.filter((s) => s.type === 'highlight').length;

  return (
    <article className="bg-paper border border-border rounded-lg overflow-visible">
      <div className="px-5 py-3.5 border-b border-border flex flex-wrap items-center justify-between gap-2 bg-canvas/40 rounded-t-lg">
        <span className="inline-flex items-center gap-1.5 font-mono text-[11px] font-medium uppercase tracking-wider text-forest bg-canvas border border-border px-2 py-0.5 rounded">
          <Lock className="w-3 h-3 text-terracotta" aria-hidden="true" />
          REQUEST PRESERVED
        </span>
        {highlightCount > 0 && (
          <span className="font-mono text-[11px] text-unclear-text bg-unclear-bg px-2 py-0.5 rounded">
            {highlightCount} flagged {highlightCount === 1 ? 'term' : 'terms'}
          </span>
        )}
      </div>

      <div className="p-6">
        <p className="text-base leading-[1.85] text-ink whitespace-pre-wrap break-words">
          {segments.map((segment, index) => {
            if (segment.type === 'text') {
              return <span key={index}>{segment.content}</span>;
            }
            return (
              <span
                key={index}
                tabIndex={0}
                className="relative inline-block group bg-unclear-bg text-unclear-text font-medium px-1 py-0.5 rounded-sm border-b border-unclear-text/40 cursor-help focus:outline-none focus:ring-1 focus:ring-unclear-text"
              >
                {segment.content}
                <span
                  role="tooltip"
                  className="pointer-events-none invisible opacity-0 group-hover:visible group-hover:opacity-100 group-focus:visible group-focus:opacity-100 transition-opacity duration-150 absolute left-1/2 -translate-x-1/2 bottom-full mb-2 w-64 max-w-[80vw] z-30 bg-ink text-paper text-xs font-normal leading-relaxed p-3 rounded-md border border-ink/80 text-left whitespace-normal"
                >
                  <span className="block font-mono text-[10px] uppercase tracking-wider text-unclear-bg mb-1">
                    Unclear term: &ldquo;{segment.content}&rdquo;
                  </span>
                  {segment.reason}
                </span>
              </span>
            );
          })}
        </p>

        {highlightCount > 0 && (
          <p className="mt-5 pt-4 border-t border-border text-xs text-muted">
            Hover or focus highlighted words to inspect why they need clarification. Original text
            is shown verbatim.
          </p>
        )}
      </div>
    </article>
  );
}
