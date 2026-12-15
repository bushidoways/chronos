import { act, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import App from '../App';
import { getEffectiveStressConfig } from '../engine/stress/defaults';
import { useChronosStore } from '../store/useChronosStore';

describe('deleting a saved workspace from the header', () => {
  let decisionWorkspaceTitle = '';

  beforeEach(() => {
    localStorage.setItem('chronos_tour_seen_v1', '1');
    useChronosStore.setState({ savedWorkspaces: [], tourBannerDismissed: true, toast: null });
    const store = useChronosStore.getState();
    store.createNewBlankWorkspace();
    store.updateWorkspaceMeta({ title: 'Workspace berisi keputusan' });
    const ws = useChronosStore.getState().workspace;
    useChronosStore.getState().lockDecision({
      chosenScenarioId: ws.scenarios[0].id,
      title: 'Keputusan',
      reasoning: '',
      startMonth: '2026-09',
      stressConfig: getEffectiveStressConfig(ws, ws.scenarios[0]),
      stressResult: null,
    });
    decisionWorkspaceTitle = useChronosStore.getState().workspace.title;
    useChronosStore.getState().loadCareerPreset();
    useChronosStore.getState().closeTour(false);
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  async function clickDelete() {
    render(<App />);
    await act(async () => {
      await Promise.resolve();
    });
    fireEvent.click(screen.getAllByRole('button', { expanded: false }).find((b) => b.getAttribute('aria-haspopup') === 'menu')!);
    fireEvent.click(screen.getByRole('button', { name: `Hapus workspace ${decisionWorkspaceTitle}` }));
  }

  it('asks before deleting a workspace that holds locked decisions', async () => {
    const confirm = vi.spyOn(window, 'confirm').mockReturnValue(false);
    await clickDelete();
    expect(confirm).toHaveBeenCalledOnce();
    expect(
      useChronosStore.getState().savedWorkspaces.some((w) => w.title === decisionWorkspaceTitle)
    ).toBe(true);
  });
});
