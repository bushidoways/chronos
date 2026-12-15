import { describe, expect, it } from 'vitest';
import {
  calendarMonthOf,
  formatCalendarMonth,
  isLateLock,
  isMonthEnded,
  nextCalendarMonth,
  toCalendarMonth,
} from './calendar';

describe('calendar month helpers', () => {
  it('maps relative months onto calendar months across year boundaries', () => {
    expect(calendarMonthOf('2026-11', 1)).toBe('2026-11');
    expect(calendarMonthOf('2026-11', 3)).toBe('2027-01');
    expect(calendarMonthOf('2026-12', 13)).toBe('2027-12');
  });

  it('formats calendar months with short Indonesian names', () => {
    expect(formatCalendarMonth('2027-01')).toBe('Jan 2027');
    expect(formatCalendarMonth('2026-08')).toBe('Agu 2026');
  });

  it('reads the local calendar month of a date and the month after it', () => {
    expect(toCalendarMonth(new Date(2026, 11, 15))).toBe('2026-12');
    expect(nextCalendarMonth(new Date(2026, 11, 15))).toBe('2027-01');
  });

  it('treats only months before the current one as ended', () => {
    const today = new Date(2026, 11, 15);
    expect(isMonthEnded('2026-11', 1, today)).toBe(true);
    expect(isMonthEnded('2026-11', 2, today)).toBe(false);
  });

  it('flags a lock as late only when the start month precedes the lock month', () => {
    const lockedAt = new Date(2026, 11, 15).toISOString();
    expect(isLateLock(lockedAt, '2026-08')).toBe(true);
    expect(isLateLock(lockedAt, '2026-12')).toBe(false);
    expect(isLateLock(lockedAt, '2027-01')).toBe(false);
  });
});
