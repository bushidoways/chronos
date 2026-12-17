import { describe, expect, it } from 'vitest';
import type { ScenarioSimulationResult } from '../types/chronos';
import { buildLedgerCsv, escapeCsvText } from './db';

describe('escapeCsvText (CSV / formula injection)', () => {
  it('quotes plain text and doubles inner quotes', () => {
    expect(escapeCsvText('Gaji "baru" masuk')).toBe('"Gaji ""baru"" masuk"');
  });

  it.each(['=HYPERLINK("http://evil","klik")', '+1+1', '-2+3', '@SUM(A1)', '\t=1', '\r=1'])(
    'neutralises formula-like text %j',
    (input) => {
      const cell = escapeCsvText(input);
      expect(cell.startsWith(`"'`)).toBe(true);
    }
  );

  it('leaves normal notes untouched', () => {
    expect(escapeCsvText('Biaya pelatihan')).toBe('"Biaya pelatihan"');
  });
});

describe('buildLedgerCsv', () => {
  it('escapes the free-text note column', () => {
    const point = {
      month: 1,
      baseIncome: 0,
      eventIncome: 0,
      totalIncome: 0,
      livingExpense: 0,
      eventExpense: 0,
      totalExpense: 0,
      netCashFlow: 0,
      startingBalance: 0,
      intraMonthLowBalance: 0,
      endingBalance: 0,
      emergencyTarget: 0,
      status: 'safe',
      causeNote: '=cmd|"/C calc"!A0',
    };
    const csv = buildLedgerCsv({ points: [point] } as unknown as ScenarioSimulationResult);
    const lastCell = csv.split('\n')[1].split(',').slice(13).join(',');
    expect(lastCell).toBe(`"'=cmd|""/C calc""!A0"`);
  });
});
