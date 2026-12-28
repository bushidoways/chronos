import type {
  FinancialSnapshot,
  SensitivityBar,
  SwitchingPointAnalysis,
  TimelineScenario,
} from '../types/chronos';
import { ownStartMonth } from './branching';
import { roundRupiah } from './rounding';
import { simulateScenario } from './simulation';

export function analyzeSwitchingPoints(
  snapshot: FinancialSnapshot,
  testScenario: TimelineScenario,
  referenceScenario: TimelineScenario
): SwitchingPointAnalysis {
  const zeroCapSnapshot: FinancialSnapshot = {
    ...snapshot,
    initialSavings: 0,
  };

  const zeroCapSim = simulateScenario(zeroCapSnapshot, testScenario);
  const currentTestSim = simulateScenario(snapshot, testScenario);
  const currentRefSim = simulateScenario(snapshot, referenceScenario);

  // Account for intra-month liquidity low so minimum capital truly prevents negative cash at payday lag too
  let minCumulativeCash = 0;
  let maxReserveRequirementOffset = zeroCapSim.points[0]?.emergencyTarget ?? 0;

  for (const pt of zeroCapSim.points) {
    const lowPoint = Math.min(pt.endingBalance, pt.intraMonthLowBalance);
    if (lowPoint < minCumulativeCash) {
      minCumulativeCash = lowPoint;
    }
    const neededInitialForMonth = pt.emergencyTarget - pt.endingBalance;
    if (neededInitialForMonth > maxReserveRequirementOffset) {
      maxReserveRequirementOffset = neededInitialForMonth;
    }
  }

  const minCapitalNoDeficit = Math.max(0, Math.ceil(-minCumulativeCash));
  const capitalShortfall = Math.max(0, minCapitalNoDeficit - snapshot.initialSavings);

  const minCapitalForEmergencyReserve = Math.max(
    0,
    Math.ceil(maxReserveRequirementOffset)
  );
  const reserveCapitalShortfall = Math.max(
    0,
    minCapitalForEmergencyReserve - snapshot.initialSavings
  );

  // Break-even new salary calculation
  let breakEvenSalary: SwitchingPointAnalysis['breakEvenSalary'];
  const { strategy } = testScenario;
  const ownStart = ownStartMonth(testScenario);

  if (strategy.incomePhaseMode === 'keep_current') {
    breakEvenSalary = {
      applicable: false,
      value: null,
      deltaFromCurrent: null,
      alreadyAhead: currentTestSim.endingBalance >= currentRefSim.endingBalance,
      reason: 'Jalur uji mempertahankan gaji saat ini tanpa fase gaji baru.',
    };
  } else {
    const newSalaryStartMonth =
      strategy.incomePhaseMode === 'gap_then_new'
        ? ownStart + strategy.gapMonths
        : Math.max(ownStart, strategy.transitionStartMonth);

    if (newSalaryStartMonth > snapshot.horizonMonths) {
      breakEvenSalary = {
        applicable: false,
        value: null,
        deltaFromCurrent: null,
        alreadyAhead: currentTestSim.endingBalance >= currentRefSim.endingBalance,
        reason: `Gaji baru baru dimulai pada bulan ke-${newSalaryStartMonth}, di luar horizon ${snapshot.horizonMonths} bulan.`,
      };
    } else {
      let salaryWeight = 0;
      for (let m = newSalaryStartMonth; m <= snapshot.horizonMonths; m += 1) {
        const yearIndex = Math.floor((m - 1) / 12);
        salaryWeight += Math.pow(1 + snapshot.annualIncomeGrowthPct / 100, yearIndex);
      }

      if (salaryWeight <= 0) {
        breakEvenSalary = {
          applicable: false,
          value: null,
          deltaFromCurrent: null,
          alreadyAhead: currentTestSim.endingBalance >= currentRefSim.endingBalance,
          reason: 'Tidak ada bulan aktif dengan gaji baru pada horizon saat ini.',
        };
      } else {
        const endDiff = currentRefSim.endingBalance - currentTestSim.endingBalance;
        const rawBreakEven = strategy.targetNewSalary + endDiff / salaryWeight;
        const exactThreshold = Math.max(0, Math.ceil(rawBreakEven));
        const alreadyAhead = currentTestSim.endingBalance >= currentRefSim.endingBalance;

        breakEvenSalary = {
          applicable: true,
          value: exactThreshold,
          deltaFromCurrent: exactThreshold - strategy.targetNewSalary,
          alreadyAhead,
          reason: alreadyAhead
            ? `Pada gaji target saat ini, ${testScenario.shortCode} sudah melampaui atau menyamai ${referenceScenario.shortCode}; ambang impasnya di ${exactThreshold.toLocaleString('id-ID')}.`
            : `Membutuhkan gaji baru agar saldo akhir ${testScenario.shortCode} menyamai ${referenceScenario.shortCode} pada bulan ke-${snapshot.horizonMonths}.`,
        };
      }
    }
  }

  const maxSustainableMonthlyExpense = solveMaxSustainableBaseExpense(
    snapshot,
    testScenario
  );

  let maxResilientGapMonths: number | null = null;
  if (strategy.incomePhaseMode === 'gap_then_new') {
    let bestGap = 0;
    for (let gap = 0; gap <= snapshot.horizonMonths - ownStart + 1; gap += 1) {
      const probe: TimelineScenario = {
        ...testScenario,
        strategy: { ...strategy, gapMonths: gap },
      };
      const probeSim = simulateScenario(snapshot, probe);
      if (!probeSim.hasAnyDeficit && !probeSim.hasIntraMonthCrunch) {
        bestGap = gap;
      } else {
        break;
      }
    }
    maxResilientGapMonths = bestGap;
  }

  return {
    testScenarioId: testScenario.id,
    referenceScenarioId: referenceScenario.id,
    minCapitalNoDeficit,
    capitalShortfall,
    minCapitalForEmergencyReserve,
    reserveCapitalShortfall,
    breakEvenSalary,
    maxSustainableMonthlyExpense,
    maxResilientGapMonths,
  };
}

