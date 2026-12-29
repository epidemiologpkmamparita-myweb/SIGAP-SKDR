import * as XLSX from 'xlsx';
import ExcelJS from 'exceljs';
import { SkdrCase, DiseaseInfo, VillageInfo } from '../types';
import { DATA_SOURCES } from '../data/initialSkdrData';
import {
  AGE_GROUP_OPTIONS_WITH_CODE,
  determineAgeGroup,
  formatAgeGroupWithCode,
  getEpiWeek,
  getMonthFromDate,
  getQuarterFromMonth,
  hasRecognizableAgeGroup,
  normalizeAgeGroup,
  normalizeDataSource,
  parsePeriodNumber,
} from './epidemiology';
import { getMasterDiseases } from './diseaseStorage';
import { getMasterVillages } from './villageStorage';

const ExcelWorkbookCtor: typeof ExcelJS.Workbook =
  (ExcelJS as unknown as { Workbook?: typeof ExcelJS.Workbook; default?: { Workbook?: typeof ExcelJS.Workbook } }).Workbook ||
  (ExcelJS as unknown as { default?: { Workbook?: typeof ExcelJS.Workbook } }).default?.Workbook ||
  ExcelJS.Workbook;

export const TEMPLATE_16_COLUMNS = [
  'Nomor',
  'Tanggal',
  'Nama Lengkap',
  'Jenis Kelamin (L/P)',
  'Umur (Tahun)',
  'Umur (Bulan)',
  'Golongan Umur',
  'Alamat Domisili',
  'ICD 10',
  'Jenis/Nama Penyakit',
  'Sumber Data',
  'Jenis Kasus',
  'Minggu Ke',
  'Bulan Ke',
  'Triwulan Ke',
  'Tahun',
] as const;

export interface ParsedCaseRow {
  isValid: boolean;
  errors: string[];
  rawRow: Record<string, any>;
  data?: Partial<SkdrCase>;
}

export interface ExcelUnitContext {
  unitName?: string;
  kecamatan?: string;
  kabupaten?: string;
  uploaderName?: string;
}

