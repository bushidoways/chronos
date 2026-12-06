import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { createCareerTransitionPreset } from '../data/presets';
import { createDefaultStressConfig } from '../engine/stress/defaults';
import { StressConfigEditor } from './StressConfigEditor';

const { snapshot } = createCareerTransitionPreset();

function renderEditor(startMonthMax: number) {
  const base = createDefaultStressConfig(snapshot);
  const config = {
    ...base,
    shocks: [{ ...base.shocks[0], startMonthMax }],
  };
  return render(
    <StressConfigEditor config={config} snapshot={snapshot} onChange={vi.fn()} onReset={vi.fn()} />
  );
}

describe('StressConfigEditor horizon hints', () => {
  it('warns when a shock can start after the horizon', () => {
    renderEditor(24);
    expect(screen.getByText(/melebihi horizon \(12 bulan\)/i)).toBeInTheDocument();
  });

  it('warns when a shock stops starting before the horizon ends', () => {
    renderEditor(6);
    expect(screen.getByText(/berakhir di bulan 6, sebelum akhir horizon/i)).toBeInTheDocument();
  });

  it('shows no hint when the start range matches the horizon', () => {
    renderEditor(12);
    expect(screen.queryByText(/melebihi horizon/i)).toBeNull();
    expect(screen.queryByText(/sebelum akhir horizon/i)).toBeNull();
  });

  it('does not report a change while the user is still typing', () => {
    const onChange = vi.fn();
    const config = createDefaultStressConfig(snapshot);
    render(
      <StressConfigEditor config={config} snapshot={snapshot} onChange={onChange} onReset={vi.fn()} />
    );
    const field = screen.getByLabelText('Gaji saat ini (%) maks');
    fireEvent.change(field, { target: { value: '1' } });
    expect(onChange).not.toHaveBeenCalled();
    fireEvent.blur(field);
    expect(onChange).toHaveBeenCalledTimes(1);
  });
});

describe('StressConfigEditor percent bounds', () => {
  it('clamps a typed percent above 500 instead of saving it', () => {
    const onChange = vi.fn();
    const config = createDefaultStressConfig(snapshot);
    render(
      <StressConfigEditor config={config} snapshot={snapshot} onChange={onChange} onReset={vi.fn()} />
    );
    const max = screen.getByLabelText('Gaji saat ini (%) maks');
    fireEvent.change(max, { target: { value: '99999' } });
    fireEvent.blur(max);
    expect(onChange.mock.calls.at(-1)?.[0].assumptions.incomePct.max).toBe(500);
  });
});
