const MONTH_NAMES = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];

function parse(calendarMonth: string): { year: number; monthIndex: number } {
  const [year, month] = calendarMonth.split('-').map(Number);
  return { year, monthIndex: month - 1 };
}

function format(year: number, monthIndex: number): string {
  const normalizedYear = year + Math.floor(monthIndex / 12);
  const normalizedIndex = ((monthIndex % 12) + 12) % 12;
  return `${normalizedYear}-${String(normalizedIndex + 1).padStart(2, '0')}`;
}

/** Calendar month (`YYYY-MM`) of relative simulation month `month`, where month 1 is `startMonth`. */
export function calendarMonthOf(startMonth: string, month: number): string {
  const { year, monthIndex } = parse(startMonth);
  return format(year, monthIndex + month - 1);
}

export function formatCalendarMonth(calendarMonth: string): string {
  const { year, monthIndex } = parse(calendarMonth);
  return `${MONTH_NAMES[monthIndex]} ${year}`;
}

export function toCalendarMonth(date: Date): string {
  return format(date.getFullYear(), date.getMonth());
}

export function nextCalendarMonth(today: Date): string {
  return format(today.getFullYear(), today.getMonth() + 1);
}

// `YYYY-MM` strings sort chronologically, so plain string comparison is enough.
export function isMonthEnded(startMonth: string, month: number, today: Date): boolean {
  return calendarMonthOf(startMonth, month) < toCalendarMonth(today);
}

export function isLateLock(lockedAt: string, startMonth: string): boolean {
  return startMonth < toCalendarMonth(new Date(lockedAt));
}
