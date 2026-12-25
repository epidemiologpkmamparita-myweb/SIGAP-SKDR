import { AgeGroup, SkdrCase, WeeklyAlert } from '../types';
import { SKDR_DISEASES, VILLAGES_AMPARITA, DATA_SOURCES, CURRENT_EPI_WEEK, CURRENT_YEAR } from '../data/initialSkdrData';
import { getMasterDiseases } from './diseaseStorage';
import { getMasterVillages } from './villageStorage';

/**
 * Standard WHO / SKDR Epidemiological Calendar (Kalender Epidemiologi)
 * Rules:
 * 1. 1 Minggu Epidemiologi (Epi Week) dimulai pada hari MINGGU pukul 00:00 dan berakhir pada hari SABTU pukul 23:59.
 * 2. Minggu ke-1 (W01) adalah minggu pertama yang memuat minimal 4 hari dalam tahun baru (atau memuat tanggal 4 Januari).
 * 3. Batas akhir pelaporan mingguan (Form W2 SKDR) adalah hari SELASA pukul 12:00 WITA pada minggu berikutnya.
 */

export interface EpiWeekDetails {
  week: number;
  year: number;
  startDate: Date;
  endDate: Date;
  startDateFormatted: string;
  endDateFormatted: string;
  reportDeadlineFormatted: string;
}

/**
 * Calculates Epi Week (Minggu Epidemiologi) based on Sunday-to-Saturday standard.
 */
export function getEpiWeek(dateInput: string | Date): { week: number; year: number } {
  const target = new Date(dateInput);
  target.setHours(0, 0, 0, 0);

  // Standard rule: Week starts on Sunday.
  // We determine the Sunday of the target's week.
  const dayOfWeek = target.getDay(); // 0 = Sunday, 1 = Monday, ..., 6 = Saturday
  const sundayOfTargetWeek = new Date(target);
  sundayOfTargetWeek.setDate(target.getDate() - dayOfWeek);

  // The Wednesday of the week determines the epidemiological year
  const wednesdayOfWeek = new Date(sundayOfTargetWeek);
  wednesdayOfWeek.setDate(sundayOfTargetWeek.getDate() + 3);
  const epiYear = wednesdayOfWeek.getFullYear();

  // Find Sunday of Week 1 for epiYear
  // Jan 1st of epiYear
  const jan1 = new Date(epiYear, 0, 1);
  const jan1DayOfWeek = jan1.getDay(); // 0 = Sun, 1 = Mon, ..., 6 = Sat

  // If Jan 1 is Sun (0), Mon (1), Tue (2), Wed (3), Jan 1 is in Week 1.
  // The Sunday of Week 1 will be Jan 1 - jan1DayOfWeek.
  // If Jan 1 is Thu (4), Fri (5), Sat (6), Week 1 starts on the upcoming Sunday.
  let week1Sunday: Date;
  if (jan1DayOfWeek <= 3) {
    week1Sunday = new Date(epiYear, 0, 1 - jan1DayOfWeek);
  } else {
    week1Sunday = new Date(epiYear, 0, 1 + (7 - jan1DayOfWeek));
  }

  // Calculate difference in weeks between sundayOfTargetWeek and week1Sunday
  const diffDays = Math.round((sundayOfTargetWeek.getTime() - week1Sunday.getTime()) / (1000 * 60 * 60 * 24));
  let weekNum = Math.floor(diffDays / 7) + 1;

  if (weekNum < 1) {
    // Falls into the last week of previous year
    return getEpiWeek(new Date(epiYear - 1, 11, 28));
  }

  return { week: weekNum, year: epiYear };
}

/**
 * Returns a Date shifted so local getters reflect current Asia/Makassar (WITA / UTC+8) wall clock.
 */
export function getWitaDateParts(input: Date = new Date()): {
  year: number;
  month: number;
  day: number;
  hour: number;
  minute: number;
  second: number;
} {
  try {
    const formatter = new Intl.DateTimeFormat('en-CA', {
      timeZone: 'Asia/Makassar',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hour12: false,
    });
    const parts = formatter.formatToParts(input);
    const get = (type: string) => Number(parts.find((p) => p.type === type)?.value || 0);
    const h = get('hour');
    return {
      year: get('year'),
      month: get('month'),
      day: get('day'),
      hour: h === 24 ? 0 : h,
      minute: get('minute'),
      second: get('second'),
    };
  } catch {
    const wita = new Date(input.getTime() + 8 * 60 * 60 * 1000);
    return {
      year: wita.getUTCFullYear(),
      month: wita.getUTCMonth() + 1,
      day: wita.getUTCDate(),
      hour: wita.getUTCHours(),
      minute: wita.getUTCMinutes(),
      second: wita.getUTCSeconds(),
    };
  }
}

