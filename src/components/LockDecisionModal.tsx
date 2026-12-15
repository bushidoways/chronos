import { useEffect, useRef, useState } from 'react';
import { Lock, X } from 'lucide-react';
import { nextCalendarMonth, toCalendarMonth } from '../engine/blackbox/calendar';
import { getEffectiveStressConfig } from '../engine/stress/defaults';
import { handleStressRequest } from '../engine/stress/messages';
import { useDialogLifecycle } from '../hooks/useDialogLifecycle';
import { useChronosStore } from '../store/useChronosStore';
import { CalendarMonthSchema } from '../types/chronos';

export function LockDecisionModal() {
  const {
    workspace,
    activeScenarioId,
    lockDecisionOpen,
    setLockDecisionOpen,
    lockDecision,
    setTrajectorySubTab,
    showToast,
  } = useChronosStore();
  const [scenarioId, setScenarioId] = useState(activeScenarioId);
  const [title, setTitle] = useState('');
  const [reasoning, setReasoning] = useState('');
  const [startMonth, setStartMonth] = useState(() => nextCalendarMonth(new Date()));
  const [busy, setBusy] = useState(false);
  const busyRef = useRef(false);
  const titleRef = useRef<HTMLInputElement | null>(null);

  const close = () => {
    if (!busyRef.current) setLockDecisionOpen(false);
  };
  useDialogLifecycle(lockDecisionOpen, close, titleRef);

  useEffect(() => {
    if (!lockDecisionOpen) return;
    const { workspace: ws, activeScenarioId: active } = useChronosStore.getState();
    setScenarioId(active);
    setTitle(ws.decisionQuestion.slice(0, 100) || ws.title.slice(0, 100));
    setReasoning('');
    setStartMonth(nextCalendarMonth(new Date()));
  }, [lockDecisionOpen]);

  if (!lockDecisionOpen) return null;

  const validMonth = CalendarMonthSchema.safeParse(startMonth).success;
  const isLate = validMonth && startMonth < toCalendarMonth(new Date());
  const canSubmit = title.trim().length > 0 && validMonth && !busy;

  const handleSubmit = async () => {
    // The ref blocks a second click that lands before React re-renders the disabled button.
    if (busyRef.current || !canSubmit) return;
    busyRef.current = true;
    setBusy(true);
    try {
      await new Promise((resolve) => setTimeout(resolve, 0));
      const ws = useChronosStore.getState().workspace;
      const scenario = ws.scenarios.find((s) => s.id === scenarioId) ?? ws.scenarios[0];
      const stressConfig = getEffectiveStressConfig(ws, scenario);
      // shortcut: stress test jalan di main thread saat mengunci, pindah ke worker kalau terasa macet di horizon 60 bulan.
      const response = handleStressRequest({
        requestId: 0,
        snapshot: ws.snapshot,
        scenario,
        config: stressConfig,
      });
      const id = lockDecision({
        chosenScenarioId: scenario.id,
        title: title.trim(),
        reasoning: reasoning.trim(),
        startMonth,
        stressConfig,
        stressResult: response.ok ? response.result : null,
      });
      if (id) {
        if (!response.ok) {
          showToast('Pita stress test gagal dihitung. Keputusan tetap dikunci tanpa pita.', 'warn');
        }
        setTrajectorySubTab('blackbox');
        setLockDecisionOpen(false);
      }
    } catch {
      showToast('Keputusan gagal dikunci. Coba lagi, data yang ada tidak berubah.', 'warn');
    } finally {
      busyRef.current = false;
      setBusy(false);
    }
  };

  const fieldLabel = 'mb-1 block text-[11px] font-medium';

  return (
    <div
      className="chronos-modal-backdrop fixed inset-0 z-50 flex items-center justify-center p-3.5 sm:p-5"
      style={{ backgroundColor: 'rgba(13, 14, 13, 0.58)', backdropFilter: 'blur(4px)' }}
      onClick={close}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="lockDecisionTitle"
        onClick={(e) => e.stopPropagation()}
        className="surface-card max-h-[92dvh] w-full max-w-lg overflow-y-auto rounded-2xl p-5 sm:p-6"
        style={{ borderColor: 'var(--border-strong)', boxShadow: 'var(--shadow-elevated)' }}
      >
        <div className="mb-4 flex items-start justify-between gap-3">
          <div>
            <h2 id="lockDecisionTitle" className="text-base font-semibold" style={{ color: 'var(--text-primary)' }}>
              Kunci keputusan
            </h2>
            <p className="mt-1 text-xs" style={{ color: 'var(--text-secondary)' }}>
              Proyeksi semua jalur dibekukan sekarang. Setiap bulan kamu isi angka yang benar-benar
              terjadi, lalu Blackbox menunjukkan di mana asumsinya meleset.
            </p>
          </div>
          <button
            type="button"
            onClick={close}
            aria-label="Tutup"
            className="btn-tactile rounded-full p-1.5"
            style={{ color: 'var(--text-muted)' }}
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="space-y-3.5">
          <label className="block">
            <span className={fieldLabel} style={{ color: 'var(--text-secondary)' }}>Jalur yang diambil</span>
            <select
              value={scenarioId}
              onChange={(e) => setScenarioId(e.target.value)}
              className="field-minimal w-full px-2 py-1.5 text-xs"
            >
              {workspace.scenarios.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </select>
          </label>

          <label className="block">
            <span className={fieldLabel} style={{ color: 'var(--text-secondary)' }}>Judul keputusan</span>
            <input
              ref={titleRef}
              type="text"
              maxLength={100}
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              className="field-minimal w-full px-2 py-1.5 text-xs"
            />
          </label>

          <label className="block">
            <span className={fieldLabel} style={{ color: 'var(--text-secondary)' }}>Alasan saat ini</span>
            <textarea
              maxLength={1000}
              rows={3}
              value={reasoning}
              onChange={(e) => setReasoning(e.target.value)}
              placeholder="Kenapa jalur ini yang kamu pilih? Alasan ini tidak bisa diubah setelah dikunci."
              className="field-minimal w-full px-2 py-1.5 text-xs"
            />
          </label>

          <label className="block">
            <span className={fieldLabel} style={{ color: 'var(--text-secondary)' }}>Bulan mulai</span>
            <input
              type="month"
              value={startMonth}
              onChange={(e) => setStartMonth(e.target.value)}
              className="field-minimal w-full px-2 py-1.5 text-xs"
            />
          </label>

          {isLate && (
            <p className="rounded-lg border px-3 py-2 text-xs" style={{ borderColor: 'var(--border-strong)', color: 'var(--text-secondary)' }}>
              Bulan mulai sudah lewat. Keputusan ini akan diberi label "dikunci terlambat".
            </p>
          )}
        </div>

        <div className="mt-5 flex justify-end gap-2">
          <button
            type="button"
            onClick={close}
            disabled={busy}
            className="btn-tactile min-h-[36px] rounded-full border px-4 text-xs font-medium"
            style={{ borderColor: 'var(--border-strong)', color: 'var(--text-secondary)' }}
          >
            Batal
          </button>
          <button
            type="button"
            onClick={handleSubmit}
            disabled={!canSubmit}
            aria-busy={busy}
            className="btn-tactile inline-flex min-h-[36px] items-center gap-1.5 rounded-full px-4 text-xs font-medium disabled:opacity-50"
            style={{ backgroundColor: 'var(--cta-bg)', color: 'var(--cta-ink)' }}
          >
            <Lock className="h-3.5 w-3.5" />
            <span>{busy ? 'Menghitung pita…' : 'Kunci'}</span>
          </button>
        </div>
      </div>
    </div>
  );
}
