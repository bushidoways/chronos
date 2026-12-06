import { Plus, RotateCcw, Trash2 } from 'lucide-react';
import { useState } from 'react';
import {
  createShockTemplate,
  STRESS_SHOCK_KIND_LABEL,
  STRESS_SHOCK_UNIT,
} from '../engine/stress/defaults';
import { STRESS_PERCENT_MAX } from '../types/chronos';
import type {
  FinancialSnapshot,
  StressConfig,
  StressShock,
  StressShockKind,
  TriangularRange,
} from '../types/chronos';

interface StressConfigEditorProps {
  config: StressConfig;
  snapshot: FinancialSnapshot;
  onChange: (next: StressConfig) => void;
  onReset: () => void;
}

type RangeKey = keyof TriangularRange;

const RANGE_FIELDS: Array<{ key: RangeKey; label: string }> = [
  { key: 'min', label: 'min' },
  { key: 'mode', label: 'paling mungkin' },
  { key: 'max', label: 'maks' },
];

/** Applies one edit and keeps min <= mode <= max by pushing the neighbours. */
function editRange(range: TriangularRange, key: RangeKey, value: number): TriangularRange {
  const next = { ...range, [key]: value };
  if (key === 'min') {
    next.mode = Math.max(next.mode, next.min);
    next.max = Math.max(next.max, next.mode);
  } else if (key === 'mode') {
    next.min = Math.min(next.min, next.mode);
    next.max = Math.max(next.max, next.mode);
  } else {
    next.mode = Math.min(next.mode, next.max);
    next.min = Math.min(next.min, next.mode);
  }
  return next;
}

function clampInt(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, Math.round(value)));
}

interface NumberFieldProps {
  label: string;
  value: number;
  onValue: (value: number) => void;
  step?: number;
}

function NumberField({ label, value, onValue, step = 1 }: NumberFieldProps) {
  // Keep what the user is typing local and commit on blur/Enter, so half-typed
  // numbers ("1" on the way to "130") never reach the range or iteration logic.
  const [draft, setDraft] = useState<string | null>(null);

  const commit = () => {
    if (draft === null) return;
    const parsed = Number(draft);
    const valid = draft.trim() !== '' && Number.isFinite(parsed);
    setDraft(null);
    if (valid) onValue(parsed);
  };

  return (
    <input
      type="number"
      inputMode="decimal"
      aria-label={label}
      title={label}
      step={step}
      value={draft ?? String(value)}
      onChange={(e) => setDraft(e.target.value)}
      onBlur={commit}
      onKeyDown={(e) => {
        if (e.key === 'Enter') {
          e.preventDefault();
          commit();
        } else if (e.key === 'Escape') {
          setDraft(null);
        }
      }}
      className="field-minimal font-mono-num w-full min-w-0 px-2 py-1.5 text-xs"
    />
  );
}

interface RangeRowProps {
  title: string;
  hint?: string;
  range: TriangularRange;
  onRange: (next: TriangularRange) => void;
  step?: number;
}

function RangeRow({ title, hint, range, onRange, step }: RangeRowProps) {
  return (
    <div>
      <div className="mb-1 flex flex-wrap items-baseline gap-x-2">
        <span className="text-xs font-medium">{title}</span>
        {hint && (
          <span className="text-[10px]" style={{ color: 'var(--text-muted)' }}>
            {hint}
          </span>
        )}
      </div>
      <div className="grid grid-cols-3 gap-2">
        {RANGE_FIELDS.map((field) => (
          <NumberField
            key={field.key}
            label={`${title} ${field.label}`}
            value={range[field.key]}
            step={step}
            onValue={(v) => onRange(editRange(range, field.key, v))}
          />
        ))}
      </div>
    </div>
  );
}