function buildUnitSlug(unitName?: string): string {
  const cleaned = (unitName || '')
    .trim()
    .replace(/[^a-zA-Z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '');
  return cleaned;
}

/**
 * Normalizes village string to official Puskesmas Amparita working area
 */
export function matchVillageAmparita(villageRaw: string, customVillages?: VillageInfo[]): VillageInfo | undefined {
  if (!villageRaw) return undefined;
  const clean = villageRaw.trim().toUpperCase();
  const activeVillages = customVillages || getMasterVillages();

  // 1. Direct match by exact name or stripped name
  const exact = activeVillages.find((v) => {
    const rawClean = v.name.replace('Kelurahan ', '').replace('Desa ', '').trim().toUpperCase();
    return clean === rawClean || clean === v.name.toUpperCase();
  });
  if (exact) return exact;

  if (clean.includes('AMPARITA')) return activeVillages.find((v) => v.name.includes('Amparita'));
  if (clean.includes('ARATENG')) return activeVillages.find((v) => v.name.includes('Arateng'));
  if (clean.includes('BAULA')) return activeVillages.find((v) => v.name.includes('Baula'));
  if (clean.includes('TODANG') || clean.includes('TODDANG')) return activeVillages.find((v) => v.name.includes('Toddang Pulu'));
  if (clean.includes('MASSEPE')) return activeVillages.find((v) => v.name.includes('Massepe'));
  if (clean.includes('PAJALELE')) return activeVillages.find((v) => v.name.includes('Pajalele'));
  if (clean.includes('TEPPO')) return activeVillages.find((v) => v.name.includes('Teppo'));
  if (clean.includes('TETEAJI')) return activeVillages.find((v) => v.name.includes('Teteaji'));
  if (clean.includes('POLEWALI')) return activeVillages.find((v) => v.name.includes('Polewali'));
  if (clean.includes('LUAR') || clean.includes('LAIN') || clean.includes('NON') || clean.includes('RUJUK')) {
    return activeVillages.find((v) => v.name.includes('Luar Wilayah'));
  }

  return activeVillages.find((v) => v.name.toUpperCase().includes(clean) || clean.includes(v.name.toUpperCase()));
}

/**
 * Matches ICD-10 or Disease Name to official 24 SKDR Diseases
 * Based on WHO ICD-10 version 2010 rules:
 * - Code without first decimal (e.g. A00) covers all first-decimal sub-codes (A00.0, A00.1, A00.9)
 * - Specific code (e.g. W55.0, J06.9, A09) matches parent category
 */
export function matchIcd10ToSkdr(
  icdCandidate: string,
  diseaseNameCandidate?: string,
  symptomsCandidate?: string,
  customDiseases?: DiseaseInfo[]
): DiseaseInfo | undefined {
  const activeDiseases = customDiseases || getMasterDiseases();
  const cleanCode = (icdCandidate || '').trim().toUpperCase();
  const cleanName = (diseaseNameCandidate || '').trim().toLowerCase();
  const cleanSymptoms = (symptomsCandidate || '').trim().toLowerCase();

  // 1. Direct match by official SKDR disease code (e.g. A, B, C, P, AA, AC, AD, etc.)
  let direct = activeDiseases.find((d) => d.code.toUpperCase() === cleanCode);
  if (direct) return direct;

  // 2. Exact match or WHO 2010 first-decimal rule match (e.g. A00 covers A00.0, A00.1, A00.9)
  const primaryIcdCode = cleanCode.includes(',') ? cleanCode.split(',')[0].trim() : cleanCode;
  if (primaryIcdCode) {
    const baseCode = primaryIcdCode.split('.')[0].trim();
    const directIcdMatch = activeDiseases.find((d) => {
      const list = (d.icd10 || '').split(',').map((s) => s.trim().toUpperCase());
      return list.some((item) => {
        // Exact match (misal: A00 === A00, atau A00.1 === A00.1)
        if (item === primaryIcdCode) return true;
        // Aturan WHO 2010: Kode 3 karakter tanpa desimal (misal: A00) mencakup seluruh desimal pertamanya (A00.0, A00.1, A00.9)
        if (primaryIcdCode.startsWith(item + '.')) return true;
        // Kecocokan dengan kode dasar
        if (item === baseCode) return true;
        return false;
      });
    });
    if (directIcdMatch) return directIcdMatch;
  }

  // 3. Match by ICD-10 code with WHO 2010 decimal rule
  if (cleanCode) {
    const baseCode = cleanCode.split('.')[0].trim();

    // Priority mappings for SKDR indicator diseases
    if (cleanCode.startsWith('W54') || cleanCode.startsWith('W55') || cleanCode === 'A82' || cleanCode.startsWith('Z20.3')) {
      return activeDiseases.find((d) => d.code === 'P'); // Kasus GHPR (Gigitan Hewan Penular Rabies)
    }
    if (cleanCode.startsWith('A09') || cleanCode.startsWith('A02') || cleanCode.startsWith('A04') || cleanCode.startsWith('A08')) {
      return activeDiseases.find((d) => d.code === 'A'); // Diare Akut
    }
    if (cleanCode.startsWith('A03') || cleanCode.startsWith('A06')) {
      return activeDiseases.find((d) => d.code === 'E'); // Diare Berdarah
    }
    if (cleanCode.startsWith('A01')) {
      return activeDiseases.find((d) => d.code === 'F'); // Suspek Demam Tifoid
    }
    if (cleanCode.startsWith('A00')) {
      return activeDiseases.find((d) => d.code === 'S'); // Suspek Kolera
    }
    if (cleanCode.startsWith('A90') || cleanCode.startsWith('A91')) {
      return activeDiseases.find((d) => d.code === 'C'); // Suspek Dengue
    }
    if (cleanCode.startsWith('B05') || cleanCode.startsWith('B06')) {
      return activeDiseases.find((d) => d.code === 'K'); // Suspek Campak
    }
    if (cleanCode.startsWith('A36')) {
      return activeDiseases.find((d) => d.code === 'L'); // Kasus Observasi Difteri
    }
    if (cleanCode.startsWith('A80')) {
      return activeDiseases.find((d) => d.code === 'M'); // Lumpuh Layuh Akut (AFP)
    }
    if (cleanCode.startsWith('A22')) {
      return activeDiseases.find((d) => d.code === 'T'); // Suspek Antraks
    }
    if (cleanCode.startsWith('A27')) {
      return activeDiseases.find((d) => d.code === 'U'); // Suspek Leptospirosis
    }
    if (cleanCode.startsWith('A92.0') || cleanCode.startsWith('A92')) {
      return activeDiseases.find((d) => d.code === 'H'); // Suspek Chikungunya
    }
    if (cleanCode.startsWith('J09')) {
      return activeDiseases.find((d) => d.code === 'J'); // Suspek Flu Burung pada Manusia
    }
    if (cleanCode.startsWith('J12') || cleanCode.startsWith('J13') || cleanCode.startsWith('J14') || cleanCode.startsWith('J15') || cleanCode.startsWith('J16') || cleanCode.startsWith('J17') || cleanCode.startsWith('J18')) {
      return activeDiseases.find((d) => d.code === 'D'); // Pneumonia
    }
    if (
      cleanCode.startsWith('J00') ||
      cleanCode.startsWith('J01') ||
      cleanCode.startsWith('J02') ||
      cleanCode.startsWith('J03') ||
      cleanCode.startsWith('J04') ||
      cleanCode.startsWith('J05') ||
      cleanCode.startsWith('J06') ||
      cleanCode.startsWith('J20') ||
      cleanCode.startsWith('J21') ||
      cleanCode.startsWith('J22')
    ) {
      return activeDiseases.find((d) => d.code === 'AA'); // ISPA
    }
    if (cleanCode.startsWith('J10') || cleanCode.startsWith('J11')) {
      return activeDiseases.find((d) => d.code === 'Y'); // ILI (Influenza Like Illness)
    }
    if (cleanCode.startsWith('B08.4') || cleanCode.startsWith('B08')) {
      return activeDiseases.find((d) => d.code === 'Z'); // Suspek HFMD
    }
    if (cleanCode.startsWith('B26')) {
      return activeDiseases.find((d) => d.code === 'AC'); // Gondongan (Mumps)
    }
    if (cleanCode.startsWith('A37')) {
      return activeDiseases.find((d) => d.code === 'AB'); // Pertusis
    }
    if (cleanCode.startsWith('B50') || cleanCode.startsWith('B51') || cleanCode.startsWith('B52') || cleanCode.startsWith('B53') || cleanCode.startsWith('B54')) {
      return activeDiseases.find((d) => d.code === 'B'); // Malaria Konfirmasi
    }

    // Generic match against icd10 or icd10Detail string
    const genericFound = activeDiseases.find((d) => {
      const fullIcd = `${d.icd10 || ''} ${d.icd10Detail || ''}`.toUpperCase();
      return fullIcd.includes(cleanCode) || fullIcd.includes(baseCode);
    });
    if (genericFound) return genericFound;
  }

  // 4. Fallback match by disease name
  if (cleanName) {
    if (cleanName.includes('rabies') || cleanName.includes('gigitan') || cleanName.includes('ghpr')) {
      return activeDiseases.find((d) => d.code === 'P');
    }
    if (cleanName.includes('ispa')) {
      return activeDiseases.find((d) => d.code === 'AA');
    }
    if (cleanName.includes('diare') && (cleanName.includes('darah') || cleanName.includes('disentri'))) {
      return activeDiseases.find((d) => d.code === 'E');
    }
    if (cleanName.includes('diare')) {
      return activeDiseases.find((d) => d.code === 'A');
    }
    if (cleanName.includes('campak') || cleanName.includes('measles') || cleanName.includes('rubella')) {
      return activeDiseases.find((d) => d.code === 'K');
    }
    if (cleanName.includes('difteri') || cleanName.includes('diphtheria')) {
      return activeDiseases.find((d) => d.code === 'L');
    }
    if (cleanName.includes('afp') || cleanName.includes('lumpuh layuh') || cleanName.includes('polio')) {
      return activeDiseases.find((d) => d.code === 'M');
    }
    if (cleanName.includes('kolera') || cleanName.includes('cholera')) {
      return activeDiseases.find((d) => d.code === 'S');
    }
    if (cleanName.includes('dengue') || cleanName.includes('dbd') || cleanName.includes('demam berdarah')) {
      return activeDiseases.find((d) => d.code === 'C');
    }
    if (cleanName.includes('tifoid') || cleanName.includes('typhoid') || cleanName.includes('tipes')) {
      return activeDiseases.find((d) => d.code === 'F');
    }
    if (cleanName.includes('pneumonia') || cleanName.includes('radang paru')) {
      return activeDiseases.find((d) => d.code === 'D');
    }
    if (cleanName.includes('malaria')) {
      return activeDiseases.find((d) => d.code === 'B');
    }
    if (cleanName.includes('ili') || cleanName.includes('influenza')) {
      return activeDiseases.find((d) => d.code === 'Y');
    }
    if (cleanName.includes('hfmd') || cleanName.includes('flu singapur')) {
      return activeDiseases.find((d) => d.code === 'Z');
    }
    if (cleanName.includes('gondong')) {
      return activeDiseases.find((d) => d.code === 'AC');
    }
    if (cleanName.includes('pertusis') || cleanName.includes('batuk rejan')) {
      return activeDiseases.find((d) => d.code === 'AB');
    }

    return activeDiseases.find((d) => {
      const dLower = d.name.toLowerCase();
      return dLower.includes(cleanName) || cleanName.includes(dLower);
    });
  }

  // 5. Intelligent Syndromic Fallback: If both ICD-X and Disease Name are missing, infer from symptoms
  if (cleanSymptoms) {
    if (
      cleanSymptoms.includes('gigitan anjing') ||
      cleanSymptoms.includes('gigitan kucing') ||
      cleanSymptoms.includes('gigitan kera') ||
      cleanSymptoms.includes('rabies') ||
      cleanSymptoms.includes('ghpr')
    ) {
      return activeDiseases.find((d) => d.code === 'P'); // Kasus GHPR (Gigitan Hewan Penular Rabies)
    }
    if (
      (cleanSymptoms.includes('diare') || cleanSymptoms.includes('mencret') || cleanSymptoms.includes('bab cair')) &&
      (cleanSymptoms.includes('darah') || cleanSymptoms.includes('lendir'))
    ) {
      return activeDiseases.find((d) => d.code === 'E'); // Diare Berdarah (Disentri)
    }
    if (
      cleanSymptoms.includes('diare') ||
      cleanSymptoms.includes('mencret') ||
      cleanSymptoms.includes('bab cair') ||
      cleanSymptoms.includes('buang air besar cair')
    ) {
      return activeDiseases.find((d) => d.code === 'A'); // Diare Akut
    }
    if (cleanSymptoms.includes('kolera') || cleanSymptoms.includes('cucian beras')) {
      return activeDiseases.find((d) => d.code === 'S'); // Suspek Kolera
    }
    if (
      cleanSymptoms.includes('dengue') ||
      cleanSymptoms.includes('dbd') ||
      cleanSymptoms.includes('tourniquet') ||
      cleanSymptoms.includes('uji rumple leede') ||
      (cleanSymptoms.includes('demam') && (cleanSymptoms.includes('bintik merah') || cleanSymptoms.includes('petekie')))
    ) {
      return activeDiseases.find((d) => d.code === 'C'); // Suspek Dengue
    }
    if (
      cleanSymptoms.includes('campak') ||
      cleanSymptoms.includes('morbili') ||
      cleanSymptoms.includes('measles') ||
      (cleanSymptoms.includes('demam') && (cleanSymptoms.includes('ruam') || cleanSymptoms.includes('bercak merah')))
    ) {
      return activeDiseases.find((d) => d.code === 'K'); // Suspek Campak
    }
    if (
      cleanSymptoms.includes('difteri') ||
      cleanSymptoms.includes('pseudomembran') ||
      cleanSymptoms.includes('selaput putih tenggorokan')
    ) {
      return activeDiseases.find((d) => d.code === 'L'); // Kasus Observasi Difteri
    }
    if (
      cleanSymptoms.includes('lumpuh layuh') ||
      cleanSymptoms.includes('afp') ||
      cleanSymptoms.includes('polio') ||
      cleanSymptoms.includes('tungkai lemas mendadak')
    ) {
      return activeDiseases.find((d) => d.code === 'M'); // Lumpuh Layuh Akut (AFP)
    }
    if (
      cleanSymptoms.includes('tipes') ||
      cleanSymptoms.includes('tifoid') ||
      cleanSymptoms.includes('demam bertahap') ||
      cleanSymptoms.includes('lidah kotor')
    ) {
      return activeDiseases.find((d) => d.code === 'F'); // Suspek Demam Tifoid
    }
    if (
      cleanSymptoms.includes('ispa') ||
      cleanSymptoms.includes('batuk pilek') ||
      cleanSymptoms.includes('faringitis') ||
      cleanSymptoms.includes('nasofaringitis')
    ) {
      return activeDiseases.find((d) => d.code === 'AA'); // ISPA
    }
    if (
      cleanSymptoms.includes('pneumonia') ||
      cleanSymptoms.includes('napas cepat') ||
      cleanSymptoms.includes('tarikan dinding dada')
    ) {
      return activeDiseases.find((d) => d.code === 'D'); // Pneumonia
    }
    if (
      cleanSymptoms.includes('hfmd') ||
      cleanSymptoms.includes('flu singapura') ||
      cleanSymptoms.includes('lepuh tangan dan kaki')
    ) {
      return activeDiseases.find((d) => d.code === 'Z'); // Suspek HFMD
    }
    if (cleanSymptoms.includes('gondong') || cleanSymptoms.includes('parotitis')) {
      return activeDiseases.find((d) => d.code === 'AC'); // Gondongan
    }
  }

  return undefined;
}

/**
 * Generates official Excel Template matching the exact 16-column SKDR format:
 * 1. Nomor
 * 2. Tanggal
 * 3. Nama Lengkap
 * 4. Jenis Kelamin (L/P)
 * 5. Umur (Tahun)
 * 6. Umur (Bulan)
 * 7. Golongan Umur
 * 8. Alamat Domisili
 * 9. ICD 10
 * 10. Jenis/Nama Penyakit
 * 11. Sumber Data
 * 12. Jenis Kasus
 * 13. Minggu Ke
 * 14. Bulan Ke
 * 15. Triwulan Ke
 * 16. Tahun
 */
function parseYmdToUtcDate(dateStr: string): Date | string {
  const m = dateStr.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!m) return dateStr;
  return new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])));
}

