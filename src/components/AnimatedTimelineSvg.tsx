import { useEffect } from 'react';
import { ChevronLeft, ChevronRight, Pause, Play } from 'lucide-react';
import { ownStartMonth } from '../engine/branching';
import {
  formatCompactIDR,
  formatIDR,
  formatMonthLabel,
  formatSignedIDR,
} from '../engine/formatters';
import { describeIncomeSchedule } from '../engine/simulation';
import { useChronosStore } from '../store/useChronosStore';
import { getScenarioColor, THEME_PALETTES } from '../theme/colors';
import type { MonthlySimulationPoint, TimelineScenario } from '../types/chronos';
import { AnimatedNumber } from './AnimatedNumber';
import { InfoTip } from './InfoTip';
import { SpotlightCard } from './SpotlightCard';

interface BranchSparklineProps {
  points: MonthlySimulationPoint[];
  selectedMonth: number;
  strokeColor: string;
  dangerColor: string;
  borderColor: string;
  surfaceColor: string;
}

function BranchSparkline({
  points,
  selectedMonth,
  strokeColor,
  dangerColor,
  borderColor,
  surfaceColor,
}: BranchSparklineProps) {
  if (points.length < 2) return null;
  const w = 78;
  const h = 24;
  const padY = 3;
  const balances = points.map((p) => p.endingBalance);
  const minBal = Math.min(0, ...balances);
  const maxBal = Math.max(1, ...balances);
  const span = Math.max(1, maxBal - minBal);

  const mapX = (idx: number) => (idx / (points.length - 1)) * (w - 6) + 3;
  const mapY = (val: number) => h - padY - ((val - minBal) / span) * (h - padY * 2);

  const polyPoints = points.map((p, idx) => `${mapX(idx).toFixed(1)},${mapY(p.endingBalance).toFixed(1)}`).join(' ');
  const zeroY = mapY(0);
  const cursorIdx = Math.min(points.length - 1, Math.max(0, selectedMonth));
  const cursorPt = points[cursorIdx];

  return (
    <svg
      width={w}
      height={h}
      viewBox={`0 0 ${w} ${h}`}
      aria-hidden="true"
      className="shrink-0 overflow-visible"
    >
      {minBal < 0 && (
        <line
          x1={2}
          y1={zeroY}
          x2={w - 2}
          y2={zeroY}
          stroke={dangerColor}
          strokeWidth={0.9}
          strokeDasharray="2 2"
          opacity={0.55}
        />
      )}
      <line
        x1={2}
        y1={h - 1}
        x2={w - 2}
        y2={h - 1}
        stroke={borderColor}
        strokeWidth={0.6}
        opacity={0.45}
      />
      <polyline
        fill="none"
        stroke={strokeColor}
        strokeWidth={1.65}
        strokeLinecap="round"
        strokeLinejoin="round"
        points={polyPoints}
      />
      <circle
        cx={mapX(cursorIdx)}
        cy={mapY(cursorPt.endingBalance)}
        r={2.8}
        fill={cursorPt.isDeficit ? dangerColor : strokeColor}
        stroke={surfaceColor}
        strokeWidth={1.2}
      />
    </svg>
  );
}

/** Row of the path a fork leaves from, or -1 when it starts at the decision point. */
function forkParentRow(scenarios: TimelineScenario[], branch: TimelineScenario): number {
  if (ownStartMonth(branch) <= 1) return -1;
  return scenarios.findIndex((s) => s.id === branch.parentId);
}

/** Leaves the parent's row at the last shared month and settles on the branch's own row. */
function forkPath(fromX: number, fromY: number, toY: number, endX: number, curve: number): string {
  const settleX = Math.min(endX, fromX + curve);
  const midX = (fromX + settleX) / 2;
  return `M ${fromX} ${fromY} C ${midX} ${fromY}, ${midX} ${toY}, ${settleX} ${toY} L ${endX} ${toY}`;
}

