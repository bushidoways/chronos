import { useEffect, useRef, useState } from 'react';
import {
  handleStressRequest,
  type StressRequest,
  type StressResponse,
} from '../engine/stress/messages';
import type {
  FinancialSnapshot,
  StressConfig,
  StressTestResult,
  TimelineScenario,
} from '../types/chronos';

export interface StressInput {
  snapshot: FinancialSnapshot;
  scenarios: TimelineScenario[];
  config: StressConfig;
}

export type StressStatus = 'idle' | 'running' | 'done' | 'error';

export interface StressState {
  status: StressStatus;
  results: Record<string, StressTestResult>;
  error: string | null;
}

const IDLE: StressState = { status: 'idle', results: {}, error: null };

function runInWorker(
  requests: StressRequest[],
  isCancelled: () => boolean,
  register: (worker: Worker) => void
): Promise<StressResponse[]> {
  return new Promise((resolve, reject) => {
    const worker = new Worker(new URL('../engine/stress/stress.worker.ts', import.meta.url), {
      type: 'module',
    });
    register(worker);
    const responses: StressResponse[] = [];
    worker.onmessage = (event: MessageEvent<StressResponse>) => {
      if (isCancelled()) return;
      responses.push(event.data);
      if (responses.length === requests.length) {
        worker.terminate();
        resolve(responses);
      }
    };
    worker.onerror = (event) => reject(new Error(event.message || 'Worker gagal dijalankan.'));
    for (const request of requests) worker.postMessage(request);
  });
}

async function runOnMainThread(
  requests: StressRequest[],
  isCancelled: () => boolean
): Promise<StressResponse[]> {
  const responses: StressResponse[] = [];
  for (const request of requests) {
    await new Promise((r) => setTimeout(r, 0));
    if (isCancelled()) return responses;
    responses.push(handleStressRequest(request));
  }
  return responses;
}

/**
 * Runs the stress test for every scenario, off the main thread when a Worker is
 * available. Re-runs (debounced) whenever the serialised input changes, and drops
 * any response that belongs to an earlier run.
 */
export function useStressTest(
  input: StressInput | null,
  options: { debounceMs?: number } = {}
): StressState {
  const { debounceMs = 400 } = options;
  const [state, setState] = useState<StressState>(IDLE);
  const inputRef = useRef(input);
  inputRef.current = input;
  const key = input ? JSON.stringify(input) : null;

  useEffect(() => {
    const current = inputRef.current;
    if (key === null || !current) {
      setState(IDLE);
      return;
    }

    let cancelled = false;
    let worker: Worker | null = null;
    setState((prev) => ({ status: 'running', results: prev.results, error: null }));

    const timer = setTimeout(() => {
      const requests: StressRequest[] = current.scenarios.map((scenario, index) => ({
        requestId: index,
        snapshot: current.snapshot,
        scenario,
        config: current.config,
      }));
      const isCancelled = () => cancelled;
      const execute =
        typeof Worker === 'undefined'
          ? runOnMainThread(requests, isCancelled)
          : runInWorker(requests, isCancelled, (w) => {
              worker = w;
            }).catch(() => {
              // Worker failed to load or crashed (CSP, stale cached build, old browser):
              // compute on the main thread instead of surfacing an error.
              (worker as Worker | null)?.terminate();
              return runOnMainThread(requests, isCancelled);
            });

      execute
        .then((responses) => {
          if (cancelled) return;
          const results: Record<string, StressTestResult> = {};
          for (const response of responses) {
            if (!response.ok) {
              setState({ status: 'error', results: {}, error: response.error });
              return;
            }
            results[response.result.scenarioId] = response.result;
          }
          setState({ status: 'done', results, error: null });
        })
        .catch((error: unknown) => {
          if (cancelled) return;
          setState({
            status: 'error',
            results: {},
            error: error instanceof Error ? error.message : 'Stress test gagal dijalankan.',
          });
        });
    }, debounceMs);

    return () => {
      cancelled = true;
      clearTimeout(timer);
      (worker as Worker | null)?.terminate();
    };
  }, [key, debounceMs]);

  return state;
}