function buildDatePeriodFormulas(r: number) {
  const dtExpr = `IF(ISNUMBER(B${r}),B${r},IF(MID(TRIM(B${r}),5,1)="-",DATE(VALUE(LEFT(TRIM(B${r}),4)),VALUE(MID(TRIM(B${r}),6,2)),VALUE(MID(TRIM(B${r}),9,2))),DATEVALUE(TRIM(B${r}))))`;
  const epiYearExpr = `YEAR((${dtExpr})-WEEKDAY(${dtExpr},1)+4)`;
  const jan1Expr = `DATE(${epiYearExpr},1,1)`;
  const w1SunExpr = `${jan1Expr}+IF(WEEKDAY(${jan1Expr},1)<=4,1-WEEKDAY(${jan1Expr},1),8-WEEKDAY(${jan1Expr},1))`;
  const curSunExpr = `(${dtExpr})-WEEKDAY(${dtExpr},1)+1`;

  return {
    weekFormula: `IF(B${r}="","",IFERROR("Minggu ke-"&(INT((${curSunExpr}-(${w1SunExpr}))/7)+1),""))`,
    monthFormula: `IF(B${r}="","",IFERROR("Bulan ke-"&MONTH(${dtExpr}),""))`,
    quarterFormula: `IF(B${r}="","",IFERROR("Triwulan ke-"&(INT((MONTH(${dtExpr})-1)/3)+1),""))`,
    yearFormula: `IF(B${r}="","",IFERROR(YEAR(${dtExpr}),""))`,
  };
}

function buildAgeGroupFormula(r: number): string {
  const yVal = `IF(TRIM(E${r}&"")="",0,IFERROR(VALUE(E${r}),0))`;
  const mVal = `IF(TRIM(F${r}&"")="",0,IFERROR(VALUE(F${r}),0))`;
  const totM = `((${yVal})*12+(${mVal}))`;
  const effY = `INT(${totM}/12)`;

  return `IF(AND(TRIM(E${r}&"")="",TRIM(F${r}&"")=""),"",IFERROR(IF(${totM}<=0,"a. 0–7 Hari",IF(${effY}<1,"c. <1 Tahun",IF(${effY}<=4,"d. 1–4 Tahun",IF(${effY}<=9,"e. 5–9 Tahun",IF(${effY}<=14,"f. 10–14 Tahun",IF(${effY}<=19,"g. 15–19 Tahun",IF(${effY}<=44,"h. 20–44 Tahun",IF(${effY}<=54,"i. 45–54 Tahun",IF(${effY}<=59,"j. 55–59 Tahun",IF(${effY}<=70,"k. 60–70 Tahun","l. >70 Tahun")))))))))),""))`;
}