function solveMaxSustainableBaseExpense(
  snapshot: FinancialSnapshot,
  scenario: TimelineScenario
): number {
  let low = 0;
  let high = Math.max(
    snapshot.baseMonthlyExpense * 4,
    snapshot.initialSavings + snapshot.baseMonthlyIncome * 2,
    10_000_000
  );
  let best = 0;

  for (let i = 0; i < 32; i += 1) {
    const mid = Math.floor((low + high) / 2);
    const probeSim = simulateScenario(
      { ...snapshot, baseMonthlyExpense: mid },
      scenario
    );
    if (!probeSim.hasAnyDeficit && !probeSim.hasIntraMonthCrunch) {
      best = mid;
      low = mid + 1;
    } else {
      high = mid - 1;
    }
    if (low > high) break;
  }

  return best;
}

export function computeSensitivityTornado(
  snapshot: FinancialSnapshot,
  scenario: TimelineScenario
): SensitivityBar[] {
  const baseline = simulateScenario(snapshot, scenario).endingBalance;
  const ownStart = ownStartMonth(scenario);
  const bars: SensitivityBar[] = [];

  // 1. Biaya hidup bulanan (±20%) using single deterministic rounding rule
  const lowExpense = roundRupiah(snapshot.baseMonthlyExpense * 0.8);
  const highExpense = roundRupiah(snapshot.baseMonthlyExpense * 1.2);
  const simLowExp = simulateScenario(
    { ...snapshot, baseMonthlyExpense: lowExpense },
    scenario
  ).endingBalance;
  const simHighExp = simulateScenario(
    { ...snapshot, baseMonthlyExpense: highExpense },
    scenario
  ).endingBalance;
  bars.push({
    variableKey: 'baseMonthlyExpense',
    label: 'Biaya Hidup (±20%)',
    lowLabel: 'Turun 20%',
    highLabel: 'Naik 20%',
    lowEndingBalance: simHighExp,
    highEndingBalance: simLowExp,
    baselineEndingBalance: baseline,
    swing: Math.abs(simLowExp - simHighExp),
  });

  // 2. Target gaji baru (±20%)
  if (scenario.strategy.incomePhaseMode !== 'keep_current') {
    const lowSal = roundRupiah(scenario.strategy.targetNewSalary * 0.8);
    const highSal = roundRupiah(scenario.strategy.targetNewSalary * 1.2);
    const simLowSal = simulateScenario(snapshot, {
      ...scenario,
      strategy: { ...scenario.strategy, targetNewSalary: lowSal },
    }).endingBalance;
    const simHighSal = simulateScenario(snapshot, {
      ...scenario,
      strategy: { ...scenario.strategy, targetNewSalary: highSal },
    }).endingBalance;
    bars.push({
      variableKey: 'targetNewSalary',
      label: 'Target Gaji Baru (±20%)',
      lowLabel: 'Turun 20%',
      highLabel: 'Naik 20%',
      lowEndingBalance: simLowSal,
      highEndingBalance: simHighSal,
      baselineEndingBalance: baseline,
      swing: Math.abs(simHighSal - simLowSal),
    });
  } else {
    const lowBase = roundRupiah(snapshot.baseMonthlyIncome * 0.8);
    const highBase = roundRupiah(snapshot.baseMonthlyIncome * 1.2);
    const simLowBase = simulateScenario(
      { ...snapshot, baseMonthlyIncome: lowBase },
      scenario
    ).endingBalance;
    const simHighBase = simulateScenario(
      { ...snapshot, baseMonthlyIncome: highBase },
      scenario
    ).endingBalance;
    bars.push({
      variableKey: 'baseMonthlyIncome',
      label: 'Gaji Dasar (±20%)',
      lowLabel: 'Turun 20%',
      highLabel: 'Naik 20%',
      lowEndingBalance: simLowBase,
      highEndingBalance: simHighBase,
      baselineEndingBalance: baseline,
      swing: Math.abs(simHighBase - simLowBase),
    });
  }

  // 3. Tabungan awal (±30%)
  const lowSav = roundRupiah(snapshot.initialSavings * 0.7);
  const highSav = roundRupiah(snapshot.initialSavings * 1.3);
  const simLowSav = simulateScenario(
    { ...snapshot, initialSavings: lowSav },
    scenario
  ).endingBalance;
  const simHighSav = simulateScenario(
    { ...snapshot, initialSavings: highSav },
    scenario
  ).endingBalance;
  bars.push({
    variableKey: 'initialSavings',
    label: 'Tabungan Awal (±30%)',
    lowLabel: 'Turun 30%',
    highLabel: 'Naik 30%',
    lowEndingBalance: simLowSav,
    highEndingBalance: simHighSav,
    baselineEndingBalance: baseline,
    swing: Math.abs(simHighSav - simLowSav),
  });

  // 4. Masa tanpa gaji atau waktu transisi (±2 bulan)
  if (scenario.strategy.incomePhaseMode === 'gap_then_new') {
    const fastGap = Math.max(0, scenario.strategy.gapMonths - 2);
    const slowGap = Math.min(
      snapshot.horizonMonths - ownStart + 1,
      scenario.strategy.gapMonths + 2
    );
    const simFast = simulateScenario(snapshot, {
      ...scenario,
      strategy: { ...scenario.strategy, gapMonths: fastGap },
    }).endingBalance;
    const simSlow = simulateScenario(snapshot, {
      ...scenario,
      strategy: { ...scenario.strategy, gapMonths: slowGap },
    }).endingBalance;
    bars.push({
      variableKey: 'gapMonths',
      label: 'Masa Tanpa Gaji (±2 bln)',
      lowLabel: `${slowGap} bln`,
      highLabel: `${fastGap} bln`,
      lowEndingBalance: simSlow,
      highEndingBalance: simFast,
      baselineEndingBalance: baseline,
      swing: Math.abs(simFast - simSlow),
    });
  } else if (scenario.strategy.incomePhaseMode === 'transition_at_month') {
    const earlyMonth = Math.max(ownStart, scenario.strategy.transitionStartMonth - 2);
    const lateMonth = Math.min(
      snapshot.horizonMonths + 1,
      scenario.strategy.transitionStartMonth + 2
    );
    const simEarly = simulateScenario(snapshot, {
      ...scenario,
      strategy: { ...scenario.strategy, transitionStartMonth: earlyMonth },
    }).endingBalance;
    const simLate = simulateScenario(snapshot, {
      ...scenario,
      strategy: { ...scenario.strategy, transitionStartMonth: lateMonth },
    }).endingBalance;
    bars.push({
      variableKey: 'transitionStartMonth',
      label: 'Mulai Gaji Baru (±2 bln)',
      lowLabel: `Bln ${lateMonth}`,
      highLabel: `Bln ${earlyMonth}`,
      lowEndingBalance: simLate,
      highEndingBalance: simEarly,
      baselineEndingBalance: baseline,
      swing: Math.abs(simEarly - simLate),
    });
  }

  // 5. Event khusus (±50%)
  if (scenario.events.length > 0) {
    const lowEvents = scenario.events.map((e) => ({
      ...e,
      amount: roundRupiah(e.amount * 0.5),
    }));
    const highEvents = scenario.events.map((e) => ({
      ...e,
      amount: roundRupiah(e.amount * 1.5),
    }));
    const simLowEv = simulateScenario(snapshot, {
      ...scenario,
      events: lowEvents,
    }).endingBalance;
    const simHighEv = simulateScenario(snapshot, {
      ...scenario,
      events: highEvents,
    }).endingBalance;
    bars.push({
      variableKey: 'events',
      label: 'Besaran Event Khusus (±50%)',
      lowLabel: 'Skala 150%',
      highLabel: 'Skala 50%',
      lowEndingBalance: Math.min(simLowEv, simHighEv),
      highEndingBalance: Math.max(simLowEv, simHighEv),
      baselineEndingBalance: baseline,
      swing: Math.abs(simHighEv - simLowEv),
    });
  }

  return bars.sort((a, b) => b.swing - a.swing);
}
