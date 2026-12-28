import { useState, type FormEvent } from 'react';
import { Pencil, Sliders, Trash2, X } from 'lucide-react';
import { EVENT_TEMPLATES } from '../data/presets';
import { formatCompactIDR, formatIDR, formatSignedIDR } from '../engine/formatters';
import { ownStartMonth } from '../engine/branching';
import { computeEventButterflyImpact } from '../engine/simulation';
import { useChronosStore } from '../store/useChronosStore';
import { getScenarioColor, THEME_PALETTES } from '../theme/colors';
import { MAX_GAP_MONTHS, type IncomePhaseMode, type ScenarioColorKey } from '../types/chronos';

type ForgeActionType =
  | 'one_time_cashflow'
  | 'monthly_event'
  | 'income_change'
  | 'income_pause'
  | 'expense_change';

interface BranchInspectorProps {
  onOpenForkModal: (parentId: string, month: number) => void;
}

export function BranchInspector({ onOpenForkModal }: BranchInspectorProps) {
  const {
    workspace,
    simulations,
    theme,
    activeScenarioId,
    selectedMonth,
    deleteScenario,
    updateScenarioMeta,
    updateScenarioStrategy,
    addEvent,
    removeEvent,
    showToast,
  } = useChronosStore();

  const branch =
    workspace.scenarios.find((s) => s.id === activeScenarioId) ??
    workspace.scenarios[0];

  const [editingBranch, setEditingBranch] = useState(false);
  const [evType, setEvType] = useState<ForgeActionType>('one_time_cashflow');
  const [label, setLabel] = useState('');
  // null until the user picks one, so the default follows the fork month of the active path.
  const [month, setMonth] = useState<number | null>(null);
  const [amount, setAmount] = useState('-3000000');
  const [duration, setDuration] = useState(3);
  const [costDeltaPct, setCostDeltaPct] = useState(10);
  const [error, setError] = useState<string | null>(null);
  const [nameDraft, setNameDraft] = useState<string | null>(null);

  if (!branch) return null;

  const branchSim = simulations[branch.id];
  const color = getScenarioColor(theme, branch.colorKey);
  const horizon = workspace.snapshot.horizonMonths;
  const ownStart = ownStartMonth(branch);
  const maxGap = Math.max(1, Math.min(horizon - ownStart + 1, MAX_GAP_MONTHS));
  // Months before the fork belong to the parent, so new changes can only land after it.
  const quickAddMonth = Math.max(ownStart, selectedMonth);
  const parentName = workspace.scenarios.find((s) => s.id === branch.parentId)?.name;
  const paletteScenarios = THEME_PALETTES[theme].scenarios;

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    const cleanLabel = label.trim();
    const startM = Math.max(ownStart, Math.min(horizon, Math.round(month ?? ownStart) || 1));

    if (evType === 'income_pause') {
      const dur = Math.max(1, Math.min(maxGap, Math.round(duration) || 1));
      updateScenarioStrategy(branch.id, {
        incomePhaseMode: 'gap_then_new',
        gapMonths: dur,
      });
      setError(null);
      return;
    }

    if (evType === 'income_change') {
      const newSal = Math.max(0, Math.round(Number(amount) || 0));
      updateScenarioStrategy(branch.id, {
        incomePhaseMode: 'transition_at_month',
        transitionStartMonth: startM,
        targetNewSalary: newSal,
      });
      setError(null);
      return;
    }

    if (evType === 'expense_change') {
      updateScenarioStrategy(branch.id, {
        livingCostDeltaPct: Math.max(-80, Math.min(200, Math.round(costDeltaPct))),
      });
      setError(null);
      return;
    }

    if (!cleanLabel) {
      setError('Isi label event terlebih dahulu.');
      return;
    }

    const signedAmt = Math.round(Number(amount) || 0);
    if (signedAmt === 0) {
      setError('Nominal event tidak boleh 0.');
      return;
    }

    addEvent(branch.id, {
      title: cleanLabel,
      kind: signedAmt >= 0 ? 'income' : 'expense',
      amount: Math.abs(signedAmt),
      startMonth: startM,
      recurrence: evType === 'monthly_event' ? 'monthly' : 'once',
      endMonth: evType === 'monthly_event' ? horizon : startM,
      category: signedAmt >= 0 ? 'side_income' : 'other',
    });
    setLabel('');
    setError(null);
  };

  return (
    <div data-tour-id="branch-inspector" className="surface-card rounded-2xl p-4 sm:p-5">
      <div
        className="mb-4 flex flex-wrap items-center justify-between gap-3 pb-4"
        style={{ borderBottom: '1px solid var(--border-subtle)' }}
      >
        <div className="flex min-w-0 items-center gap-3">
          <span
            className="h-3 w-3 shrink-0 rounded-full"
            style={{ backgroundColor: color.stroke }}
          />
          <div className="min-w-0">
            <h2 className="font-editorial truncate text-2xl leading-none">
              {branch.name}
            </h2>
            <p className="mt-1 text-xs" style={{ color: 'var(--text-muted)' }}>
              {branch.description || 'Cabang simulasi paralel'}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setEditingBranch((prev) => !prev)}
            aria-expanded={editingBranch}
            className="btn-tactile inline-flex min-h-[38px] items-center justify-center gap-1.5 rounded-full border px-3.5 text-xs font-medium"
            style={{
              backgroundColor: editingBranch ? 'var(--bg-elevated)' : 'transparent',
              borderColor: 'var(--border-strong)',
              color: 'var(--text-primary)',
            }}
          >
            {editingBranch ? <X className="h-3.5 w-3.5" /> : <Pencil className="h-3.5 w-3.5" />}
            <span>{editingBranch ? 'Tutup Edit Jalur' : 'Ubah Jalur & Strategi'}</span>
          </button>
          <button
            type="button"
            disabled={workspace.scenarios.length >= 6}
            onClick={() => onOpenForkModal(branch.id, Math.max(1, selectedMonth))}
            className="btn-tactile inline-flex min-h-[38px] items-center justify-center rounded-full border px-4 text-xs font-medium disabled:opacity-40"
            style={{
              borderColor: 'var(--border-strong)',
              color: 'var(--text-secondary)',
            }}
          >
            Fork Cabang
          </button>
          <button
            type="button"
            disabled={workspace.scenarios.length <= 1}
            onClick={() => deleteScenario(branch.id)}
            className="btn-tactile inline-flex min-h-[38px] items-center justify-center rounded-full border px-4 text-xs font-medium disabled:opacity-40"
            style={{
              borderColor: 'var(--border-strong)',
              color: 'var(--status-danger)',
            }}
          >
            Hapus
          </button>
        </div>
      </div>

      {/* Inline Branch Identity & Strategy Editor */}
      {editingBranch && (
        <div
          className="surface-subtle mb-5 space-y-3 rounded-xl p-4"
          style={{ borderColor: 'var(--border-strong)' }}
        >
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 text-xs font-semibold">
              <Sliders className="h-3.5 w-3.5" style={{ color: 'var(--text-muted)' }} />
              <span>Pengaturan Jalur {branch.shortCode}</span>
            </div>
            <div className="flex items-center gap-1.5" role="group" aria-label="Pilih warna jalur">
              {(Object.keys(paletteScenarios) as ScenarioColorKey[]).map((ck) => {
                const selectedColor = branch.colorKey === ck;
                return (
                  <button
                    key={ck}
                    type="button"
                    aria-label={`Warna ${paletteScenarios[ck].label}`}
                    aria-pressed={selectedColor}
                    onClick={() => updateScenarioMeta(branch.id, { colorKey: ck })}
                    className="h-5 w-5 rounded-full transition-transform hover:scale-110"
                    style={{
                      backgroundColor: paletteScenarios[ck].stroke,
                      outline: selectedColor ? '2px solid var(--text-primary)' : 'none',
                      outlineOffset: '2px',
                    }}
                  />
                );
              })}
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label
                htmlFor="editBranchName"
                className="mb-1 block text-[11px]"
                style={{ color: 'var(--text-secondary)' }}
              >
                Nama Jalur
              </label>
              <input
                id="editBranchName"
                type="text"
                maxLength={80}
                value={nameDraft ?? branch.name}
                onChange={(e) => {
                  // An empty name is only a step while retyping: keep it local, never store it.
                  setNameDraft(e.target.value);
                  if (e.target.value.trim()) updateScenarioMeta(branch.id, { name: e.target.value });
                }}
                onBlur={() => setNameDraft(null)}
                className="field-minimal"
              />
            </div>
            <div>
              <label
                htmlFor="editBranchDesc"
                className="mb-1 block text-[11px]"
                style={{ color: 'var(--text-secondary)' }}
              >
                Catatan Singkat Jalur
              </label>
              <input
                id="editBranchDesc"
                type="text"
                maxLength={240}
                value={branch.description}
                onChange={(e) =>
                  updateScenarioMeta(branch.id, { description: e.target.value })
                }
                className="field-minimal"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-4">
            <div className="sm:col-span-2">
              <label
                htmlFor="editPhaseMode"
                className="mb-1 block text-[11px]"
                style={{ color: 'var(--text-secondary)' }}
              >
                Pola Penghasilan Jalur Ini
              </label>
              <select
                id="editPhaseMode"
                value={branch.strategy.incomePhaseMode}
                onChange={(e) => {
                  const nextMode = e.target.value as IncomePhaseMode;
                  updateScenarioStrategy(branch.id, {
                    incomePhaseMode: nextMode,
                    ...(nextMode === 'gap_then_new' && branch.strategy.gapMonths === 0
                      ? { gapMonths: Math.min(3, maxGap), transitionStartMonth: Math.min(60, ownStart + 3) }
                      : {}),
                  });
                }}
                className="field-minimal"
              >
                <option value="keep_current">Pertahankan Gaji Saat Ini</option>
                <option value="gap_then_new">Jeda Tanpa Gaji → Gaji Baru</option>
                <option value="transition_at_month">Transisi Gaji Baru Mulai Bln ke-N</option>
              </select>
            </div>

            {branch.strategy.incomePhaseMode === 'gap_then_new' && (
              <div>
                <label
                  htmlFor="editGapMonths"
                  className="mb-1 block text-[11px]"
                  style={{ color: 'var(--text-secondary)' }}
                >
                  Lama Jeda (Bln)
                </label>
                <input
                  id="editGapMonths"
                  type="number"
                  min={0}
                  max={maxGap}
                  value={branch.strategy.gapMonths}
                  onChange={(e) =>
                    updateScenarioStrategy(branch.id, {
                      gapMonths: Math.max(0, Math.min(maxGap, Math.round(Number(e.target.value) || 0))),
                    })
                  }
                  className="field-minimal font-mono-num"
                />
              </div>
            )}

            {branch.strategy.incomePhaseMode === 'transition_at_month' && (
              <div>
                <label
                  htmlFor="editTransitionMonth"
                  className="mb-1 block text-[11px]"
                  style={{ color: 'var(--text-secondary)' }}
                >
                  Mulai Gaji Baru (Bln)
                </label>
                <input
                  id="editTransitionMonth"
                  type="number"
                  min={ownStart}
                  max={horizon}
                  value={branch.strategy.transitionStartMonth}
                  onChange={(e) =>
                    updateScenarioStrategy(branch.id, {
                      transitionStartMonth: Math.max(
                        1,
                        Math.min(horizon, Math.round(Number(e.target.value) || 1))
                      ),
                    })
                  }
                  className="field-minimal font-mono-num"
                />
              </div>
            )}

            {branch.strategy.incomePhaseMode !== 'keep_current' && (
              <div>
                <label
                  htmlFor="editTargetSalary"
                  className="mb-1 block text-[11px]"
                  style={{ color: 'var(--text-secondary)' }}
                >
                  Target Gaji Baru (Rp)
                </label>
                <input
                  id="editTargetSalary"
                  type="number"
                  min={0}
                  step={250_000}
                  value={branch.strategy.targetNewSalary}
                  onChange={(e) =>
                    updateScenarioStrategy(branch.id, {
                      targetNewSalary: Math.max(0, Math.round(Number(e.target.value) || 0)),
                    })
                  }
                  className="field-minimal font-mono-num"
                />
              </div>
            )}

            <div>
              <label
                htmlFor="editLivingDelta"
                className="mb-1 block text-[11px]"
                style={{ color: 'var(--text-secondary)' }}
              >
                Biaya Hidup ({branch.strategy.livingCostDeltaPct > 0 ? '+' : ''}
                {branch.strategy.livingCostDeltaPct}%)
              </label>
              <input
                id="editLivingDelta"
                type="number"
                min={-80}
                max={200}
                step={5}
                value={branch.strategy.livingCostDeltaPct}
                onChange={(e) =>
                  updateScenarioStrategy(branch.id, {
                    livingCostDeltaPct: Math.max(
                      -80,
                      Math.min(200, Math.round(Number(e.target.value) || 0))
                    ),
                  })
                }
                className="field-minimal font-mono-num"
              />
            </div>
          </div>

          <div className="flex justify-end">
            <button
              type="button"
              onClick={() => {
                setEditingBranch(false);
                showToast(`Pengaturan ${branch.name} tersimpan`, 'safe');
              }}
              className="btn-tactile rounded-full px-4 py-1.5 text-xs font-medium"
              style={{
                backgroundColor: 'var(--cta-bg)',
                color: 'var(--cta-ink)',
              }}
            >
              Selesai Ubah Jalur
            </button>
          </div>
        </div>
      )}

      {/* Cumulative Horizon KPI Strip */}
      {branchSim && (
        <div className="mb-5 grid grid-cols-2 gap-2.5 sm:grid-cols-4">
          <div className="surface-subtle rounded-xl px-3 py-2.5">
            <div className="font-mono-num text-[10px] uppercase" style={{ color: 'var(--text-muted)' }}>
              Total Pemasukan ({horizon} Bln)
            </div>
            <div className="font-mono-num mt-0.5 text-sm font-semibold">
              {formatCompactIDR(branchSim.totalIncome)}
            </div>
          </div>
          <div className="surface-subtle rounded-xl px-3 py-2.5">
            <div className="font-mono-num text-[10px] uppercase" style={{ color: 'var(--text-muted)' }}>
              Total Pengeluaran ({horizon} Bln)
            </div>
            <div className="font-mono-num mt-0.5 text-sm font-semibold">
              {formatCompactIDR(branchSim.totalExpense)}
            </div>
          </div>
          <div className="surface-subtle rounded-xl px-3 py-2.5">
            <div className="font-mono-num text-[10px] uppercase" style={{ color: 'var(--text-muted)' }}>
              Arus Kas Bersih
            </div>
            <div
              className="font-mono-num mt-0.5 text-sm font-semibold"
              style={{
                color:
                  branchSim.totalNetFlow >= 0 ? 'var(--status-safe)' : 'var(--status-danger)',
              }}
            >
              {formatSignedIDR(branchSim.totalNetFlow)}
            </div>
          </div>
          <div className="surface-subtle rounded-xl px-3 py-2.5">
            <div className="font-mono-num text-[10px] uppercase" style={{ color: 'var(--text-muted)' }}>
              Saldo Akhir Bln {horizon}
            </div>
            <div
              className="font-mono-num mt-0.5 text-sm font-semibold"
              style={{
                color: branchSim.endingBalance < 0 ? 'var(--status-danger)' : 'var(--text-primary)',
              }}
            >
              {formatIDR(branchSim.endingBalance)}
            </div>
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        {/* Events & Strategy Summary */}
        <div className="space-y-3 lg:col-span-7">
          <div className="flex items-center justify-between">
            <span
              className="font-mono-num text-[11px] uppercase tracking-wider"
              style={{ color: 'var(--text-muted)' }}
            >
              Delta Events Aktif
            </span>
            <span
              className="font-mono-num text-xs"
              style={{ color: 'var(--text-muted)' }}
            >
              {branch.events.length} event khusus
            </span>
          </div>

          {ownStart > 1 && (
            <p
              data-testid="fork-trunk-note"
              className="surface-subtle rounded-xl px-3.5 py-2.5 text-xs"
              style={{ color: 'var(--text-secondary)' }}
            >
              Bulan 1–{ownStart - 1} mengikuti {parentName ?? 'jalur induk yang sudah dihapus'}.
              Strategi dan event di sini berlaku mulai bulan ke-{ownStart}.
            </p>
          )}

          {/* Active Income Strategy Summary Row */}
          <div className="surface-subtle flex flex-wrap items-center justify-between gap-2 rounded-xl px-3.5 py-2.5 text-xs">
            <div>
              <div className="font-medium">Strategi Pendapatan Dasar</div>
              <div
                className="font-mono-num text-[11px]"
                style={{ color: 'var(--text-muted)' }}
              >
                {branch.strategy.incomePhaseMode === 'keep_current'
                  ? `Pertahankan gaji dasar (${formatIDR(workspace.snapshot.baseMonthlyIncome)}/bln)`
                  : branch.strategy.incomePhaseMode === 'gap_then_new'
                    ? `Jeda ${branch.strategy.gapMonths} bln tanpa gaji → ${formatIDR(branch.strategy.targetNewSalary)}/bln mulai Bln ${ownStart + branch.strategy.gapMonths}`
                    : `Transisi ke ${formatIDR(branch.strategy.targetNewSalary)}/bln mulai Bln ${Math.max(ownStart, branch.strategy.transitionStartMonth)}`}
                {branch.strategy.livingCostDeltaPct !== 0
                  ? ` · Gaya hidup ${branch.strategy.livingCostDeltaPct > 0 ? '+' : ''}${branch.strategy.livingCostDeltaPct}%`
                  : ''}
              </div>
            </div>
          </div>

          {/* Quick-Add Event Chips */}
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
              Templat cepat:
            </span>
            {EVENT_TEMPLATES.slice(0, 4).map((tpl) => (
              <button
                key={tpl.key}
                type="button"
                onClick={() =>
                  addEvent(branch.id, {
                    title: tpl.title,
                    kind: tpl.kind,
                    amount: tpl.amount,
                    startMonth: quickAddMonth,
                    recurrence: tpl.recurrence,
                    endMonth:
                      tpl.recurrence === 'monthly'
                        ? horizon
                        : quickAddMonth,
                    category: tpl.category,
                  })
                }
                className="rounded-full border px-2.5 py-1 text-[11px] font-medium transition-colors"
                style={{
                  backgroundColor: 'var(--bg-canvas)',
                  borderColor: 'var(--border-subtle)',
                  color:
                    tpl.kind === 'income'
                      ? 'var(--status-safe)'
                      : 'var(--text-secondary)',
                }}
              >
                + {tpl.title.split('/')[0].trim()} (Bln {quickAddMonth})
              </button>
            ))}
          </div>

          {branch.events.length === 0 ? (
            <div
              className="surface-subtle rounded-xl p-4 text-center text-xs"
              style={{ color: 'var(--text-muted)' }}
            >
              Belum ada event khusus. Jalur ini mengikuti Base Snapshot dan strategi pendapatan di atas.
            </div>
          ) : (
            <div className="space-y-2">
              {branch.events.map((ev) => {
                const impact = computeEventButterflyImpact(
                  workspace.snapshot,
                  branch,
                  ev.id
                );
                return (
                  <div
                    key={ev.id}
                    className="surface-subtle flex items-center justify-between gap-3 rounded-xl px-3.5 py-2.5"
                  >
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2 text-xs font-medium">
                        <span>{ev.title}</span>
                        {impact.triggersDeficit && (
                          <span
                            className="rounded-full px-2 py-0.5 text-[10px] font-semibold"
                            style={{
                              backgroundColor: 'var(--status-danger-bg)',
                              color: 'var(--status-danger)',
                            }}
                          >
                            Memicu Defisit
                          </span>
                        )}
                      </div>
                      <div
                        className="font-mono-num text-[11px]"
                        style={{ color: 'var(--text-muted)' }}
                      >
                        {ev.recurrence === 'once'
                          ? `Bln ${ev.startMonth} · One-time`
                          : `Bln ${ev.startMonth}–${ev.endMonth} · Bulanan`}{' '}
                        · {ev.kind === 'income' ? '+' : '-'}
                        {formatIDR(ev.amount)} · Dampak akhir:{' '}
                        {formatSignedIDR(impact.endingDelta)}
                      </div>
                    </div>

                    <button
                      type="button"
                      aria-label={`Hapus event ${ev.title}`}
                      onClick={() => removeEvent(branch.id, ev.id)}
                      className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full border"
                      style={{
                        borderColor: 'var(--border-subtle)',
                        color: 'var(--status-danger)',
                      }}
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Add Event Form */}
        <form
          onSubmit={handleSubmit}
          className="surface-subtle space-y-3 rounded-xl p-4 lg:col-span-5"
        >
          <span
            className="font-mono-num block text-[11px] uppercase tracking-wider"
            style={{ color: 'var(--text-muted)' }}
          >
            Sisipkan Event Baru
          </span>

          {error && (
            <div
              role="alert"
              className="rounded-lg px-3 py-2 text-xs font-medium"
              style={{
                backgroundColor: 'var(--status-danger-bg)',
                color: 'var(--status-danger)',
              }}
            >
              {error}
            </div>
          )}

          <div>
            <label
              htmlFor="evType"
              className="mb-1 block text-xs"
              style={{ color: 'var(--text-secondary)' }}
            >
              Jenis Event
            </label>
            <select
              id="evType"
              value={evType}
              onChange={(e) => {
                const next = e.target.value as ForgeActionType;
                setEvType(next);
                if (next === 'income_change') setAmount('8000000');
                if (next === 'one_time_cashflow') setAmount('-3000000');
                if (next === 'monthly_event') setAmount('1500000');
              }}
              className="field-minimal"
            >
              <option value="one_time_cashflow">
                One-Time Cash Flow (Biaya / Bonus)
              </option>
              <option value="monthly_event">
                Event Bulanan Berulang (+/-)
              </option>
              <option value="income_change">Perubahan Gaji Bulanan</option>
              <option value="income_pause">
                Jeda Tanpa Penghasilan (Resign / Cuti)
              </option>
              <option value="expense_change">Penyesuaian Biaya Hidup (%)</option>
            </select>
          </div>

          {(evType === 'one_time_cashflow' || evType === 'monthly_event') && (
            <div>
              <label
                htmlFor="evLabel"
                className="mb-1 block text-xs"
                style={{ color: 'var(--text-secondary)' }}
              >
                Label Event
              </label>
              <input
                id="evLabel"
                type="text"
                maxLength={80}
                value={label}
                onChange={(e) => setLabel(e.target.value)}
                placeholder="Misal: Biaya kursus atau proyek freelance"
                className="field-minimal"
              />
            </div>
          )}

          <div className="grid grid-cols-2 gap-2.5">
            {evType !== 'expense_change' && evType !== 'income_pause' && (
              <div>
                <label
                  htmlFor="evMonth"
                  className="mb-1 block text-xs"
                  style={{ color: 'var(--text-secondary)' }}
                >
                  Mulai Bln ke-
                </label>
                <input
                  id="evMonth"
                  type="number"
                  min={ownStart}
                  max={horizon}
                  value={month ?? ownStart}
                  onChange={(e) => setMonth(Number(e.target.value))}
                  className="field-minimal font-mono-num"
                />
              </div>
            )}

            {evType === 'income_pause' ? (
              <div className="col-span-2">
                <label
                  htmlFor="evDuration"
                  className="mb-1 block text-xs"
                  style={{ color: 'var(--text-secondary)' }}
                >
                  Durasi Tanpa Penghasilan (Bulan)
                </label>
                <input
                  id="evDuration"
                  type="number"
                  min={1}
                  max={maxGap}
                  value={duration}
                  onChange={(e) => setDuration(Number(e.target.value))}
                  className="field-minimal font-mono-num"
                />
              </div>
            ) : evType === 'expense_change' ? (
              <div className="col-span-2">
                <label
                  htmlFor="evCostDeltaPct"
                  className="mb-1 block text-xs"
                  style={{ color: 'var(--text-secondary)' }}
                >
                  Perubahan Biaya Hidup (% dari Baseline)
                </label>
                <input
                  id="evCostDeltaPct"
                  type="number"
                  min={-80}
                  max={200}
                  step={5}
                  value={costDeltaPct}
                  onChange={(e) => setCostDeltaPct(Number(e.target.value))}
                  className="field-minimal font-mono-num"
                />
              </div>
            ) : (
              <div>
                <label
                  htmlFor="evAmount"
                  className="mb-1 block text-xs"
                  style={{ color: 'var(--text-secondary)' }}
                >
                  {evType === 'income_change'
                    ? 'Gaji Baru (Rp)'
                    : 'Nominal (+/- Rp)'}
                </label>
                <input
                  id="evAmount"
                  type="number"
                  step={1}
                  value={amount}
                  onChange={(e) => setAmount(e.target.value)}
                  className="field-minimal font-mono-num"
                />
              </div>
            )}
          </div>

          <p className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
            {evType === 'one_time_cashflow' || evType === 'monthly_event'
              ? 'Angka negatif (-) untuk pengeluaran, positif (+) untuk pemasukan.'
              : evType === 'income_change'
                ? 'Mengatur transisi pendapatan dasar baru mulai bulan yang dipilih.'
                : evType === 'income_pause'
                  ? 'Mengatur jumlah bulan jeda tanpa gaji di awal keputusan.'
                  : 'Contoh: -10 untuk hemat 10%, +15 untuk tambahan sewa/cicilan.'}
          </p>

          <button
            type="submit"
            className="inline-flex min-h-[40px] w-full items-center justify-center rounded-full px-4 text-xs font-medium"
            style={{
              backgroundColor: 'var(--cta-bg)',
              color: 'var(--cta-ink)',
            }}
          >
            Tambahkan ke Timeline
          </button>
        </form>
      </div>
    </div>
  );
}