/**
 * Formats a timestamp string in WITA (Asia/Makassar): "YYYY-MM-DD HH:mm:ss"
 */
export function formatWitaTimestamp(input: Date = new Date()): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  const p = getWitaDateParts(input);
  return `${p.year}-${pad(p.month)}-${pad(p.day)} ${pad(p.hour)}:${pad(p.minute)}:${pad(p.second)}`;
}

/**
 * Returns the live epidemiological week & year based on current WITA date.
 */
export function getCurrentEpiPeriodWita(input: Date = new Date()): { week: number; year: number } {
  const p = getWitaDateParts(input);
  return getEpiWeek(new Date(p.year, p.month - 1, p.day));
}

/**
 * Returns the exact start date (Sunday) and end date (Saturday) for a given Epi Week.
 */
export function getEpiWeekDetails(week: number, year: number): EpiWeekDetails {
  const jan1 = new Date(year, 0, 1);
  const jan1Day = jan1.getDay();
  let week1Sunday: Date;
  if (jan1Day <= 3) {
    week1Sunday = new Date(year, 0, 1 - jan1Day);
  } else {
    week1Sunday = new Date(year, 0, 1 + (7 - jan1Day));
  }

  const startDate = new Date(week1Sunday);
  startDate.setDate(week1Sunday.getDate() + (week - 1) * 7);

  const endDate = new Date(startDate);
  endDate.setDate(startDate.getDate() + 6);

  // Deadline is the following Tuesday at 12:00 WITA
  const deadlineDate = new Date(endDate);
  deadlineDate.setDate(endDate.getDate() + 3); // Sunday + 6 + 3 = Tuesday

  const options: Intl.DateTimeFormatOptions = { day: 'numeric', month: 'short', year: 'numeric' };
  return {
    week,
    year,
    startDate,
    endDate,
    startDateFormatted: startDate.toLocaleDateString('id-ID', options),
    endDateFormatted: endDate.toLocaleDateString('id-ID', options),
    reportDeadlineFormatted: `${deadlineDate.toLocaleDateString('id-ID', options)} pukul 12:00 WITA`,
  };
}

/**
 * Generates the full 52 or 53 weeks list for a given year in Kalender Epidemiologi.
 */
export function generateYearlyEpiCalendar(year: number): EpiWeekDetails[] {
  const calendar: EpiWeekDetails[] = [];
  // Standard epidemiologic years have 52 or 53 weeks
  for (let w = 1; w <= 53; w++) {
    const details = getEpiWeekDetails(w, year);
    if (details.startDate.getFullYear() > year && details.week > 50) {
      break;
    }
    calendar.push(details);
    if (w === 52) {
      // Check if week 53 still belongs to this epiYear
      const check53 = getEpiWeek(new Date(year, 11, 31));
      if (check53.week !== 53) {
        break;
      }
    }
  }
  return calendar;
}

export function determineAgeGroup(years: number, months: number = 0, days?: number): AgeGroup {
  const safeYears = Math.max(0, Math.floor(Number(years) || 0));
  const safeMonths = Math.max(0, Math.floor(Number(months) || 0));

  // If days is explicitly specified
  if (days !== undefined && days >= 0 && safeYears === 0 && safeMonths === 0) {
    if (days <= 7) return '0–7 Hari';
    if (days <= 28) return '8–28 Hari';
    return '<1 Tahun';
  }

  const totalMonths = safeYears * 12 + safeMonths;
  if (totalMonths === 0) {
    return days !== undefined && days > 7 ? '8–28 Hari' : '0–7 Hari';
  }

  const effectiveYears = Math.floor(totalMonths / 12);
  if (effectiveYears < 1) {
    return '<1 Tahun';
  }

  // Children & Adults
  if (effectiveYears <= 4) return '1–4 Tahun';
  if (effectiveYears <= 9) return '5–9 Tahun';
  if (effectiveYears <= 14) return '10–14 Tahun';
  if (effectiveYears <= 19) return '15–19 Tahun';
  if (effectiveYears <= 44) return '20–44 Tahun';
  if (effectiveYears <= 54) return '45–54 Tahun';
  if (effectiveYears <= 59) return '55–59 Tahun';
  if (effectiveYears <= 70) return '60–70 Tahun';
  return '>70 Tahun';
}

