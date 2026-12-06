import { useEffect, useRef, useState, type FormEvent } from 'react';
import { ArrowRight, Briefcase, Check, Home, ShieldAlert, Sparkles, Store, X } from 'lucide-react';
import {
  createPersonalizedWorkspace,
  LIFE_SCENARIO_PRESETS,
  type QuickStartGoalKey,
} from '../data/presets';
import { formatCompactIDR, formatIDR } from '../engine/formatters';
import { useDialogLifecycle } from '../hooks/useDialogLifecycle';
import { useChronosStore } from '../store/useChronosStore';

const GOAL_OPTIONS: Array<{
  key: QuickStartGoalKey;
  label: string;
  defaultTitle: string;
  defaultQuestion: string;
  icon: typeof Briefcase;
}> = [
  {
    key: 'career',
    label: 'Pindah Karier / Resign',
    defaultTitle: 'Rencana Transisi Karier Saya',
    defaultQuestion: 'Lebih aman bertahan kerja, langsung resign, atau transisi bertahap?',
    icon: Briefcase,
  },
  {
    key: 'business',
    label: 'Buka Usaha / UMKM',
    defaultTitle: 'Rencana Membuka Usaha Sendiri',
    defaultQuestion: 'Lebih aman langsung buka penuh waktu atau rintis sambil kerja?',
    icon: Store,
  },
  {
    key: 'milestone',
    label: 'Nikah / Rumah / Target Besar',
    defaultTitle: 'Persiapan Target Besar Keluarga',
    defaultQuestion: 'Langsung eksekusi tahun ini atau tunda untuk mengamankan cadangan?',
    icon: Home,
  },
  {
    key: 'resilience',
    label: 'Uji Ketahanan Dana Darurat',
    defaultTitle: 'Audit Ketahanan Dana Darurat',
    defaultQuestion: 'Berapa bulan tabungan cukup saat penghasilan utama berhenti?',
    icon: ShieldAlert,
  },
];

const QUICK_SAVINGS_CHIPS = [5_000_000, 15_000_000, 30_000_000, 60_000_000];

