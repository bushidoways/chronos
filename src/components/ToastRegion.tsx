import { useEffect } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { CheckCircle2, Info, X } from 'lucide-react';
import { useChronosStore } from '../store/useChronosStore';

export function ToastRegion() {
  const { toast, clearToast, tourActive } = useChronosStore();

  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(() => {
      clearToast();
    }, 3400);
    return () => window.clearTimeout(timer);
  }, [toast, clearToast]);

  return (
    <div
      aria-live="polite"
      className={`pointer-events-none fixed left-3.5 right-3.5 z-50 flex justify-center sm:right-auto sm:justify-start ${
        tourActive ? 'top-16 sm:bottom-6 sm:left-6 sm:top-auto' : 'bottom-4 sm:bottom-6 sm:left-6'
      }`}
    >
      <AnimatePresence>
        {toast && (
          <motion.div
            key={toast.id}
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 8 }}
            transition={{ duration: 0.18 }}
            role="status"
            className="surface-card pointer-events-auto flex max-w-sm items-center gap-2.5 rounded-full px-3.5 py-2 text-xs font-medium"
            style={{
              borderColor: 'var(--border-strong)',
              boxShadow: 'var(--shadow-elevated)',
              color: 'var(--text-primary)',
            }}
          >
            {toast.tone === 'safe' ? (
              <CheckCircle2
                className="h-4 w-4 shrink-0"
                style={{ color: 'var(--status-safe)' }}
              />
            ) : (
              <Info
                className="h-4 w-4 shrink-0"
                style={{ color: 'var(--text-secondary)' }}
              />
            )}
            <span className="truncate">{toast.message}</span>
            <button
              type="button"
              onClick={clearToast}
              aria-label="Tutup notifikasi"
              className="rounded-full p-0.5"
              style={{ color: 'var(--text-muted)' }}
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