async function downloadWorkbookBuffer(wb: ExcelJS.Workbook, fileName: string): Promise<void> {
  const buffer = await wb.xlsx.writeBuffer();
  const blob = new Blob([buffer], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = fileName;
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

const MAIN_COL_WIDTHS = [
  8,  // 1. Nomor
  14, // 2. Tanggal
  24, // 3. Nama Lengkap
  20, // 4. Jenis Kelamin (L/P)
  14, // 5. Umur (Tahun)
  14, // 6. Umur (Bulan)
  20, // 7. Golongan Umur
  26, // 8. Alamat Domisili
  13, // 9. ICD 10
  36, // 10. Jenis/Nama Penyakit
  28, // 11. Sumber Data
  14, // 12. Jenis Kasus
  15, // 13. Minggu Ke
  14, // 14. Bulan Ke
  16, // 15. Triwulan Ke
  10, // 16. Tahun
];

const THIN_BORDER: Partial<ExcelJS.Borders> = {
  top: { style: 'thin', color: { argb: 'FFD1D5DB' } },
  left: { style: 'thin', color: { argb: 'FFD1D5DB' } },
  bottom: { style: 'thin', color: { argb: 'FFD1D5DB' } },
  right: { style: 'thin', color: { argb: 'FFD1D5DB' } },
};

export async function generateSkdrExcelTemplate(
  templateType: 'all' | 'Kasus Baru' | 'Kasus Alert' = 'all',
  unitContext?: ExcelUnitContext
): Promise<void> {
  const wb = new ExcelWorkbookCtor();
  const unitLabel = (unitContext?.unitName || '').trim();
  wb.creator = unitLabel ? `SKDR ${unitLabel}` : 'Sistem SKDR Puskesmas';
  wb.created = new Date();

  const headers = [...TEMPLATE_16_COLUMNS];
  const diseases = getMasterDiseases();
  const villages = getMasterVillages();
  const pickVillage = (idx: number) =>
    villages[idx % Math.max(villages.length, 1)]?.name || 'Kelurahan/Desa Wilayah Kerja';

  let sampleRows: any[][] = [];

  if (templateType === 'Kasus Baru') {
    sampleRows = [
      [1, '2026-02-03', 'CONTOH PASIEN 1', 'L', 3, 1, 'd. 1–4 Tahun', pickVillage(0), 'A09', 'Diare Akut', 'RME PKM', 'Baru', 'Minggu ke-5', 'Bulan ke-2', 'Triwulan ke-1', 2026],
      [2, '2026-02-04', 'CONTOH PASIEN 2', 'P', 32, 2, 'h. 20–44 Tahun', pickVillage(1), 'J06.9', 'ISPA', 'RME Pustu', 'Baru', 'Minggu ke-5', 'Bulan ke-2', 'Triwulan ke-1', 2026],
      [3, '2026-02-05', 'CONTOH PASIEN 3', 'L', 61, 8, 'k. 60–70 Tahun', pickVillage(2), 'J06', 'ISPA', 'Manual UGD', 'Baru', 'Minggu ke-5', 'Bulan ke-2', 'Triwulan ke-1', 2026],
      [4, '2026-02-06', 'CONTOH PASIEN 4', 'P', 0, 0, 'a. 0–7 Hari', pickVillage(3), 'A09', 'Diare Akut', 'Manual Rawat Inap', 'Baru', 'Minggu ke-5', 'Bulan ke-2', 'Triwulan ke-1', 2026],
      [5, '2026-02-07', 'CONTOH PASIEN 5', 'P', 9, 4, 'e. 5–9 Tahun', pickVillage(4), 'A90', 'Suspek Dengue', 'RSUD Nene Mallomo', 'Baru', 'Minggu ke-5', 'Bulan ke-2', 'Triwulan ke-1', 2026],
      [6, '2026-02-08', 'CONTOH PASIEN 6', 'L', 45, 5, 'i. 45–54 Tahun', pickVillage(5), 'A01', 'Suspek Demam Tifoid', 'Surveilans Aktif Masyarakat', 'Baru', 'Minggu ke-6', 'Bulan ke-2', 'Triwulan ke-1', 2026],
    ];
  } else if (templateType === 'Kasus Alert') {
    sampleRows = [
      [1, '2026-02-03', 'CONTOH ALERT 1', 'L', 8, 8, 'e. 5–9 Tahun', pickVillage(0), 'W55.0', 'Kasus GHPR (Gigitan Hewan Penular Rabies)', 'Manual UGD', 'Alert', 'Minggu ke-5', 'Bulan ke-2', 'Triwulan ke-1', 2026],
      [2, '2026-02-04', 'CONTOH ALERT 2', 'L', 5, 3, 'e. 5–9 Tahun', pickVillage(1), 'B05', 'Suspek Campak', 'RME PKM', 'Alert', 'Minggu ke-5', 'Bulan ke-2', 'Triwulan ke-1', 2026],
      [3, '2026-02-05', 'CONTOH ALERT 3', 'P', 0, 6, 'c. <1 Tahun', pickVillage(2), 'A36', 'Kasus Observasi Difteri', 'RSUD Arifin Nu\'mang', 'Alert', 'Minggu ke-5', 'Bulan ke-2', 'Triwulan ke-1', 2026],
      [4, '2026-02-06', 'CONTOH ALERT 4', 'L', 2, 6, 'd. 1–4 Tahun', pickVillage(3), 'A80', 'Lumpuh Layuh Akut (AFP)', 'Surveilans Aktif Masyarakat', 'Alert', 'Minggu ke-5', 'Bulan ke-2', 'Triwulan ke-1', 2026],
      [5, '2026-02-07', 'CONTOH ALERT 5', 'P', 38, 4, 'h. 20–44 Tahun', pickVillage(4), 'A00', 'Suspek Kolera', 'RSU Anugrah', 'Alert', 'Minggu ke-5', 'Bulan ke-2', 'Triwulan ke-1', 2026],
    ];
  } else {
    sampleRows = [
      [1, '2026-02-03', 'CONTOH PASIEN 1', 'L', 3, 1, 'd. 1–4 Tahun', pickVillage(0), 'A09', 'Diare Akut', 'RME PKM', 'Baru', 'Minggu ke-5', 'Bulan ke-2', 'Triwulan ke-1', 2026],
      [2, '2026-02-04', 'CONTOH ALERT 1', 'L', 8, 8, 'e. 5–9 Tahun', pickVillage(1), 'W55.0', 'Kasus GHPR (Gigitan Hewan Penular Rabies)', 'Manual UGD', 'Alert', 'Minggu ke-5', 'Bulan ke-2', 'Triwulan ke-1', 2026],
      [3, '2026-02-05', 'CONTOH PASIEN 2', 'P', 32, 2, 'h. 20–44 Tahun', pickVillage(2), 'J06.9', 'ISPA', 'RME Pustu', 'Baru', 'Minggu ke-5', 'Bulan ke-2', 'Triwulan ke-1', 2026],
      [4, '2026-02-06', 'CONTOH PASIEN 3', 'P', 0, 0, 'a. 0–7 Hari', pickVillage(3), 'J18', 'Pneumonia', 'Jejaring Puskesmas', 'Baru', 'Minggu ke-5', 'Bulan ke-2', 'Triwulan ke-1', 2026],
    ];
  }

  const sheetTitle =
    templateType === 'Kasus Baru'
      ? 'Input_Data_Kasus_SKDR'
      : templateType === 'Kasus Alert'
      ? 'Input_Data_Alert_SKDR'
      : 'Template_Input_SKDR';

  const maxInputRow = 501; // Rows 2..501 (500 data rows ready for entry with dropdowns & formulas)
  const diseaseLastRow = 3 + diseases.length;
  const villageLastRow = 1 + villages.length;
  const sourceLastRow = 1 + DATA_SOURCES.length;

  // Sheet 1: Input Utama (16 Kolom Standar + Fitur Drop-down List + Rumus Tanggal Otomatis)
  const wsMain = wb.addWorksheet(sheetTitle, {
    views: [{ state: 'frozen', ySplit: 1 }],
  });
  wsMain.columns = headers.map((header, idx) => ({
    header,
    key: `col_${idx + 1}`,
    width: MAIN_COL_WIDTHS[idx] || 16,
  }));

  const headerRow = wsMain.getRow(1);
  headerRow.height = 28;
  const headerFillArgb = templateType === 'Kasus Alert' ? 'FFBE123C' : 'FF047857';
  headerRow.eachCell((cell, colNumber) => {
    cell.font = { bold: true, color: { argb: 'FFFFFFFF' }, size: 10 };
    const isUnifiedCategoryCol = templateType === 'all' && colNumber === 12;
    cell.fill = {
      type: 'pattern',
      pattern: 'solid',
      fgColor: { argb: isUnifiedCategoryCol ? 'FF9F1239' : headerFillArgb },
    };
    cell.alignment = { vertical: 'middle', horizontal: 'center', wrapText: true };
    cell.border = THIN_BORDER;
  });

  // Populate sample rows with live Excel formulas + cached result
  sampleRows.forEach((rowVals, idx) => {
    const r = idx + 2;
    const periods = buildDatePeriodFormulas(r);
    const ageFormula = buildAgeGroupFormula(r);
    const row = wsMain.getRow(r);
    row.values = [
      rowVals[0],
      parseYmdToUtcDate(String(rowVals[1])),
      rowVals[2],
      rowVals[3],
      rowVals[4],
      rowVals[5],
      { formula: ageFormula, result: rowVals[6] },
      rowVals[7],
      rowVals[8],
      rowVals[9],
      rowVals[10],
      rowVals[11],
      { formula: periods.weekFormula, result: rowVals[12] },
      { formula: periods.monthFormula, result: rowVals[13] },
      { formula: periods.quarterFormula, result: rowVals[14] },
      { formula: periods.yearFormula, result: rowVals[15] },
    ];
    row.getCell(2).numFmt = 'yyyy-mm-dd';
    row.eachCell({ includeEmpty: true }, (cell, colNumber) => {
      if (colNumber <= 16) {
        cell.border = THIN_BORDER;
        cell.font = { size: 10 };
        cell.alignment = {
          vertical: 'middle',
          horizontal: colNumber === 1 || colNumber === 4 || colNumber === 5 || colNumber === 6 || colNumber === 16 ? 'center' : 'left',
        };
      }
    });
  });

  // Pre-populate formulas on remaining blank template rows (rows after sampleRows up to maxInputRow)
  const firstEmptyRow = sampleRows.length + 2;
  for (let r = firstEmptyRow; r <= maxInputRow; r++) {
    const periods = buildDatePeriodFormulas(r);
    const row = wsMain.getRow(r);
    row.getCell(1).value = { formula: `IF(AND(B${r}="",C${r}=""),"",ROW()-1)` };
    row.getCell(2).numFmt = 'yyyy-mm-dd';
    row.getCell(7).value = { formula: buildAgeGroupFormula(r) };
    row.getCell(9).value = {
      formula: `IF(J${r}="","",IFERROR(INDEX(Daftar_Penyakit_ICD10!$H$4:$H$${diseaseLastRow},MATCH(J${r},Daftar_Penyakit_ICD10!$C$4:$C$${diseaseLastRow},0)),""))`,
    };
    row.getCell(13).value = { formula: periods.weekFormula };
    row.getCell(14).value = { formula: periods.monthFormula };
    row.getCell(15).value = { formula: periods.quarterFormula };
    row.getCell(16).value = { formula: periods.yearFormula };

    for (let c = 1; c <= 16; c++) {
      const cell = row.getCell(c);
      cell.border = THIN_BORDER;
      cell.font = { size: 10 };
    }
  }

  const addRangeDataValidation = (range: string, validation: ExcelJS.DataValidation) => {
    const wsWithDv = wsMain as ExcelJS.Worksheet & {
      dataValidations?: { add: (address: string, rule: ExcelJS.DataValidation) => void };
    };
    wsWithDv.dataValidations?.add(range, validation);
  };

  // Native Excel Data Validation (Drop-down Lists) on rows 2..501
  addRangeDataValidation(`D2:D${maxInputRow}`, {
    type: 'list',
    allowBlank: true,
    formulae: ['"L,P"'],
    showInputMessage: true,
    promptTitle: 'Jenis Kelamin (L/P)',
    prompt: 'Pilih L (Laki-laki) atau P (Perempuan)',
    showErrorMessage: true,
    errorTitle: 'Pilihan Tidak Valid',
    error: 'Silakan pilih L atau P dari daftar drop-down.',
  });

  addRangeDataValidation(`G2:G${maxInputRow}`, {
    type: 'list',
    allowBlank: true,
    formulae: ['Referensi_Dropdown!$A$2:$A$13'],
    showInputMessage: true,
    promptTitle: 'Golongan Umur (a - l)',
    prompt: 'Pilih kategori Golongan Umur dari daftar drop-down (a. 0–7 Hari s/d l. >70 Tahun).',
    showErrorMessage: true,
    errorTitle: 'Golongan Umur Tidak Valid',
    error: 'Silakan pilih Golongan Umur yang tersedia di daftar drop-down.',
  });

  addRangeDataValidation(`H2:H${maxInputRow}`, {
    type: 'list',
    allowBlank: true,
    formulae: [`Daftar_Wilayah_Kerja!$B$2:$B$${villageLastRow}`],
    showInputMessage: true,
    promptTitle: 'Alamat Domisili (Wilayah Kerja)',
    prompt: 'Pilih Kelurahan/Desa dari daftar Kelola Wilayah Kerja.',
    showErrorMessage: true,
    errorTitle: 'Wilayah Tidak Valid',
    error: 'Silakan pilih Alamat Domisili dari daftar drop-down Wilayah Kerja.',
  });

  addRangeDataValidation(`J2:J${maxInputRow}`, {
    type: 'list',
    allowBlank: true,
    formulae: [`Daftar_Penyakit_ICD10!$C$4:$C$${diseaseLastRow}`],
    showInputMessage: true,
    promptTitle: 'Jenis/Nama Penyakit (ICD-10)',
    prompt: 'Pilih Jenis/Nama Penyakit dari Katalog Padanan ICD-10. Kolom ICD 10 akan menyesuaikan otomatis.',
    showErrorMessage: true,
    errorTitle: 'Penyakit Tidak Valid',
    error: 'Silakan pilih Jenis/Nama Penyakit dari daftar drop-down Katalog Padanan ICD-10.',
  });

  addRangeDataValidation(`K2:K${maxInputRow}`, {
    type: 'list',
    allowBlank: true,
    formulae: [`Referensi_Dropdown!$C$2:$C$${sourceLastRow}`],
    showInputMessage: true,
    promptTitle: 'Sumber Data (10 Unit)',
    prompt: 'Pilih Sumber Data resmi dari daftar drop-down.',
    showErrorMessage: true,
    errorTitle: 'Sumber Data Tidak Valid',
    error: 'Silakan pilih salah satu dari 10 Sumber Data di daftar drop-down.',
  });

  addRangeDataValidation(`L2:L${maxInputRow}`, {
    type: 'list',
    allowBlank: true,
    formulae: ['"Baru,Alert"'],
    showInputMessage: true,
    promptTitle: 'Jenis Kasus (Baru / Alert)',
    prompt: 'Pilih "Baru" untuk kasus rutin atau "Alert" untuk sinyal KLB (otomatis berwarna merah).',
    showErrorMessage: true,
    errorTitle: 'Jenis Kasus Tidak Valid',
    error: 'Silakan pilih Baru atau Alert dari daftar drop-down.',
  });

  // Conditional formatting on column L (Jenis Kasus): Alert -> soft red, Baru -> soft green
  wsMain.addConditionalFormatting({
    ref: `L2:L${maxInputRow}`,
    rules: [
      {
        type: 'cellIs',
        priority: 1,
        operator: 'equal',
        formulae: ['"Alert"'],
        style: {
          fill: {
            type: 'pattern',
            pattern: 'solid',
            bgColor: { argb: 'FFFEE2E2' },
            fgColor: { argb: 'FFFEE2E2' },
          },
          font: {
            bold: true,
            color: { argb: 'FF991B1B' },
          },
        },
      },
      {
        type: 'cellIs',
        priority: 2,
        operator: 'equal',
        formulae: ['"Baru"'],
        style: {
          fill: {
            type: 'pattern',
            pattern: 'solid',
            bgColor: { argb: 'FFECFDF5' },
            fgColor: { argb: 'FFECFDF5' },
          },
          font: {
            bold: true,
            color: { argb: 'FF065F46' },
          },
        },
      },
    ],
  });

  // Sheet 2: Daftar Penyakit & Katalog Padanan ICD-10
  const wsDiseases = wb.addWorksheet('Daftar_Penyakit_ICD10', {
    views: [{ state: 'frozen', ySplit: 1 }],
  });
  const diseaseHeaders = [
    'No',
    'Kode SKDR',
    'Jenis/Nama Penyakit',
    'ICD 10',
    'Rincian Subkode ICD-10',
    'Status Zero Tolerance',
    'Kriteria Alert / Respon',
    'Kode ICD-10 Utama',
  ];
  wsDiseases.columns = [
    { header: diseaseHeaders[0], width: 6 },
    { header: diseaseHeaders[1], width: 14 },
    { header: diseaseHeaders[2], width: 42 },
    { header: diseaseHeaders[3], width: 22 },
    { header: diseaseHeaders[4], width: 55 },
    { header: diseaseHeaders[5], width: 24 },
    { header: diseaseHeaders[6], width: 45 },
    { header: diseaseHeaders[7], width: 16 },
  ];
  wsDiseases.getRow(1).eachCell((cell) => {
    cell.font = { bold: true, color: { argb: 'FFFFFFFF' }, size: 10 };
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF0F766E' } };
  });
  wsDiseases.addRow([
    '1',
    'CATATAN 1',
    'Dasar Klasifikasi ICD-10 Versi 2010: https://icd.who.int/browse10/2010/en#/',
    'WHO 2010',
    'Standar Katalog Padanan ICD-10',
    '-',
    'Semua pengkodean penyakit berpedoman pada Katalog Padanan ICD-10',
    '-',
  ]);
  wsDiseases.addRow([
    '2',
    'CATATAN 2',
    'Aturan Desimal: Kode tanpa desimal (contoh A00) mencakup seluruh subkode di bawahnya (A00.0, A00.1, A00.9)',
    'Prefix 3 Karakter',
    'Otomatis mencakup .0 s/d .9',
    '-',
    'Mendukung input kode 3 karakter maupun spesifik desimal',
    '-',
  ]);
  diseases.forEach((d, idx) => {
    const primaryIcd = (d.icd10 || '').split(',')[0].trim() || '-';
    wsDiseases.addRow([
      String(idx + 3),
      d.code,
      d.name,
      d.icd10 || '-',
      d.icd10Detail || '-',
      d.isZeroTolerance ? 'YA (1 Kasus = ALERT)' : 'TIDAK (NAB)',
      d.alertThresholdRule,
      primaryIcd,
    ]);
  });

  // Sheet 3: Daftar Wilayah Kerja Puskesmas (Kelola Wilayah Kerja)
  const wsVillages = wb.addWorksheet('Daftar_Wilayah_Kerja', {
    views: [{ state: 'frozen', ySplit: 1 }],
  });
  wsVillages.columns = [
    { header: 'No', width: 6 },
    { header: 'Alamat Domisili (Nama Lengkap)', width: 32 },
    { header: 'Nama Singkat (Alternatif)', width: 26 },
    { header: 'Jenis Wilayah', width: 16 },
    { header: 'Kecamatan', width: 18 },
    { header: 'Kabupaten', width: 28 },
  ];
  wsVillages.getRow(1).eachCell((cell) => {
    cell.font = { bold: true, color: { argb: 'FFFFFFFF' }, size: 10 };
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF0F766E' } };
  });
  const kecLabel = (unitContext?.kecamatan || '').trim() || 'Wilayah Kerja';
  const kabLabel = (unitContext?.kabupaten || '').trim() || 'Kabupaten/Kota';
  villages.forEach((v, i) => {
    wsVillages.addRow([
      i + 1,
      v.name,
      v.name.replace('Kelurahan ', '').replace('Desa ', '').toUpperCase(),
      v.type,
      v.type === 'Luar Wilayah' ? 'Luar Wilayah' : kecLabel,
      kabLabel,
    ]);
  });

  // Sheet 4: Referensi Drop-down (Golongan Umur a-l, 10 Sumber Data, L/P, Jenis Kasus)
  const wsRefs = wb.addWorksheet('Referensi_Dropdown', {
    views: [{ state: 'frozen', ySplit: 1 }],
  });
  wsRefs.columns = [
    { header: 'Golongan Umur (a - l)', width: 24 },
    { header: 'Nilai Singkat Umur', width: 18 },
    { header: 'Sumber Data Resmi (10 Unit)', width: 32 },
    { header: 'Jenis Kelamin (L/P)', width: 20 },
    { header: 'Jenis Kasus', width: 24 },
  ];
  wsRefs.getRow(1).eachCell((cell) => {
    cell.font = { bold: true, color: { argb: 'FFFFFFFF' }, size: 10 };
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF0F766E' } };
  });
  const maxRefRows = Math.max(AGE_GROUP_OPTIONS_WITH_CODE.length, DATA_SOURCES.length);
  for (let idx = 0; idx < maxRefRows; idx++) {
    wsRefs.addRow([
      AGE_GROUP_OPTIONS_WITH_CODE[idx]?.label || '',
      AGE_GROUP_OPTIONS_WITH_CODE[idx]?.value || '',
      DATA_SOURCES[idx] || '',
      idx === 0 ? 'L' : idx === 1 ? 'P' : '',
      idx === 0 ? 'Baru' : idx === 1 ? 'Alert' : '',
    ]);
  }

  // Sheet 5: Petunjuk Pengisian 16 Kolom
  const wsGuide = wb.addWorksheet('Petunjuk_Pengisian', {
    views: [{ state: 'frozen', ySplit: 1 }],
  });
  wsGuide.columns = [
    { header: 'No', width: 6 },
    { header: 'Nama Kolom', width: 24 },
    { header: 'Keterangan & Format', width: 72 },
    { header: 'Contoh Pengisian', width: 32 },
  ];
  wsGuide.getRow(1).eachCell((cell) => {
    cell.font = { bold: true, color: { argb: 'FFFFFFFF' }, size: 10 };
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF1E293B' } };
  });
  const guideRows = [
    [1, 'Nomor', 'Terisi otomatis berurutan saat Tanggal atau Nama Lengkap diisi (1, 2, 3...).', '1'],
    [2, 'Tanggal', 'Tanggal pemeriksaan/kasus format YYYY-MM-DD. Mengisi kolom ini menyinkronkan Minggu Ke, Bulan Ke, Triwulan Ke, dan Tahun secara otomatis.', '2026-02-03'],
    [3, 'Nama Lengkap', 'Nama lengkap pasien atau inisial pasien.', 'MANRAPI RUDY'],
    [4, 'Jenis Kelamin (L/P)', 'Tersedia Drop-down List: pilih "L" (Laki-laki) atau "P" (Perempuan).', 'L atau P'],
    [5, 'Umur (Tahun)', 'Angka usia pasien dalam tahun (isi 0 jika usia < 1 tahun).', '3 atau 0'],
    [6, 'Umur (Bulan)', 'Angka usia pasien dalam bulan (0 - 11 jika digabung tahun, atau total bulan jika usia diisi dalam bulan).', '1 atau 0'],
    [7, 'Golongan Umur', 'Tersinkronisasi otomatis dengan rumus saat menginput Umur (Tahun) atau Umur (Bulan), serta tersedia Drop-down List a s/d l (misal untuk memilih b. 8–28 Hari).', 'd. 1–4 Tahun'],
    [8, 'Alamat Domisili', 'Tersedia Drop-down List Kelurahan/Desa dari sheet Daftar_Wilayah_Kerja (Kelola Wilayah Kerja).', pickVillage(0)],
    [9, 'ICD 10', 'Kode ICD-10 sesuai Katalog Padanan ICD-10 (terisi otomatis saat memilih Jenis/Nama Penyakit, atau dapat diisi manual subkode spesifik seperti J06.9).', 'A09, J06.9, A90'],
    [10, 'Jenis/Nama Penyakit', 'Tersedia Drop-down List dari sheet Daftar_Penyakit_ICD10 (Katalog Padanan ICD-10).', 'Diare Akut, ISPA'],
    [11, 'Sumber Data', 'Tersedia Drop-down List 10 unit resmi (RME PKM, RME Pustu, Manual UGD, Manual Rawat Inap, RSUD Nene Mallomo, RSU Anugrah, RSUD Arifin Nu\'mang, RSU Adinda, Surveilans Aktif Masyarakat, Jejaring Puskesmas).', 'RME PKM'],
    [12, 'Jenis Kasus', 'Tersedia Drop-down List: pilih "Baru" untuk kasus rutin baru, atau "Alert" untuk kasus sinyal KLB.', 'Baru'],
    [13, 'Minggu Ke', 'Tersinkronisasi otomatis dengan rumus saat kolom Tanggal diisi (Minggu Epidemiologi WHO).', 'Minggu ke-5'],
    [14, 'Bulan Ke', 'Tersinkronisasi otomatis dengan rumus saat kolom Tanggal diisi.', 'Bulan ke-2'],
    [15, 'Triwulan Ke', 'Tersinkronisasi otomatis dengan rumus saat kolom Tanggal diisi.', 'Triwulan ke-1'],
    [16, 'Tahun', 'Tersinkronisasi otomatis dengan rumus saat kolom Tanggal diisi.', '2026'],
  ];
  guideRows.forEach((gr) => wsGuide.addRow(gr));

  const unitSlug = buildUnitSlug(unitLabel);
  let outputFileName = unitSlug
    ? `Template_Input_Data_SKDR_Terpadu_${unitSlug}.xlsx`
    : 'Template_Input_Data_SKDR_Terpadu_16_Kolom.xlsx';
  if (templateType === 'Kasus Baru') {
    outputFileName = unitSlug
      ? `Template_Input_Data_Kasus_SKDR_${unitSlug}.xlsx`
      : 'Template_Input_Data_Kasus_SKDR_16_Kolom.xlsx';
  } else if (templateType === 'Kasus Alert') {
    outputFileName = unitSlug
      ? `Template_Input_Data_Alert_SKDR_${unitSlug}.xlsx`
      : 'Template_Input_Data_Alert_SKDR_16_Kolom.xlsx';
  }
  await downloadWorkbookBuffer(wb, outputFileName);
}

/**
 * Helper: lookup a cell value across multiple candidate header aliases (case & punctuation tolerant)
 */
function getCellValue(row: Record<string, any>, aliases: string[]): any {
  for (const key of aliases) {
    if (row[key] !== undefined && row[key] !== null && String(row[key]).trim() !== '') {
      return row[key];
    }
  }
  const normalizedEntries = Object.entries(row).map(([k, v]) => [
    k.toLowerCase().replace(/[^a-z0-9]/g, ''),
    v,
  ] as const);

  for (const alias of aliases) {
    const targetNorm = alias.toLowerCase().replace(/[^a-z0-9]/g, '');
    const found = normalizedEntries.find(([k]) => k === targetNorm);
    if (found && found[1] !== undefined && found[1] !== null && String(found[1]).trim() !== '') {
      return found[1];
    }
  }
  return '';
}

/**
 * Parses and validates an Excel file uploaded by user.
 * Supports both the new official 16-column format and legacy 17-column RME format.
 */
export function parseAndValidateExcel(
  fileData: ArrayBuffer,
  defaultCategoryMode: 'auto' | 'Kasus Baru' | 'Kasus Alert' = 'auto',
  unitContext?: ExcelUnitContext
): {
  results: ParsedCaseRow[];
  totalRows: number;
  validRows: number;
  errorRows: number;
} {
  const workbook = XLSX.read(fileData, { type: 'array' });
  const candidateDataSheet = workbook.SheetNames.find((name) => {
    const lower = name.toLowerCase();
    const isReference =
      lower.includes('petunjuk') ||
      lower.includes('wilayah') ||
      lower.includes('daftar') ||
      lower.includes('referensi') ||
      lower.includes('icd') ||
      lower.includes('master');
    const isData =
      lower.includes('input') ||
      lower.includes('kasus') ||
      lower.includes('alert') ||
      lower.includes('skdr') ||
      lower.includes('data');
    return isData && !isReference;
  });

  const selectedSheetName = candidateDataSheet || workbook.SheetNames[0] || '';
  const isAlertSheet =
    selectedSheetName.toLowerCase().includes('alert') ||
    selectedSheetName.toLowerCase().includes('klb');
  const worksheet = workbook.Sheets[selectedSheetName];
  const rawJson = XLSX.utils.sheet_to_json<Record<string, any>>(worksheet, { defval: '' });

  const results: ParsedCaseRow[] = [];
  let validCount = 0;
  let errorCount = 0;

  const parseNumFromStr = (val: any): number => {
    if (val === null || val === undefined || val === '') return 0;
    if (typeof val === 'number') return isNaN(val) ? 0 : Math.round(val);
    const match = String(val).match(/\d+/);
    return match ? parseInt(match[0], 10) : 0;
  };

  const batchToken = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;

  rawJson.forEach((row, index) => {
    const firstColKey = Object.keys(row)[0] || '';
    const firstColVal = String(row[firstColKey] || '').trim();
    const noValRaw = getCellValue(row, ['Nomor', 'Nomor (Urutan)', 'No.', 'No']);
    const noVal = String(noValRaw || '').trim();
    const dateRawRaw = getCellValue(row, ['Tanggal', 'Tanggal (YYYY-MM-DD)', 'date']);
    const dateRawStr = String(dateRawRaw || '').trim();
    const nameRaw = String(
      getCellValue(row, ['Nama Lengkap', 'Nama Pasien', 'Nama Pasien / Inisial', 'Nama', 'patientName']) || ''
    ).trim();

    const isCatatanRow =
      firstColVal.startsWith('*') ||
      firstColVal.startsWith('- ') ||
      firstColVal.toLowerCase().includes('catatan') ||
      noVal.startsWith('*') ||
      dateRawStr.startsWith('*') ||
      nameRaw.startsWith('*') ||
      (!nameRaw && !dateRawStr && Object.values(row).every((v) => !v || String(v).trim() === ''));

    if (isCatatanRow) {
      return;
    }

    const errors: string[] = [];

    // 1. Nomor (Urutan)
    const serialNumber = parsePeriodNumber(noValRaw) ?? index + 1;

    // 2. Parse Tanggal (supports Excel serial, YYYY-MM-DD, DD/MM/YYYY, YYYY-MM-DD HH:mm:ss)
    let parsedDateStr = '';
    if (typeof dateRawRaw === 'number') {
      try {
        const dateObj = XLSX.SSF.parse_date_code(dateRawRaw);
        if (dateObj) {
          parsedDateStr = `${dateObj.y}-${String(dateObj.m).padStart(2, '0')}-${String(dateObj.d).padStart(2, '0')}`;
        }
      } catch {}
    } else {
      const ymdMatch = dateRawStr.match(/(\d{4}[-/.]\d{1,2}[-/.]\d{1,2})/);
      const dmyMatch = dateRawStr.match(/^(\d{1,2})[-/.](\d{1,2})[-/.](\d{4})/);
      if (ymdMatch) {
        const parts = ymdMatch[1].replace(/[/.]/g, '-').split('-');
        parsedDateStr = `${parts[0]}-${parts[1].padStart(2, '0')}-${parts[2].padStart(2, '0')}`;
      } else if (dmyMatch) {
        parsedDateStr = `${dmyMatch[3]}-${dmyMatch[2].padStart(2, '0')}-${dmyMatch[1].padStart(2, '0')}`;
      }
    }

    if (!parsedDateStr || !/^\d{4}-\d{2}-\d{2}$/.test(parsedDateStr)) {
      errors.push('Tanggal tidak valid (gunakan format YYYY-MM-DD atau DD/MM/YYYY)');
    }

    // 3. Nama Lengkap
    if (!nameRaw) {
      errors.push('Nama Lengkap pasien wajib diisi');
    }

    // 4. Jenis Kelamin (L/P)
    const rawGenderVal = String(
      getCellValue(row, ['Jenis Kelamin (L/P)', 'Jenis Kelamin', 'JK', 'gender']) || ''
    ).trim().toUpperCase();

    let parsedGender: 'Laki-laki' | 'Perempuan' | null = null;
    if (rawGenderVal === 'L' || rawGenderVal.includes('LAKI') || rawGenderVal.includes('PRIA')) {
      parsedGender = 'Laki-laki';
    } else if (rawGenderVal === 'P' || rawGenderVal.includes('PEREMPUAN') || rawGenderVal.includes('WANITA')) {
      parsedGender = 'Perempuan';
    } else {
      errors.push('Jenis Kelamin harus "L" (Laki-laki) atau "P" (Perempuan)');
    }

    // 5 & 6. Umur (Tahun) & Umur (Bulan)
    const ageYears = parseNumFromStr(getCellValue(row, ['Umur (Tahun)', 'Umur Tahun', 'Umur', 'ageYears']));
    const ageMonths = parseNumFromStr(getCellValue(row, ['Umur (Bulan)', 'Umur Bulan', 'Umur (Bulan jika <1th)']));
    const ageDays = parseNumFromStr(getCellValue(row, ['Umur Hari', 'Umur (Hari)', 'Umur (Hari jika <1bln)']));

    if (isNaN(ageYears) || ageYears < 0 || ageYears > 125) {
      errors.push('Umur (Tahun) harus berupa angka antara 0 - 125');
    }

    // 7. Golongan Umur (a s/d l)
    const rawAgeGroupVal = String(
      getCellValue(row, ['Golongan Umur', 'Kelompok Umur', 'ageGroup']) || ''
    ).trim();

    // 8. Alamat Domisili (Kelola Wilayah Kerja)
    const villageRaw = String(
      getCellValue(row, ['Alamat Domisili', 'Alamat Domisili (Kelola Wilayah Kerja)', 'Kelurahan', 'Desa / Kelurahan', 'Desa', 'village']) || ''
    ).trim();

    const matchedVillage = matchVillageAmparita(villageRaw);
    if (!matchedVillage) {
      errors.push(`Alamat Domisili "${villageRaw || '-'}" tidak cocok dengan daftar Kelola Wilayah Kerja`);
    }

    // Optional legacy details
    const phoneRaw = String(getCellValue(row, ['No Telp', 'No Telp / HP', 'No HP', 'Telepon']) || '').trim();
    const addressRaw = String(getCellValue(row, ['Alamat', 'Detail Alamat']) || '').trim();
    const rtRaw = String(getCellValue(row, ['RT']) || '').trim();
    const rwRaw = String(getCellValue(row, ['RW']) || '').trim();
    const mainComplaint = String(getCellValue(row, ['Keluhan Utama', 'Gejala Klinis / Catatan', 'Gejala']) || '').trim();
    const additionalComplaint = String(getCellValue(row, ['Keluhan Tambahan']) || '').trim();
    const durationOfIllness = String(getCellValue(row, ['Lama Sakit']) || '').trim();
    const combinedComplaint = `${mainComplaint} ${additionalComplaint}`.trim();

    // 9 & 10. ICD 10 & Jenis/Nama Penyakit (Katalog Padanan ICD-10)
    const icdRaw = String(
      getCellValue(row, ['ICD 10', 'ICD-10', 'ICD-X', 'Kode ICD-10', 'Kode Penyakit', 'Kode', 'diseaseCode']) || ''
    ).trim();

    const diseaseNameRaw = String(
      getCellValue(row, ['Jenis/Nama Penyakit', 'Nama Penyakit', 'Jenis Penyakit', 'Nama Penyakit (Opsional)', 'diseaseName']) || ''
    ).trim();

    const matchedDisease = matchIcd10ToSkdr(icdRaw, diseaseNameRaw, combinedComplaint);
    if (!matchedDisease) {
      errors.push(
        `Penyakit tidak teridentifikasi: Kolom ICD 10 dan Jenis/Nama Penyakit tidak cocok dengan Katalog Padanan ICD-10 SKDR`
      );
    }

    // 11. Sumber Data (10 unit resmi)
    const dataSourceRaw = String(
      getCellValue(row, ['Sumber Data', 'Unit Pelapor', 'dataSource']) || ''
    ).trim();
    const normalizedDataSource = normalizeDataSource(dataSourceRaw || 'RME PKM');

    // 12. Jenis Kasus (Baru / Alert)
    const categoryRaw = String(
      getCellValue(row, [
        'Jenis Kasus',
        'Jenis Kasus (Baru)',
        'Jenis Kasus (Kasus Baru / Kasus Alert)',
        'Jenis Kasus IBS',
        'Kategori',
      ]) || ''
    ).trim().toLowerCase();

    let parsedCategory: 'Kasus Baru' | 'Kasus Alert' = defaultCategoryMode === 'Kasus Alert' ? 'Kasus Alert' : 'Kasus Baru';
    if (defaultCategoryMode === 'Kasus Alert') {
      parsedCategory = 'Kasus Alert';
    } else if (
      categoryRaw.includes('alert') ||
      categoryRaw.includes('klb') ||
      categoryRaw.includes('sinyal') ||
      categoryRaw.includes('waspada') ||
      isAlertSheet
    ) {
      parsedCategory = 'Kasus Alert';
    } else if (categoryRaw === 'baru' || categoryRaw.includes('baru') || categoryRaw.includes('rutin')) {
      parsedCategory = 'Kasus Baru';
    } else if (matchedDisease?.isZeroTolerance) {
      parsedCategory = 'Kasus Alert';
    } else if (icdRaw.toUpperCase().startsWith('W55') || icdRaw.toUpperCase().startsWith('W54')) {
      parsedCategory = 'Kasus Alert';
    }

    const isValid = errors.length === 0;
    if (isValid) {
      validCount++;
      const epiInfo = getEpiWeek(parsedDateStr);

      // 13, 14, 15, 16: Minggu Ke, Bulan Ke, Triwulan Ke, Tahun
      const explicitWeek = parsePeriodNumber(getCellValue(row, ['Minggu Ke', 'Minggu ke', 'Minggu Epi', 'Minggu']));
      const resolvedWeek = explicitWeek && explicitWeek >= 1 && explicitWeek <= 53 ? explicitWeek : epiInfo.week;

      const explicitMonth = parsePeriodNumber(getCellValue(row, ['Bulan Ke', 'Bulan ke', 'Bulan']));
      const resolvedMonth =
        explicitMonth && explicitMonth >= 1 && explicitMonth <= 12 ? explicitMonth : getMonthFromDate(parsedDateStr);

      const explicitQuarter = parsePeriodNumber(getCellValue(row, ['Triwulan Ke', 'Triwulan ke', 'Triwulan']));
      const resolvedQuarter =
        explicitQuarter && explicitQuarter >= 1 && explicitQuarter <= 4
          ? explicitQuarter
          : getQuarterFromMonth(resolvedMonth);

      const explicitYear = parsePeriodNumber(getCellValue(row, ['Tahun', 'year']));
      const calendarYear = parseInt(parsedDateStr.slice(0, 4), 10) || epiInfo.year;
      const resolvedYear = explicitYear && explicitYear >= 2000 && explicitYear <= 2100 ? explicitYear : calendarYear;

      // 7. Golongan Umur: prioritize explicit valid Golongan Umur column, else auto-calculate
      const resolvedAgeGroup = hasRecognizableAgeGroup(rawAgeGroupVal)
        ? normalizeAgeGroup(rawAgeGroupVal)
        : determineAgeGroup(ageYears, ageMonths, ageYears === 0 && ageMonths === 0 && ageDays > 0 ? ageDays : undefined);

      const combinedSymptoms = [
        mainComplaint ? `Keluhan Utama: ${mainComplaint}` : '',
        additionalComplaint ? `Keluhan Tambahan: ${additionalComplaint}` : '',
        durationOfIllness ? `Lama Sakit: ${durationOfIllness}` : '',
      ]
        .filter(Boolean)
        .join(' | ');

      results.push({
        isValid: true,
        errors: [],
        rawRow: row,
        data: {
          id: `IMP-${batchToken}-${index + 1}`,
          serialNumber,
          date: parsedDateStr,
          epiWeek: resolvedWeek,
          month: resolvedMonth,
          quarter: resolvedQuarter,
          year: resolvedYear,
          caseCategory: parsedCategory,
          patientName: nameRaw,
          gender: parsedGender || 'Laki-laki',
          phone: phoneRaw || undefined,
          address: addressRaw || undefined,
          rt: rtRaw || undefined,
          rw: rwRaw || undefined,
          village: matchedVillage!.name,
          ageYears,
          ageMonths,
          ageDays: ageDays || undefined,
          ageGroup: resolvedAgeGroup,
          mainComplaint: mainComplaint || undefined,
          additionalComplaint: additionalComplaint || undefined,
          durationOfIllness: durationOfIllness || undefined,
          icd10Code: icdRaw || matchedDisease!.icd10?.split(',')[0].trim(),
          diseaseCode: matchedDisease!.code,
          diseaseName: matchedDisease!.name,
          dataSource: normalizedDataSource,
          symptomsNote: combinedSymptoms || undefined,
          status: 'Suspek',
          verified: true,
          peConducted: true,
          reportedBy:
            unitContext?.uploaderName?.trim() ||
            (unitContext?.unitName?.trim() ? `Upload Excel ${unitContext.unitName.trim()}` : 'Upload Excel SKDR'),
          createdAt: new Date().toISOString(),
        },
      });
    } else {
      errorCount++;
      results.push({
        isValid: false,
        errors,
        rawRow: row,
      });
    }
  });

  return {
    results,
    totalRows: results.length,
    validRows: validCount,
    errorRows: errorCount,
  };
}

/**
 * Exports current SKDR cases into Excel matching the exact 16-column format
 */
export async function exportCasesToExcel(
  cases: SkdrCase[],
  fileName?: string,
  unitContext?: ExcelUnitContext
): Promise<void> {
  const wb = new ExcelWorkbookCtor();
  const unitLabel = (unitContext?.unitName || '').trim();
  const unitSlug = buildUnitSlug(unitLabel);
  const outputFileName =
    fileName || (unitSlug ? `Data_Kasus_SKDR_${unitSlug}.xlsx` : 'Data_Kasus_SKDR.xlsx');
  wb.creator = unitLabel ? `SKDR ${unitLabel}` : 'Sistem SKDR Puskesmas';
  wb.created = new Date();

  const ws = wb.addWorksheet('Data_Kasus_SKDR', {
    views: [{ state: 'frozen', ySplit: 1 }],
  });

  ws.columns = TEMPLATE_16_COLUMNS.map((header, idx) => ({
    header,
    key: `col_${idx + 1}`,
    width: MAIN_COL_WIDTHS[idx] || 16,
  }));

  const headerRow = ws.getRow(1);
  headerRow.height = 26;
  headerRow.eachCell((cell) => {
    cell.font = { bold: true, color: { argb: 'FFFFFFFF' }, size: 10 };
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF047857' } };
    cell.alignment = { vertical: 'middle', horizontal: 'center', wrapText: true };
    cell.border = THIN_BORDER;
  });

  cases.forEach((c, idx) => {
    const resolvedMonth = c.month || getMonthFromDate(c.date);
    const resolvedQuarter = c.quarter || getQuarterFromMonth(resolvedMonth);
    const resolvedCategory =
      c.caseCategory === 'Kasus Alert' ||
      (!c.caseCategory && getMasterDiseases().find((d) => d.code === c.diseaseCode)?.isZeroTolerance)
        ? 'Alert'
        : 'Baru';
    const icd10Value =
      c.icd10Code || getMasterDiseases().find((d) => d.code === c.diseaseCode)?.icd10?.split(',')[0].trim() || c.diseaseCode;

    const row = ws.addRow([
      c.serialNumber ?? idx + 1,
      c.date,
      c.patientName,
      c.gender === 'P' || c.gender === 'Perempuan' ? 'P' : 'L',
      c.ageYears,
      c.ageMonths || 0,
      formatAgeGroupWithCode(c.ageGroup),
      c.village,
      icd10Value,
      c.diseaseName,
      normalizeDataSource(c.dataSource),
      resolvedCategory,
      `Minggu ke-${c.epiWeek}`,
      `Bulan ke-${resolvedMonth}`,
      `Triwulan ke-${resolvedQuarter}`,
      c.year,
    ]);
    row.eachCell((cell) => {
      cell.border = THIN_BORDER;
      cell.font = { size: 10 };
    });
  });

  await downloadWorkbookBuffer(wb, outputFileName);
}
