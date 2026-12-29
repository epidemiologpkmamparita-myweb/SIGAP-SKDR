export interface UploadLogPeriod {
  week: number;
  year: number;
}

export type UploadLogAlertKind = 'regular' | 'alert' | 'mixed';

export interface UploadLogAlertInfo {
  kind: UploadLogAlertKind;
  alertCount: number;
  linkedCount: number;
}

interface CasePeriodLike {
  id?: string;
  epiWeek?: number | string;
  year?: number | string;
  caseCategory?: string;
}

interface UploadLogPeriodLike {
  fileName?: string;
  dataPeriods?: UploadLogPeriod[];
  importedCaseIds?: string[];
}

export function isAlertFileName(fileName?: string): boolean {
  if (!fileName) return false;
  return /(?:^|[_\s\-([/])alert(?:$|[_\s\-)\]/\.])/i.test(fileName);
}

export function sanitizeUploadLogPeriods(input: unknown): UploadLogPeriod[] {
  if (!Array.isArray(input)) return [];
  const seen = new Set<string>();
  const result: UploadLogPeriod[] = [];

  for (const item of input) {
    if (!item || typeof item !== 'object') continue;
    const rawWeek = Number((item as Record<string, unknown>).week);
    const rawYear = Number((item as Record<string, unknown>).year);
    if (!Number.isInteger(rawWeek) || rawWeek < 1 || rawWeek > 53) continue;
    if (!Number.isInteger(rawYear) || rawYear < 2000 || rawYear > 2100) continue;

    const key = `${rawYear}-${rawWeek}`;
    if (seen.has(key)) continue;
    seen.add(key);
    result.push({ week: rawWeek, year: rawYear });
  }

  result.sort((a, b) => (a.year !== b.year ? a.year - b.year : a.week - b.week));
  return result;
}

export function extractPeriodsFromCases(cases: CasePeriodLike[]): UploadLogPeriod[] {
  if (!Array.isArray(cases) || cases.length === 0) return [];
  return sanitizeUploadLogPeriods(
    cases.map((c) => ({
      week: Number(c?.epiWeek),
      year: Number(c?.year),
    }))
  );
}

export function buildCasePeriodMap(cases: CasePeriodLike[]): Map<string, UploadLogPeriod> {
  const map = new Map<string, UploadLogPeriod>();
  for (const c of cases) {
    if (!c?.id) continue;
    const week = Number(c.epiWeek);
    const year = Number(c.year);
    if (
      Number.isInteger(week) &&
      week >= 1 &&
      week <= 53 &&
      Number.isInteger(year) &&
      year >= 2000 &&
      year <= 2100
    ) {
      map.set(c.id, { week, year });
    }
  }
  return map;
}

export function buildCaseAlertMap(cases: CasePeriodLike[]): Map<string, boolean> {
  const map = new Map<string, boolean>();
  for (const c of cases) {
    if (!c?.id) continue;
    map.set(c.id, c.caseCategory === 'Kasus Alert');
  }
  return map;
}

export function resolveUploadLogAlertInfo(
  log: UploadLogPeriodLike,
  caseAlertMap: Map<string, boolean>
): UploadLogAlertInfo {
  let linkedCount = 0;
  let alertCount = 0;

  if (Array.isArray(log.importedCaseIds)) {
    for (const id of log.importedCaseIds) {
      if (!caseAlertMap.has(id)) continue;
      linkedCount += 1;
      if (caseAlertMap.get(id)) alertCount += 1;
    }
  }

  if (isAlertFileName(log.fileName)) {
    return { kind: 'alert', alertCount, linkedCount };
  }

  if (linkedCount > 0 && alertCount === linkedCount) {
    return { kind: 'alert', alertCount, linkedCount };
  }

  if (linkedCount > 0 && alertCount > 0) {
    return { kind: 'mixed', alertCount, linkedCount };
  }

  return { kind: 'regular', alertCount: 0, linkedCount };
}

export function resolveUploadLogPeriods(
  log: UploadLogPeriodLike,
  casePeriodMap: Map<string, UploadLogPeriod>
): UploadLogPeriod[] {
  const stored = sanitizeUploadLogPeriods(log.dataPeriods);
  if (stored.length > 0) return stored;

  if (!Array.isArray(log.importedCaseIds) || log.importedCaseIds.length === 0) {
    return [];
  }

  const derived: UploadLogPeriod[] = [];
  for (const id of log.importedCaseIds) {
    const period = casePeriodMap.get(id);
    if (period) derived.push(period);
  }
  return sanitizeUploadLogPeriods(derived);
}

function compressWeekRanges(weeks: number[], prefix: string): string {
  if (weeks.length === 0) return '';
  const sorted = [...new Set(weeks)].sort((a, b) => a - b);
  const parts: string[] = [];

  let start = sorted[0];
  let end = sorted[0];

  const flush = () => {
    if (start === end) {
      parts.push(`${prefix}${start}`);
    } else if (end === start + 1) {
      parts.push(`${prefix}${start}, ${prefix}${end}`);
    } else {
      parts.push(`${prefix}${start}–${prefix}${end}`);
    }
  };

  for (let i = 1; i < sorted.length; i += 1) {
    if (sorted[i] === end + 1) {
      end = sorted[i];
    } else {
      flush();
      start = sorted[i];
      end = sorted[i];
    }
  }
  flush();

  return parts.join(', ');
}

export function formatUploadLogPeriods(periods: UploadLogPeriod[]): string {
  const clean = sanitizeUploadLogPeriods(periods);
  if (clean.length === 0) return '—';

  const byYear = new Map<number, number[]>();
  for (const p of clean) {
    const list = byYear.get(p.year) || [];
    list.push(p.week);
    byYear.set(p.year, list);
  }

  const years = [...byYear.keys()].sort((a, b) => a - b);
  if (years.length === 1) {
    const year = years[0];
    const weeksText = compressWeekRanges(byYear.get(year) || [], 'M');
    return `${weeksText} • ${year}`;
  }

  return years
    .map((year) => {
      const weeksText = compressWeekRanges(byYear.get(year) || [], 'M');
      return `${weeksText}/${year}`;
    })
    .join(', ');
}

export function formatUploadLogPeriodsLong(periods: UploadLogPeriod[]): string {
  const clean = sanitizeUploadLogPeriods(periods);
  if (clean.length === 0) return 'Periode minggu & tahun belum terdeteksi';

  const byYear = new Map<number, number[]>();
  for (const p of clean) {
    const list = byYear.get(p.year) || [];
    list.push(p.week);
    byYear.set(p.year, list);
  }

  const years = [...byYear.keys()].sort((a, b) => a - b);
  return years
    .map((year) => `Minggu ke-${compressWeekRanges(byYear.get(year) || [], '')} Tahun ${year}`)
    .join(' | ');
}

export function getUploadLogPeriodSearchText(periods: UploadLogPeriod[]): string {
  const clean = sanitizeUploadLogPeriods(periods);
  if (clean.length === 0) return '';

  const tokens: string[] = [
    formatUploadLogPeriods(clean),
    formatUploadLogPeriodsLong(clean),
  ];

  for (const p of clean) {
    const padded = String(p.week).padStart(2, '0');
    tokens.push(
      `m${p.week}`,
      `m${padded}`,
      `w${p.week}`,
      `w${padded}`,
      `minggu ${p.week}`,
      `minggu ke-${p.week}`,
      String(p.year),
      `${p.week}/${p.year}`
    );
  }

  return tokens.join(' ').toLowerCase();
}
