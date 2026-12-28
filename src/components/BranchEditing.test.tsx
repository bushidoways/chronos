import { fireEvent, render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { useChronosStore } from '../store/useChronosStore';
import { BranchInspector } from './BranchInspector';
import { BranchModal } from './BranchModal';

const store = () => useChronosStore.getState();

describe('editing paths', () => {
  beforeEach(() => {
    store().createNewBlankWorkspace();
    useChronosStore.setState({ toast: null });
  });

  it('lets the name be cleared while retyping but never stores it empty', () => {
    render(<BranchInspector onOpenForkModal={vi.fn()} />);
    fireEvent.click(screen.getByRole('button', { name: /Ubah Jalur/ }));
    const input = screen.getByLabelText('Nama Jalur');
    const activeName = () =>
      store().workspace.scenarios.find((s) => s.id === store().activeScenarioId)?.name;
    const original = activeName();

    fireEvent.change(input, { target: { value: '' } });
    expect(input).toHaveValue('');
    expect(activeName()).toBe(original);

    fireEvent.change(input, { target: { value: 'Baru' } });
    expect(activeName()).toBe('Baru');

    fireEvent.change(input, { target: { value: '' } });
    fireEvent.blur(input);
    expect(input).toHaveValue('Baru');
    expect(store().toast).toBeNull();
  });

  it('caps the no-salary gap at what the schema can store, even on a 60-month horizon', () => {
    store().updateSnapshot({ horizonMonths: 60 });
    store().updateScenarioStrategy(store().activeScenarioId, { incomePhaseMode: 'gap_then_new' });
    render(<BranchInspector onOpenForkModal={vi.fn()} />);
    fireEvent.click(screen.getByRole('button', { name: /Ubah Jalur/ }));
    fireEvent.change(screen.getByLabelText('Lama Jeda (Bln)'), { target: { value: '50' } });
    expect(screen.getByLabelText('Lama Jeda (Bln)')).toHaveValue(36);
  });

  it('does not rename the current path when no new path could be created', () => {
    while (store().workspace.scenarios.length < 6) store().addScenario();
    const names = store().workspace.scenarios.map((s) => s.name);
    render(<BranchModal open mode="new" parentId={null} defaultForkMonth={1} onClose={vi.fn()} />);
    const input = screen.getByLabelText('Nama Skenario');
    fireEvent.change(input, { target: { value: 'Ketujuh' } });
    fireEvent.submit(input.closest('form')!);
    expect(store().workspace.scenarios.map((s) => s.name)).toEqual(names);
  });
});