interface AnimatedTimelineSvgProps {
  onOpenNewBranch: () => void;
  onOpenForkBranch: (parentId: string, month: number) => void;
}

export function AnimatedTimelineSvg({
  onOpenNewBranch,
  onOpenForkBranch,
}: AnimatedTimelineSvgProps) {
  const {
    workspace,
    simulations,
    theme,
    activeScenarioId,
    setActiveScenarioId,
    selectedMonth,
    setSelectedMonth,
    isPlaying,
    setIsPlaying,
  } = useChronosStore();

  const palette = THEME_PALETTES[theme];
  const scenarios = workspace.scenarios;
  const horizon = workspace.snapshot.horizonMonths;

  useEffect(() => {
    if (!isPlaying) return;
    const timer = window.setInterval(() => {
      const current = useChronosStore.getState().selectedMonth;
      const max = useChronosStore.getState().workspace.snapshot.horizonMonths;
      if (current >= max) {
        useChronosStore.getState().setIsPlaying(false);
      } else {
        useChronosStore.getState().setSelectedMonth(current + 1);
      }
    }, 650);
    return () => window.clearInterval(timer);
  }, [isPlaying]);

  const count = scenarios.length;

  // Desktop Panoramic SVG coordinates (880px)
  const rowH = 54;
  const padTop = 30;
  const svgHeight = Math.max(165, padTop * 2 + (count - 1) * rowH + 24);
  const originX = 76;
  const originY = svgHeight / 2;
  const splitX = 200;
  const startLineX = 315;
  const endX = 708;

  const xForMonth = (m: number) => {
    if (m <= 0) return originX;
    const t = Math.min(1, m / Math.max(1, horizon));
    return startLineX + t * (endX - startLineX);
  };

  const milestones = [
    { label: 'PRESENT', x: originX },
    { label: 'DECISION', x: splitX },
    ...(horizon >= 3 ? [{ label: 'BLN 3', x: xForMonth(3) }] : []),
    ...(horizon >= 6 && horizon !== 6 ? [{ label: 'BLN 6', x: xForMonth(6) }] : []),
    { label: `BLN ${horizon}`, x: endX },
  ];

  const cursorX = selectedMonth === 0 ? originX : xForMonth(selectedMonth);

  // Mobile Compact SVG coordinates (360px wide — zero horizontal overflow on all phones!)
  const mRowH = 44;
  const mPadTop = 26;
  const mSvgHeight = Math.max(148, mPadTop * 2 + (count - 1) * mRowH + 18);
  const mOriginX = 22;
  const mOriginY = mSvgHeight / 2;
  const mSplitX = 68;
  const mStartX = 116;
  const mEndX = 248;
  const mXForMonth = (m: number) => {
    if (m <= 0) return mOriginX;
    const t = Math.min(1, m / Math.max(1, horizon));
    return mStartX + t * (mEndX - mStartX);
  };
  const rowY = (idx: number) => (count === 1 ? originY : padTop + 12 + idx * rowH);
  const mRowY = (idx: number) => (count === 1 ? mOriginY : mPadTop + 10 + idx * mRowH);
  const mCursorX = selectedMonth === 0 ? mOriginX : mXForMonth(selectedMonth);

  const activeScenario =
    scenarios.find((s) => s.id === activeScenarioId) ?? scenarios[0];
  const activeSim = activeScenario ? simulations[activeScenario.id] : undefined;
  const activeMonthPoint =
    activeSim?.points[selectedMonth] ?? activeSim?.points[activeSim.points.length - 1];

  return (
    <div data-tour-id="timeline-map" className="surface-card overflow-hidden rounded-2xl">
      {/* Header */}
      <div
        className="flex flex-wrap items-center justify-between gap-3 px-4 py-4 sm:px-5"
        style={{ borderBottom: '1px solid var(--border-subtle)' }}
      >
        <div>
          <div className="flex items-center gap-1.5">
            <span
              className="font-mono-num text-[10px] uppercase tracking-widest"
              style={{ color: 'var(--text-muted)' }}
            >
              iii. Parallel Time Explorer
            </span>
            <InfoTip
              label="Peta Percabangan"
              title="Membandingkan Masa Depan Sekaligus"
              body="Setiap garis mewakili satu pilihan hidup dari titik hari ini. Klik kartu di bawah atau geser pemindai waktu untuk memeriksa saldo tiap bulan."
            />
          </div>
          <h2 className="font-editorial mt-0.5 text-2xl leading-tight">
            Peta Percabangan Masa Depan
          </h2>
          <span
            className="surface-subtle font-mono-num mt-1.5 inline-flex items-center rounded-full px-2.5 py-0.5 text-[10.5px] sm:hidden"
            style={{ color: 'var(--text-secondary)' }}
          >
            {describeIncomeSchedule(workspace.snapshot.incomeSchedule)}
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <span
            className="surface-subtle font-mono-num hidden items-center rounded-full px-3 py-1 text-[11px] sm:inline-flex"
            style={{ color: 'var(--text-secondary)' }}
          >
            Masuk: {describeIncomeSchedule(workspace.snapshot.incomeSchedule)}
          </span>
          <button
            type="button"
            disabled={scenarios.length >= 6}
            onClick={onOpenNewBranch}
            className="inline-flex min-h-[40px] items-center justify-center rounded-full border px-4 text-xs font-medium disabled:opacity-40"
            style={{
              backgroundColor: 'var(--cta-bg)',
              borderColor: 'var(--cta-bg)',
              color: 'var(--cta-ink)',
            }}
          >
            + Cabang Baru
          </button>
        </div>
      </div>

      {/* Atlas Dot Field + Dual-Viewport Vector SVG Trajectory Map */}
      <div className="atlas-field space-y-4 px-3.5 pb-4 pt-4 sm:px-5 sm:pb-5">
        {/* Mobile-native SVG (0 horizontal scroll, readable labels on 320px-639px phones) */}
        <div className="block w-full sm:hidden">
          <svg
            className="block w-full"
            viewBox={`0 0 360 ${mSvgHeight}`}
            role="img"
            aria-label="Visualisasi ringkas percabangan timeline paralel"
          >
            {[
              { label: 'B0', x: mOriginX },
              ...(horizon >= 3 ? [{ label: 'B3', x: mXForMonth(3) }] : []),
              { label: `B${horizon}`, x: mEndX },
            ].map((m) => (
              <g key={m.label}>
                <line
                  x1={m.x}
                  y1={16}
                  x2={m.x}
                  y2={mSvgHeight - 10}
                  stroke={palette.borderStrong}
                  strokeWidth={1}
                  strokeDasharray="2 3"
                  opacity={0.55}
                />
                <text
                  x={m.x}
                  y={10}
                  textAnchor="middle"
                  fill={palette.textMuted}
                  fontFamily="JetBrains Mono, monospace"
                  fontSize="9"
                >
                  {m.label}
                </text>
              </g>
            ))}

            <line
              x1={mCursorX}
              y1={16}
              x2={mCursorX}
              y2={mSvgHeight - 6}
              stroke={palette.textPrimary}
              strokeWidth={1.2}
              opacity={0.45}
            />

            <line
              x1={mOriginX}
              y1={mOriginY}
              x2={mSplitX}
              y2={mOriginY}
              stroke={palette.textPrimary}
              strokeWidth={1.8}
            />

            {scenarios.map((branch, idx) => {
              const sim = simulations[branch.id];
              if (!sim) return null;
              const color = getScenarioColor(theme, branch.colorKey);
              const y = mRowY(idx);
              const isSel = branch.id === activeScenarioId;

              const parentRow = forkParentRow(scenarios, branch);
              const firstOwnMonth = parentRow >= 0 ? ownStartMonth(branch) : 1;
              const pathD =
                parentRow >= 0
                  ? forkPath(mXForMonth(firstOwnMonth - 1), mRowY(parentRow), y, mEndX, 14)
                  : `M ${mSplitX} ${mOriginY} C ${mSplitX + 22} ${mOriginY}, ${mSplitX + 26} ${y}, ${mStartX} ${y} L ${mEndX} ${y}`;

              return (
                <g key={branch.id}>
                  <path
                    d={pathD}
                    fill="none"
                    stroke={color.stroke}
                    strokeWidth={isSel ? 2.5 : 1.4}
                    opacity={isSel ? 0.95 : 0.45}
                  />
                  {isSel && (
                    <path
                      d={pathD}
                      fill="none"
                      stroke={palette.surface}
                      strokeWidth={1.25}
                      className="flow-path-active"
                      opacity={0.85}
                    />
                  )}
                  <circle
                    cx={mEndX}
                    cy={y}
                    r={isSel ? 4.5 : 3.5}
                    fill={sim.hasAnyDeficit ? palette.danger : color.stroke}
                    stroke={palette.surface}
                    strokeWidth={1.5}
                  />
                  {selectedMonth >= firstOwnMonth && sim.points[selectedMonth] && (
                    <circle
                      cx={mCursorX}
                      cy={y}
                      r={isSel ? 4 : 2.8}
                      fill={
                        sim.points[selectedMonth].isDeficit
                          ? palette.danger
                          : palette.textPrimary
                      }
                      stroke={palette.surface}
                      strokeWidth={1.2}
                    />
                  )}
                  <g
                    onClick={() => setActiveScenarioId(branch.id)}
                    style={{ cursor: 'pointer' }}
                  >
                    <rect
                      x={mEndX + 8}
                      y={y - 14}
                      width={96}
                      height={28}
                      rx={7}
                      fill={palette.surface}
                      stroke={isSel ? palette.textPrimary : palette.borderStrong}
                      strokeWidth={isSel ? 1.4 : 1}
                    />
                    <text
                      x={mEndX + 15}
                      y={y - 1.5}
                      fill={palette.textPrimary}
                      fontFamily="Inter, sans-serif"
                      fontSize="9.5"
                      fontWeight={isSel ? '600' : '500'}
                    >
                      {branch.shortCode}: {branch.name.replace(/^(Jalur )?[A-Z]:\s*/i, '').slice(0, 11)}
                    </text>
                    <text
                      x={mEndX + 15}
                      y={y + 10}
                      fill={sim.hasAnyDeficit ? palette.danger : palette.textMuted}
                      fontFamily="JetBrains Mono, monospace"
                      fontSize="9"
                    >
                      {formatCompactIDR(sim.endingBalance)}
                      {sim.hasAnyDeficit ? '*' : ''}
                    </text>
                  </g>
                </g>
              );
            })}

            <circle cx={mOriginX} cy={mOriginY} r={5} fill={palette.textPrimary} />
            <circle
              cx={mSplitX}
              cy={mOriginY}
              r={4}
              fill={palette.surface}
              stroke={palette.textPrimary}
              strokeWidth={1.8}
            />
          </svg>
        </div>

        {/* Tablet & Desktop Panoramic SVG */}
        <div className="hidden w-full overflow-x-auto sm:block">
          <svg
            className="block w-full min-w-[580px]"
            viewBox={`0 0 880 ${svgHeight}`}
            role="img"
            aria-label="Visualisasi percabangan timeline paralel"
          >
            {milestones.map((m) => (
              <g key={m.label}>
                <line
                  x1={m.x}
                  y1={18}
                  x2={m.x}
                  y2={svgHeight - 14}
                  stroke={palette.borderStrong}
                  strokeWidth={1}
                  strokeDasharray="2 4"
                  opacity={0.55}
                />
                <text
                  x={m.x}
                  y={12}
                  textAnchor="middle"
                  fill={palette.textMuted}
                  fontFamily="JetBrains Mono, monospace"
                  fontSize="9.5"
                >
                  {m.label}
                </text>
              </g>
            ))}

            {/* Live Temporal Scrubber Cursor */}
            <g>
              <line
                x1={cursorX}
                y1={18}
                x2={cursorX}
                y2={svgHeight - 8}
                stroke={palette.textPrimary}
                strokeWidth={1.25}
                opacity={0.45}
              />
              <rect
                x={cursorX - 20}
                y={svgHeight - 16}
                width={40}
                height={14}
                rx={7}
                fill={palette.textPrimary}
              />
              <text
                x={cursorX}
                y={svgHeight - 6.5}
                textAnchor="middle"
                fill={palette.surface}
                fontFamily="JetBrains Mono, monospace"
                fontSize="8.5"
                fontWeight="600"
              >
                B{selectedMonth}
              </text>
            </g>

            {/* Root Spine */}
            <line
              x1={originX}
              y1={originY}
              x2={splitX}
              y2={originY}
              stroke={palette.textPrimary}
              strokeWidth={2}
            />

            {scenarios.map((branch, idx) => {
              const sim = simulations[branch.id];
              if (!sim) return null;
              const color = getScenarioColor(theme, branch.colorKey);
              const y = rowY(idx);
              const isSel = branch.id === activeScenarioId;

              const cp1x = splitX + 65;
              const cp2x = splitX + 95;
              const parentRow = forkParentRow(scenarios, branch);
              const firstOwnMonth = parentRow >= 0 ? ownStartMonth(branch) : 1;
              const pathD =
                parentRow >= 0
                  ? forkPath(xForMonth(firstOwnMonth - 1), rowY(parentRow), y, endX, 30)
                  : `M ${splitX} ${originY} C ${cp1x} ${originY}, ${cp2x} ${y}, ${startLineX} ${y} L ${endX} ${y}`;

              const dotMonths = Array.from(
                new Set([
                  ...(horizon >= 3 ? [3] : []),
                  ...(horizon >= 6 ? [6] : []),
                  horizon,
                ])
              ).filter((dm) => dm >= firstOwnMonth);

              return (
                <g key={branch.id}>
                  <path
                    d={pathD}
                    fill="none"
                    stroke={color.stroke}
                    strokeWidth={isSel ? 2.8 : 1.5}
                    opacity={isSel ? 0.95 : 0.42}
                  />
                  {isSel && (
                    <path
                      d={pathD}
                      fill="none"
                      stroke={palette.surface}
                      strokeWidth={1.5}
                      className="flow-path-active"
                      opacity={0.85}
                    />
                  )}

                  {dotMonths.map((dm, dIdx) => {
                    const pt = sim.points[dm];
                    if (!pt) return null;
                    const dx = xForMonth(dm);
                    const fillCol = pt.isDeficit ? palette.danger : color.stroke;
                    return (
                      <g key={dm}>
                        {isSel && dIdx === dotMonths.length - 1 && (
                          <circle
                            cx={dx}
                            cy={y}
                            r={8}
                            fill={fillCol}
                            opacity={0.22}
                            className="node-pulse"
                          />
                        )}
                        <circle
                          cx={dx}
                          cy={y}
                          r={isSel ? 5 : 3.5}
                          fill={fillCol}
                          stroke={palette.surface}
                          strokeWidth={1.5}
                        />
                      </g>
                    );
                  })}

                  {selectedMonth >= firstOwnMonth && sim.points[selectedMonth] && (
                    <circle
                      cx={cursorX}
                      cy={y}
                      r={isSel ? 4.5 : 3}
                      fill={
                        sim.points[selectedMonth].isDeficit
                          ? palette.danger
                          : palette.textPrimary
                      }
                      stroke={palette.surface}
                      strokeWidth={1.25}
                    />
                  )}

                  <g
                    onClick={() => setActiveScenarioId(branch.id)}
                    style={{ cursor: 'pointer' }}
                  >
                    <rect
                      x={endX + 12}
                      y={y - 16}
                      width={156}
                      height={32}
                      rx={8}
                      fill={palette.surface}
                      stroke={isSel ? palette.textPrimary : palette.borderStrong}
                      strokeWidth={isSel ? 1.5 : 1}
                    />
                    <text
                      x={endX + 22}
                      y={y - 2}
                      fill={palette.textPrimary}
                      fontFamily="Inter, sans-serif"
                      fontSize="10.5"
                      fontWeight={isSel ? '600' : '500'}
                    >
                      {branch.name.slice(0, 21)}
                    </text>
                    <text
                      x={endX + 22}
                      y={y + 11}
                      fill={sim.hasAnyDeficit ? palette.danger : palette.textMuted}
                      fontFamily="JetBrains Mono, monospace"
                      fontSize="9.5"
                    >
                      {formatCompactIDR(sim.endingBalance)}
                      {sim.hasAnyDeficit ? '*' : ''}
                    </text>
                  </g>
                </g>
              );
            })}

            <circle cx={originX} cy={originY} r={6} fill={palette.textPrimary} />
            <circle
              cx={splitX}
              cy={originY}
              r={5}
              fill={palette.surface}
              stroke={palette.textPrimary}
              strokeWidth={2}
            />
          </svg>
        </div>

        {/* Synchronized Temporal Scrubber Bar */}
        <div
          className="surface-card flex flex-wrap items-center gap-2 rounded-xl px-3 py-2"
          style={{ borderColor: 'var(--border-subtle)' }}
        >
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => {
                if (!isPlaying && selectedMonth >= horizon) setSelectedMonth(0);
                setIsPlaying(!isPlaying);
              }}
              aria-label={isPlaying ? 'Jeda pemindai waktu' : 'Putar simulasi waktu'}
              className="inline-flex h-9 w-9 items-center justify-center rounded-full border"
              style={{
                backgroundColor: isPlaying ? 'var(--cta-bg)' : 'var(--bg-elevated)',
                borderColor: 'var(--border-strong)',
                color: isPlaying ? 'var(--cta-ink)' : 'var(--text-primary)',
              }}
            >
              {isPlaying ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
            </button>
            <button
              type="button"
              onClick={() => {
                setIsPlaying(false);
                setSelectedMonth(selectedMonth - 1);
              }}
              disabled={selectedMonth <= 0}
              aria-label="Mundur satu bulan"
              className="inline-flex h-9 w-9 items-center justify-center rounded-full border disabled:opacity-35"
              style={{ borderColor: 'var(--border-subtle)' }}
            >
              <ChevronLeft className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={() => {
                setIsPlaying(false);
                setSelectedMonth(selectedMonth + 1);
              }}
              disabled={selectedMonth >= horizon}
              aria-label="Maju satu bulan"
              className="inline-flex h-9 w-9 items-center justify-center rounded-full border disabled:opacity-35"
              style={{ borderColor: 'var(--border-subtle)' }}
            >
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>

          <div className="min-w-[120px] flex-1 px-1">
            <label htmlFor="temporal-scrubber-range" className="sr-only">
              Pilih bulan simulasi 0 hingga {horizon}
            </label>
            <input
              id="temporal-scrubber-range"
              type="range"
              min={0}
              max={horizon}
              step={1}
              value={selectedMonth}
              onChange={(e) => {
                setIsPlaying(false);
                setSelectedMonth(Number(e.target.value));
              }}
              className="chronos-slider"
            />
          </div>

          <span
            className="font-mono-num rounded-full border px-2.5 py-1 text-[11px] font-medium"
            style={{
              backgroundColor: 'var(--bg-elevated)',
              borderColor: 'var(--border-subtle)',
            }}
          >
            {formatMonthLabel(selectedMonth)} / {horizon}
          </span>
        </div>

        {/* Live Month Narrative Readout for Selected Branch */}
        {activeScenario && activeMonthPoint && (
          <div
            className="surface-subtle flex flex-col justify-between gap-2 rounded-xl px-3.5 py-2.5 text-xs sm:flex-row sm:items-center"
            style={{
              borderColor: activeMonthPoint.isDeficit
                ? 'var(--status-danger)'
                : 'var(--border-subtle)',
            }}
          >
            <div className="flex min-w-0 flex-wrap items-center gap-2">
              <span
                className="h-2.5 w-2.5 shrink-0 rounded-full"
                style={{
                  backgroundColor: getScenarioColor(theme, activeScenario.colorKey).stroke,
                }}
              />
              <span className="font-semibold">{activeScenario.shortCode} · Bln {selectedMonth}:</span>
              <span style={{ color: 'var(--text-secondary)' }}>
                {selectedMonth === 0
                  ? `Titik awal kas ${formatIDR(activeMonthPoint.endingBalance)} sebelum keputusan berjalan.`
                  : activeMonthPoint.causeNote || 'Arus kas rutin berjalan.'}
              </span>
            </div>
            <div className="font-mono-num flex shrink-0 items-center gap-3 text-[11px]">
              <span
                style={{
                  color: activeMonthPoint.isDeficit
                    ? 'var(--status-danger)'
                    : 'var(--text-primary)',
                }}
              >
                Saldo: <strong>{formatIDR(activeMonthPoint.endingBalance)}</strong>
              </span>
              {selectedMonth > 0 && (
                <span
                  style={{
                    color:
                      activeMonthPoint.netCashFlow < 0
                        ? 'var(--status-danger)'
                        : 'var(--status-safe)',
                  }}
                >
                  Net: {formatSignedIDR(activeMonthPoint.netCashFlow)}
                </span>
              )}
            </div>
          </div>
        )}

        {/* Interactive Branch Cards Grid */}
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-3">
          {scenarios.map((branch) => {
            const sim = simulations[branch.id];
            if (!sim) return null;
            const color = getScenarioColor(theme, branch.colorKey);
            const isSelected = branch.id === activeScenarioId;
            const pt = sim.points[selectedMonth] ?? sim.points[sim.points.length - 1];
            const parent = branch.parentId
              ? scenarios.find((s) => s.id === branch.parentId)
              : null;

            return (
              <SpotlightCard
                key={branch.id}
                className={`branch-tile flex flex-col justify-between gap-3 p-4 ${
                  isSelected ? 'is-selected' : ''
                }`}
              >
                <div className="space-y-1">
                  <div className="flex items-start justify-between gap-2">
                    <button
                      type="button"
                      onClick={() => setActiveScenarioId(branch.id)}
                      aria-pressed={isSelected}
                      className="flex min-w-0 flex-1 items-center gap-2 text-left"
                    >
                      <span
                        className="h-2.5 w-2.5 shrink-0 rounded-full"
                        style={{ backgroundColor: color.stroke }}
                      />
                      <span className="truncate text-sm font-semibold">
                        {branch.name}
                      </span>
                    </button>

                    {sim.hasAnyDeficit ? (
                      <span
                        className="shrink-0 whitespace-nowrap rounded-full px-2 py-0.5 text-[11px] font-medium"
                        style={{
                          backgroundColor: 'var(--status-danger-bg)',
                          color: 'var(--status-danger)',
                        }}
                      >
                        Defisit Bln {sim.firstDeficitMonth}
                      </span>
                    ) : sim.hasIntraMonthCrunch ? (
                      <span
                        className="shrink-0 whitespace-nowrap rounded-full px-2 py-0.5 text-[11px] font-medium"
                        style={{
                          backgroundColor: 'var(--status-warn-bg)',
                          color: 'var(--status-warn)',
                        }}
                      >
                        Tipis Intra-Bln
                      </span>
                    ) : sim.monthsBelowReserveCount > 0 ? (
                      <span
                        className="shrink-0 whitespace-nowrap rounded-full px-2 py-0.5 text-[11px] font-medium"
                        style={{
                          backgroundColor: 'var(--status-warn-bg)',
                          color: 'var(--status-warn)',
                        }}
                      >
                        Di Bawah Darurat
                      </span>
                    ) : (
                      <span
                        className="shrink-0 whitespace-nowrap rounded-full px-2 py-0.5 text-[11px] font-medium"
                        style={{
                          backgroundColor: 'var(--status-safe-bg)',
                          color: 'var(--status-safe)',
                        }}
                      >
                        Aman · Solvent
                      </span>
                    )}
                  </div>

                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0 flex-1 space-y-1">
                      <div
                        className="font-mono-num truncate text-[11px]"
                        style={{ color: 'var(--text-muted)' }}
                      >
                        {parent
                          ? `Fork dari ${parent.name} (Bln ${branch.forkedAtMonth ?? 0})`
                          : ownStartMonth(branch) > 1
                            ? `Fork Bln ${branch.forkedAtMonth} (jalur induk sudah dihapus)`
                            : 'Cabang langsung dari Present Day'}
                      </div>
                      <p
                        className="line-clamp-1 text-[11px]"
                        style={{ color: 'var(--text-secondary)' }}
                      >
                        {sim.hasAnyDeficit
                          ? `Minus mulai Bln ${sim.firstDeficitMonth} (perlu +${formatCompactIDR(
                              Math.abs(Math.min(sim.lowestBalance, sim.lowestIntraMonthBalance))
                            )})`
                          : branch.description}
                      </p>
                    </div>
                    <BranchSparkline
                      points={sim.points}
                      selectedMonth={selectedMonth}
                      strokeColor={color.stroke}
                      dangerColor={palette.danger}
                      borderColor={palette.borderStrong}
                      surfaceColor={palette.surface}
                    />
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => setActiveScenarioId(branch.id)}
                  className="grid w-full grid-cols-2 gap-2 pt-2.5 text-left"
                  style={{ borderTop: '1px solid var(--border-subtle)' }}
                >
                  <div>
                    <div
                      className="font-mono-num text-[10px] uppercase"
                      style={{ color: 'var(--text-muted)' }}
                    >
                      Saldo Bln {selectedMonth}
                    </div>
                    <div className="mt-0.5 text-sm font-semibold">
                      <AnimatedNumber
                        value={pt?.endingBalance ?? sim.endingBalance}
                        formatter={formatCompactIDR}
                        style={{
                          color: pt?.isDeficit
                            ? 'var(--status-danger)'
                            : 'var(--text-primary)',
                        }}
                      />
                    </div>
                  </div>
                  <div>
                    <div
                      className="font-mono-num text-[10px] uppercase"
                      style={{ color: 'var(--text-muted)' }}
                    >
                      Akhir Bln {horizon} · Min
                    </div>
                    <div
                      className="font-mono-num mt-0.5 text-xs font-semibold"
                      style={{
                        color:
                          sim.lowestBalance < 0
                            ? 'var(--status-danger)'
                            : 'var(--text-primary)',
                      }}
                    >
                      {formatCompactIDR(sim.endingBalance)} ·{' '}
                      {formatCompactIDR(sim.lowestBalance)}
                    </div>
                  </div>
                </button>

                <div className="flex items-center justify-between pt-1">
                  <span
                    className="font-mono-num text-[11px]"
                    style={{ color: 'var(--text-muted)' }}
                  >
                    {branch.events.length} event ·{' '}
                    {selectedMonth > 0 && pt
                      ? `Net ${formatSignedIDR(pt.netCashFlow)}`
                      : `Seed #${branch.monteCarloSeed}`}
                  </span>
                  <button
                    type="button"
                    disabled={scenarios.length >= 6}
                    onClick={() =>
                      onOpenForkBranch(branch.id, Math.max(1, selectedMonth))
                    }
                    className="surface-subtle min-h-[32px] cursor-pointer rounded-full px-3 py-1 text-xs font-medium disabled:opacity-40"
                    style={{ color: 'var(--text-primary)' }}
                  >
                    + Fork
                  </button>
                </div>
              </SpotlightCard>
            );
          })}
        </div>
      </div>
    </div>
  );
}
