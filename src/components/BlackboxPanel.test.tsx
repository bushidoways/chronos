import { act, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import App from '../App';
import { getEffectiveStressConfig } from '../engine/stress/defaults';
import { useChronosStore } from '../store/useChronosStore';
import { formatTooltipAmount } from './BlackboxPanel';

async function openBlackboxTab() {
  render(<App />);
  await act(async () => {
    await Promise.resolve();
  });
  fireEvent.click(screen.getByRole('tab', { name: 'Blackbox' }));
}

const firstDecision = () => useChronosStore.getState().workspace.decisions![0];

describe('Blackbox sub-tab', () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2026-12-15T10:00:00+07:00'));
    localStorage.setItem('chronos_tour_seen_v1', '1');
    const store = useChronosStore.getState();
    store.loadCareerPreset();
    store.setTrajectorySubTab('chart');
    store.closeTour(false);
    useChronosStore.setState({
      tourBannerDismissed: true,
      historyPast: [],
      historyFuture: [],
      quickStartOpen: false,
      reportModalOpen: false,
      lockDecisionOpen: false,
      toast: null,
    });
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('shows demo metrics in assumption language', async () => {
    await openBlackboxTab();
    expect(screen.getByText(/Asumsi pengeluaran .* di bawah kenyataan/)).toBeInTheDocument();
    expect(screen.getByText(/di dalam pita P10–P90 di \d+ dari 6 bulan/)).toBeInTheDocument();
    expect(screen.queryByText('Dikunci terlambat')).toBeNull();
    expect(screen.getByText('Pita dari asumsi stress test default')).toBeInTheDocument();
  });

  it('disables actual inputs for months that have not ended', async () => {
    await openBlackboxTab();
    expect(screen.getByLabelText('Pemasukan aktual Nov 2026')).toBeEnabled();
    expect(screen.getByLabelText('Pemasukan aktual Des 2026')).toBeDisabled();
  });

  it('stores an emptied input as null', async () => {
    await openBlackboxTab();
    const incomeBefore = firstDecision().actuals[0].income;
    const input = screen.getByLabelText('Pengeluaran aktual Jun 2026');
    fireEvent.change(input, { target: { value: '' } });
    fireEvent.blur(input);
    expect(firstDecision().actuals[0]).toEqual({ month: 1, income: incomeBefore, expense: null });
  });

  it('ignores non-numeric input', async () => {
    await openBlackboxTab();
    const input = screen.getByLabelText('Pengeluaran aktual Jun 2026');
    fireEvent.change(input, { target: { value: 'abc' } });
    fireEvent.blur(input);
    const expense = firstDecision().actuals[0].expense;
    expect(expense).toBeNull();
  });

  it('saves a typed amount rounded to whole rupiah', async () => {
    await openBlackboxTab();
    const input = screen.getByLabelText('Pemasukan aktual Nov 2026');
    fireEvent.change(input, { target: { value: '7250000.6' } });
    fireEvent.blur(input);
    expect(firstDecision().actuals.find((a) => a.month === 6)?.income).toBe(7_250_001);
  });

  it('still renders after the chosen scenario is deleted', async () => {
    const { workspace } = useChronosStore.getState();
    useChronosStore.getState().deleteScenario(workspace.scenarios[2].id);
    await openBlackboxTab();
    expect(screen.getByLabelText('Pemasukan aktual Jun 2026')).toBeInTheDocument();
    expect(screen.getByText(/Asumsi pengeluaran .* di bawah kenyataan/)).toBeInTheDocument();
  });

  it('shows the not-enough-data note', async () => {
    const store = useChronosStore.getState();
    store.createNewBlankWorkspace();
    const ws = useChronosStore.getState().workspace;
    const id = useChronosStore.getState().lockDecision({
      chosenScenarioId: ws.scenarios[0].id,
      title: 'Keputusan baru',
      reasoning: '',
      startMonth: '2026-09',
      stressConfig: getEffectiveStressConfig(ws, ws.scenarios[0]),
      stressResult: null,
    })!;
    useChronosStore.getState().updateDecisionActual(id, 1, { income: 8_000_000, expense: 5_000_000 });
    useChronosStore.getState().updateDecisionActual(id, 2, { income: 8_000_000, expense: 5_000_000 });
    await openBlackboxTab();
    expect(screen.getByText(/Data belum cukup/)).toBeInTheDocument();
    expect(screen.getByText('Dikunci terlambat')).toBeInTheDocument();
    expect(screen.queryByText(/di dalam pita/)).toBeNull();
  });

  it('edits the title and lessons without touching the reasoning', async () => {
    await openBlackboxTab();
    const reasoning = firstDecision().reasoning;
    const title = screen.getByLabelText('Judul keputusan');
    fireEvent.change(title, { target: { value: 'Judul baru' } });
    fireEvent.blur(title);
    const lessons = screen.getByLabelText('Catatan pelajaran');
    fireEvent.change(lessons, { target: { value: 'Biaya hidup diremehkan.' } });
    fireEvent.blur(lessons);
    expect(firstDecision().title).toBe('Judul baru');
    expect(firstDecision().lessons).toBe('Biaya hidup diremehkan.');
    expect(firstDecision().reasoning).toBe(reasoning);
  });

  it('shows an empty state when nothing is locked', async () => {
    useChronosStore.getState().createNewBlankWorkspace();
    await openBlackboxTab();
    expect(screen.getByText('Belum ada keputusan yang dikunci.')).toBeInTheDocument();
  });

  it('formats chart tooltip values without NaN for months that have no actual', () => {
    expect(formatTooltipAmount(undefined)).toBe('–');
    expect(formatTooltipAmount(null)).toBe('–');
    expect(formatTooltipAmount(1_500_000)).toMatch(/1\.500\.000/);
  });
});