export const AGE_GROUP_OPTIONS_WITH_CODE: { code: string; value: AgeGroup; label: string }[] = [
  { code: 'a', value: '0–7 Hari', label: 'a. 0–7 Hari' },
  { code: 'b', value: '8–28 Hari', label: 'b. 8–28 Hari' },
  { code: 'c', value: '<1 Tahun', label: 'c. <1 Tahun' },
  { code: 'd', value: '1–4 Tahun', label: 'd. 1–4 Tahun' },
  { code: 'e', value: '5–9 Tahun', label: 'e. 5–9 Tahun' },
  { code: 'f', value: '10–14 Tahun', label: 'f. 10–14 Tahun' },
  { code: 'g', value: '15–19 Tahun', label: 'g. 15–19 Tahun' },
  { code: 'h', value: '20–44 Tahun', label: 'h. 20–44 Tahun' },
  { code: 'i', value: '45–54 Tahun', label: 'i. 45–54 Tahun' },
  { code: 'j', value: '55–59 Tahun', label: 'j. 55–59 Tahun' },
  { code: 'k', value: '60–70 Tahun', label: 'k. 60–70 Tahun' },
  { code: 'l', value: '>70 Tahun', label: 'l. >70 Tahun' },
];

export function formatAgeGroupWithCode(ageGroup: AgeGroup): string {
  const found = AGE_GROUP_OPTIONS_WITH_CODE.find((o) => o.value === ageGroup);
  return found ? found.label : ageGroup;
}

export function hasRecognizableAgeGroup(input: string | undefined): boolean {
  if (!input || !input.trim()) return false;
  const clean = input.trim().toLowerCase();
  if (/^[a-l](\.|\)|\s|$)/i.test(clean)) return true;
  return (
    clean.includes('0-7') ||
    clean.includes('0–7') ||
    clean.includes('8-28') ||
    clean.includes('8–28') ||
    clean.includes('0-28') ||
    clean.includes('<1') ||
    clean.includes('< 1') ||
    clean.includes('29 hari') ||
    clean.includes('bayi') ||
    clean.includes('1-4') ||
    clean.includes('1–4') ||
    clean.includes('5-9') ||
    clean.includes('5–9') ||
    clean.includes('10-14') ||
    clean.includes('10–14') ||
    clean.includes('15-19') ||
    clean.includes('15–19') ||
    clean.includes('20-44') ||
    clean.includes('20–44') ||
    clean.includes('45-54') ||
    clean.includes('45–54') ||
    clean.includes('55-59') ||
    clean.includes('55–59') ||
    clean.includes('60-70') ||
    clean.includes('60–70') ||
    clean.includes('>70') ||
    clean.includes('> 70') ||
    clean.includes('70+') ||
    clean.includes('65+') ||
    clean.includes('lansia') ||
    clean.includes('55-64')
  );
}

/**
 * Normalizes any free-text or legacy age group string into the 12 standard SKDR categories.
 */
