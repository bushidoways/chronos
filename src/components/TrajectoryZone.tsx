import { useMemo } from 'react';
import { motion } from 'motion/react';
import type { EChartsCoreOption } from 'echarts/core';
import { Download } from 'lucide-react';
import { formatCompactIDR, formatIDR, formatSignedIDR } from '../engine/formatters';
import { CHRONOS_ROUNDING_SPEC } from '../engine/rounding';
import { describeIncomeSchedule, simulateSeededRangeBand } from '../engine/simulation';
import { analyzeSwitchingPoints, computeSensitivityTornado } from '../engine/switching';
import { buildLedgerCsv } from '../storage/db';
import { type TrajectorySubTab, useChronosStore } from '../store/useChronosStore';
import { getScenarioColor, THEME_PALETTES } from '../theme/colors';
import { AnimatedNumber } from './AnimatedNumber';
import { EChartView } from './EChartView';
import { InfoTip } from './InfoTip';
import { StressTestPanel } from './StressTestPanel';
import { BlackboxPanel } from './BlackboxPanel';

export function TrajectoryZone() {
  const {
    workspace,
    simulations,
    theme,
    trajectorySubTab,
    setTrajectorySubTab,
    activeScenarioId,
    setActiveScenarioId,
    referenceScenarioId,
    setReferenceScenarioId,
    selectedMonth,
    setSelectedMonth,
    setIsPlaying,
    showSeededBand,
    setShowSeededBand,
    updateSnapshot,
    updateScenarioStrategy,
    showToast,
  } = useChronosStore();

  const palette = THEME_PALETTES[theme];
  const horizon = workspace.snapshot.horizonMonths;
  const emergencyTarget =
    workspace.snapshot.emergencyFundMonths * workspace.snapshot.baseMonthlyExpense;

  const activeScenario =
    workspace.scenarios.find((s) => s.id === activeScenarioId) ??
    workspace.scenarios[0];
  const refScenario =
    workspace.scenarios.find((s) => s.id === referenceScenarioId) ??
    workspace.scenarios[0];

  const activeSim = activeScenario ? simulations[activeScenario.id] : undefined;

  const seededBand = useMemo(() => {
    if (!showSeededBand || !activeScenario) return null;
    return simulateSeededRangeBand(workspace.snapshot, activeScenario, 100);
  }, [showSeededBand, workspace.snapshot, activeScenario]);

  const chartOption = useMemo<EChartsCoreOption>(() => {
    const months = Array.from({ length: horizon + 1 }, (_, i) => i);
    const xLabels = months.map((m) => (m === 0 ? 'B0' : `B${m}`));

    const baseSeries = workspace.scenarios.map((sc, idx) => {
      const sim = simulations[sc.id];
      const color = getScenarioColor(theme, sc.colorKey);
      const isSel = sc.id === activeScenario?.id;

      return {
        name: sc.name,
        type: 'line',
        smooth: 0.2,
        symbol: 'circle',
        symbolSize: isSel ? 6 : 3.5,
        showSymbol: isSel,
        data: sim ? sim.points.map((p) => p.endingBalance) : [],
        lineStyle: {
          width: isSel ? 2.6 : 1.5,
          color: color.stroke,
          opacity: isSel ? 1 : 0.72,
        },
        itemStyle: { color: color.stroke },
        areaStyle: isSel ? { color: color.softBg } : undefined,
        markLine:
          idx === 0
            ? {
                silent: true,
                symbol: 'none',
                data: [
                  {
                    yAxis: 0,
                    lineStyle: {
                      color: palette.danger,
                      type: 'dashed',
                      width: 1.2,
                    },
                    label: {
                      formatter: 'Batas Rp0',
                      color: palette.danger,
                      fontSize: 10,
                      position: 'insideStartTop',
                    },
                  },
                  ...(emergencyTarget > 0
                    ? [
                        {
                          yAxis: emergencyTarget,
                          lineStyle: {
                            color: palette.warn,
                            type: 'dotted' as const,
                            width: 1.2,
                          },
                          label: {
                            formatter: `Darurat (${formatCompactIDR(emergencyTarget)})`,
                            color: palette.warn,
                            fontSize: 10,
                            position: 'insideEndTop' as const,
                          },
                        },
                      ]
                    : []),
                  {
                    xAxis: selectedMonth,
                    lineStyle: {
                      color: palette.textPrimary,
                      type: 'solid',
                      width: 1.2,
                    },
                    label: {
                      formatter: `B${selectedMonth}`,
                      color: palette.textPrimary,
                      fontSize: 10,
                      fontWeight: 'bold',
                    },
                  },
                ],
              }
            : undefined,
      };
    });

    const bandSeries =
      showSeededBand && seededBand && activeScenario
        ? [
            {
              name: `P90 (Seed #${activeScenario.monteCarloSeed})`,
              type: 'line',
              smooth: 0.2,
              symbol: 'none',
              data: seededBand.map((b) => b.p90),
              lineStyle: { width: 1, type: 'dashed', color: palette.textMuted },
              itemStyle: { color: palette.textMuted },
            },
            {
              name: `P10 (Seed #${activeScenario.monteCarloSeed})`,
              type: 'line',
              smooth: 0.2,
              symbol: 'none',
              data: seededBand.map((b) => b.p10),
              lineStyle: { width: 1, type: 'dashed', color: palette.textMuted },
              itemStyle: { color: palette.textMuted },
            },
          ]
        : [];

    return {
      backgroundColor: 'transparent',
      animationDuration: 240,
      grid: { top: 42, right: 14, bottom: 14, left: 6, containLabel: true },
      tooltip: {
        trigger: 'axis',
        confine: true,
        backgroundColor: palette.surface,
        borderColor: palette.borderStrong,
        borderWidth: 1,
        textStyle: { color: palette.textPrimary, fontSize: 11.5 },
        formatter: (raw: Array<{ dataIndex?: number }> | { dataIndex?: number }) => {
          const items = Array.isArray(raw) ? raw : [raw];
          const m = items[0]?.dataIndex ?? 0;
          const lines = [
            `<div style="font-weight:600;margin-bottom:5px;">${
              m === 0 ? 'Bulan 0 (Awal)' : `Bulan ke-${m}`
            }</div>`,
          ];
          for (const sc of workspace.scenarios) {
            const pt = simulations[sc.id]?.points[m];
            if (!pt) continue;
            const c = getScenarioColor(theme, sc.colorKey);
            const tag = pt.isDeficit
              ? ` <span style="color:${palette.danger};font-weight:700;">[DEFISIT]</span>`
              : pt.isIntraMonthCrunch
                ? ` <span style="color:${palette.warn};">[Intra &lt; 0]</span>`
                : '';
            lines.push(
              `<div style="display:flex;justify-content:space-between;gap:10px;margin:2px 0;">
                <span><span style="display:inline-block;width:7px;height:7px;border-radius:50%;background:${c.stroke};margin-right:5px;"></span>${sc.shortCode}</span>
                <span style="font-family:monospace;font-weight:600;">${formatCompactIDR(pt.endingBalance)}${tag}</span>
              </div>`
            );
          }
          return lines.join('');
        },
      },
      legend: {
        type: 'scroll',
        top: 4,
        left: 4,
        right: 4,
        textStyle: { color: palette.textSecondary, fontSize: 11 },
      },
      xAxis: {
        type: 'category',
        data: xLabels,
        boundaryGap: false,
        axisLine: { lineStyle: { color: palette.borderSubtle } },
        axisLabel: { color: palette.textMuted, fontSize: 10.5, hideOverlap: true },
      },
      yAxis: {
        type: 'value',
        splitLine: { lineStyle: { color: palette.gridLine } },
        axisLabel: {
          color: palette.textMuted,
          fontSize: 10,
          formatter: (v: number) => formatCompactIDR(v),
        },
      },
      series: [...baseSeries, ...bandSeries],
    };
  }, [
    horizon,
    workspace.scenarios,
    simulations,
    theme,
    activeScenario,
    palette,
    emergencyTarget,
    selectedMonth,
    showSeededBand,
    seededBand,
  ]);

  const tornadoBars = useMemo(() => {
    if (!activeScenario) return [];
    return computeSensitivityTornado(workspace.snapshot, activeScenario);
  }, [workspace.snapshot, activeScenario]);

  const tornadoOption = useMemo<EChartsCoreOption>(() => {
    const baseline = tornadoBars[0]?.baselineEndingBalance ?? 0;
    const labels = [...tornadoBars].reverse().map((b) => b.label);
    const lowDeltas = [...tornadoBars]
      .reverse()
      .map((b) => b.lowEndingBalance - b.baselineEndingBalance);
    const highDeltas = [...tornadoBars]
      .reverse()
      .map((b) => b.highEndingBalance - b.baselineEndingBalance);

    return {
      backgroundColor: 'transparent',
      tooltip: {
        trigger: 'axis',
        confine: true,
        axisPointer: { type: 'shadow' },
        backgroundColor: palette.surface,
        borderColor: palette.borderStrong,
        textStyle: { color: palette.textPrimary, fontSize: 11.5 },
        formatter: (raw: Array<{ dataIndex?: number }> | { dataIndex?: number }) => {
          const items = Array.isArray(raw) ? raw : [raw];
          const idxFromTop = tornadoBars.length - 1 - (items[0]?.dataIndex ?? 0);
          const bar = tornadoBars[idxFromTop];
          if (!bar) return '';
          return `
            <div style="font-weight:700;margin-bottom:4px;">${bar.label}</div>
            <div>Basis: <b>${formatIDR(bar.baselineEndingBalance)}</b></div>
            <div style="color:${palette.danger};">Negatif (${bar.lowLabel}): <b>${formatIDR(bar.lowEndingBalance)}</b></div>
            <div style="color:${palette.safe};">Positif (${bar.highLabel}): <b>${formatIDR(bar.highEndingBalance)}</b></div>
          `;
        },
      },
      grid: { top: 24, right: 12, bottom: 14, left: 6, containLabel: true },
      xAxis: {
        type: 'value',
        splitLine: { lineStyle: { color: palette.gridLine } },
        axisLabel: {
          color: palette.textMuted,
          fontSize: 10,
          hideOverlap: true,
          formatter: (val: number) =>
            `${val >= 0 ? '+' : ''}${formatCompactIDR(val)}`,
        },
      },
      yAxis: {
        type: 'category',
        data: labels,
        axisLine: { lineStyle: { color: palette.borderSubtle } },
        axisLabel: { color: palette.textSecondary, fontSize: 10.5 },
      },
      series: [
        {
          name: 'Turun vs Basis',
          type: 'bar',
          stack: 'tornado',
          data: lowDeltas,
          itemStyle: { color: palette.danger, borderRadius: [4, 0, 0, 4] },
        },
        {
          name: 'Naik vs Basis',
          type: 'bar',
          stack: 'tornado',
          data: highDeltas,
          itemStyle: { color: palette.safe, borderRadius: [0, 4, 4, 0] },
          markLine: {
            silent: true,
            symbol: 'none',
            data: [
              {
                xAxis: 0,
                lineStyle: { color: palette.borderStrong, width: 1.2 },
                label: {
                  formatter: `Basis: ${formatCompactIDR(baseline)}`,
                  color: palette.textSecondary,
                  fontSize: 10,
                },
              },
            ],
          },
        },
      ],
    };
  }, [tornadoBars, palette]);

  const switching = useMemo(() => {
    if (!activeScenario || !refScenario) return null;
    return analyzeSwitchingPoints(workspace.snapshot, activeScenario, refScenario);
  }, [workspace.snapshot, activeScenario, refScenario]);

  const handleDownloadCsv = () => {
    if (!activeSim || !activeScenario) return;
    const csv = buildLedgerCsv(activeSim);
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `chronos-ledger-${activeScenario.shortCode.toLowerCase()}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    showToast(`File CSV ${activeScenario.shortCode} berhasil diunduh`, 'safe');
  };

  const tabs: Array<{ id: TrajectorySubTab; label: string }> = [
    { id: 'chart', label: 'Grafik' },
    { id: 'compare', label: 'Komparasi' },
    { id: 'ledger', label: 'Ledger' },
    { id: 'tornado', label: 'Sensitivitas' },
    { id: 'stress', label: 'Stress Test' },
    { id: 'blackbox', label: 'Blackbox' },
  ];

  return (
    <div className="grid grid-cols-1 gap-5 xl:grid-cols-12">
      {/* Left 8 cols: Trajectory Analysis */}
      <div
        data-tour-id="trajectory-zone"
        className="surface-card min-w-0 rounded-2xl p-4 sm:p-5 xl:col-span-8"
      >
        <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between">
          <div>
            <span
              className="font-mono-num text-[10px] uppercase tracking-widest"
              style={{ color: 'var(--text-muted)' }}
            >
              iv. Trajectory Analysis
            </span>
            <h2 className="font-editorial mt-0.5 text-2xl leading-tight">
              Proyeksi Arus Kas
            </h2>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {trajectorySubTab === 'chart' && (
              <div className="inline-flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => setShowSeededBand(!showSeededBand)}
                  aria-pressed={showSeededBand}
                  className="btn-tactile min-h-[34px] rounded-full border px-3 py-1 text-[11px] font-medium"
                  style={{
                    backgroundColor: showSeededBand
                      ? 'var(--cta-bg)'
                      : 'transparent',
                    borderColor: 'var(--border-strong)',
                    color: showSeededBand
                      ? 'var(--cta-ink)'
                      : 'var(--text-secondary)',
                  }}
                >
                  Pita Seeded
                </button>
                <InfoTip
                  align="right"
                  label="Pita Seeded"
                  title="Rentang Peluang Naik-Turun (P10–P90)"
                  body="Menampilkan batas atas dan batas bawah proyeksi jika terjadi 100 variasi naik-turun penghasilan/biaya acak menggunakan Seed cabang ini."
                />
              </div>
            )}

            <div
              className="surface-subtle grid w-full grid-cols-5 rounded-full p-0.5 sm:inline-flex sm:w-auto"
              role="tablist"
              aria-label="Mode tampilan proyeksi"
            >
              {tabs.map((item) => {
                const selected = trajectorySubTab === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    role="tab"
                    aria-selected={selected}
                    onClick={() => setTrajectorySubTab(item.id)}
                    className="relative min-h-[34px] cursor-pointer rounded-full px-2 py-1.5 text-[11px] font-medium transition-colors sm:px-3.5 sm:text-xs"
                    style={{
                      color: selected ? 'var(--cta-ink)' : 'var(--text-secondary)',
                    }}
                  >
                    {selected && (
                      <motion.span
                        layoutId="trajectory-subtab-pill"
                        transition={{ type: 'spring', stiffness: 420, damping: 32 }}
                        className="absolute inset-0 rounded-full"
                        style={{ backgroundColor: 'var(--cta-bg)' }}
                      />
                    )}
                    <span className="relative z-10 truncate">{item.label}</span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {trajectorySubTab === 'chart' && (
          <EChartView
            option={chartOption}
            height={290}
            ariaLabel="Grafik proyeksi arus kas antar skenario"
            onPointClick={({ dataIndex }) => {
              setIsPlaying(false);
              setSelectedMonth(dataIndex);
            }}
          />
        )}

        {trajectorySubTab === 'compare' && (
          <>
            {/* Mobile-native comparison cards (< sm) */}
            <div className="space-y-2.5 sm:hidden">
              {workspace.scenarios.map((sc) => {
                const sim = simulations[sc.id];
                if (!sim) return null;
                const c = getScenarioColor(theme, sc.colorKey);
                return (
                  <button
                    key={sc.id}
                    type="button"
                    onClick={() => setActiveScenarioId(sc.id)}
                    className="surface-subtle block w-full rounded-xl p-3 text-left"
                    style={{
                      borderColor:
                        sc.id === activeScenario?.id
                          ? 'var(--text-primary)'
                          : 'var(--border-subtle)',
                    }}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="flex items-center gap-2 text-xs font-semibold">
                        <span
                          className="h-2.5 w-2.5 rounded-full"
                          style={{ backgroundColor: c.stroke }}
                        />
                        {sc.name}
                      </span>
                      <span
                        className="rounded-full px-2 py-0.5 text-[10.5px] font-medium"
                        style={{
                          backgroundColor: sim.hasAnyDeficit
                            ? 'var(--status-danger-bg)'
                            : sim.hasIntraMonthCrunch || sim.monthsBelowReserveCount > 0
                              ? 'var(--status-warn-bg)'
                              : 'var(--status-safe-bg)',
                          color: sim.hasAnyDeficit
                            ? 'var(--status-danger)'
                            : sim.hasIntraMonthCrunch || sim.monthsBelowReserveCount > 0
                              ? 'var(--status-warn)'
                              : 'var(--status-safe)',
                        }}
                      >
                        {sim.hasAnyDeficit
                          ? `Defisit Bln ${sim.firstDeficitMonth}`
                          : sim.hasIntraMonthCrunch
                            ? 'Minus sebelum gajian'
                            : sim.monthsBelowReserveCount > 0
                            ? 'Reserve Breach'
                            : 'Solvent'}
                      </span>
                    </div>
                    <div className="font-mono-num mt-2 grid grid-cols-3 gap-2 text-[11px]">
                      {horizon >= 3 && (
                        <div>
                          <div style={{ color: 'var(--text-muted)' }}>Bln 3</div>
                          <div className="font-semibold">
                            {formatCompactIDR(sim.points[3]?.endingBalance ?? 0)}
                          </div>
                        </div>
                      )}
                      <div>
                        <div style={{ color: 'var(--text-muted)' }}>Bln {horizon}</div>
                        <div className="font-semibold">
                          {formatCompactIDR(sim.endingBalance)}
                        </div>
                      </div>
                      <div>
                        <div style={{ color: 'var(--text-muted)' }}>Min</div>
                        <div
                          className="font-semibold"
                          style={{
                            color:
                              sim.lowestBalance < 0
                                ? 'var(--status-danger)'
                                : 'var(--text-primary)',
                          }}
                        >
                          {formatCompactIDR(sim.lowestBalance)}
                        </div>
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>

            {/* Desktop & tablet table (sm+) */}
            <div className="hidden overflow-x-auto sm:block">
              <table className="w-full min-w-[600px] border-collapse text-left text-xs">
                <thead>
                  <tr
                    style={{
                      borderBottom: '1px solid var(--border-strong)',
                      color: 'var(--text-muted)',
                    }}
                  >
                    <th className="py-2.5 pr-3 font-medium">Timeline</th>
                    {horizon >= 3 && (
                      <th className="px-2 py-2.5 text-right font-medium">Bln 3</th>
                    )}
                    {horizon >= 6 && (
                      <th className="px-2 py-2.5 text-right font-medium">Bln 6</th>
                    )}
                    <th className="px-2 py-2.5 text-right font-medium">Saldo Akhir</th>
                    <th className="px-2 py-2.5 text-right font-medium">Min. Saldo</th>
                    <th className="py-2.5 pl-2 font-medium">Status</th>
                  </tr>
                </thead>
                <tbody className="font-mono-num">
                  {workspace.scenarios.map((sc) => {
                    const sim = simulations[sc.id];
                    if (!sim) return null;
                    const c = getScenarioColor(theme, sc.colorKey);
                    return (
                      <tr
                        key={sc.id}
                        onClick={() => setActiveScenarioId(sc.id)}
                        className="cursor-pointer transition-colors"
                        style={{
                          borderBottom: '1px solid var(--border-subtle)',
                          backgroundColor:
                            sc.id === activeScenario?.id
                              ? 'var(--bg-elevated)'
                              : 'transparent',
                        }}
                      >
                        <td className="flex items-center gap-2 py-2.5 pr-3 font-sans font-medium">
                          <span
                            className="h-2 w-2 shrink-0 rounded-full"
                            style={{ backgroundColor: c.stroke }}
                          />
                          {sc.name}
                        </td>
                        {horizon >= 3 && (
                          <td className="px-2 py-2.5 text-right">
                            {formatCompactIDR(sim.points[3]?.endingBalance ?? 0)}
                          </td>
                        )}
                        {horizon >= 6 && (
                          <td className="px-2 py-2.5 text-right">
                            {formatCompactIDR(sim.points[6]?.endingBalance ?? 0)}
                          </td>
                        )}
                        <td className="px-2 py-2.5 text-right font-semibold">
                          {formatCompactIDR(sim.endingBalance)}
                          {sim.hasAnyDeficit ? '*' : ''}
                        </td>
                        <td
                          className="px-2 py-2.5 text-right"
                          style={{
                            color:
                              sim.lowestBalance < 0
                                ? 'var(--status-danger)'
                                : 'var(--text-primary)',
                          }}
                        >
                          {formatCompactIDR(sim.lowestBalance)}
                        </td>
                        <td className="py-2.5 pl-2 font-sans">
                          {sim.hasAnyDeficit ? (
                            <span
                              className="rounded-full px-2 py-0.5 text-[11px]"
                              style={{
                                backgroundColor: 'var(--status-danger-bg)',
                                color: 'var(--status-danger)',
                              }}
                            >
                              Insolvent (Bln {sim.firstDeficitMonth})
                            </span>
                          ) : sim.hasIntraMonthCrunch || sim.monthsBelowReserveCount > 0 ? (
                            <span
                              className="rounded-full px-2 py-0.5 text-[11px]"
                              style={{
                                backgroundColor: 'var(--status-warn-bg)',
                                color: 'var(--status-warn)',
                              }}
                            >
                              {sim.hasIntraMonthCrunch ? 'Minus sebelum gajian' : 'Reserve Breach'}
                            </span>
                          ) : (
                            <span
                              className="rounded-full px-2 py-0.5 text-[11px]"
                              style={{
                                backgroundColor: 'var(--status-safe-bg)',
                                color: 'var(--status-safe)',
                              }}
                            >
                              Solvent
                            </span>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </>
        )}

        {trajectorySubTab === 'ledger' && activeSim && activeScenario && (
          <div>
            <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2 text-xs">
              <span style={{ color: 'var(--text-secondary)' }}>
                Rincian bulanan:{' '}
                <strong style={{ color: 'var(--text-primary)' }}>
                  {activeScenario.name}
                </strong>
              </span>
              <div className="flex flex-wrap items-center gap-2">
                <span
                  className="font-mono-num text-[11px]"
                  style={{ color: 'var(--text-muted)' }}
                >
                  {describeIncomeSchedule(workspace.snapshot.incomeSchedule)} ·{' '}
                  {CHRONOS_ROUNDING_SPEC.id}
                </span>
                <button
                  type="button"
                  onClick={handleDownloadCsv}
                  className="inline-flex min-h-[34px] items-center gap-1 rounded-full border px-3 py-1 text-[11px] font-medium"
                  style={{
                    borderColor: 'var(--border-strong)',
                    color: 'var(--text-primary)',
                  }}
                >
                  <Download className="h-3 w-3" />
                  <span>Ekspor CSV</span>
                </button>
              </div>
            </div>

            {/* Mobile-native ledger cards (< sm) */}
            <div className="max-h-80 space-y-2 overflow-y-auto sm:hidden">
              {activeSim.points.map((p) => (
                <button
                  key={p.month}
                  type="button"
                  onClick={() => setSelectedMonth(p.month)}
                  className="surface-subtle block w-full rounded-xl p-2.5 text-left text-xs"
                  style={{
                    backgroundColor: p.isDeficit
                      ? 'var(--status-danger-bg)'
                      : p.month === selectedMonth
                        ? 'var(--bg-elevated)'
                        : 'var(--bg-canvas)',
                    borderColor: p.isDeficit
                      ? 'var(--status-danger)'
                      : 'var(--border-subtle)',
                  }}
                >
                  <div className="flex items-center justify-between font-mono-num">
                    <span className="font-bold">Bulan {p.month}</span>
                    <span
                      className="font-semibold"
                      style={{
                        color: p.isDeficit
                          ? 'var(--status-danger)'
                          : 'var(--text-primary)',
                      }}
                    >
                      {formatIDR(p.endingBalance)}
                    </span>
                  </div>
                  <div
                    className="font-mono-num mt-1 flex flex-wrap justify-between gap-2 text-[11px]"
                    style={{ color: 'var(--text-secondary)' }}
                  >
                    <span>Masuk: {formatCompactIDR(p.totalIncome)}</span>
                    <span>Keluar: {formatCompactIDR(p.totalExpense)}</span>
                    <span
                      style={{
                        color:
                          p.netCashFlow < 0
                            ? 'var(--status-danger)'
                            : 'var(--status-safe)',
                      }}
                    >
                      Net: {formatSignedIDR(p.netCashFlow)}
                    </span>
                  </div>
                </button>
              ))}
            </div>

            {/* Desktop & tablet full ledger table (sm+) */}
            <div className="hidden max-h-72 overflow-x-auto overflow-y-auto sm:block">
              <table className="w-full min-w-[620px] border-collapse text-left text-xs">
                <thead
                  className="sticky top-0"
                  style={{
                    backgroundColor: 'var(--bg-surface)',
                    borderBottom: '1px solid var(--border-strong)',
                    color: 'var(--text-muted)',
                  }}
                >
                  <tr>
                    <th className="py-2 pr-2 font-medium">Bln</th>
                    <th className="px-2 py-2 text-right font-medium">Masuk</th>
                    <th className="px-2 py-2 text-right font-medium">Biaya</th>
                    <th className="px-2 py-2 text-right font-medium">Event</th>
                    <th className="px-2 py-2 text-right font-medium">Net</th>
                    <th className="px-2 py-2 text-right font-medium">Intra-Bln Min</th>
                    <th className="py-2 pl-2 text-right font-medium">Saldo Akhir</th>
                  </tr>
                </thead>
                <tbody className="font-mono-num">
                  {activeSim.points.map((p) => {
                    const eventNet = p.eventIncome - p.eventExpense;
                    return (
                      <tr
                        key={p.month}
                        onClick={() => setSelectedMonth(p.month)}
                        className="cursor-pointer"
                        style={{
                          borderBottom: '1px solid var(--border-subtle)',
                          backgroundColor: p.isDeficit
                            ? 'var(--status-danger-bg)'
                            : p.month === selectedMonth
                              ? 'var(--bg-elevated)'
                              : 'transparent',
                        }}
                      >
                        <td className="py-2 pr-2 font-medium">{p.month}</td>
                        <td className="px-2 py-2 text-right">
                          {formatCompactIDR(p.baseIncome)}
                        </td>
                        <td className="px-2 py-2 text-right">
                          {formatCompactIDR(p.livingExpense)}
                        </td>
                        <td className="px-2 py-2 text-right">
                          {eventNet === 0 ? '-' : formatSignedIDR(eventNet)}
                        </td>
                        <td
                          className="px-2 py-2 text-right"
                          style={{
                            color:
                              p.netCashFlow < 0
                                ? 'var(--status-danger)'
                                : 'var(--status-safe)',
                          }}
                        >
                          {formatSignedIDR(p.netCashFlow)}
                        </td>
                        <td
                          className="px-2 py-2 text-right"
                          style={{
                            color: p.isIntraMonthCrunch
                              ? 'var(--status-warn)'
                              : 'var(--text-muted)',
                          }}
                        >
                          {formatCompactIDR(p.intraMonthLowBalance)}
                        </td>
                        <td
                          className="py-2 pl-2 text-right font-semibold"
                          style={{
                            color: p.isDeficit
                              ? 'var(--status-danger)'
                              : 'var(--text-primary)',
                          }}
                        >
                          {formatIDR(p.endingBalance)}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {trajectorySubTab === 'stress' && <StressTestPanel />}

        {trajectorySubTab === 'blackbox' && <BlackboxPanel />}

        {trajectorySubTab === 'tornado' && activeScenario && (
          <div>
            <p className="mb-2 text-xs" style={{ color: 'var(--text-muted)' }}>
              Sensitivitas variabel terhadap saldo akhir <strong>{activeScenario.name}</strong> pada bulan ke-{horizon}.
            </p>
            <EChartView
              option={tornadoOption}
              height={265}
              ariaLabel="Diagram tornado sensitivitas variabel"
            />
          </div>
        )}
      </div>

      {/* Right 4 cols: v. Switching Point */}
      <div
        data-tour-id="switching-zone"
        className="surface-card min-w-0 space-y-4 rounded-2xl p-4 sm:p-5 xl:col-span-4"
      >
        <div>
          <div className="flex items-center gap-1.5">
            <span
              className="font-mono-num text-[10px] uppercase tracking-widest"
              style={{ color: 'var(--text-muted)' }}
            >
              v. Switching Point
            </span>
            <InfoTip
              align="right"
              label="Switching Point"
              title="Kapan Pilihan Aman & Impas?"
              body="Menghitung angka minimum pasti agar skenario berisiko tidak pernah minus dan kapan hasil akhirnya menyamai jalur pembanding."
            />
          </div>
          <h2 className="font-editorial mt-0.5 text-2xl leading-tight">
            Ambang Kritis
          </h2>
        </div>

        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
          <div>
            <label
              htmlFor="selTargetBranch"
              className="mb-1 block text-[11px]"
              style={{ color: 'var(--text-muted)' }}
            >
              Uji Skenario
            </label>
            <select
              id="selTargetBranch"
              value={activeScenario?.id ?? ''}
              onChange={(e) => setActiveScenarioId(e.target.value)}
              className="field-minimal text-xs"
            >
              {workspace.scenarios.map((sc) => (
                <option key={sc.id} value={sc.id}>
                  {sc.name}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label
              htmlFor="selBaselineBranch"
              className="mb-1 block text-[11px]"
              style={{ color: 'var(--text-muted)' }}
            >
              Vs Baseline
            </label>
            <select
              id="selBaselineBranch"
              value={refScenario?.id ?? ''}
              onChange={(e) => setReferenceScenarioId(e.target.value)}
              className="field-minimal text-xs"
            >
              {workspace.scenarios.map((sc) => (
                <option key={sc.id} value={sc.id}>
                  {sc.name}
                </option>
              ))}
            </select>
          </div>
        </div>

        {switching && activeScenario && refScenario && (
          <div className="space-y-2.5">
            <div className="surface-subtle space-y-1 rounded-xl p-3.5">
              <div
                className="font-mono-num text-[10px] uppercase tracking-wider"
                style={{ color: 'var(--text-muted)' }}
              >
                01 · Modal Awal Minimum (Solvent)
              </div>
              <div className="text-base font-semibold">
                <AnimatedNumber
                  value={switching.minCapitalNoDeficit}
                  formatter={formatIDR}
                />
              </div>
              <div
                className="text-xs"
                style={{
                  color:
                    switching.capitalShortfall > 0
                      ? 'var(--status-danger)'
                      : 'var(--status-safe)',
                }}
              >
                {switching.capitalShortfall > 0
                  ? `Kurang ${formatIDR(switching.capitalShortfall)} dari kas saat ini`
                  : `Kas aman (surplus ${formatIDR(
                      workspace.snapshot.initialSavings -
                        switching.minCapitalNoDeficit
                    )})`}
              </div>
              {switching.capitalShortfall > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    updateSnapshot({ initialSavings: switching.minCapitalNoDeficit });
                    showToast(
                      `Tabungan awal diuji pada ${formatIDR(switching.minCapitalNoDeficit)}`,
                      'safe'
                    );
                  }}
                  className="btn-tactile mt-1.5 inline-flex min-h-[36px] items-center rounded-full border px-3.5 py-1 text-[11px] font-medium"
                  style={{
                    backgroundColor: 'var(--cta-bg)',
                    borderColor: 'var(--cta-bg)',
                    color: 'var(--cta-ink)',
                  }}
                >
                  Uji Modal {formatCompactIDR(switching.minCapitalNoDeficit)}
                </button>
              )}
            </div>

            <div className="surface-subtle space-y-1 rounded-xl p-3.5">
              <div
                className="font-mono-num text-[10px] uppercase tracking-wider"
                style={{ color: 'var(--text-muted)' }}
              >
                02 · Gaji Break-Even vs {refScenario.shortCode}
              </div>
              <div className="font-mono-num text-base font-semibold">
                {activeScenario.id === refScenario.id
                  ? 'Pilih 2 skenario berbeda'
                  : switching.breakEvenSalary.applicable &&
                      switching.breakEvenSalary.value !== null
                    ? `${formatIDR(switching.breakEvenSalary.value)}/bln`
                    : 'Tidak ada titik temu'}
              </div>
              <div className="text-xs" style={{ color: 'var(--text-secondary)' }}>
                {switching.breakEvenSalary.reason}
              </div>
              {activeScenario.id !== refScenario.id &&
                switching.breakEvenSalary.applicable &&
                switching.breakEvenSalary.value !== null &&
                switching.breakEvenSalary.value !==
                  activeScenario.strategy.targetNewSalary && (
                  <button
                    type="button"
                    onClick={() =>
                      updateScenarioStrategy(activeScenario.id, {
                        targetNewSalary: switching.breakEvenSalary.value!,
                      })
                    }
                    className="mt-1.5 inline-flex min-h-[36px] items-center rounded-full border px-3.5 py-1 text-[11px] font-medium"
                    style={{
                      backgroundColor: 'var(--bg-surface)',
                      borderColor: 'var(--border-strong)',
                      color: 'var(--text-primary)',
                    }}
                  >
                    Terapkan Gaji Impas
                  </button>
                )}
            </div>

            <div className="surface-subtle space-y-1 rounded-xl p-3.5">
              <div
                className="font-mono-num text-[10px] uppercase tracking-wider"
                style={{ color: 'var(--text-muted)' }}
              >
                03 · Max Runway &amp; Batas Biaya
              </div>
              <div className="font-mono-num text-base font-semibold">
                {switching.maxResilientGapMonths !== null
                  ? `${switching.maxResilientGapMonths} bulan jeda`
                  : `${formatIDR(switching.maxSustainableMonthlyExpense)}/bln`}
              </div>
              <div className="text-xs" style={{ color: 'var(--text-secondary)' }}>
                Biaya hidup maks:{' '}
                <strong className="font-mono-num">
                  {formatCompactIDR(switching.maxSustainableMonthlyExpense)}/bln
                </strong>{' '}
                sebelum saldo menyentuh negatif.
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
