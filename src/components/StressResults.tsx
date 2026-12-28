import { useMemo } from 'react';
import type { EChartsCoreOption } from 'echarts/core';
import { formatCompactIDR, formatIDR, formatProbability } from '../engine/formatters';
import type { StressStatus } from '../hooks/useStressTest';
import type { ChronosTheme } from '../store/useChronosStore';
import { getScenarioColor, THEME_PALETTES } from '../theme/colors';
import type { StressTestResult, TimelineScenario } from '../types/chronos';
import { EChartView } from './EChartView';

interface StressResultsProps {
  results: Record<string, StressTestResult>;
  scenarios: TimelineScenario[];
  activeScenarioId: string;
  status: StressStatus;
  error: string | null;
  horizonMonths: number;
  isDefaultAssumptions: boolean;
  theme: ChronosTheme;
}

function StatCard({
  label,
  value,
  note,
  testId,
  title,
}: {
  label: string;
  value: string;
  note?: string;
  testId?: string;
  title?: string;
}) {
  return (
    <div className="surface-subtle rounded-xl p-3">
      <div className="text-[10px] uppercase tracking-widest" style={{ color: 'var(--text-muted)' }}>
        {label}
      </div>
      <div data-testid={testId} title={title} className="font-mono-num mt-1 text-xl">
        {value}
      </div>
      {note && (
        <div className="mt-0.5 text-[11px]" style={{ color: 'var(--text-secondary)' }}>
          {note}
        </div>
      )}
    </div>
  );
}

