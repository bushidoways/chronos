import type {
  ChronosWorkspace,
  ScenarioSimulationResult,
  SwitchingPointAnalysis,
  TimelineScenario,
} from '../types/chronos';
import { formatCompactIDR, formatIDR, formatSignedIDR } from './formatters';
import { CHRONOS_ROUNDING_SPEC } from './rounding';
import { describeIncomeSchedule } from './simulation';

export interface ExecutiveSummary {
  bestScenario: TimelineScenario;
  bestSim: ScenarioSimulationResult;
  baselineScenario: TimelineScenario;
  baselineSim: ScenarioSimulationResult;
  /** Paths whose cash never goes negative, not even mid-month before payday. */
  safeCount: number;
  /** Paths that stay positive at every month end but go negative before payday. */
  intraCrunchCount: number;
  deficitCount: number;
  runwayMonths: number;
  emergencyTarget: number;
  reserveCoveragePct: number;
  spreadVsBaseline: number;
  firstDeficitBranch: {
    scenario: TimelineScenario;
    sim: ScenarioSimulationResult;
    neededCapital: number;
  } | null;
  headlineVerdict: string;
  actionAdvice: string;
}

/**
 * Menghitung ringkasan eksekutif berbahasa sehari-hari dari seluruh skenario aktif.
 * Semua angka diturunkan langsung secara deterministik dari hasil mesin simulasi.
 */
export function computeExecutiveSummary(
  workspace: ChronosWorkspace,
  simulations: Record<string, ScenarioSimulationResult>
): ExecutiveSummary | null {
  const scenarios = workspace.scenarios;
  if (scenarios.length === 0) return null;

  const baselineScenario = scenarios[0];
  const baselineSim = simulations[baselineScenario.id];
  if (!baselineSim) return null;

  let safeCount = 0;
  let intraCrunchCount = 0;
  let deficitCount = 0;
  let bestSafeScenario: TimelineScenario | null = null;
  let bestSafeSim: ScenarioSimulationResult | null = null;
  let bestCrunchScenario: TimelineScenario | null = null;
  let bestCrunchSim: ScenarioSimulationResult | null = null;
  let largestCrunchGap = 0;
  let highestOverallScenario = baselineScenario;
  let highestOverallSim = baselineSim;
  let firstDeficitBranch: ExecutiveSummary['firstDeficitBranch'] = null;

  for (const sc of scenarios) {
    const sim = simulations[sc.id];
    if (!sim) continue;

    if (sim.hasAnyDeficit) {
      deficitCount += 1;
      if (!firstDeficitBranch) {
        firstDeficitBranch = {
          scenario: sc,
          sim,
          neededCapital: Math.abs(Math.min(sim.lowestBalance, sim.lowestIntraMonthBalance)),
        };
      }
    } else if (sim.hasIntraMonthCrunch) {
      intraCrunchCount += 1;
      largestCrunchGap = Math.max(largestCrunchGap, -sim.lowestIntraMonthBalance);
      if (!bestCrunchSim || sim.endingBalance > bestCrunchSim.endingBalance) {
        bestCrunchScenario = sc;
        bestCrunchSim = sim;
      }
    } else {
      safeCount += 1;
      if (!bestSafeSim || sim.endingBalance > bestSafeSim.endingBalance) {
        bestSafeScenario = sc;
        bestSafeSim = sim;
      }
    }

    if (sim.endingBalance > highestOverallSim.endingBalance) {
      highestOverallScenario = sc;
      highestOverallSim = sim;
    }
  }

  const bestScenario = bestSafeScenario ?? bestCrunchScenario ?? highestOverallScenario;
  const bestSim = bestSafeSim ?? bestCrunchSim ?? highestOverallSim;

  const { snapshot } = workspace;
  const runwayMonths =
    snapshot.baseMonthlyExpense > 0
      ? snapshot.initialSavings / snapshot.baseMonthlyExpense
      : 0;
  const emergencyTarget = snapshot.emergencyFundMonths * snapshot.baseMonthlyExpense;
  const reserveCoveragePct =
    emergencyTarget > 0
      ? Math.round((snapshot.initialSavings / emergencyTarget) * 100)
      : 100;
  const spreadVsBaseline = bestSim.endingBalance - baselineSim.endingBalance;

  let headlineVerdict: string;
  if (bestSafeScenario && bestSafeSim) {
    const diffText =
      bestScenario.id !== baselineScenario.id && spreadVsBaseline !== 0
        ? ` (${formatSignedIDR(spreadVsBaseline)} dibanding bertahan di ${baselineScenario.shortCode})`
        : '';
    headlineVerdict = `${bestScenario.name} memberi saldo akhir aman tertinggi (${formatCompactIDR(
      bestSim.endingBalance
    )} pada Bln ${snapshot.horizonMonths})${diffText}.`;
  } else if (bestCrunchSim) {
    headlineVerdict = `Belum ada jalur yang sepenuhnya aman. ${bestScenario.name} berakhir paling tinggi (${formatCompactIDR(
      bestSim.endingBalance
    )} pada Bln ${snapshot.horizonMonths}), tapi saldonya sempat minus sebelum gajian.`;
  } else {
    headlineVerdict = `Seluruh ${scenarios.length} jalur menyentuh defisit sebelum Bln ${snapshot.horizonMonths}; tinjau tambahan modal atau penghematan biaya.`;
  }

  let actionAdvice: string;
  if (firstDeficitBranch) {
    actionAdvice = `${firstDeficitBranch.scenario.name} butuh tambahan kas awal sekitar ${formatCompactIDR(
      firstDeficitBranch.neededCapital
    )} agar bebas saldo minus (terdeteksi mulai Bln ${firstDeficitBranch.sim.firstDeficitMonth}).`;
  } else if (intraCrunchCount > 0) {
    actionAdvice = `${intraCrunchCount} cabang positif di akhir bulan tapi sempat minus sebelum gajian; butuh tambahan kas awal sekitar ${formatCompactIDR(
      largestCrunchGap
    )} supaya tidak minus.`;
  } else if (emergencyTarget > 0 && snapshot.initialSavings < emergencyTarget) {
    actionAdvice = `Semua jalur bebas defisit, meski kas awal masih ${reserveCoveragePct}% dari target dana darurat ${snapshot.emergencyFundMonths} bulan.`;
  } else {
    actionAdvice = `Semua cabang berada pada zona aman sepanjang ${snapshot.horizonMonths} bulan horizon.`;
  }

  return {
    bestScenario,
    bestSim,
    baselineScenario,
    baselineSim,
    safeCount,
    intraCrunchCount,
    deficitCount,
    runwayMonths,
    emergencyTarget,
    reserveCoveragePct,
    spreadVsBaseline,
    firstDeficitBranch,
    headlineVerdict,
    actionAdvice,
  };
}