export function StressConfigEditor({
  config,
  snapshot,
  onChange,
  onReset,
}: StressConfigEditorProps) {
  const [newKind, setNewKind] = useState<StressShockKind>('side_income_failure');

  const patch = (partial: Partial<StressConfig>) => onChange({ ...config, ...partial });
  const patchShock = (id: string, partial: Partial<StressShock>) =>
    patch({ shocks: config.shocks.map((s) => (s.id === id ? { ...s, ...partial } : s)) });

  const addShock = () => {
    const sameKind = config.shocks.filter((s) => s.kind === newKind).length;
    const base = STRESS_SHOCK_KIND_LABEL[newKind];
    patch({
      shocks: [
        ...config.shocks,
        createShockTemplate(newKind, snapshot, {
          id: `shock-${newKind.replaceAll('_', '-')}-${Date.now().toString(36)}`,
          label: sameKind === 0 ? base : `${base} ${sameKind + 1}`,
        }),
      ],
    });
  };

  const { assumptions } = config;
  const setAssumption = (key: keyof typeof assumptions, range: TriangularRange) => {
    const bounded =
      key === 'gapMonths'
        ? range
        : {
            min: Math.min(STRESS_PERCENT_MAX, Math.max(0, range.min)),
            mode: Math.min(STRESS_PERCENT_MAX, Math.max(0, range.mode)),
            max: Math.min(STRESS_PERCENT_MAX, Math.max(0, range.max)),
          };
    patch({ assumptions: { ...assumptions, [key]: bounded } });
  };

  return (
    <details open className="surface-subtle rounded-xl p-3 sm:p-4">
      <summary className="flex cursor-pointer items-center justify-between gap-2 text-xs font-semibold">
        <span>Asumsi dan event krisis</span>
        <button
          type="button"
          onClick={(e) => {
            e.preventDefault();
            onReset();
          }}
          className="btn-tactile inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-[11px]"
        >
          <RotateCcw size={12} aria-hidden="true" />
          Reset ke default
        </button>
      </summary>

      <div className="mt-3 grid grid-cols-1 gap-4">
        <label className="grid max-w-[220px] grid-cols-1 gap-1 text-xs font-medium">
          Jumlah iterasi (500–10.000)
          <NumberField
            label="Jumlah iterasi"
            value={config.iterations}
            step={100}
            onValue={(v) => patch({ iterations: clampInt(v, 500, 10_000) })}
          />
        </label>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <RangeRow
            title="Gaji saat ini (%)"
            hint="100 = sesuai data"
            range={assumptions.incomePct}
            onRange={(r) => setAssumption('incomePct', r)}
          />
          <RangeRow
            title="Biaya hidup (%)"
            hint="100 = sesuai data"
            range={assumptions.expensePct}
            onRange={(r) => setAssumption('expensePct', r)}
          />
          <RangeRow
            title="Gaji baru (%)"
            hint="100 = sesuai target jalur"
            range={assumptions.newSalaryPct}
            onRange={(r) => setAssumption('newSalaryPct', r)}
          />
          <RangeRow
            title="Tambahan jeda tanpa gaji (bulan)"
            hint="+/- dari rencana tiap jalur"
            range={assumptions.gapMonths}
            onRange={(r) => setAssumption('gapMonths', r)}
          />
        </div>

        <div className="grid grid-cols-1 gap-3">
          <span className="text-xs font-semibold">Event krisis</span>
          {config.shocks.length === 0 && (
            <p className="text-xs" style={{ color: 'var(--text-muted)' }}>
              Belum ada event krisis. Tanpa event krisis, hanya ketidakpastian asumsi di atas
              yang disimulasikan.
            </p>
          )}
          {config.shocks.map((shock) => {
            const unit = STRESS_SHOCK_UNIT[shock.kind];
            return (
              <fieldset
                key={shock.id}
                className="grid min-w-0 grid-cols-1 gap-2 rounded-lg border p-3"
                style={{ borderColor: 'var(--border-subtle)' }}
              >
                <legend className="px-1 text-xs font-medium">{shock.label}</legend>
                <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                  <NumberField
                    label={`Probabilitas ${shock.label} (%)`}
                    value={shock.probabilityPct}
                    onValue={(v) => patchShock(shock.id, { probabilityPct: clampInt(v, 0, 100) })}
                  />
                  <NumberField
                    label={`Bulan mulai ${shock.label} min`}
                    value={shock.startMonthMin}
                    onValue={(v) => {
                      const min = clampInt(v, 1, 60);
                      patchShock(shock.id, {
                        startMonthMin: min,
                        startMonthMax: Math.max(shock.startMonthMax, min),
                      });
                    }}
                  />
                  <NumberField
                    label={`Bulan mulai ${shock.label} maks`}
                    value={shock.startMonthMax}
                    onValue={(v) => {
                      const max = clampInt(v, 1, 60);
                      patchShock(shock.id, {
                        startMonthMax: max,
                        startMonthMin: Math.min(shock.startMonthMin, max),
                      });
                    }}
                  />
                  <button
                    type="button"
                    aria-label={`Hapus ${shock.label}`}
                    onClick={() => patch({ shocks: config.shocks.filter((s) => s.id !== shock.id) })}
                    className="btn-tactile inline-flex items-center justify-center gap-1.5 rounded-lg px-2 py-1.5 text-[11px]"
                  >
                    <Trash2 size={12} aria-hidden="true" />
                    Hapus
                  </button>
                </div>
                {shock.startMonthMax > snapshot.horizonMonths && (
                  <p className="text-[11px]" style={{ color: 'var(--status-warn)' }}>
                    Bulan mulai maksimum melebihi horizon ({snapshot.horizonMonths} bulan): bagian
                    peluang yang jatuh setelah horizon dianggap tidak terjadi.
                  </p>
                )}
                {shock.startMonthMax < snapshot.horizonMonths && (
                  <p className="text-[11px]" style={{ color: 'var(--status-warn)' }}>
                    Bulan mulai berakhir di bulan {shock.startMonthMax}, sebelum akhir horizon (
                    {snapshot.horizonMonths} bulan): event ini tidak akan muncul sesudahnya.
                  </p>
                )}
                {unit !== '' && (
                  <RangeRow
                    title={`Besaran ${shock.label} (${unit})`}
                    range={shock.magnitude}
                    onRange={(r) => patchShock(shock.id, { magnitude: r })}
                    step={shock.kind === 'unexpected_expense' ? 100_000 : 1}
                  />
                )}
              </fieldset>
            );
          })}

          {config.shocks.length < 8 && (
            <div className="flex flex-wrap items-center gap-2">
              <select
                aria-label="Jenis event krisis baru"
                value={newKind}
                onChange={(e) => setNewKind(e.target.value as StressShockKind)}
                className="field-minimal px-2 py-1.5 text-xs"
              >
                {(Object.keys(STRESS_SHOCK_KIND_LABEL) as StressShockKind[]).map((kind) => (
                  <option key={kind} value={kind}>
                    {STRESS_SHOCK_KIND_LABEL[kind]}
                  </option>
                ))}
              </select>
              <button
                type="button"
                onClick={addShock}
                className="btn-tactile inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-[11px]"
              >
                <Plus size={12} aria-hidden="true" />
                Tambah event krisis
              </button>
            </div>
          )}
        </div>
      </div>
    </details>
  );
}
