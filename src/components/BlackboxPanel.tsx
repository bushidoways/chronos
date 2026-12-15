import { useMemo, useState } from 'react';
import type { EChartsCoreOption } from 'echarts/core';
import { Lock, Trash2 } from 'lucide-react';
import { formatCalendarMonth, isLateLock, isMonthEnded } from '../engine/blackbox/calendar';
import { computeBlackboxMetrics, type BlackboxMetrics } from '../engine/blackbox/metrics';
import { formatCompactIDR, formatIDR, formatProbability, formatSignedIDR } from '../engine/formatters';
import { roundRupiah } from '../engine/rounding';
import { useChronosStore } from '../store/useChronosStore';
import { getScenarioColor, THEME_PALETTES } from '../theme/colors';
import type { DecisionRecord } from '../types/chronos';
import { EChartView } from './EChartView';

const MAX_ACTUAL = 1_000_000_000_000;
const NEUTRAL_BIAS = 0.005;

/** ECharts passes undefined for null points, so months without an actual must not become "RpNaN". */
export function formatTooltipAmount(value: unknown): string {
  return typeof value === 'number' && Number.isFinite(value) ? formatIDR(value) : '–';
}

/** Empty, non-numeric or negative input means "not filled", never zero. */
function parseAmount(raw: string): number | null {
  const value = Number(raw);
  if (raw.trim() === '' || !Number.isFinite(value) || value < 0) return null;
  return Math.min(MAX_ACTUAL, roundRupiah(value));
}

function biasSentence(label: 'pemasukan' | 'pengeluaran', bias: number | null): string {
  if (bias === null) return 'Tidak bisa dihitung';
  if (Math.abs(bias) < NEUTRAL_BIAS) return `Asumsi ${label} pas dengan kenyataan`;
  const pct = formatProbability(Math.abs(bias));
  return bias > 0
    ? `Asumsi ${label} ${pct} di bawah kenyataan`
    : `Asumsi ${label} ${pct} di atas kenyataan`;
}

function AmountInput({
  label,
  value,
  disabled,
  onCommit,
}: {
  label: string;
  value: number | null;
  disabled: boolean;
  onCommit: (value: number | null) => void;
}) {
  const [draft, setDraft] = useState<string | null>(null);
  const commit = () => {
    if (draft === null) return;
    const parsed = parseAmount(draft);
    setDraft(null);
    if (parsed !== value) onCommit(parsed);
  };
  return (
    <input
      type="number"
      inputMode="numeric"
      min={0}
      aria-label={label}
      title={disabled ? 'Bulan ini belum selesai' : label}
      disabled={disabled}
      value={draft ?? (value === null ? '' : String(value))}
      onChange={(e) => setDraft(e.target.value)}
      onBlur={commit}
      onKeyDown={(e) => {
        if (e.key === 'Enter') commit();
      }}
      className="field-minimal w-28 px-2 py-1 text-right font-mono-num text-xs disabled:opacity-40"
    />
  );
}

function TextField({
  label,
  value,
  maxLength,
  multiline,
  allowEmpty,
  onCommit,
}: {
  label: string;
  value: string;
  maxLength: number;
  multiline?: boolean;
  allowEmpty: boolean;
  onCommit: (value: string) => void;
}) {
  const [draft, setDraft] = useState<string | null>(null);
  const commit = () => {
    if (draft === null) return;
    const next = draft.trim();
    setDraft(null);
    if (next !== value && (allowEmpty || next.length > 0)) onCommit(next);
  };
  const common = {
    'aria-label': label,
    maxLength,
    value: draft ?? value,
    onBlur: commit,
    className: 'field-minimal w-full px-2 py-1.5 text-xs',
  };
  return multiline ? (
    <textarea {...common} rows={3} onChange={(e) => setDraft(e.target.value)} />
  ) : (
    <input {...common} type="text" onChange={(e) => setDraft(e.target.value)} />
  );
}