export function StressResults({
  results,
  scenarios,
  activeScenarioId,
  status,
  error,
  horizonMonths,
  isDefaultAssumptions,
  theme,
}: StressResultsProps) {
  const palette = THEME_PALETTES[theme];
  const active = results[activeScenarioId];
  const activeScenario = scenarios.find((s) => s.id === activeScenarioId) ?? scenarios[0];

  const compareOption = useMemo<EChartsCoreOption>(() => {
    const rows = scenarios.filter((s) => results[s.id]);
    return {
      backgroundColor: 'transparent',
      tooltip: { trigger: 'axis', confine: true, axisPointer: { type: 'shadow' } },
      grid: { top: 12, right: 12, bottom: 8, left: 6, containLabel: true },
      xAxis: {
        type: 'category',
        data: rows.map((s) => s.shortCode),
        axisLabel: { color: palette.textSecondary, fontSize: 11 },
      },
      yAxis: {
        type: 'value',
        min: 0,
        max: 100,
        axisLabel: { color: palette.textMuted, fontSize: 10, formatter: '{value}%' },
        splitLine: { lineStyle: { color: palette.gridLine } },
      },
      series: [
        {
          name: 'Probabilitas defisit (%)',
          type: 'bar',
          data: rows.map((s) => ({
            value: Math.round(results[s.id].deficitProbability * 1000) / 10,
            itemStyle: {
              color: getScenarioColor(theme, s.colorKey).stroke,
              opacity: s.id === activeScenarioId ? 1 : 0.55,
              borderRadius: [4, 4, 0, 0],
            },
          })),
        },
      ],
    };
  }, [results, scenarios, activeScenarioId, palette, theme]);

  const fanOption = useMemo<EChartsCoreOption>(() => {
    const band = active?.band ?? [];
    const labels = band.map((p) => (p.month === 0 ? 'B0' : `B${p.month}`));
    const line = (name: string, key: 'p10' | 'p50' | 'p90', dashed: boolean) => ({
      name,
      type: 'line',
      showSymbol: false,
      data: band.map((p) => p[key]),
      lineStyle: {
        width: key === 'p50' ? 2.4 : 1.4,
        type: dashed ? 'dashed' : 'solid',
        color: activeScenario
          ? getScenarioColor(theme, activeScenario.colorKey).stroke
          : palette.accent,
      },
      itemStyle: { color: palette.accent },
    });
    return {
      backgroundColor: 'transparent',
      tooltip: {
        trigger: 'axis',
        confine: true,
        valueFormatter: (v: number) => formatIDR(v),
      },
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
        {
          ...line('P50 (median)', 'p50', false),
          markLine: {
            silent: true,
            symbol: 'none',
            data: [{ yAxis: 0, lineStyle: { color: palette.danger, width: 1 } }],
            label: { show: false },
          },
        },
        line('P10 (skenario buruk)', 'p10', true),
        line('P90 (skenario baik)', 'p90', true),
      ],
    };
  }, [active, activeScenario, palette, theme]);

  const histogramOption = useMemo<EChartsCoreOption>(
    () => ({
      backgroundColor: 'transparent',
      tooltip: { trigger: 'axis', confine: true, axisPointer: { type: 'shadow' } },
      grid: { top: 12, right: 12, bottom: 8, left: 6, containLabel: true },
      xAxis: {
        type: 'category',
        data: (active?.firstDeficitHistogram ?? []).map((h) => `B${h.month}`),
        axisLabel: { color: palette.textMuted, fontSize: 10, hideOverlap: true },
      },
      yAxis: {
        type: 'value',
        minInterval: 1,
        axisLabel: { color: palette.textMuted, fontSize: 10 },
        splitLine: { lineStyle: { color: palette.gridLine } },
      },
      series: [
        {
          name: 'Iterasi defisit pertama kali',
          type: 'bar',
          data: (active?.firstDeficitHistogram ?? []).map((h) => h.count),
          itemStyle: { color: palette.danger, borderRadius: [3, 3, 0, 0] },
        },
      ],
    }),
    [active, palette]
  );

  return (
    <div className="grid grid-cols-1 gap-4">
      {isDefaultAssumptions && (
        <div
          role="note"
          className="rounded-xl px-3 py-2 text-xs"
          style={{ backgroundColor: 'var(--status-warn-bg)', color: 'var(--status-warn)' }}
        >
          <strong>Hasil eksploratif: asumsi masih default.</strong> Angka di bawah memakai rentang
          bawaan, bukan data kamu. Ubah asumsi dan event krisis sampai sesuai kondisimu.
        </div>
      )}

      {status === 'running' && (
        <p role="status" className="text-xs" style={{ color: 'var(--text-muted)' }}>
          Menghitung simulasi…
        </p>
      )}
      {status === 'error' && (
        <p role="alert" className="text-xs" style={{ color: 'var(--status-danger)' }}>
          Simulasi gagal: {error ?? 'terjadi kesalahan yang tidak diketahui'}.
        </p>
      )}

      {Object.keys(results).length > 0 && (
        <div>
          <h3 className="mb-1 text-xs font-semibold">Probabilitas defisit tiap jalur</h3>
          <EChartView
            option={compareOption}
            height={170}
            ariaLabel="Perbandingan probabilitas defisit antar skenario"
          />
          <ul data-testid="stress-compare-list" className="mt-2 grid grid-cols-1 gap-1 text-xs">
            {scenarios.map((s) => {
              const r = results[s.id];
              if (!r) return null;
              return (
                <li
                  key={s.id}
                  data-testid="stress-compare-row"
                  className="flex flex-wrap items-baseline justify-between gap-2"
                >
                  <span>
                    <span className="font-mono-num font-semibold">{s.shortCode}</span> · {s.name}
                  </span>
                  <span className="font-mono-num">
                    {formatProbability(r.deficitProbability)} ± {formatProbability(r.deficitMarginOfError)}
                  </span>
                </li>
              );
            })}
          </ul>
        </div>
      )}

      {active && activeScenario && (
        <>
          <h3 className="text-xs font-semibold">
            Jalur {activeScenario.shortCode}: {activeScenario.name} ({active.iterations.toLocaleString('id-ID')} iterasi, seed #{active.seed})
          </h3>
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <StatCard
              label="Probabilitas defisit"
              testId="deficit-probability"
              value={formatProbability(active.deficitProbability)}
              note={`± ${formatProbability(active.deficitMarginOfError)} (galat simulasi)`}
            />
            <StatCard
              label="Akhir di bawah dana darurat"
              value={formatProbability(active.belowReserveProbability)}
              note="saldo bulan terakhir di bawah target atau defisit"
            />
            <StatCard
              label="Tambahan kas awal"
              value={formatCompactIDR(active.extraBufferFor5Pct)}
              title={formatIDR(active.extraBufferFor5Pct)}
              note="agar risiko defisit ≤ 5%"
            />
            <StatCard
              label="Daya tahan (bulan)"
              value={
                active.runwayPercentiles
                  ? `${active.runwayPercentiles.p10}–${active.runwayPercentiles.p90}`
                  : '—'
              }
              note={
                active.runwayPercentiles
                  ? `median bulan ke-${active.runwayPercentiles.p50}, di iterasi yang defisit`
                  : 'tidak ada iterasi yang defisit'
              }
            />
          </div>

          <div>
            <h3 className="mb-1 text-xs font-semibold">Rentang saldo akhir bulan P10 / P50 / P90</h3>
            <EChartView
              option={fanOption}
              height={260}
              ariaLabel="Rentang saldo P10 P50 P90 hasil stress test"
            />
          </div>

          {active.runwayPercentiles && (
            <div>
              <h3 className="mb-1 text-xs font-semibold">
                Kapan defisit pertama terjadi (bulan 1–{horizonMonths})
              </h3>
              <EChartView
                option={histogramOption}
                height={170}
                ariaLabel="Histogram bulan defisit pertama"
              />
            </div>
          )}
        </>
      )}

      <p className="text-[11px] leading-relaxed" style={{ color: 'var(--text-muted)' }}>
        Defisit dihitung juga kalau saldo minus di tengah bulan sebelum gaji masuk, bukan cuma di
        akhir bulan. Hasil ini bersyarat pada asumsi yang kamu masukkan, bukan prediksi. Variabel disampel
        independen dengan distribusi segitiga, dan peristiwa ekstrem di luar rentangmu tidak ikut
        dihitung.
      </p>
    </div>
  );
}