export function normalizeAgeGroup(input: string | undefined): AgeGroup {
  if (!input) return '20–44 Tahun';
  const clean = input.trim().toLowerCase();
  if (clean.includes('0-7') || clean.includes('0–7') || /^a(\.|\)|\s|$)/.test(clean)) return '0–7 Hari';
  if (clean.includes('8-28') || clean.includes('8–28') || clean.includes('0-28') || /^b(\.|\)|\s|$)/.test(clean)) return '8–28 Hari';
  if (clean.includes('<1') || clean.includes('< 1') || clean.includes('29 hari') || clean.includes('bayi') || /^c(\.|\)|\s|$)/.test(clean)) return '<1 Tahun';
  if (clean.includes('1-4') || clean.includes('1–4') || /^d(\.|\)|\s|$)/.test(clean)) return '1–4 Tahun';
  if (clean.includes('5-9') || clean.includes('5–9') || /^e(\.|\)|\s|$)/.test(clean)) return '5–9 Tahun';
  if (clean.includes('10-14') || clean.includes('10–14') || /^f(\.|\)|\s|$)/.test(clean)) return '10–14 Tahun';
  if (clean.includes('15-19') || clean.includes('15–19') || /^g(\.|\)|\s|$)/.test(clean)) return '15–19 Tahun';
  if (clean.includes('20-44') || clean.includes('20–44') || /^h(\.|\)|\s|$)/.test(clean)) return '20–44 Tahun';
  if (clean.includes('45-54') || clean.includes('45–54') || /^i(\.|\)|\s|$)/.test(clean)) return '45–54 Tahun';
  if (clean.includes('55-59') || clean.includes('55–59') || /^j(\.|\)|\s|$)/.test(clean)) return '55–59 Tahun';
  if (clean.includes('60-70') || clean.includes('60–70') || /^k(\.|\)|\s|$)/.test(clean)) return '60–70 Tahun';
  if (clean.includes('>70') || clean.includes('> 70') || clean.includes('70+') || clean.includes('65+') || clean.includes('lansia') || /^l(\.|\)|\s|$)/.test(clean)) return '>70 Tahun';
  if (clean.includes('55-64')) return '55–59 Tahun';
  return '20–44 Tahun';
}

export function getMonthFromDate(dateInput: string | Date): number {
  if (dateInput instanceof Date && !isNaN(dateInput.getTime())) {
    return dateInput.getMonth() + 1;
  }
  const str = String(dateInput || '').trim();
  const match = str.match(/^\d{4}-(\d{1,2})-\d{1,2}/);
  if (match) {
    const m = parseInt(match[1], 10);
    if (m >= 1 && m <= 12) return m;
  }
  const parsed = new Date(str);
  if (!isNaN(parsed.getTime())) {
    return parsed.getMonth() + 1;
  }
  return new Date().getMonth() + 1;
}

export function getQuarterFromMonth(month: number): number {
  const m = Math.min(12, Math.max(1, Math.round(month || 1)));
  return Math.ceil(m / 3);
}

export function parsePeriodNumber(val: unknown): number | undefined {
  if (val === null || val === undefined || val === '') return undefined;
  if (typeof val === 'number') {
    return isNaN(val) ? undefined : Math.round(val);
  }
  const match = String(val).match(/\d+/);
  if (!match) return undefined;
  const num = parseInt(match[0], 10);
  return isNaN(num) ? undefined : num;
}

export function normalizeDataSource(raw?: string): string {
  if (!raw || !raw.trim()) return DATA_SOURCES[0];
  const clean = raw.trim().toLowerCase();
  const exact = DATA_SOURCES.find((ds) => ds.toLowerCase() === clean);
  if (exact) return exact;
  if (clean.includes('rme pkm') || clean.includes('rme puskesmas') || clean === 'pkm') return 'RME PKM';
  if (clean.includes('pustu')) return 'RME Pustu';
  if (clean.includes('ugd') || clean.includes('igd')) return 'Manual UGD';
  if (clean.includes('rawat inap') || clean.includes('ranap')) return 'Manual Rawat Inap';
  if (clean.includes('nene mallomo') || clean.includes('nemal')) return 'RSUD Nene Mallomo';
  if (clean.includes('anugrah')) return 'RSU Anugrah';
  if (clean.includes('arifin')) return "RSUD Arifin Nu'mang";
  if (clean.includes('adinda')) return 'RSU Adinda';
  if (clean.includes('masyarakat') || clean.includes('aktif')) return 'Surveilans Aktif Masyarakat';
  if (clean.includes('jejaring')) return 'Jejaring Puskesmas';
  if (clean.includes('rme')) return 'RME PKM';
  return raw.trim();
}

