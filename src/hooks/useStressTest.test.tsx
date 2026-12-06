import { renderHook, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createCareerTransitionPreset } from '../data/presets';
import { createDefaultStressConfig } from '../engine/stress/defaults';
import { handleStressRequest } from '../engine/stress/messages';
import { runStressTest } from '../engine/stress/run';
import { useStressTest } from './useStressTest';

const preset = createCareerTransitionPreset();
const { snapshot, scenarios } = preset;
const baseConfig = createDefaultStressConfig(snapshot, scenarios[1]);

function inputWith(iterations: number) {
  return { snapshot, scenarios, config: { ...baseConfig, iterations } };
}

describe('handleStressRequest (shared by worker and main-thread fallback)', () => {
  it('returns exactly what runStressTest returns', () => {
    const response = handleStressRequest({
      requestId: 7,
      snapshot,
      scenario: scenarios[2],
      config: baseConfig,
    });
    expect(response).toEqual({
      requestId: 7,
      ok: true,
      result: runStressTest(snapshot, scenarios[2], baseConfig),
    });
  });

  it('converts a thrown error into an ok:false response', () => {
    const broken = { ...scenarios[0], strategy: undefined } as never;
    const response = handleStressRequest({
      requestId: 8,
      snapshot,
      scenario: broken,
      config: baseConfig,
    });
    expect(response.ok).toBe(false);
    expect(response.requestId).toBe(8);
    if (!response.ok) expect(response.error.length).toBeGreaterThan(0);
  });
});

describe('useStressTest', () => {
  it('stays idle without input', () => {
    const { result } = renderHook(() => useStressTest(null, { debounceMs: 0 }));
    expect(result.current.status).toBe('idle');
    expect(result.current.results).toEqual({});
  });

  it('computes one result per scenario keyed by scenario id', async () => {
    const { result } = renderHook(() => useStressTest(inputWith(500), { debounceMs: 0 }));
    await waitFor(() => expect(result.current.status).toBe('done'));
    expect(Object.keys(result.current.results).sort()).toEqual(
      scenarios.map((s) => s.id).sort()
    );
  });

  it('ignores a stale run when the input changes twice in a row', async () => {
    const { result, rerender } = renderHook(
      ({ input }) => useStressTest(input, { debounceMs: 0 }),
      { initialProps: { input: inputWith(500) } }
    );
    rerender({ input: inputWith(600) });
    rerender({ input: inputWith(700) });
    await waitFor(() => expect(result.current.status).toBe('done'));
    for (const r of Object.values(result.current.results)) {
      expect(r.iterations).toBe(700);
    }
  });

  it('surfaces a failure as error status instead of an empty screen', async () => {
    const broken = {
      snapshot,
      scenarios: [{ ...scenarios[0], strategy: undefined } as never],
      config: baseConfig,
    };
    const { result } = renderHook(() => useStressTest(broken, { debounceMs: 0 }));
    await waitFor(() => expect(result.current.status).toBe('error'));
    expect(result.current.error).toBeTruthy();
  });

  describe('when the Worker cannot run', () => {
    afterEach(() => vi.unstubAllGlobals());

    it('falls back to the main thread instead of failing', async () => {
      class BrokenWorker {
        onmessage: unknown = null;
        onerror: ((e: { message: string }) => void) | null = null;
        constructor() {
          setTimeout(() => this.onerror?.({ message: 'worker 404' }), 0);
        }
        postMessage() {}
        terminate() {}
      }
      vi.stubGlobal('Worker', BrokenWorker);
      const { result } = renderHook(() => useStressTest(inputWith(500), { debounceMs: 0 }));
      await waitFor(() => expect(result.current.status).toBe('done'));
      expect(Object.keys(result.current.results)).toHaveLength(scenarios.length);
    });
  });
});
