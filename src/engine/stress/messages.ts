import type {
  FinancialSnapshot,
  StressConfig,
  StressTestResult,
  TimelineScenario,
} from '../../types/chronos';
import { runStressTest } from './run';

export interface StressRequest {
  requestId: number;
  snapshot: FinancialSnapshot;
  scenario: TimelineScenario;
  config: StressConfig;
}

export type StressResponse =
  | { requestId: number; ok: true; result: StressTestResult }
  | { requestId: number; ok: false; error: string };

/** Pure handler shared by the Web Worker and the main-thread fallback. */
export function handleStressRequest(request: StressRequest): StressResponse {
  try {
    return {
      requestId: request.requestId,
      ok: true,
      result: runStressTest(request.snapshot, request.scenario, request.config),
    };
  } catch (error) {
    return {
      requestId: request.requestId,
      ok: false,
      error: error instanceof Error ? error.message : 'Stress test gagal dijalankan.',
    };
  }
}
