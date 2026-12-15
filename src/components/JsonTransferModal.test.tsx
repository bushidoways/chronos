import { fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { getEffectiveStressConfig } from '../engine/stress/defaults';
import { serializeWorkspaceToJson } from '../storage/db';
import { useChronosStore } from '../store/useChronosStore';
import { JsonTransferModal } from './JsonTransferModal';

function importJson(json: string) {
  render(<JsonTransferModal />);
  fireEvent.change(screen.getByPlaceholderText(/Tempel isi JSON/), { target: { value: json } });
  fireEvent.click(screen.getByRole('button', { name: 'Validasi & Muat JSON' }));
}

describe('JSON import over locked decisions', () => {
  beforeEach(() => {
    useChronosStore.getState().createNewBlankWorkspace();
    useChronosStore.setState({ jsonModalOpen: true, toast: null });
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('asks before overwriting a workspace that has decisions', () => {
    const ws = useChronosStore.getState().workspace;
    const incoming = serializeWorkspaceToJson({ ...ws, title: 'Versi impor' });
    useChronosStore.getState().lockDecision({
      chosenScenarioId: ws.scenarios[0].id,
      title: 'Keputusan',
      reasoning: '',
      startMonth: '2026-09',
      stressConfig: getEffectiveStressConfig(ws, ws.scenarios[0]),
      stressResult: null,
    });
    const confirm = vi.spyOn(window, 'confirm').mockReturnValue(false);
    importJson(incoming);
    expect(confirm).toHaveBeenCalledOnce();
    const after = useChronosStore.getState().workspace;
    expect(after.title).not.toBe('Versi impor');
    expect(after.decisions).toHaveLength(1);
    expect(useChronosStore.getState().jsonModalOpen).toBe(true);
  });

  it('imports without asking when there are no decisions', () => {
    const ws = useChronosStore.getState().workspace;
    const confirm = vi.spyOn(window, 'confirm');
    importJson(serializeWorkspaceToJson({ ...ws, title: 'Versi impor' }));
    expect(confirm).not.toHaveBeenCalled();
    expect(useChronosStore.getState().workspace.title).toBe('Versi impor');
  });
});
