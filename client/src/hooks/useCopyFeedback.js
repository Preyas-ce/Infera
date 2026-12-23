import { useCallback, useEffect, useRef, useState } from 'react';
import { copyToClipboard } from '../utils/formatters.js';

export function useCopyFeedback(timeoutMs = 2200) {
  const [copiedTarget, setCopiedTarget] = useState(null);
  const [copyError, setCopyError] = useState(null);
  const timerRef = useRef(null);

  useEffect(() => {
    return () => {
      if (timerRef.current) clearTimeout(timerRef.current);
    };
  }, []);

  const triggerCopy = useCallback(
    async (target, text) => {
      try {
        await copyToClipboard(text);
        setCopyError(null);
        setCopiedTarget(target);
        if (timerRef.current) clearTimeout(timerRef.current);
        timerRef.current = setTimeout(() => setCopiedTarget(null), timeoutMs);
        return true;
      } catch (err) {
        setCopiedTarget(null);
        setCopyError(
          err?.message || 'Unable to copy to clipboard. Please select and copy manually.'
        );
        if (timerRef.current) clearTimeout(timerRef.current);
        timerRef.current = setTimeout(() => setCopyError(null), 4000);
        return false;
      }
    },
    [timeoutMs]
  );

  return { copiedTarget, copyError, triggerCopy };
}
