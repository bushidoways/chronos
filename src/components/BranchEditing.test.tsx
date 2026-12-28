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

  it('forks from the chosen month and keeps later additions out of the shared past', () => {
    const parent = store().workspace.scenarios[0];
    const { unmount } = render(
      <BranchModal open mode="fork" parentId={parent.id} defaultForkMonth={6} onClose={vi.fn()} />
    );
    expect(screen.getByText(/Bulan 1–5 ikut/)).toBeInTheDocument();
    const name = screen.getByLabelText('Nama Skenario');
    fireEvent.change(name, { target: { value: 'Resign bulan 6' } });
    fireEvent.submit(name.closest('form')!);
    unmount();

    const child = () => store().workspace.scenarios.find((s) => s.name === 'Resign bulan 6')!;
    const saved = (id: string) => store().simulations[id].points.map((p) => p.endingBalance);
    expect(saved(child().id)).toEqual(saved(parent.id));

    store().setSelectedMonth(2);
    render(<BranchInspector onOpenForkModal={vi.fn()} />);
    expect(screen.getByTestId('fork-trunk-note')).toHaveTextContent('berlaku mulai bulan ke-6');
    fireEvent.click(screen.getAllByRole('button', { name: /\(Bln 6\)$/ })[0]);
    expect(child().events.at(-1)?.startMonth).toBe(6);
    expect(saved(child().id).slice(0, 6)).toEqual(saved(parent.id).slice(0, 6));
    expect(saved(child().id)[6]).not.toBe(saved(parent.id)[6]);

    // editing the parent moves the shared months of both paths together
    const before = saved(child().id)[3];
    store().updateScenarioStrategy(parent.id, { livingCostDeltaPct: 10 });
    expect(saved(child().id)[3]).not.toBe(before);
    expect(saved(child().id).slice(0, 6)).toEqual(saved(parent.id).slice(0, 6));
  });
});