export function calculateWeeklyAlerts(
  cases: SkdrCase[],
  currentWeek: number | 'all' | [number, number] = CURRENT_EPI_WEEK,
  currentYear: number = CURRENT_YEAR
): WeeklyAlert[] {
  const alertMap = new Map<string, WeeklyAlert>();

  // 1. FIRST PRIORITY: Explicitly group and generate alerts from cases inputted via "Input Data Alert" or "Upload Berkas Alert"
  // (where caseCategory === 'Kasus Alert' or zero tolerance diseases that require urgent response)
  const alertCases = cases.filter((c) => {
    const isAlertCategory = getCaseCategory(c) === 'Kasus Alert';
    const isYearMatch = !currentYear || c.year === currentYear;
    let isWeekMatch = true;
    if (Array.isArray(currentWeek)) {
      const minW = Math.min(currentWeek[0], currentWeek[1]);
      const maxW = Math.max(currentWeek[0], currentWeek[1]);
      isWeekMatch = c.epiWeek >= minW && c.epiWeek <= maxW;
    } else if (currentWeek !== 'all') {
      isWeekMatch = c.epiWeek === currentWeek;
    }
    return isAlertCategory && isYearMatch && isWeekMatch;
  });

  const diseaseByCode = new Map<string, string>();
  for (const d of getMasterDiseases()) {
    diseaseByCode.set(d.code, d.name);
  }

  for (const c of alertCases) {
    const key = `${c.village}_${c.diseaseCode}_${c.epiWeek}`;
    const diseaseName = diseaseByCode.get(c.diseaseCode) || c.diseaseName;

    if (!alertMap.has(key)) {
      alertMap.set(key, {
        diseaseCode: c.diseaseCode,
        diseaseName,
        village: c.village,
        currentCount: 0,
        previousCount: 0,
        thresholdNAB: 0,
        status: 'ALERT_KLB',
        epiWeek: c.epiWeek,
        year: c.year,
        source: 'upload_alert',
        alertCasesCount: 0,
        caseIds: [],
        pendingPeCount: 0,
        alertReason: `Sinyal Kasus Alert terdeteksi melalui Input Data Alert / Upload Berkas Alert di ${c.village} (${diseaseName}). Wajib Penyelidikan Epidemiologi (PE) dan verifikasi respon cepat < 24 Jam!`,
      });
    }

    const item = alertMap.get(key)!;
    item.currentCount += 1;
    item.alertCasesCount = (item.alertCasesCount || 0) + 1;
    if (c.id && !item.caseIds?.includes(c.id)) {
      item.caseIds = item.caseIds || [];
      item.caseIds.push(c.id);
    }
    if (!c.peConducted) {
      item.pendingPeCount = (item.pendingPeCount || 0) + 1;
    }
    item.alertReason = `Sinyal Kasus Alert (${item.currentCount} kasus) terdeteksi melalui Input Data Alert / Upload Berkas Alert di ${c.village} (${diseaseName}). Wajib Penyelidikan Epidemiologi (PE) dan verifikasi respon cepat < 24 Jam!`;
  }

  return Array.from(alertMap.values());
}

export const calculateAlertsFromThreshold = calculateWeeklyAlerts;

/**
 * Resolves the IBS case category ('Kasus Baru' vs 'Kasus Alert').
 * Kasus Alert hanya berasal dari data alert yang di-input/upload pada Fitur input data.
 */
export function getCaseCategory(caseItem: SkdrCase): 'Kasus Baru' | 'Kasus Alert' {
  if (caseItem.caseCategory === 'Kasus Alert') return 'Kasus Alert';
  return 'Kasus Baru';
}

export function formatDateId(dateStr: string): string {
  try {
    const d = new Date(dateStr);
    return d.toLocaleDateString('id-ID', {
      day: 'numeric',
      month: 'long',
      year: 'numeric',
    });
  } catch {
    return dateStr;
  }
}

