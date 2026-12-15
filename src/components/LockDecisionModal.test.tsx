import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it } from 'vitest';
import App from '../App';
import { useChronosStore } from '../store/useChronosStore';

async function openLockDialog() {
  render(<App />);
  await act(async () => {
    await Promise.resolve();
  });
  fireEvent.click(screen.getByRole('button', { name: 'Kunci keputusan' }));
  return screen.findByRole('dialog', { name: 'Kunci keputusan' });
}

function copiesWithDecisions() {
  return useChronosStore
    .getState()
    .savedWorkspaces.filter((w) => !w.id.startsWith('preset-') && (w.decisions?.length ?? 0) > 0);
}

describe('Lock decision dialog', () => {
  beforeEach(() => {
    localStorage.setItem('chronos_tour_seen_v1', '1');
    const store = useChronosStore.getState();
    store.loadCareerPreset();
    store.setTrajectorySubTab('chart');
    store.closeTour(false);
    useChronosStore.setState({
      tourBannerDismissed: true,
      historyPast: [],
      historyFuture: [],
      savedWorkspaces: [],
      quickStartOpen: false,
      reportModalOpen: false,
      lockDecisionOpen: false,
      toast: null,
    });
  });

  it('locks a decision from the header and opens the Blackbox sub-tab', async () => {
    await openLockDialog();
    fireEvent.change(screen.getByLabelText('Alasan saat ini'), {
      target: { value: 'Alasan fiktif untuk tes.' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Kunci' }));
    await waitFor(() => expect(useChronosStore.getState().trajectorySubTab).toBe('blackbox'), {
      timeout: 4000,
    });
    const { workspace } = useChronosStore.getState();
    expect(workspace.id).not.toBe('preset-career-transition');
    expect(workspace.decisions).toHaveLength(1);
    expect(workspace.decisions![0].reasoning).toBe('Alasan fiktif untuk tes.');
    expect(workspace.decisions![0].stressBand).not.toBeNull();
    expect(screen.queryByRole('dialog', { name: 'Kunci keputusan' })).toBeNull();
  });

  it('shows the late-lock warning for a past start month', async () => {
    await openLockDialog();
    expect(screen.queryByText(/dikunci terlambat/)).toBeNull();
    fireEvent.change(screen.getByLabelText('Bulan mulai'), { target: { value: '2026-01' } });
    expect(screen.getByText(/dikunci terlambat/)).toBeInTheDocument();
  });

  it('a double click locks only once', async () => {
    await openLockDialog();
    const button = screen.getByRole('button', { name: 'Kunci' });
    fireEvent.click(button);
    fireEvent.click(button);
    await waitFor(() => expect(useChronosStore.getState().lockDecisionOpen).toBe(false), {
      timeout: 4000,
    });
    expect(copiesWithDecisions()).toHaveLength(1);
    expect(useChronosStore.getState().workspace.decisions).toHaveLength(1);
  });

  it('reports a failed lock instead of hanging silently', async () => {
    await openLockDialog();
    act(() => {
      useChronosStore.setState({
        lockDecision: () => {
          throw new Error('boom');
        },
      });
    });
    fireEvent.click(screen.getByRole('button', { name: 'Kunci' }));
    await waitFor(() => expect(useChronosStore.getState().toast?.tone).toBe('warn'), {
      timeout: 4000,
    });
    expect(useChronosStore.getState().toast?.message).toMatch(/gagal dikunci/i);
    expect(screen.getByRole('button', { name: 'Kunci' })).toBeEnabled();
  });
});
