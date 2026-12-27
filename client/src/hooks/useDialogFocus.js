import { useEffect, useRef } from 'react';

const FOCUSABLE_SELECTOR = [
  'a[href]',
  'button:not([disabled])',
  'input:not([disabled]):not([type="hidden"])',
  'select:not([disabled])',
  'textarea:not([disabled])',
  '[tabindex]:not([tabindex="-1"])',
].join(',');

/**
 * Lightweight accessible dialog focus manager (zero dependencies):
 * - Captures opener element on open and restores focus on close.
 * - Moves initial focus inside the dialog container.
 * - Traps Tab / Shift+Tab navigation inside the dialog.
 * - Handles Escape-to-close (disabled when `disableEscape` is true).
 */
export function useDialogFocus({
  isOpen,
  containerRef,
  initialFocusRef = null,
  onClose,
  disableEscape = false,
}) {
  const openerRef = useRef(null);
  const onCloseRef = useRef(onClose);
  const disableEscapeRef = useRef(disableEscape);

  onCloseRef.current = onClose;
  disableEscapeRef.current = disableEscape;

  useEffect(() => {
    if (!isOpen) return undefined;

    openerRef.current =
      document.activeElement instanceof HTMLElement ? document.activeElement : null;

    const getFocusable = () => {
      const root = containerRef.current;
      if (!root) return [];
      return Array.from(root.querySelectorAll(FOCUSABLE_SELECTOR)).filter(
        (el) => el instanceof HTMLElement && el.offsetParent !== null
      );
    };

    // Defer slightly so mounted dialog nodes exist in the DOM
    const focusTimer = setTimeout(() => {
      const preferred = initialFocusRef?.current;
      if (preferred instanceof HTMLElement && preferred.offsetParent !== null) {
        preferred.focus();
        return;
      }
      const focusable = getFocusable();
      if (focusable.length > 0) {
        focusable[0].focus();
      } else if (containerRef.current instanceof HTMLElement) {
        containerRef.current.focus();
      }
    }, 0);

    const handleKeyDown = (event) => {
      if (event.key === 'Escape') {
        if (!disableEscapeRef.current) {
          event.preventDefault();
          onCloseRef.current?.();
        }
        return;
      }

      if (event.key !== 'Tab') return;
      const focusable = getFocusable();
      if (focusable.length === 0) {
        event.preventDefault();
        return;
      }

      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      const active = document.activeElement;

      if (event.shiftKey) {
        if (active === first || !containerRef.current?.contains(active)) {
          event.preventDefault();
          last.focus();
        }
      } else if (active === last || !containerRef.current?.contains(active)) {
        event.preventDefault();
        first.focus();
      }
    };

    document.addEventListener('keydown', handleKeyDown);
    return () => {
      clearTimeout(focusTimer);
      document.removeEventListener('keydown', handleKeyDown);
      const opener = openerRef.current;
      if (opener && typeof opener.focus === 'function' && document.contains(opener)) {
        opener.focus();
      }
      openerRef.current = null;
    };
  }, [isOpen, containerRef, initialFocusRef]);
}