export function normalizeVillageKey(name?: string): string {
  return String(name || '')
    .toLowerCase()
    .replace(/\b(kelurahan|kel\.?|desa)\b/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

export function normalizePatientNameKey(name?: string): string {
  return String(name || '').trim().toLowerCase().replace(/\s+/g, ' ');
}

export function normalizeNikKey(nik?: string): string {
  return String(nik || '').replace(/\D/g, '').trim();
}

/**
 * Category-agnostic identity key for duplicate/promotion detection within one unit.
 * Intentionally excludes caseCategory so Kasus Baru and Kasus Alert for the same
 * patient collapse into a single record instead of double-counting.
 */
export function buildCaseIdentityKey(c: Partial<SkdrCase>): string {
  const name = normalizePatientNameKey(c.patientName);
  const date = String(c.date || '').trim().slice(0, 10);
  const code = String(c.diseaseCode || '').trim().toUpperCase();
  const village = normalizeVillageKey(c.village);
  return `${date}|${code}|${village}|${name}`;
}

/**
 * Strict same-patient check within a single unit.
 * Matches date, disease code, normalized village, and normalized name;
 * further guards with NIK (when both present) or age (when both present)
 * to avoid falsely merging two distinct patients sharing the same name.
 */
export function isSamePatientCase(a: Partial<SkdrCase>, b: Partial<SkdrCase>): boolean {
  if (buildCaseIdentityKey(a) !== buildCaseIdentityKey(b)) return false;

  const nikA = normalizeNikKey(a.nik);
  const nikB = normalizeNikKey(b.nik);
  if (nikA && nikB) {
    return nikA === nikB;
  }

  const hasAgeA = typeof a.ageYears === 'number' && Number.isFinite(a.ageYears);
  const hasAgeB = typeof b.ageYears === 'number' && Number.isFinite(b.ageYears);
  if (hasAgeA && hasAgeB && a.ageYears !== b.ageYears) {
    return false;
  }
  if (hasAgeA && hasAgeB && a.ageYears === 0 && b.ageYears === 0) {
    const hasMoA = typeof a.ageMonths === 'number' && Number.isFinite(a.ageMonths);
    const hasMoB = typeof b.ageMonths === 'number' && Number.isFinite(b.ageMonths);
    if (hasMoA && hasMoB && a.ageMonths !== b.ageMonths) {
      return false;
    }
  }

  return true;
}

export function findMatchingCase<T extends Partial<SkdrCase>>(
  candidate: Partial<SkdrCase>,
  existingList: T[]
): T | undefined {
  return existingList.find((item) => isSamePatientCase(candidate, item));
}

export type CaseMergeAction = 'promoted_to_alert' | 'kept_alert' | 'duplicate';

/**
 * Merges a matching incoming case into the existing unit record.
 * - Kasus Baru -> Kasus Alert: promotes in place while preserving original ID and metadata.
 * - Kasus Alert -> Kasus Baru: preserves Kasus Alert (never downgrades).
 * - Same category: treats as duplicate and keeps the existing record.
 */
export function mergeCaseWithPromotion(
  existing: SkdrCase,
  incoming: SkdrCase
): { merged: SkdrCase; action: CaseMergeAction } {
  const existingCat = getCaseCategory(existing);
  const incomingCat = getCaseCategory(incoming);

  if (existingCat === 'Kasus Baru' && incomingCat === 'Kasus Alert') {
    return {
      action: 'promoted_to_alert',
      merged: {
        ...existing,
        caseCategory: 'Kasus Alert',
        nik: existing.nik || incoming.nik,
        icd10Code: existing.icd10Code || incoming.icd10Code,
        symptomsNote: existing.symptomsNote || incoming.symptomsNote,
        phone: existing.phone || incoming.phone,
        address: existing.address || incoming.address,
        rt: existing.rt || incoming.rt,
        rw: existing.rw || incoming.rw,
        mainComplaint: existing.mainComplaint || incoming.mainComplaint,
        additionalComplaint: existing.additionalComplaint || incoming.additionalComplaint,
        durationOfIllness: existing.durationOfIllness || incoming.durationOfIllness,
        status: existing.status || incoming.status,
        verified: true,
        peConducted: true,
      },
    };
  }

  if (existingCat === 'Kasus Alert' && incomingCat === 'Kasus Baru') {
    return {
      action: 'kept_alert',
      merged: {
        ...existing,
        verified: true,
        peConducted: true,
      },
    };
  }

  return {
    action: 'duplicate',
    merged: existing,
  };
}

/**
 * Filter cases within an arbitrary week range [startWeek, endWeek] inclusive.
 */
export function filterCasesByWeekRange(
  cases: SkdrCase[],
  startWeek: number,
  endWeek: number,
  year: number = 0
): SkdrCase[] {
  const minW = Math.min(startWeek, endWeek);
  const maxW = Math.max(startWeek, endWeek);
  return cases.filter(
    (c) => (!year || c.year === year) && Number(c.epiWeek) >= minW && Number(c.epiWeek) <= maxW
  );
}

/**
 * Aggregates trend curve data per week within the selected range.
 */
export interface WeeklyTrendPoint {
  week: number;
  label: string;
  total: number;
  newCount: number;
  alertCount: number;
  dbd: number;
  diare: number;
  ili: number;
  pneumonia: number;
  others: number;
  nabEstimated: number;
}

export const DEFAULT_WEEKLY_NAB = 6;

/**
 * Single source of truth for weekly Nilai Ambang Batas (NAB).
 * Uses the mean of preceding active weeks (minimum baseline 6 cases/week)
 * so Dashboard Epi-Curve, Trend tables, and Bulletin charts always match.
 */
export function computeWeeklyNab(
  cases: SkdrCase[],
  targetWeek: number,
  year: number = 0
): number {
  const priorCounts = new Map<number, number>();
  for (const c of cases) {
    if (year && c.year !== year) continue;
    const w = Number(c.epiWeek);
    if (!w || w >= targetWeek) continue;
    priorCounts.set(w, (priorCounts.get(w) || 0) + 1);
  }
  if (priorCounts.size === 0) return DEFAULT_WEEKLY_NAB;
  let sum = 0;
  for (const cnt of priorCounts.values()) sum += cnt;
  const mean = sum / priorCounts.size;
  return Math.max(DEFAULT_WEEKLY_NAB, Math.round(mean));
}

export function getWeeklyTrendData(
  cases: SkdrCase[],
  startWeek: number,
  endWeek: number,
  year: number = 0
): WeeklyTrendPoint[] {
  const minW = Math.min(startWeek, endWeek);
  const maxW = Math.max(startWeek, endWeek);

  const buckets = new Map<
    number,
    { total: number; newCount: number; alertCount: number; dbd: number; diare: number; ili: number; pneumonia: number }
  >();

  for (const c of cases) {
    if (year && c.year !== year) continue;
    const w = Number(c.epiWeek);
    if (w < minW || w > maxW) continue;
    let b = buckets.get(w);
    if (!b) {
      b = { total: 0, newCount: 0, alertCount: 0, dbd: 0, diare: 0, ili: 0, pneumonia: 0 };
      buckets.set(w, b);
    }
    b.total += 1;
    if (getCaseCategory(c) === 'Kasus Alert') {
      b.alertCount += 1;
    } else {
      b.newCount += 1;
    }
    if (c.diseaseCode === 'C') b.dbd += 1;
    else if (c.diseaseCode === 'A') b.diare += 1;
    else if (c.diseaseCode === 'Y') b.ili += 1;
    else if (c.diseaseCode === 'D') b.pneumonia += 1;
  }

  const points: WeeklyTrendPoint[] = [];
  for (let w = minW; w <= maxW; w++) {
    const b = buckets.get(w) || {
      total: 0,
      newCount: 0,
      alertCount: 0,
      dbd: 0,
      diare: 0,
      ili: 0,
      pneumonia: 0,
    };
    const others = b.total - (b.dbd + b.diare + b.ili + b.pneumonia);
    const nabEstimated = computeWeeklyNab(cases, w, year);

    points.push({
      week: w,
      label: `W${w < 10 ? '0' + w : w}`,
      total: b.total,
      newCount: b.newCount,
      alertCount: b.alertCount,
      dbd: b.dbd,
      diare: b.diare,
      ili: b.ili,
      pneumonia: b.pneumonia,
      others: Math.max(0, others),
      nabEstimated,
    });
  }

  return points;
}

/**
 * Disease distribution for Pie / Donut Chart.
 */
export interface DiseaseDistributionItem {
  code: string;
  name: string;
  count: number;
  percentage: number;
  color: string;
}

const PALETTE_COLORS = [
  '#059669', // emerald
  '#dc2626', // red
  '#2563eb', // blue
  '#d97706', // amber
  '#7c3aed', // violet
  '#0891b2', // cyan
  '#db2777', // pink
  '#4b5563', // gray
];

export function getDiseaseDistribution(
  cases: SkdrCase[],
  startWeek: number,
  endWeek: number,
  year: number = 0
): DiseaseDistributionItem[] {
  const rangeCases = filterCasesByWeekRange(cases, startWeek, endWeek, year);
  const total = rangeCases.length;
  if (total === 0) return [];

  const counts: Record<string, { code: string; name: string; count: number }> = {};
  for (const c of rangeCases) {
    if (!counts[c.diseaseCode]) {
      counts[c.diseaseCode] = { code: c.diseaseCode, name: c.diseaseName, count: 0 };
    }
    counts[c.diseaseCode].count += 1;
  }

  const items = Object.values(counts)
    .sort((a, b) => b.count - a.count)
    .map((item, idx) => ({
      code: item.code,
      name: item.name,
      count: item.count,
      percentage: Math.round((item.count / total) * 1000) / 10,
      color: PALETTE_COLORS[idx % PALETTE_COLORS.length],
    }));

  return items;
}

/**
 * Village distribution for Bar Chart.
 */
export interface VillageDistributionItem {
  village: string;
  count: number;
  percentage: number;
  dbd: number;
  diare: number;
  sourceUnitId?: string;
  sourceUnitName?: string;
}

export function getVillageDistribution(
  cases: SkdrCase[],
  startWeek: number,
  endWeek: number,
  year: number = 0
): VillageDistributionItem[] {
  const rangeCases = filterCasesByWeekRange(cases, startWeek, endWeek, year);
  const total = Math.max(1, rangeCases.length);
  const byVillage = new Map<string, { count: number; dbd: number; diare: number }>();
  const byUnitVillage = new Map<string, { count: number; dbd: number; diare: number }>();

  for (const c of rangeCases) {
    const k = normalizeVillageKey(c.village);
    let entry = byVillage.get(k);
    if (!entry) {
      entry = { count: 0, dbd: 0, diare: 0 };
      byVillage.set(k, entry);
    }
    entry.count += 1;
    if (c.diseaseCode === 'C') entry.dbd += 1;
    if (c.diseaseCode === 'A') entry.diare += 1;

    if (c.sourceUnitId) {
      const unitKey = `${c.sourceUnitId}::${k}`;
      let unitEntry = byUnitVillage.get(unitKey);
      if (!unitEntry) {
        unitEntry = { count: 0, dbd: 0, diare: 0 };
        byUnitVillage.set(unitKey, unitEntry);
      }
      unitEntry.count += 1;
      if (c.diseaseCode === 'C') unitEntry.dbd += 1;
      if (c.diseaseCode === 'A') unitEntry.diare += 1;
    }
  }

  return getMasterVillages()
    .filter((v) => v.id !== 'v-10' && v.type !== 'Luar Wilayah')
    .map((v) => {
      const k = normalizeVillageKey(v.name);
      const entry = v.sourceUnitId
        ? byUnitVillage.get(`${v.sourceUnitId}::${k}`) || { count: 0, dbd: 0, diare: 0 }
        : byVillage.get(k) || { count: 0, dbd: 0, diare: 0 };
      return {
        village: v.name,
        count: entry.count,
        percentage: Math.round((entry.count / total) * 1000) / 10,
        dbd: entry.dbd,
        diare: entry.diare,
        sourceUnitId: v.sourceUnitId,
        sourceUnitName: v.sourceUnitName,
      };
    })
    .sort((a, b) => b.count - a.count);
}

/**
 * Demographic distribution for Age & Gender Bar Chart.
 */
export interface DemographicDistributionItem {
  ageGroup: string;
  total: number;
  male: number;
  female: number;
}

export const OFFICIAL_STANDARD_AGE_GROUPS: AgeGroup[] = [
  '0–7 Hari',
  '8–28 Hari',
  '<1 Tahun',
  '1–4 Tahun',
  '5–9 Tahun',
  '10–14 Tahun',
  '15–19 Tahun',
  '20–44 Tahun',
  '45–54 Tahun',
  '55–59 Tahun',
  '60–70 Tahun',
  '>70 Tahun',
];

export function getDemographicDistribution(
  cases: SkdrCase[],
  startWeek: number,
  endWeek: number,
  year: number = 0
): DemographicDistributionItem[] {
  const rangeCases = filterCasesByWeekRange(cases, startWeek, endWeek, year);
  const byAge = new Map<string, { total: number; male: number; female: number }>();

  for (const c of rangeCases) {
    const grp = normalizeAgeGroup(c.ageGroup);
    let entry = byAge.get(grp);
    if (!entry) {
      entry = { total: 0, male: 0, female: 0 };
      byAge.set(grp, entry);
    }
    entry.total += 1;
    if (c.gender === 'L' || c.gender === 'Laki-laki') entry.male += 1;
    else if (c.gender === 'P' || c.gender === 'Perempuan') entry.female += 1;
  }

  return OFFICIAL_STANDARD_AGE_GROUPS.map((grp) => {
    const entry = byAge.get(grp) || { total: 0, male: 0, female: 0 };
    return {
      ageGroup: grp,
      total: entry.total,
      male: entry.male,
      female: entry.female,
    };
  });
}
