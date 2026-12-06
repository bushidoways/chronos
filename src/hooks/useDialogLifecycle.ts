import { useEffect, useRef, type RefObject } from 'react';

/**
 * Mengelola fokus masuk/kembali dan tombol Escape pada modal dialog secara seragam.
 */
export function useDialogLifecycle(
  open: boolean,
  onClose: () => void,
  initialFocusRef?: RefObject<HTMLElement | null>
) {
  const previousActiveRef = useRef<HTMLElement | null>(null);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  useEffect(() => {
    if (!open) return;

    previousActiveRef.current =
      document.activeElement instanceof HTMLElement ? document.activeElement : null;

    const focusTimer = window.setTimeout(() => {
      initialFocusRef?.current?.focus();
    }, 10);

    const onEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onCloseRef.current();
      }
    };
    window.addEventListener('keydown', onEsc);

    return () => {
      window.clearTimeout(focusTimer);
      window.removeEventListener('keydown', onEsc);
      previousActiveRef.current?.focus?.();
    };
  }, [open, initialFocusRef]);
}