function SummaryCards({ metrics }: { metrics: BlackboxMetrics }) {
  const cards = [
    {
      title: 'Pengeluaran',
      sentence: biasSentence('pengeluaran', metrics.expenseBias),
      detail: metrics.expenseWape === null ? null : `Rata-rata meleset ${formatProbability(metrics.expenseWape)}`,
    },
    {
      title: 'Pemasukan',
      sentence: biasSentence('pemasukan', metrics.incomeBias),
      detail: metrics.incomeWape === null ? null : `Rata-rata meleset ${formatProbability(metrics.incomeWape)}`,
    },
    {
      title: 'Saldo',
      sentence:
        metrics.lastBalanceDelta === null
          ? 'Tidak bisa dihitung'
          : `Selisih saldo terakhir ${formatSignedIDR(metrics.lastBalanceDelta)}`,
      detail: metrics.bandCoverage
        ? `Saldo aktual di dalam pita P10–P90 di ${metrics.bandCoverage.inside} dari ${metrics.bandCoverage.total} bulan`
        : null,
    },
  ];
  return (
    <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
      {cards.map((card) => (
        <div key={card.title} className="surface-card rounded-xl p-3">
          <p className="text-[10px] uppercase tracking-widest" style={{ color: 'var(--text-muted)' }}>
            {card.title}
          </p>
          <p className="mt-1 text-sm font-medium" style={{ color: 'var(--text-primary)' }}>
            {card.sentence}
          </p>
          {card.detail && (
            <p className="mt-0.5 text-xs" style={{ color: 'var(--text-secondary)' }}>
              {card.detail}
            </p>
          )}
        </div>
      ))}
    </div>
  );
}