/**
 * Menyusun laporan ringkasan teks bersih untuk disalin ke catatan, WhatsApp, atau email.
 */
export function buildPlainTextReport(
  workspace: ChronosWorkspace,
  simulations: Record<string, ScenarioSimulationResult>,
  activeScenarioName: string,
  switching: SwitchingPointAnalysis | null
): string {
  const summary = computeExecutiveSummary(workspace, simulations);
  const { snapshot } = workspace;
  const lines: string[] = [
    `CHRONOS V0.1 GENESIS — RINGKASAN KEPUTUSAN FINANSIAL`,
    `Judul: ${workspace.title}`,
    `Pertanyaan Keputusan: ${workspace.decisionQuestion}`,
    `Tanggal Ekspor: ${new Date().toLocaleString('id-ID')}`,
    `Konvensi: ${describeIncomeSchedule(snapshot.incomeSchedule)} · ${CHRONOS_ROUNDING_SPEC.id} · 100% Lokal`,
    ``,
    `--- KONDISI AWAL ---`,
    `Tabungan Awal: ${formatIDR(snapshot.initialSavings)}`,
    `Pendapatan Bulanan: ${formatIDR(snapshot.baseMonthlyIncome)}`,
    `Biaya Hidup Bulanan: ${formatIDR(snapshot.baseMonthlyExpense)}`,
    `Horizon Simulasi: ${snapshot.horizonMonths} bulan (Target Dana Darurat: ${snapshot.emergencyFundMonths} bln)`,
    ``,
    `--- KESIMPULAN EKSEKUTIF ---`,
    summary ? summary.headlineVerdict : '-',
    summary ? summary.actionAdvice : '-',
    ``,
    `--- PERBANDINGAN JALUR ---`,
  ];

  for (const sc of workspace.scenarios) {
    const sim = simulations[sc.id];
    if (!sim) continue;
    const statusLabel = sim.hasAnyDeficit
      ? `DEFISIT Bln ${sim.firstDeficitMonth}`
      : sim.hasIntraMonthCrunch
        ? 'MINUS SEBELUM GAJIAN'
        : sim.monthsBelowReserveCount > 0
          ? 'DI BAWAH DANA DARURAT'
          : 'AMAN (SOLVENT)';
    lines.push(
      `• ${sc.name}: Saldo Akhir ${formatIDR(sim.endingBalance)} | Terendah ${formatIDR(
        sim.lowestBalance
      )} | Status: ${statusLabel}`
    );
  }

  if (switching) {
    lines.push(
      ``,
      `--- AMBANG KRITIS (${activeScenarioName}) ---`,
      `Modal Awal Minimum Bebas Minus: ${formatIDR(switching.minCapitalNoDeficit)}`,
      switching.breakEvenSalary.applicable && switching.breakEvenSalary.value !== null
        ? `Gaji Target Impas vs Baseline: ${formatIDR(switching.breakEvenSalary.value)}/bln`
        : `Gaji Target Impas: ${switching.breakEvenSalary.reason}`,
      `Batas Maks Biaya Hidup Bulanan: ${formatIDR(switching.maxSustainableMonthlyExpense)}/bln`
    );
  }

  return lines.join('\n');
}