export function QuickStartModal() {
  const {
    quickStartOpen,
    setQuickStartOpen,
    workspace,
    applyWorkspacePreset,
  } = useChronosStore();

  const [modeTab, setModeTab] = useState<'custom' | 'library'>('custom');
  const [goalKey, setGoalKey] = useState<QuickStartGoalKey>('career');
  const [title, setTitle] = useState('Rencana Transisi Karier Saya');
  const [decisionQuestion, setDecisionQuestion] = useState(
    'Lebih aman bertahan kerja, langsung resign, atau transisi bertahap?'
  );
  const [initialSavings, setInitialSavings] = useState(workspace.snapshot.initialSavings);
  const [monthlyIncome, setMonthlyIncome] = useState(workspace.snapshot.baseMonthlyIncome);
  const [monthlyExpense, setMonthlyExpense] = useState(workspace.snapshot.baseMonthlyExpense);
  const [horizonMonths, setHorizonMonths] = useState(workspace.snapshot.horizonMonths);
  const [emergencyFundMonths, setEmergencyFundMonths] = useState(
    workspace.snapshot.emergencyFundMonths
  );
  const [paydayDay, setPaydayDay] = useState(workspace.snapshot.incomeSchedule.paydayDay);
  const closeBtnRef = useRef<HTMLButtonElement | null>(null);

  useDialogLifecycle(quickStartOpen, () => setQuickStartOpen(false), closeBtnRef);

  useEffect(() => {
    if (!quickStartOpen) return;
    setModeTab('custom');
    setInitialSavings(workspace.snapshot.initialSavings);
    setMonthlyIncome(workspace.snapshot.baseMonthlyIncome);
    setMonthlyExpense(workspace.snapshot.baseMonthlyExpense);
    setHorizonMonths(workspace.snapshot.horizonMonths);
    setEmergencyFundMonths(workspace.snapshot.emergencyFundMonths);
    setPaydayDay(workspace.snapshot.incomeSchedule.paydayDay);
  }, [quickStartOpen, workspace.snapshot]);

  if (!quickStartOpen) return null;

  const previewSurplus = monthlyIncome - monthlyExpense;
  const previewRunway = monthlyExpense > 0 ? initialSavings / monthlyExpense : 0;

  const handleGoalSelect = (opt: (typeof GOAL_OPTIONS)[number]) => {
    setGoalKey(opt.key);
    setTitle(opt.defaultTitle);
    setDecisionQuestion(opt.defaultQuestion);
  };

  const handleSubmitCustom = (e: FormEvent) => {
    e.preventDefault();
    const nextWs = createPersonalizedWorkspace({
      goalKey,
      title,
      decisionQuestion,
      initialSavings,
      monthlyIncome,
      monthlyExpense,
      horizonMonths,
      emergencyFundMonths,
      paydayDay,
    });
    applyWorkspacePreset(nextWs);
    setQuickStartOpen(false);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-3.5 sm:p-4"
      style={{
        backgroundColor: 'rgba(13, 14, 13, 0.55)',
        backdropFilter: 'blur(4px)',
      }}
      onClick={() => setQuickStartOpen(false)}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="quickStartModalTitle"
        onClick={(e) => e.stopPropagation()}
        className="surface-card max-h-[92dvh] w-full max-w-2xl overflow-y-auto rounded-2xl p-4 sm:p-6"
        style={{
          borderColor: 'var(--border-strong)',
          boxShadow: 'var(--shadow-elevated)',
        }}
      >
        <div className="flex items-start justify-between gap-3">
          <div>
            <span
              className="font-mono-num text-[10px] uppercase tracking-widest"
              style={{ color: 'var(--text-muted)' }}
            >
              ATUR SIMULASI PRIBADI
            </span>
            <h2 id="quickStartModalTitle" className="font-editorial mt-0.5 text-2xl sm:text-3xl">
              Sesuaikan dengan Kondisi Anda
            </h2>
            <p className="mt-0.5 text-xs" style={{ color: 'var(--text-secondary)' }}>
              Tidak perlu paham istilah rumit—isi 4 angka dasar atau pilih studi kasus kehidupan nyata.
            </p>
          </div>
          <button
            ref={closeBtnRef}
            type="button"
            aria-label="Tutup dialog pengaturan cepat"
            onClick={() => setQuickStartOpen(false)}
            className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full border"
            style={{
              borderColor: 'var(--border-strong)',
              color: 'var(--text-secondary)',
            }}
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Mode Switcher Tabs */}
        <div
          className="surface-subtle mt-4 grid grid-cols-2 rounded-full p-1"
          role="tablist"
          aria-label="Mode mulai simulasi"
        >
          <button
            type="button"
            role="tab"
            aria-selected={modeTab === 'custom'}
            onClick={() => setModeTab('custom')}
            className="min-h-[38px] rounded-full px-3 text-xs font-medium transition-colors"
            style={{
              backgroundColor: modeTab === 'custom' ? 'var(--cta-bg)' : 'transparent',
              color: modeTab === 'custom' ? 'var(--cta-ink)' : 'var(--text-secondary)',
            }}
          >
            Isi Data Saya (1 Menit)
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={modeTab === 'library'}
            onClick={() => setModeTab('library')}
            className="min-h-[38px] rounded-full px-3 text-xs font-medium transition-colors"
            style={{
              backgroundColor: modeTab === 'library' ? 'var(--cta-bg)' : 'transparent',
              color: modeTab === 'library' ? 'var(--cta-ink)' : 'var(--text-secondary)',
            }}
          >
            Pilih Studi Kasus Nyata (4)
          </button>
        </div>

        {modeTab === 'custom' ? (
          <form onSubmit={handleSubmitCustom} className="mt-4 space-y-4">
            <div>
              <span
                className="mb-1.5 block text-xs font-medium"
                style={{ color: 'var(--text-secondary)' }}
              >
                1. Rencana apa yang ingin Anda simulasikan?
              </span>
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                {GOAL_OPTIONS.map((opt) => {
                  const Icon = opt.icon;
                  const active = goalKey === opt.key;
                  return (
                    <button
                      key={opt.key}
                      type="button"
                      onClick={() => handleGoalSelect(opt)}
                      className="flex items-center justify-between gap-2 rounded-xl border px-3 py-2.5 text-left text-xs font-medium transition-colors"
                      style={{
                        backgroundColor: active ? 'var(--bg-elevated)' : 'var(--bg-canvas)',
                        borderColor: active ? 'var(--text-primary)' : 'var(--border-subtle)',
                        color: 'var(--text-primary)',
                      }}
                    >
                      <span className="flex items-center gap-2">
                        <Icon className="h-4 w-4 shrink-0" style={{ color: 'var(--text-muted)' }} />
                        <span>{opt.label}</span>
                      </span>
                      {active && <Check className="h-3.5 w-3.5 shrink-0" />}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label
                  htmlFor="qsTitle"
                  className="mb-1 block text-xs font-medium"
                  style={{ color: 'var(--text-secondary)' }}
                >
                  Judul Simulasi Anda
                </label>
                <input
                  id="qsTitle"
                  type="text"
                  maxLength={100}
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  className="field-minimal"
                />
              </div>
              <div>
                <label
                  htmlFor="qsHorizon"
                  className="mb-1 block text-xs font-medium"
                  style={{ color: 'var(--text-secondary)' }}
                >
                  Lama Simulasi ke Depan
                </label>
                <select
                  id="qsHorizon"
                  value={horizonMonths}
                  onChange={(e) => setHorizonMonths(Number(e.target.value))}
                  className="field-minimal"
                >
                  <option value={12}>12 Bulan (1 Tahun)</option>
                  <option value={18}>18 Bulan (1,5 Tahun)</option>
                  <option value={24}>24 Bulan (2 Tahun)</option>
                  <option value={36}>36 Bulan (3 Tahun)</option>
                </select>
              </div>
            </div>

            <div>
              <div className="mb-1 flex flex-wrap items-center justify-between gap-2">
                <label
                  htmlFor="qsSavings"
                  className="text-xs font-medium"
                  style={{ color: 'var(--text-secondary)' }}
                >
                  2. Tabungan / kas siap pakai saat ini (Rp)
                </label>
                <div className="flex flex-wrap gap-1">
                  {QUICK_SAVINGS_CHIPS.map((amt) => (
                    <button
                      key={amt}
                      type="button"
                      onClick={() => setInitialSavings(amt)}
                      className="font-mono-num rounded-full border px-2 py-0.5 text-[10.5px]"
                      style={{
                        backgroundColor:
                          initialSavings === amt ? 'var(--bg-elevated)' : 'var(--bg-canvas)',
                        borderColor:
                          initialSavings === amt ? 'var(--text-primary)' : 'var(--border-subtle)',
                        color: 'var(--text-secondary)',
                      }}
                    >
                      {formatCompactIDR(amt)}
                    </button>
                  ))}
                </div>
              </div>
              <input
                id="qsSavings"
                type="number"
                inputMode="numeric"
                min={0}
                step={1}
                value={initialSavings}
                onChange={(e) => setInitialSavings(Math.max(0, Math.round(Number(e.target.value) || 0)))}
                className="field-minimal font-mono-num"
              />
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <div>
                <label
                  htmlFor="qsIncome"
                  className="mb-1 block text-xs font-medium"
                  style={{ color: 'var(--text-secondary)' }}
                >
                  3. Gaji / Pemasukan / Bln
                </label>
                <input
                  id="qsIncome"
                  type="number"
                  inputMode="numeric"
                  min={0}
                  step={1}
                  value={monthlyIncome}
                  onChange={(e) =>
                    setMonthlyIncome(Math.max(0, Math.round(Number(e.target.value) || 0)))
                  }
                  className="field-minimal font-mono-num"
                />
              </div>
              <div>
                <label
                  htmlFor="qsExpense"
                  className="mb-1 block text-xs font-medium"
                  style={{ color: 'var(--text-secondary)' }}
                >
                  4. Biaya Wajib / Bln
                </label>
                <input
                  id="qsExpense"
                  type="number"
                  inputMode="numeric"
                  min={0}
                  step={1}
                  value={monthlyExpense}
                  onChange={(e) =>
                    setMonthlyExpense(Math.max(100_000, Math.round(Number(e.target.value) || 100_000)))
                  }
                  className="field-minimal font-mono-num"
                />
              </div>
              <div>
                <label
                  htmlFor="qsPayday"
                  className="mb-1 block text-xs font-medium"
                  style={{ color: 'var(--text-secondary)' }}
                >
                  Tanggal Uang Masuk
                </label>
                <input
                  id="qsPayday"
                  type="number"
                  inputMode="numeric"
                  min={1}
                  max={31}
                  value={paydayDay}
                  onChange={(e) =>
                    setPaydayDay(Math.max(1, Math.min(31, Number(e.target.value) || 1)))
                  }
                  className="field-minimal font-mono-num"
                />
              </div>
            </div>

            {/* Live Instant Preview Strip */}
            <div className="surface-subtle flex flex-wrap items-center justify-between gap-2 rounded-xl px-3.5 py-2.5 text-xs">
              <div>
                <span style={{ color: 'var(--text-muted)' }}>Sisa kas rutin bulanan: </span>
                <strong
                  className="font-mono-num"
                  style={{
                    color: previewSurplus >= 0 ? 'var(--status-safe)' : 'var(--status-danger)',
                  }}
                >
                  {previewSurplus >= 0 ? '+' : ''}
                  {formatIDR(previewSurplus)}
                </strong>
              </div>
              <div className="font-mono-num">
                <span style={{ color: 'var(--text-muted)' }}>Runway awal: </span>
                <strong>{previewRunway.toFixed(1).replace('.', ',')} bln</strong>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => setQuickStartOpen(false)}
                className="min-h-[40px] rounded-full border px-4 text-xs font-medium"
                style={{
                  borderColor: 'var(--border-strong)',
                  color: 'var(--text-secondary)',
                }}
              >
                Batal
              </button>
              <button
                type="submit"
                className="btn-tactile inline-flex min-h-[40px] items-center gap-1.5 rounded-full px-5 text-xs font-medium"
                style={{
                  backgroundColor: 'var(--cta-bg)',
                  color: 'var(--cta-ink)',
                }}
              >
                <Sparkles className="h-3.5 w-3.5" />
                <span>Buat 3 Jalur Simulasi Saya</span>
              </button>
            </div>
          </form>
        ) : (
          <div className="mt-4 space-y-2.5">
            {LIFE_SCENARIO_PRESETS.map((item) => (
              <div
                key={item.key}
                className="surface-subtle flex flex-col justify-between gap-3 rounded-xl p-3.5 sm:flex-row sm:items-center"
              >
                <div className="min-w-0 space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span
                      className="font-mono-num rounded-full px-2 py-0.5 text-[10px] font-semibold uppercase"
                      style={{
                        backgroundColor: 'var(--bg-surface)',
                        color: 'var(--text-muted)',
                      }}
                    >
                      {item.categoryLabel}
                    </span>
                    <span className="text-sm font-semibold">{item.title}</span>
                  </div>
                  <p className="text-xs" style={{ color: 'var(--text-secondary)' }}>
                    {item.subtitle}
                  </p>
                </div>

                <button
                  type="button"
                  onClick={() => {
                    applyWorkspacePreset(item.create());
                    setQuickStartOpen(false);
                  }}
                  className="btn-tactile inline-flex min-h-[38px] shrink-0 items-center justify-center gap-1.5 rounded-full px-4 text-xs font-medium"
                  style={{
                    backgroundColor: 'var(--cta-bg)',
                    color: 'var(--cta-ink)',
                  }}
                >
                  <span>Muat Simulasi</span>
                  <ArrowRight className="h-3.5 w-3.5" />
                </button>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