function DecisionView({ decision }: { decision: DecisionRecord }) {
  const { theme, updateDecisionActual, updateDecisionNotes, deleteDecision } = useChronosStore();
  const metrics = useMemo(() => computeBlackboxMetrics(decision), [decision]);
  const palette = THEME_PALETTES[theme];
  const today = new Date();
  const scenarios = decision.frozenInputs.scenarios;
  const chosen = scenarios.find((s) => s.id === decision.chosenScenarioId) ?? scenarios[0];

  const chartOption = useMemo<EChartsCoreOption>(() => {
    const labels = metrics.rows.map((r) => formatCalendarMonth(r.calendarMonth));
    const bandFor = (key: 'p10' | 'p90') =>
      metrics.rows.map((r) => decision.stressBand?.band.find((b) => b.month === r.month)?.[key] ?? null);
    const others = decision.projections
      .filter((p) => p.scenarioId !== decision.chosenScenarioId)
      .map((p) => {
        const scenario = scenarios.find((s) => s.id === p.scenarioId);
        return {
          name: scenario?.name ?? p.scenarioId,
          type: 'line',
          showSymbol: false,
          data: metrics.rows.map((r) => p.points.find((pt) => pt.month === r.month)?.endingBalance ?? null),
          lineStyle: {
            width: 1,
            opacity: 0.5,
            color: scenario ? getScenarioColor(theme, scenario.colorKey).stroke : palette.textMuted,
          },
        };
      });
    const chosenColor = getScenarioColor(theme, chosen.colorKey).stroke;
    return {
      backgroundColor: 'transparent',
      tooltip: { trigger: 'axis', confine: true, valueFormatter: formatTooltipAmount },
      legend: { bottom: 0, textStyle: { color: palette.textSecondary, fontSize: 10.5 } },
      grid: { top: 16, right: 12, bottom: 34, left: 6, containLabel: true },
      xAxis: {
        type: 'category',
        data: labels,
        axisLabel: { color: palette.textMuted, fontSize: 10, hideOverlap: true },
      },
      yAxis: {
        type: 'value',
        splitLine: { lineStyle: { color: palette.gridLine } },
        axisLabel: { color: palette.textMuted, fontSize: 10, formatter: (v: number) => formatCompactIDR(v) },
      },
      series: [
        ...(decision.stressBand
          ? [
              { name: 'P10', type: 'line', showSymbol: false, data: bandFor('p10'), lineStyle: { width: 1, type: 'dashed', color: chosenColor } },
              { name: 'P90', type: 'line', showSymbol: false, data: bandFor('p90'), lineStyle: { width: 1, type: 'dashed', color: chosenColor } },
            ]
          : []),
        ...others,
        {
          name: `Proyeksi: ${chosen.name}`,
          type: 'line',
          showSymbol: false,
          data: metrics.rows.map((r) => r.projectedBalance),
          lineStyle: { width: 2, color: chosenColor },
          itemStyle: { color: chosenColor },
        },
        {
          name: 'Aktual',
          type: 'line',
          data: metrics.rows.map((r) => r.actualBalance),
          lineStyle: { width: 2.4, color: palette.textPrimary },
          itemStyle: { color: palette.textPrimary },
        },
      ],
    };
  }, [metrics, decision, scenarios, chosen, theme, palette]);

  const handleDelete = () => {
    if (window.confirm('Hapus keputusan ini? Data aktualnya ikut terhapus.')) {
      deleteDecision(decision.id);
    }
  };

  const cell = 'px-2 py-1.5 text-right font-mono-num text-xs';
  const deltaColor = (delta: number | null) =>
    delta === null ? 'var(--text-muted)' : delta < 0 ? 'var(--status-danger)' : 'var(--text-secondary)';

  return (
    <div className="grid grid-cols-1 gap-4">
      <div className="flex flex-wrap items-center gap-2 text-xs" style={{ color: 'var(--text-secondary)' }}>
        <span>Jalur diambil: <strong style={{ color: 'var(--text-primary)' }}>{chosen.name}</strong></span>
        <span>· mulai {formatCalendarMonth(decision.startMonth)}</span>
        {isLateLock(decision.lockedAt, decision.startMonth) && (
          <span className="rounded-full px-2 py-0.5" style={{ backgroundColor: 'var(--status-warn-bg)', color: 'var(--status-warn)' }}>
            Dikunci terlambat
          </span>
        )}
        {decision.stressBand && !decision.frozenInputs.stressConfig.userEdited && (
          <span className="rounded-full border px-2 py-0.5" style={{ borderColor: 'var(--border-strong)' }}>
            Pita dari asumsi stress test default
          </span>
        )}
      </div>

      {!metrics.enoughData && (
        <p role="note" className="rounded-xl px-3 py-2 text-xs" style={{ backgroundColor: 'var(--status-warn-bg)', color: 'var(--status-warn)' }}>
          Data belum cukup untuk menyimpulkan pola (minimal 3 bulan terisi)
        </p>
      )}

      <SummaryCards metrics={metrics} />

      <EChartView option={chartOption} height={280} ariaLabel="Saldo proyeksi dibandingkan saldo aktual" />

      <div className="overflow-x-auto">
        <table className="w-full min-w-[760px] border-collapse">
          <thead>
            <tr className="text-[10px] uppercase tracking-wider" style={{ color: 'var(--text-muted)' }}>
              <th className="px-2 py-1.5 text-left">Bulan</th>
              <th className={cell}>Pemasukan proyeksi</th>
              <th className={cell}>Pemasukan aktual</th>
              <th className={cell}>Pengeluaran proyeksi</th>
              <th className={cell}>Pengeluaran aktual</th>
              <th className={cell}>Saldo proyeksi</th>
              <th className={cell}>Saldo aktual</th>
              <th className={cell}>Selisih</th>
            </tr>
          </thead>
          <tbody>
            {metrics.rows.map((row) => {
              const label = formatCalendarMonth(row.calendarMonth);
              const locked = !isMonthEnded(decision.startMonth, row.month, today);
              return (
                <tr key={row.month} className="border-t" style={{ borderColor: 'var(--border-subtle)', color: 'var(--text-primary)' }}>
                  <td className="px-2 py-1.5 text-xs">{label}</td>
                  <td className={cell}>{formatIDR(row.projectedIncome)}</td>
                  <td className={cell}>
                    <AmountInput
                      label={`Pemasukan aktual ${label}`}
                      value={row.actualIncome}
                      disabled={locked}
                      onCommit={(income) => updateDecisionActual(decision.id, row.month, { income })}
                    />
                  </td>
                  <td className={cell}>{formatIDR(row.projectedExpense)}</td>
                  <td className={cell}>
                    <AmountInput
                      label={`Pengeluaran aktual ${label}`}
                      value={row.actualExpense}
                      disabled={locked}
                      onCommit={(expense) => updateDecisionActual(decision.id, row.month, { expense })}
                    />
                  </td>
                  <td className={cell}>{formatIDR(row.projectedBalance)}</td>
                  <td className={cell}>{row.actualBalance === null ? '–' : formatIDR(row.actualBalance)}</td>
                  <td className={cell} style={{ color: deltaColor(row.balanceDelta) }}>
                    {row.balanceDelta === null ? '–' : formatSignedIDR(row.balanceDelta)}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <label className="block">
          <span className="mb-1 block text-[11px] font-medium" style={{ color: 'var(--text-secondary)' }}>Judul keputusan</span>
          <TextField
            label="Judul keputusan"
            value={decision.title}
            maxLength={100}
            allowEmpty={false}
            onCommit={(title) => updateDecisionNotes(decision.id, { title })}
          />
          <span className="mt-2 block text-[11px] font-medium" style={{ color: 'var(--text-secondary)' }}>Alasan saat dikunci</span>
          <p className="mt-1 text-xs" style={{ color: 'var(--text-primary)' }}>
            {decision.reasoning || 'Tidak ada alasan yang dicatat.'}
          </p>
        </label>
        <label className="block">
          <span className="mb-1 block text-[11px] font-medium" style={{ color: 'var(--text-secondary)' }}>Catatan pelajaran</span>
          <TextField
            label="Catatan pelajaran"
            value={decision.lessons}
            maxLength={2000}
            multiline
            allowEmpty
            onCommit={(lessons) => updateDecisionNotes(decision.id, { lessons })}
          />
        </label>
      </div>

      <div className="flex justify-end">
        <button
          type="button"
          onClick={handleDelete}
          className="btn-tactile inline-flex min-h-[34px] items-center gap-1.5 rounded-full border px-3 text-xs"
          style={{ borderColor: 'var(--border-strong)', color: 'var(--status-danger)' }}
        >
          <Trash2 className="h-3.5 w-3.5" />
          <span>Hapus keputusan</span>
        </button>
      </div>
    </div>
  );
}

export function BlackboxPanel() {
  const { workspace, setLockDecisionOpen } = useChronosStore();
  const decisions = workspace.decisions ?? [];
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const selected = decisions.find((d) => d.id === selectedId) ?? decisions[decisions.length - 1];

  if (!selected) {
    return (
      <div className="flex flex-col items-start gap-3 py-6">
        <p className="text-sm" style={{ color: 'var(--text-primary)' }}>Belum ada keputusan yang dikunci.</p>
        <p className="max-w-prose text-xs" style={{ color: 'var(--text-secondary)' }}>
          Kunci keputusan untuk membekukan proyeksi hari ini, lalu isi pemasukan dan pengeluaran aktual
          setiap bulan untuk melihat asumsi mana yang meleset.
        </p>
        <button
          type="button"
          onClick={() => setLockDecisionOpen(true)}
          className="btn-tactile inline-flex min-h-[36px] items-center gap-1.5 rounded-full px-4 text-xs font-medium"
          style={{ backgroundColor: 'var(--cta-bg)', color: 'var(--cta-ink)' }}
        >
          <Lock className="h-3.5 w-3.5" />
          <span>Kunci keputusan</span>
        </button>
      </div>
    );
  }

  return (
    <div className="grid grid-cols-1 gap-3">
      {decisions.length > 1 && (
        <label className="flex items-center gap-2 text-xs" style={{ color: 'var(--text-secondary)' }}>
          <span>Keputusan</span>
          <select
            value={selected.id}
            onChange={(e) => setSelectedId(e.target.value)}
            className="field-minimal px-2 py-1.5 text-xs"
          >
            {decisions.map((d) => (
              <option key={d.id} value={d.id}>
                {d.title}
                {isLateLock(d.lockedAt, d.startMonth) ? ' (dikunci terlambat)' : ''}
              </option>
            ))}
          </select>
        </label>
      )}
      <DecisionView key={selected.id} decision={selected} />
    </div>
  );
}
