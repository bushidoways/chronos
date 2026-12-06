import { useEffect, useId, useRef, useState } from 'react';
import { HelpCircle, X } from 'lucide-react';

interface InfoTipProps {
  label: string;
  title: string;
  body: string;
  align?: 'left' | 'right';
}

/**
 * Popover penjelasan istilah finansial agar pengguna awam memahami konsep
 * tanpa perlu meninggalkan alur simulasi. Dapat dibuka lewat klik/tap dan keyboard.
 */
export function InfoTip({ label, title, body, align = 'left' }: InfoTipProps) {
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const popoverId = useId();

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [open]);

  return (
    <div ref={containerRef} className="relative inline-flex items-center">
      <button
        type="button"
        aria-label={`Penjelasan ${label}`}
        aria-expanded={open}
        aria-controls={open ? popoverId : undefined}
        onClick={(e) => {
          e.stopPropagation();
          setOpen((prev) => !prev);
        }}
        className="inline-flex h-5 w-5 items-center justify-center rounded-full transition-colors hover:opacity-80"
        style={{ color: 'var(--text-muted)' }}
      >
        <HelpCircle className="h-3.5 w-3.5" />
      </button>

      {open && (
        <div
          id={popoverId}
          role="dialog"
          aria-label={title}
          className={`surface-card absolute top-full z-40 mt-2 w-64 max-w-[calc(100vw-2.5rem)] rounded-xl p-3 text-left ${
            align === 'right' ? 'right-0' : 'left-0'
          }`}
          style={{
            borderColor: 'var(--border-strong)',
            boxShadow: 'var(--shadow-elevated)',
          }}
        >
          <div className="flex items-start justify-between gap-2">
            <div className="text-xs font-semibold" style={{ color: 'var(--text-primary)' }}>
              {title}
            </div>
            <button
              type="button"
              aria-label="Tutup penjelasan"
              onClick={() => setOpen(false)}
              className="rounded p-0.5"
              style={{ color: 'var(--text-muted)' }}
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
          <p
            className="mt-1.5 text-[11.5px] leading-relaxed"
            style={{ color: 'var(--text-secondary)' }}
          >
            {body}
          </p>
        </div>
      )}
    </div>
  );
}
