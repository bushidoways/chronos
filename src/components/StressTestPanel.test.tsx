import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it } from 'vitest';
import App from '../App';
import { formatProbability } from '../engine/formatters';
import { createDefaultStressConfig, getEffectiveStressConfig } from '../engine/stress/defaults';
import { runStressTest } from '../engine/stress/run';
import { parseWorkspaceFromJson, serializeWorkspaceToJson } from '../storage/db';
import { useChronosStore } from '../store/useChronosStore';
import { CURRENT_SCHEMA_VERSION } from '../types/chronos';

async function openStressTab() {
  render(<App />);
  await act(async () => {
    await Promise.resolve();
  });
  fireEvent.click(screen.getByRole('tab', { name: 'Stress Test' }));
}

function activeScenario() {
  const { workspace, activeScenarioId } = useChronosStore.getState();
  return workspace.scenarios.find((s) => s.id === activeScenarioId) ?? workspace.scenarios[0];
}

describe('Stress Test sub-tab', () => {
  beforeEach(() => {
    localStorage.setItem('chronos_tour_seen_v1', '1');
    const store = useChronosStore.getState();
    store.loadCareerPreset();
    store.setTheme('light');
    store.setSelectedMonth(3);
    store.setTrajectorySubTab('chart');
    store.closeTour(false);
    useChronosStore.setState({
      tourBannerDismissed: true,
      historyPast: [],
      historyFuture: [],
      quickStartOpen: false,
      reportModalOpen: false,
      toast: null,
    });
  });

  it('labels default assumptions as exploratory and always states the results are conditional', async () => {
    await openStressTab();
    expect(
      await screen.findByText(/Hasil eksploratif: asumsi masih default/i)
    ).toBeInTheDocument();
    expect(
      screen.getByText(/bersyarat pada asumsi yang kamu masukkan, bukan prediksi/i)
    ).toBeInTheDocument();
  });

  it('shows the deficit probability and compares every scenario side by side', async () => {
    await openStressTab();
    const value = await screen.findByTestId(
      'deficit-probability',
      {},
      { timeout: 4000 }
    );
    expect(value.textContent).toMatch(/\d+(,\d)?%/);
    const rows = screen.getAllByTestId('stress-compare-row');
    expect(rows).toHaveLength(useChronosStore.getState().workspace.scenarios.length);
    for (const s of useChronosStore.getState().workspace.scenarios) {
      expect(screen.getByTestId('stress-compare-list')).toHaveTextContent(s.shortCode);
    }
  });

  it('marks assumptions as edited and recomputes when a shock probability changes', async () => {
    await openStressTab();
    await screen.findByTestId('deficit-probability', {}, { timeout: 4000 });

    const probability = screen.getByLabelText('Probabilitas Pengeluaran mendadak (%)');
    fireEvent.change(probability, { target: { value: '55' } });
    fireEvent.blur(probability);

    const { workspace } = useChronosStore.getState();
    expect(workspace.stressTest?.userEdited).toBe(true);
    expect(workspace.stressTest?.shocks[0].probabilityPct).toBe(55);
    expect(screen.queryByText(/Hasil eksploratif: asumsi masih default/i)).toBeNull();

    const expected = formatProbability(
      runStressTest(workspace.snapshot, activeScenario(), workspace.stressTest!)
        .deficitProbability
    );
    await waitFor(
      () => expect(screen.getByTestId('deficit-probability')).toHaveTextContent(expected),
      { timeout: 4000 }
    );
  });

  it('puts stress config changes into undo history', () => {
    const store = useChronosStore.getState();
    const { workspace } = store;
    const config = {
      ...createDefaultStressConfig(workspace.snapshot, activeScenario()),
      iterations: 800,
      userEdited: true,
    };
    store.setStressConfig(config);
    expect(useChronosStore.getState().workspace.stressTest).toEqual(config);
    expect(useChronosStore.getState().workspace.schemaVersion).toBe(CURRENT_SCHEMA_VERSION);

    useChronosStore.getState().undo();
    expect(useChronosStore.getState().workspace.stressTest).toBeUndefined();
  });

  it('keeps the stress config and seeds through export and import', () => {
    const store = useChronosStore.getState();
    const config = {
      ...createDefaultStressConfig(store.workspace.snapshot, activeScenario()),
      iterations: 1200,
      userEdited: true,
    };
    store.setStressConfig(config);
    const exported = serializeWorkspaceToJson(useChronosStore.getState().workspace);
    store.loadCareerPreset();
    expect(useChronosStore.getState().workspace.stressTest).toBeUndefined();

    const parsed = parseWorkspaceFromJson(exported);
    expect(parsed.ok).toBe(true);
    if (!parsed.ok) return;
    useChronosStore.getState().importWorkspaceData(parsed.data);
    const imported = useChronosStore.getState().workspace;
    expect(imported.stressTest).toEqual(config);
    expect(imported.scenarios.map((s) => s.monteCarloSeed)).toEqual(
      parsed.data.scenarios.map((s) => s.monteCarloSeed)
    );
  });

  it('resets to defaults and restores the exploratory banner', async () => {
    await openStressTab();
    const probability = screen.getByLabelText('Probabilitas Kehilangan pekerjaan (%)');
    fireEvent.change(probability, { target: { value: '40' } });
    fireEvent.blur(probability);
    expect(useChronosStore.getState().workspace.stressTest?.userEdited).toBe(true);

    fireEvent.click(screen.getByRole('button', { name: /Reset ke default/i }));
    expect(useChronosStore.getState().workspace.stressTest).toBeUndefined();
    expect(
      await screen.findByText(/Hasil eksploratif: asumsi masih default/i)
    ).toBeInTheDocument();
  });

  it('clamps the iteration count to 500..10000', async () => {
    await openStressTab();
    const input = screen.getByLabelText('Jumlah iterasi');
    fireEvent.change(input, { target: { value: '100' } });
    fireEvent.blur(input);
    expect(useChronosStore.getState().workspace.stressTest?.iterations).toBe(500);
    fireEvent.change(input, { target: { value: '50000' } });
    fireEvent.blur(input);
    expect(useChronosStore.getState().workspace.stressTest?.iterations).toBe(10_000);
  });

  it('commits a typed number only on blur or Enter, so partial input never corrupts the range', async () => {
    await openStressTab();
    const max = screen.getByLabelText('Gaji saat ini (%) maks');
    fireEvent.change(max, { target: { value: '1' } });
    fireEvent.change(max, { target: { value: '13' } });
    expect(useChronosStore.getState().workspace.stressTest).toBeUndefined();
    fireEvent.change(max, { target: { value: '130' } });
    fireEvent.blur(max);
    expect(useChronosStore.getState().workspace.stressTest?.assumptions.incomePct).toEqual({
      min: 85,
      mode: 100,
      max: 130,
    });

    const iterations = screen.getByLabelText('Jumlah iterasi');
    fireEvent.change(iterations, { target: { value: '3' } });
    expect((iterations as HTMLInputElement).value).toBe('3');
    fireEvent.change(iterations, { target: { value: '3000' } });
    fireEvent.keyDown(iterations, { key: 'Enter' });
    expect(useChronosStore.getState().workspace.stressTest?.iterations).toBe(3000);
  });

  it('reset drops the saved config so defaults follow later changes to the data', async () => {
    await openStressTab();
    const iterations = screen.getByLabelText('Jumlah iterasi');
    fireEvent.change(iterations, { target: { value: '800' } });
    fireEvent.blur(iterations);
    expect(useChronosStore.getState().workspace.stressTest?.iterations).toBe(800);

    fireEvent.click(screen.getByRole('button', { name: /Reset ke default/i }));
    expect(useChronosStore.getState().workspace.stressTest).toBeUndefined();

    useChronosStore.getState().updateSnapshot({ baseMonthlyExpense: 9_000_000 });
    const { workspace } = useChronosStore.getState();
    const effective = getEffectiveStressConfig(workspace, workspace.scenarios[0]);
    expect(effective.shocks[0].magnitude.mode).toBe(9_000_000);
  });
});
