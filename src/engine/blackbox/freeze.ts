// Named import lets Vite tree-shake the rest of package.json out of the bundle.
import { version as appVersion } from '../../../package.json';
import type {
  ChronosWorkspace,
  DecisionRecord,
  StressConfig,
  StressTestResult,
} from '../../types/chronos';
import { CHRONOS_ROUNDING_SPEC } from '../rounding';
import { simulateWorkspace } from '../simulation';

// crypto.randomUUID only exists in secure contexts; plain-http LAN testing lacks it.
function newId(): string {
  if (typeof crypto?.randomUUID === 'function') return crypto.randomUUID();
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

export const ENGINE_VERSION = `${appVersion}+${CHRONOS_ROUNDING_SPEC.id}`;

export interface LockDecisionInput {
  workspace: ChronosWorkspace;
  chosenScenarioId: string;
  title: string;
  reasoning: string;
  startMonth: string;
  now: Date;
  stressConfig: StressConfig;
  stressResult: StressTestResult | null;
  id?: string;
}

/**
 * Freezes the projection as numbers, not inputs: a later engine or workspace change
 * must never shift what was believed when the decision was locked.
 */
export function createDecisionRecord(input: LockDecisionInput): DecisionRecord {
  const { workspace, stressResult } = input;
  const simulations = simulateWorkspace(workspace.snapshot, workspace.scenarios);

  return {
    id: input.id ?? `dec-${newId()}`,
    title: input.title,
    lockedAt: input.now.toISOString(),
    startMonth: input.startMonth,
    chosenScenarioId: input.chosenScenarioId,
    reasoning: input.reasoning,
    frozenInputs: structuredClone({
      snapshot: workspace.snapshot,
      scenarios: workspace.scenarios,
      stressConfig: input.stressConfig,
    }),
    projections: workspace.scenarios.map((scenario) => ({
      scenarioId: scenario.id,
      points: simulations[scenario.id].points.map((p) => ({
        month: p.month,
        totalIncome: p.totalIncome,
        totalExpense: p.totalExpense,
        endingBalance: p.endingBalance,
      })),
    })),
    stressBand: stressResult
      ? {
          band: structuredClone(stressResult.band),
          deficitProbability: stressResult.deficitProbability,
        }
      : null,
    engineVersion: ENGINE_VERSION,
    actuals: [],
    lessons: '',
  };
}
