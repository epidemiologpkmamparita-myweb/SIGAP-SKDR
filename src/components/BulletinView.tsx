import React, { useState, useEffect, useMemo, useRef } from 'react';
import {
  FileText,
  Printer,
  Share2,
  Calendar,
  AlertTriangle,
  ShieldCheck,
  Building2,
  Users,
  TrendingUp,
  Download,
  CheckCircle2,
  Layers,
  Activity,
  FileCheck,
  Send,
  Eye,
  Filter,
  Layout,
  FileSpreadsheet,
  ZoomIn,
  ZoomOut,
  ChevronLeft,
  ChevronRight,
  Maximize2,
  File,
  Loader2,
} from 'lucide-react';
import {
  exportElementsToPdf,
  estimatePageCountForElements,
  PagesPerSheet,
} from '../utils/pdfExport';
import { SkdrCase, WeeklyAlert, User, BulletinPeriodType } from '../types';
import { CURRENT_EPI_WEEK, CURRENT_YEAR, VILLAGES_AMPARITA } from '../data/initialSkdrData';
import { useMasterDiseases } from '../utils/diseaseStorage';
import { useMasterVillages } from '../utils/villageStorage';
import {
  filterCasesByWeekRange,
  getWeeklyTrendData,
  getDiseaseDistribution,
  getVillageDistribution,
  getDemographicDistribution,
  calculateAlertsFromThreshold,
  getCaseCategory,
  normalizeVillageKey,
} from '../utils/epidemiology';
import {
  computeTrendAnalysis,
  computeDiseaseTableSummary,
  computeVillageTableSummary,
  computeAlertTableSummary,
  computeVillageBarConclusion,
  computeDiseasePieConclusion,
  buildVillageAlertCountMap,
  explainDiseaseTerm,
  VillageTableRow,
} from '../utils/bulletinAnalysis';
import { OfficialBulletinHeader } from './OfficialBulletinHeader';
import { EpidemiologyCharts } from './EpidemiologyCharts';
import { BulletinEpiMap } from './BulletinEpiMap';
import { getPuskesmasDisplayName, getFormalUnitName } from '../utils/puskesmasFormatter';

export type PaperSize = 'A4' | 'F4' | 'Letter' | 'Legal';
export type PageCountOption = 'auto' | 1 | 2 | 3;
export type OrientationOption = 'portrait' | 'landscape';
export type PreviewViewMode = 'all' | 'single';

interface BulletinViewProps {
  cases: SkdrCase[];
  alerts: WeeklyAlert[];
  currentUser: User;
  initialPeriodType?: BulletinPeriodType;
  onPeriodTypeChange?: (periodType: BulletinPeriodType) => void;
  targetWeek?: number;
}

const PAPER_CONFIGS: Record<
  PaperSize,
  { name: string; desc: string; widthMm: number; heightMm: number; printSize: string }
> = {
  A4: {
    name: 'A4',
    desc: '210 × 297 mm (Standar Nasional)',
    widthMm: 210,
    heightMm: 297,
    printSize: 'A4',
  },
  F4: {
    name: 'F4 / Folio',
    desc: '215 × 330 mm (Standar Pemda & Puskesmas)',
    widthMm: 215,
    heightMm: 330,
    printSize: '215mm 330mm',
  },
  Letter: {
    name: 'Letter',
    desc: '216 × 279 mm (Format Standar Surat Kantor)',
    widthMm: 216,
    heightMm: 279,
    printSize: 'letter',
  },
  Legal: {
    name: 'Legal',
    desc: '216 × 356 mm (Format Panjang Lembar Kebijakan)',
    widthMm: 216,
    heightMm: 356,
    printSize: 'legal',
  },
};

const MONTH_NAMES = [
  'Januari',
  'Februari',
  'Maret',
  'April',
  'Mei',
  'Juni',
  'Juli',
  'Agustus',
  'September',
  'Oktober',
  'November',
  'Desember',
];

export const BulletinView: React.FC<BulletinViewProps> = ({
  cases,
  alerts,
  currentUser,
  initialPeriodType = 'mingguan',
  onPeriodTypeChange,
  targetWeek,
}) => {
  const [periodType, setPeriodType] = useState<BulletinPeriodType>(initialPeriodType);

  // Otomatis tersinkronisasi jika prop initialPeriodType berubah (misal dari sub-menu Sidebar)
  useEffect(() => {
    if (initialPeriodType) {
      setPeriodType(initialPeriodType);
    }
  }, [initialPeriodType]);

  // Otomatis tersinkronisasi jika targetWeek dipilih dari Kalender atau Dashboard
  useEffect(() => {
    if (targetWeek && targetWeek >= 1 && targetWeek <= 53) {
      setSelectedWeek(targetWeek);
      setPeriodType('mingguan');
      setWeekRangeMode('single');
    }
  }, [targetWeek]);

  const handlePeriodTypeChange = (newType: BulletinPeriodType) => {
    setPeriodType(newType);
    onPeriodTypeChange?.(newType);
  };

  const getPeriodBadgeLabel = (pType: BulletinPeriodType) => {
    switch (pType) {
      case 'mingguan':
        return 'Formulir Mingguan W2 SKDR';
      case 'bulanan':
        return 'Laporan Bulanan Surveilans SKDR';
      case 'tribulanan':
        return 'Laporan Triwulan / Lokmin SKDR';
      case 'semester':
        return 'Laporan Capaian Semester SKDR';
      case 'tahunan':
        return 'Profil & Rekapitulasi Tahunan SKDR';
      default:
        return 'Formulir Resmi SKDR';
    }
  };

  // Design Preferences State
  const masterDiseases = useMasterDiseases();
  const masterVillages = useMasterVillages();
  const [paperSize, setPaperSize] = useState<PaperSize>('A4');
  const [pageCount, setPageCount] = useState<PageCountOption>('auto');
  const [pagesPerSheet, setPagesPerSheet] = useState<PagesPerSheet>(1);
  const [estimatedAutoPages, setEstimatedAutoPages] = useState<number>(3);
  const [orientation, setOrientation] = useState<OrientationOption>('portrait');
  const [previewViewMode, setPreviewViewMode] = useState<PreviewViewMode>('all');
  const [activePreviewPage, setActivePreviewPage] = useState<number>(1);
  const [zoomPercent, setZoomPercent] = useState<number>(100);

  // Period selections — default to 'all' (Semua Minggu) so all inputted/uploaded data immediately appears
  const latestCaseInfo = useMemo(() => {
    if (cases.length === 0) {
      return {
        week: CURRENT_EPI_WEEK,
        minWeek: 1,
        maxWeek: 52,
        month: new Date().getMonth() + 1,
        quarter: Math.ceil((new Date().getMonth() + 1) / 3),
        year: CURRENT_YEAR,
      };
    }
    const weeks = cases.map((c) => Number(c.epiWeek) || 0).filter((w) => w >= 1 && w <= 53);
    const years = cases.map((c) => Number(c.year) || 0).filter((y) => y >= 2000 && y <= 2100);
    const latestCase = [...cases].sort((a, b) => {
      const dA = String(a.date || '');
      const dB = String(b.date || '');
      if (dB !== dA) return dB.localeCompare(dA);
      return Number(b.epiWeek || 0) - Number(a.epiWeek || 0);
    })[0];
    const latestMonth = latestCase?.month || (latestCase?.date ? Number(latestCase.date.slice(5, 7)) || new Date().getMonth() + 1 : new Date().getMonth() + 1);
    const latestQuarter = latestCase?.quarter || Math.ceil(latestMonth / 3);
    const maxDataWeek = weeks.length > 0 ? Math.max(...weeks) : CURRENT_EPI_WEEK;
    return {
      week: maxDataWeek,
      minWeek: weeks.length > 0 ? Math.min(...weeks) : 1,
      maxWeek: Math.max(52, maxDataWeek),
      month: latestMonth,
      quarter: latestQuarter,
      year: years.length > 0 ? Math.max(...years) : CURRENT_YEAR,
    };
  }, [cases]);

  const [selectedWeek, setSelectedWeek] = useState<number>(latestCaseInfo.week);
  const [weekRangeMode, setWeekRangeMode] = useState<'all' | 'single' | 'range'>(
    targetWeek ? 'single' : 'all'
  );
  const [startWeek, setStartWeek] = useState<number>(1);
  const [endWeek, setEndWeek] = useState<number>(latestCaseInfo.week);

  // Month selection (1-12)
  const [selectedMonth, setSelectedMonth] = useState<number>(latestCaseInfo.month);

  // Tribulan selection (1-4)
  const [selectedTribulan, setSelectedTribulan] = useState<number>(latestCaseInfo.quarter);

  // Semester selection (1-2)
  const [selectedSemester, setSelectedSemester] = useState<number>(latestCaseInfo.month <= 6 ? 1 : 2);

  // Year selection
  const [selectedYear, setSelectedYear] = useState<number>(latestCaseInfo.year);

  // Dissemination & PDF Export states
  const [disseminated, setDisseminated] = useState(false);
  const [showDisseminateSuccess, setShowDisseminateSuccess] = useState(false);
  const sheetsContainerRef = useRef<HTMLDivElement>(null);
  const [isExportingPdf, setIsExportingPdf] = useState(false);
  const [isExportingAllSheets, setIsExportingAllSheets] = useState(false);
  const [pdfFeedback, setPdfFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  // Dynamically calculate the highest available week (min 52 weeks, up to 53)
  const maxAvailableWeek = useMemo(() => {
    let maxW = 52;
    cases.forEach((c) => {
      if (c.epiWeek && c.epiWeek > maxW && c.epiWeek <= 53) {
        maxW = Number(c.epiWeek);
      }
    });
    return maxW;
  }, [cases]);

  const availableYears = useMemo(() => {
    const yrs = new Set<number>([CURRENT_YEAR, CURRENT_YEAR - 1]);
    cases.forEach((c) => {
      if (c.year && c.year >= 2000 && c.year <= 2100) yrs.add(Number(c.year));
    });
    return Array.from(yrs).sort((a, b) => b - a);
  }, [cases]);

  // Determine effective week range & year filter based on periodType
  const { effectiveStartWeek, effectiveEndWeek, periodTitle, effectiveYearFilter } = useMemo(() => {
    let eStart = 1;
    let eEnd = maxAvailableWeek;
    let pTitle = '';

    if (periodType === 'mingguan') {
      if (weekRangeMode === 'all') {
        eStart = 1;
        eEnd = maxAvailableWeek;
        pTitle = `Buletin Epidemiologi SKDR - Akumulasi Seluruh Minggu`;
      } else if (weekRangeMode === 'single') {
        eStart = selectedWeek;
        eEnd = selectedWeek;
        pTitle = `Buletin Epidemiologi SKDR - Minggu W${selectedWeek < 10 ? '0' + selectedWeek : selectedWeek}`;
      } else {
        eStart = Math.min(startWeek, endWeek);
        eEnd = Math.max(startWeek, endWeek);
        pTitle = `Buletin Epidemiologi SKDR - Minggu W${eStart < 10 ? '0' + eStart : eStart} s/d W${eEnd < 10 ? '0' + eEnd : eEnd}`;
      }
    } else if (periodType === 'bulanan') {
      const monthWeeks: Record<number, [number, number]> = {
        1: [1, 5],
        2: [6, 9],
        3: [10, 13],
        4: [14, 17],
        5: [18, 22],
        6: [23, 26],
        7: [27, 30],
        8: [31, 35],
        9: [36, 39],
        10: [40, 44],
        11: [45, 48],
        12: [49, 53],
      };
      const [mWStart, mWEnd] = monthWeeks[selectedMonth] || [1, 4];
      eStart = mWStart;
      eEnd = Math.min(mWEnd, maxAvailableWeek);
      pTitle = `Buletin Bulanan Epidemiologi SKDR - Bulan ${MONTH_NAMES[selectedMonth - 1]} ${selectedYear}`;
    } else if (periodType === 'tribulanan') {
      const tribulanWeeks: Record<number, [number, number]> = {
        1: [1, 13],
        2: [14, 26],
        3: [27, 39],
        4: [40, 53],
      };
      const [tWStart, tWEnd] = tribulanWeeks[selectedTribulan] || [1, 13];
      eStart = tWStart;
      eEnd = Math.min(tWEnd, maxAvailableWeek);
      const tribulanRoman = ['I', 'II', 'III', 'IV'][selectedTribulan - 1];
      pTitle = `Buletin Tribulanan (Triwulan) Epidemiologi SKDR - Tribulan ${tribulanRoman} Tahun ${selectedYear}`;
    } else if (periodType === 'semester') {
      const semesterWeeks: Record<number, [number, number]> = {
        1: [1, 26],
        2: [27, 53],
      };
      const [sWStart, sWEnd] = semesterWeeks[selectedSemester] || [1, 26];
      eStart = sWStart;
      eEnd = Math.min(sWEnd, maxAvailableWeek);
      const semRoman = ['I', 'II'][selectedSemester - 1];
      pTitle = `Buletin Semester (Tengah Tahunan) Epidemiologi SKDR - Semester ${semRoman} Tahun ${selectedYear}`;
    } else if (periodType === 'tahunan') {
      eStart = 1;
      eEnd = maxAvailableWeek;
      pTitle = `Buletin & Profil Tahunan Surveilans Epidemiologi SKDR Tahun ${selectedYear}`;
    }

    const yFilter = periodType === 'mingguan' && weekRangeMode === 'all' ? 0 : selectedYear;
    return {
      effectiveStartWeek: eStart,
      effectiveEndWeek: eEnd,
      periodTitle: pTitle,
      effectiveYearFilter: yFilter,
    };
  }, [
    periodType,
    weekRangeMode,
    selectedWeek,
    startWeek,
    endWeek,
    selectedMonth,
    selectedTribulan,
    selectedSemester,
    selectedYear,
    maxAvailableWeek,
  ]);

  const { periodCases, periodNewCases, periodAlertCases } = useMemo(() => {
    const filtered = filterCasesByWeekRange(cases, effectiveStartWeek, effectiveEndWeek, effectiveYearFilter);
    const newArr: SkdrCase[] = [];
    const alertArr: SkdrCase[] = [];
    for (const c of filtered) {
      if (getCaseCategory(c) === 'Kasus Alert') alertArr.push(c);
      else newArr.push(c);
    }
    return { periodCases: filtered, periodNewCases: newArr, periodAlertCases: alertArr };
  }, [cases, effectiveStartWeek, effectiveEndWeek, effectiveYearFilter]);

  const activeAlerts = useMemo(
    () => calculateAlertsFromThreshold(cases, [effectiveStartWeek, effectiveEndWeek], effectiveYearFilter),
    [cases, effectiveStartWeek, effectiveEndWeek, effectiveYearFilter]
  );

  const { trendStartWeek, trendEndWeek } = useMemo(() => {
    if (periodType === 'mingguan' && weekRangeMode === 'all') {
      if (cases.length > 0) {
        const endW = latestCaseInfo.week;
        const startW = Math.max(1, Math.min(latestCaseInfo.minWeek, endW - 4));
        return { trendStartWeek: startW, trendEndWeek: endW };
      }
      return {
        trendStartWeek: Math.max(1, CURRENT_EPI_WEEK - 4),
        trendEndWeek: CURRENT_EPI_WEEK,
      };
    }
    if (effectiveStartWeek === effectiveEndWeek) {
      return {
        trendStartWeek: Math.max(1, effectiveEndWeek - 4),
        trendEndWeek: effectiveEndWeek,
      };
    }
    return { trendStartWeek: effectiveStartWeek, trendEndWeek: effectiveEndWeek };
  }, [
    periodType,
    weekRangeMode,
    cases.length,
    latestCaseInfo.minWeek,
    latestCaseInfo.week,
    effectiveStartWeek,
    effectiveEndWeek,
  ]);

  const trendData = useMemo(
    () => getWeeklyTrendData(cases, trendStartWeek, trendEndWeek, effectiveYearFilter),
    [cases, trendStartWeek, trendEndWeek, effectiveYearFilter]
  );
  const diseaseData = useMemo(
    () => getDiseaseDistribution(cases, effectiveStartWeek, effectiveEndWeek, effectiveYearFilter),
    [cases, effectiveStartWeek, effectiveEndWeek, effectiveYearFilter]
  );
  const villageData = useMemo(
    () => getVillageDistribution(cases, effectiveStartWeek, effectiveEndWeek, effectiveYearFilter),
    [cases, effectiveStartWeek, effectiveEndWeek, effectiveYearFilter]
  );
  const demographicData = useMemo(
    () => getDemographicDistribution(cases, effectiveStartWeek, effectiveEndWeek, effectiveYearFilter),
    [cases, effectiveStartWeek, effectiveEndWeek, effectiveYearFilter]
  );

  const totalWorkVillagesCount = villageData.length || 9;
  const reportedWorkVillagesCount = useMemo(() => villageData.filter((v) => v.count > 0).length, [villageData]);
  const zeroCaseVillagesCount = Math.max(0, totalWorkVillagesCount - reportedWorkVillagesCount);
  const reportingCompliancePct =
    periodCases.length === 0 ? 0 : Math.round((reportedWorkVillagesCount / totalWorkVillagesCount) * 100);

  const topVillagesList = useMemo(() => {
    return villageData
      .filter((v) => v.count > 0)
      .slice(0, 2)
      .map((v) => v.village)
      .join(' dan ');
  }, [villageData]);

  const topDiseaseName = useMemo(() => {
    return diseaseData.length > 0 ? diseaseData[0].name : 'Penyakit Potensial KLB';
  }, [diseaseData]);

  // Single-pass grouped diseases for table breakdown
  const diseaseGrouped = useMemo(() => {
    const map = new Map<string, { newCount: number; alertCount: number }>();
    for (const c of periodCases) {
      let bucket = map.get(c.diseaseCode);
      if (!bucket) {
        bucket = { newCount: 0, alertCount: 0 };
        map.set(c.diseaseCode, bucket);
      }
      if (getCaseCategory(c) === 'Kasus Alert') bucket.alertCount++;
      else bucket.newCount++;
    }
    return masterDiseases
      .map((d) => {
        const b = map.get(d.code);
        if (!b) return null;
        return {
          code: d.code,
          name: d.name,
          count: b.newCount + b.alertCount,
          newCount: b.newCount,
          alertCount: b.alertCount,
          isZero: d.isZeroTolerance,
        };
      })
      .filter((item): item is NonNullable<typeof item> => item !== null && item.count > 0);
  }, [masterDiseases, periodCases]);

  // Village breakdown rows (Kasus Baru vs Kasus Alert per village) for structured tables
  const villageRows: VillageTableRow[] = useMemo(() => {
    const countsByVillage = new Map<string, { newCount: number; alertCount: number }>();
    const countsByUnitVillage = new Map<string, { newCount: number; alertCount: number }>();
    for (const c of periodCases) {
      const k = normalizeVillageKey(c.village);
      let entry = countsByVillage.get(k);
      if (!entry) {
        entry = { newCount: 0, alertCount: 0 };
        countsByVillage.set(k, entry);
      }
      if (getCaseCategory(c) === 'Kasus Alert') entry.alertCount++;
      else entry.newCount++;

      if (c.sourceUnitId) {
        const uk = `${c.sourceUnitId}::${k}`;
        let unitEntry = countsByUnitVillage.get(uk);
        if (!unitEntry) {
          unitEntry = { newCount: 0, alertCount: 0 };
          countsByUnitVillage.set(uk, unitEntry);
        }
        if (getCaseCategory(c) === 'Kasus Alert') unitEntry.alertCount++;
        else unitEntry.newCount++;
      }
    }

    return villageData.map((v) => {
      const k = normalizeVillageKey(v.village);
      const entry = v.sourceUnitId
        ? countsByUnitVillage.get(`${v.sourceUnitId}::${k}`) || { newCount: 0, alertCount: 0 }
        : countsByVillage.get(k) || { newCount: 0, alertCount: 0 };
      const mv = masterVillages.find(
        (m) =>
          m.name.toLowerCase() === v.village.toLowerCase() &&
          (!v.sourceUnitId || m.sourceUnitId === v.sourceUnitId)
      );
      return {
        village: v.sourceUnitName ? `${v.village} (${v.sourceUnitName})` : v.village,
        count: v.count,
        newCount: entry.newCount,
        alertCount: entry.alertCount,
        percentage: v.percentage,
        isCustom: mv?.isCustom,
      };
    });
  }, [periodCases, villageData, masterVillages]);

  const villageAlertCounts = useMemo(() => buildVillageAlertCountMap(activeAlerts), [activeAlerts]);

  const avgActiveVillageCount = useMemo(() => {
    const active = villageRows.filter((v) => v.count > 0);
    if (active.length === 0) return 0;
    return active.reduce((sum, v) => sum + v.count, 0) / active.length;
  }, [villageRows]);

  // Citizen-friendly summaries computed strictly from source data
  const trendAnalysis = useMemo(() => computeTrendAnalysis(trendData), [trendData]);
  const diseaseTableSummary = useMemo(
    () => computeDiseaseTableSummary(diseaseGrouped, periodCases.length),
    [diseaseGrouped, periodCases.length]
  );
  const villageTableSummary = useMemo(
    () => computeVillageTableSummary(villageRows, periodCases.length),
    [villageRows, periodCases.length]
  );
  const alertTableSummary = useMemo(() => computeAlertTableSummary(activeAlerts), [activeAlerts]);
  const villageBarConclusion = useMemo(
    () => computeVillageBarConclusion(villageData, periodCases.length),
    [villageData, periodCases.length]
  );
  const diseasePieConclusion = useMemo(
    () => computeDiseasePieConclusion(diseaseData, periodCases.length),
    [diseaseData, periodCases.length]
  );

  const currentDateStr = new Intl.DateTimeFormat('id-ID', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  }).format(new Date());

  // Hitung estimasi jumlah halaman otomatis setiap kali isi/kertas/orientasi berubah
  useEffect(() => {
    const timer = setTimeout(() => {
      const nodes = Array.from(
        sheetsContainerRef.current?.querySelectorAll<HTMLElement>('.bulletin-sheet') || []
      );
      if (nodes.length === 0) return;
      const paperCfg = PAPER_CONFIGS[paperSize];
      const est = estimatePageCountForElements(
        nodes,
        paperCfg.widthMm,
        paperCfg.heightMm,
        orientation,
        10,
        pagesPerSheet,
        pageCount !== 'auto'
      );
      setEstimatedAutoPages(est);
    }, 180);
    return () => clearTimeout(timer);
  }, [pageCount, paperSize, orientation, pagesPerSheet, zoomPercent, cases.length, periodType, previewViewMode, activePreviewPage]);

  const handlePrint = async () => {
    if (isExportingPdf) return;
    setIsExportingPdf(true);
    setPdfFeedback(null);

    const needsTemporaryExpand =
      pageCount !== 'auto' && previewViewMode === 'single' && pageCount > 1;
    if (needsTemporaryExpand) {
      setIsExportingAllSheets(true);
    }

    try {
      await new Promise<void>((resolve) => {
        requestAnimationFrame(() => {
          requestAnimationFrame(() => {
            setTimeout(resolve, needsTemporaryExpand ? 220 : 80);
          });
        });
      });

      const sheetNodes = Array.from(
        sheetsContainerRef.current?.querySelectorAll<HTMLElement>('.bulletin-sheet') || []
      );
      if (sheetNodes.length === 0) {
        throw new Error('Lembar buletin tidak ditemukan.');
      }

      const paperCfg = PAPER_CONFIGS[paperSize];
      const safePeriod = periodType.replace(/[^a-z0-9]/gi, '_');
      const nupTag = pagesPerSheet > 1 ? `_${pagesPerSheet}up` : '';
      const fileName = `Buletin_SKDR_${safePeriod}_${paperSize}_${orientation}${nupTag}_${selectedYear}.pdf`;

      const result = await exportElementsToPdf({
        elements: sheetNodes,
        fileName,
        paperWidthMm: paperCfg.widthMm,
        paperHeightMm: paperCfg.heightMm,
        orientation,
        marginMm: 10,
        pagesPerSheet,
        forceFitEachElement: pageCount !== 'auto',
      });

      const orientLabel = orientation === 'portrait' ? 'Potret' : 'Lanskap';
      const detailLabel =
        pagesPerSheet > 1
          ? `${result.pageCount} halaman isi → ${result.physicalSheetCount} lembar kertas ${paperSize} ${orientLabel} (${pagesPerSheet} hal/kertas)`
          : `${result.pageCount} halaman ${paperSize} ${orientLabel}`;

      setPdfFeedback({
        type: 'success',
        text: `PDF berhasil dibuat & diunduh: ${result.fileName} (${detailLabel}).`,
      });
      setTimeout(() => setPdfFeedback(null), 7000);
    } catch (err: any) {
      console.error('Gagal mengekspor PDF buletin:', err);
      setPdfFeedback({
        type: 'error',
        text: `Gagal membuat PDF otomatis (${err?.message || 'Galat render'}). Mencoba dialog cetak browser...`,
      });
      try {
        window.print();
      } catch {}
    } finally {
      if (needsTemporaryExpand) {
        setIsExportingAllSheets(false);
      }
      setIsExportingPdf(false);
    }
  };

  const handleBrowserPrint = () => {
    try {
      window.print();
    } catch {}
  };

  const handleDisseminate = () => {
    setDisseminated(true);
    setShowDisseminateSuccess(true);
    setTimeout(() => {
      setShowDisseminateSuccess(false);
    }, 5000);
  };

  const handleExportSummaryCsv = () => {
    const headers = ['Kode Penyakit', 'Nama Indikator SKDR', '1. Kasus Baru (Rutin)', '2. Kasus Alert (Sinyal)', 'Total Kasus', 'Status Zero Tolerance'];
    const rows = diseaseGrouped.map((d) => [
      `"${d.code}"`,
      `"${d.name}"`,
      d.newCount,
      d.alertCount,
      d.count,
      d.isZero ? 'Zero Tolerance' : 'Rutin',
    ]);
    const csvContent = 'data:text/csv;charset=utf-8,' + [headers.join(','), ...rows.map((e) => e.join(','))].join('\n');
    const encodedUri = encodeURI(csvContent);
    const link = document.createElement('a');
    link.setAttribute('href', encodedUri);
    link.setAttribute('download', `rekap_${periodType}_${selectedYear}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  // Helper Components for Pages
  const SecondarySheetHeader: React.FC<{
    sheetNum: number;
    totalSheets: number;
  }> = ({ sheetNum, totalSheets }) => (
    <div className="border-b-2 border-slate-800 pb-2 mb-4 flex items-center justify-between text-xs select-none">
      <div>
        <div className="text-[10px] font-bold uppercase tracking-wider text-slate-700">
          PEMERINTAH {currentUser?.kabupaten?.toUpperCase() || 'KABUPATEN SIDENRANG RAPPANG'} &bull; DINAS KESEHATAN
        </div>
        <div className="text-xs sm:text-sm font-black uppercase text-emerald-950">
          {getFormalUnitName(currentUser?.unit)} &bull; {periodTitle}
        </div>
      </div>
      <div className="text-right">
        <span className="inline-block px-2.5 py-0.5 rounded-md bg-slate-900 text-white font-mono text-[10px] font-bold">
          LEMBAR {sheetNum} DARI {totalSheets}
        </span>
        <div className="text-[9.5px] text-slate-500 font-mono mt-0.5 uppercase">{getPeriodBadgeLabel(periodType)}</div>
      </div>
    </div>
  );

  const SheetFooter: React.FC<{
    sheetNum: number;
    totalSheets: number;
  }> = ({ sheetNum, totalSheets }) => (
    <div data-pdf-block className="mt-6 pt-2 border-t border-slate-200 flex items-center justify-between text-[9.5px] text-slate-500 font-mono select-none">
      <div>
        Sistem Kewaspadaan Dini dan Respon (SKDR) &bull; {getPuskesmasDisplayName(currentUser?.unit)}
      </div>
      <div className="font-bold text-slate-700">
        Halaman {sheetNum} dari {totalSheets}
      </div>
    </div>
  );

  const OfficialSignatureBlock: React.FC<{
    compact?: boolean;
  }> = ({ compact = false }) => (
    <div data-pdf-block className={`mt-5 pt-3 border-t border-slate-300 text-xs ${compact ? 'text-[11px]' : ''}`}>
      <div className="flex justify-end items-start">
        <div className="text-center w-52 sm:w-64">
          <div className="text-slate-600">
            {getPuskesmasDisplayName(currentUser?.unit).replace(/^Puskesmas\s+/i, '').trim() || currentUser?.kecamatan || 'Tempat'}, {currentDateStr}
          </div>
          <div className="font-bold text-slate-900 mt-0.5">Pengelola Surveilans Epidemiologi</div>
          <div className="h-16 sm:h-20 flex items-center justify-center">
            <div className="text-[10px] text-slate-400 italic border border-dashed border-slate-300 rounded px-3 py-1">
              (Tanda Tangan Elektronik / Basah)
            </div>
          </div>
          <div className="font-black text-slate-950 underline underline-offset-2">
            {currentUser?.name || '-'}
          </div>
          <div className="text-[10.5px] text-slate-600 font-mono mt-0.5">
            NIP. {currentUser?.nip || '-'}
          </div>
          <div className="text-[10px] text-slate-500">Epidemiolog Kesehatan Ahli Pertama</div>
        </div>
      </div>
    </div>
  );

  // Dynamic max-width class for sheet wrapper based on orientation and zoom
  const getSheetWrapperClasses = () => {
    if (orientation === 'landscape') {
      if (zoomPercent === 75) return 'max-w-4xl mx-auto';
      if (zoomPercent === 125) return 'max-w-[1300px] mx-auto';
      return 'max-w-6xl mx-auto';
    } else {
      if (zoomPercent === 75) return 'max-w-xl mx-auto';
      if (zoomPercent === 125) return 'max-w-4xl mx-auto';
      return 'max-w-3xl mx-auto';
    }
  };

  return (
    <div className="space-y-6 animate-in fade-in duration-150">
      {/* Dynamic CSS Print Style to inject Paper Size and Orientation */}
      <style>{`
        @media print {
          @page {
            size: ${PAPER_CONFIGS[paperSize].printSize} ${orientation};
            margin: 10mm 12mm 12mm 12mm;
          }
          body {
            -webkit-print-color-adjust: exact !important;
            print-color-adjust: exact !important;
            background: white !important;
          }
          .no-print {
            display: none !important;
          }
          .bulletin-sheet {
            page-break-after: always !important;
            break-after: page !important;
            box-shadow: none !important;
            border: none !important;
            margin: 0 !important;
            padding: 0 !important;
            min-height: auto !important;
            max-width: 100% !important;
          }
          .bulletin-sheet:last-of-type {
            page-break-after: auto !important;
            break-after: auto !important;
          }
          .sheet-preview-bar, .page-break-divider {
            display: none !important;
          }
          .bulletin-sheet .overflow-x-auto,
          .bulletin-sheet .overflow-y-auto,
          .bulletin-sheet .overflow-hidden {
            overflow: visible !important;
          }
          .bulletin-sheet table {
            width: 100% !important;
          }
          .bulletin-sheet thead {
            display: table-header-group !important;
          }
          [data-pdf-block], tr, .recharts-wrapper {
            break-inside: avoid !important;
            page-break-inside: avoid !important;
          }
          h2, h3, h4, [data-pdf-keep-with-next] {
            break-after: avoid !important;
            page-break-after: avoid !important;
          }
        }
      `}</style>

      {/* Top Banner & Main Actions */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-xs p-5 md:p-6 no-print">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-2.5">
              <div className="w-10 h-10 rounded-xl bg-amber-100 border border-amber-300 text-amber-800 flex items-center justify-center font-bold shadow-2xs">
                <FileText className="w-5 h-5 text-amber-700" />
              </div>
              <div>
                <h1 className="text-xl font-black text-slate-900 leading-tight">
                  Buletin Epidemiologi SKDR {getFormalUnitName(currentUser?.unit)}
                </h1>
                <p className="text-xs text-slate-500 font-medium">
                  Dokumen Resmi Diseminasi Lintas Sektor ({currentUser?.kecamatan ? `Kecamatan ${currentUser.kecamatan}` : 'Wilayah Kerja'} &amp; Pemangku Kebijakan)
                </p>
              </div>
            </div>
          </div>

          <div className="flex items-center flex-wrap gap-2">
            <button
              type="button"
              onClick={handlePrint}
              disabled={isExportingPdf}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 disabled:opacity-70 text-white text-xs font-bold transition-colors shadow-xs cursor-pointer"
              title={`Simpan langsung sebagai berkas PDF (${paperSize} ${orientation === 'portrait' ? 'Potret' : 'Lanskap'})`}
            >
              {isExportingPdf ? (
                <Loader2 className="w-4 h-4 text-emerald-400 animate-spin" />
              ) : (
                <Printer className="w-4 h-4 text-emerald-400" />
              )}
              <span>
                {isExportingPdf ? `Membuat PDF (${paperSize})...` : `Cetak / Simpan PDF (${paperSize})`}
              </span>
            </button>

            <button
              type="button"
              onClick={handleBrowserPrint}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold border border-slate-200 transition-colors cursor-pointer"
              title="Buka dialog cetak printer browser (jika tidak berada di pratinjau tersemat)"
            >
              <Printer className="w-3.5 h-3.5 text-slate-600" />
              <span className="hidden md:inline">Print Langsung</span>
            </button>

            <button
              type="button"
              onClick={handleDisseminate}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold transition-colors shadow-xs cursor-pointer"
            >
              <Share2 className="w-4 h-4" />
              <span>{disseminated ? 'Sudah Didiseminasikan' : 'Kirim / Diseminasi'}</span>
            </button>

            <button
              type="button"
              onClick={handleExportSummaryCsv}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-bold transition-colors border border-slate-200 cursor-pointer"
              title="Unduh Rekapitulasi Data Buletin Format CSV"
            >
              <Download className="w-4 h-4 text-slate-600" />
              <span className="hidden sm:inline">Ekspor CSV</span>
            </button>
          </div>
        </div>

        {/* 5 SUB-FITUR BULETIN BUTTONS */}
        <div className="mt-5 pt-4 border-t border-slate-100">
          <div className="text-[11px] font-bold text-slate-500 uppercase tracking-wider mb-2 flex items-center gap-1.5">
            <Layers className="w-3.5 h-3.5 text-amber-700" />
            <span>Pilih Jenis Buletin Berdasarkan Periode Surveilans:</span>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2.5">
            {/* 1. Buletin Mingguan */}
            <button
              type="button"
              onClick={() => handlePeriodTypeChange('mingguan')}
              className={`p-3 rounded-xl border text-left transition-all cursor-pointer ${
                periodType === 'mingguan'
                  ? 'border-emerald-600 bg-emerald-50 text-emerald-950 font-bold shadow-xs ring-2 ring-emerald-300'
                  : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50 hover:border-slate-300'
              }`}
            >
              <div className="flex items-center justify-between text-xs font-black">
                <span>1. Mingguan</span>
                <span className="text-[10px] font-mono font-normal opacity-70">Form W2</span>
              </div>
              <div className="text-[11px] text-slate-500 mt-1">Edisi Tiap Selasa (W1 - W52)</div>
            </button>

            {/* 2. Buletin Bulanan */}
            <button
              type="button"
              onClick={() => handlePeriodTypeChange('bulanan')}
              className={`p-3 rounded-xl border text-left transition-all cursor-pointer ${
                periodType === 'bulanan'
                  ? 'border-teal-600 bg-teal-50 text-teal-950 font-bold shadow-xs ring-2 ring-teal-300'
                  : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50 hover:border-slate-300'
              }`}
            >
              <div className="flex items-center justify-between text-xs font-black">
                <span>2. Bulanan</span>
                <span className="text-[10px] font-mono font-normal opacity-70">12 Bln</span>
              </div>
              <div className="text-[11px] text-slate-500 mt-1">Evaluasi Tren Tiap Bulan</div>
            </button>

            {/* 3. Buletin Tribulanan */}
            <button
              type="button"
              onClick={() => handlePeriodTypeChange('tribulanan')}
              className={`p-3 rounded-xl border text-left transition-all cursor-pointer ${
                periodType === 'tribulanan'
                  ? 'border-indigo-600 bg-indigo-50 text-indigo-950 font-bold shadow-xs ring-2 ring-indigo-300'
                  : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50 hover:border-slate-300'
              }`}
            >
              <div className="flex items-center justify-between text-xs font-black">
                <span>3. Tribulanan</span>
                <span className="text-[10px] font-mono font-normal opacity-70">Triwulan</span>
              </div>
              <div className="text-[11px] text-slate-500 mt-1">Bahan Rapat Lokmin Camat</div>
            </button>

            {/* 4. Buletin Semester */}
            <button
              type="button"
              onClick={() => handlePeriodTypeChange('semester')}
              className={`p-3 rounded-xl border text-left transition-all cursor-pointer ${
                periodType === 'semester'
                  ? 'border-blue-600 bg-blue-50 text-blue-950 font-bold shadow-xs ring-2 ring-blue-300'
                  : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50 hover:border-slate-300'
              }`}
            >
              <div className="flex items-center justify-between text-xs font-black">
                <span>4. Semester</span>
                <span className="text-[10px] font-mono font-normal opacity-70">6 Bln</span>
              </div>
              <div className="text-[11px] text-slate-500 mt-1">Evaluasi Capaian Tengah Thn</div>
            </button>

            {/* 5. Buletin Tahunan */}
            <button
              type="button"
              onClick={() => handlePeriodTypeChange('tahunan')}
              className={`p-3 rounded-xl border text-left transition-all cursor-pointer ${
                periodType === 'tahunan'
                  ? 'border-amber-600 bg-amber-50 text-amber-950 font-bold shadow-xs ring-2 ring-amber-300'
                  : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50 hover:border-slate-300'
              }`}
            >
              <div className="flex items-center justify-between text-xs font-black">
                <span>5. Tahunan</span>
                <span className="text-[10px] font-mono font-normal opacity-70">1 Thn</span>
              </div>
              <div className="text-[11px] text-slate-500 mt-1">Profil &amp; Rekapitulasi Tahunan</div>
            </button>
          </div>
        </div>

        {/* PERIOD CONTROLLERS */}
        <div className="mt-4 pt-4 border-t border-slate-100">
          {/* Controller 1: MINGGUAN */}
          {periodType === 'mingguan' && (
            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <span className="text-xs font-bold text-slate-700">Mode Periode:</span>
                  <div className="inline-flex flex-wrap gap-0.5 rounded-lg border border-slate-200 p-0.5 bg-slate-100 text-xs">
                    <button
                      type="button"
                      onClick={() => setWeekRangeMode('all')}
                      className={`px-3 py-1 rounded-md font-bold transition-all cursor-pointer ${
                        weekRangeMode === 'all'
                          ? 'bg-emerald-700 text-white shadow-xs'
                          : 'text-slate-600 hover:text-slate-900 hover:bg-white/70'
                      }`}
                    >
                      Semua Minggu (Akumulasi)
                    </button>
                    <button
                      type="button"
                      onClick={() => setWeekRangeMode('single')}
                      className={`px-3 py-1 rounded-md font-bold transition-all cursor-pointer ${
                        weekRangeMode === 'single'
                          ? 'bg-emerald-700 text-white shadow-xs'
                          : 'text-slate-600 hover:text-slate-900 hover:bg-white/70'
                      }`}
                    >
                      1 Minggu Tunggal
                    </button>
                    <button
                      type="button"
                      onClick={() => setWeekRangeMode('range')}
                      className={`px-3 py-1 rounded-md font-bold transition-all cursor-pointer ${
                        weekRangeMode === 'range'
                          ? 'bg-emerald-700 text-white shadow-xs'
                          : 'text-slate-600 hover:text-slate-900 hover:bg-white/70'
                      }`}
                    >
                      Rentang Antar-Minggu
                    </button>
                  </div>
                </div>

                <div className="text-xs font-bold text-emerald-900 bg-emerald-100 border border-emerald-300 px-2.5 py-1 rounded-lg">
                  {periodTitle} ({periodCases.length} Kasus)
                </div>
              </div>

              {weekRangeMode === 'all' ? (
                <div className="p-3 bg-emerald-50/70 border border-emerald-200 rounded-xl text-xs text-emerald-900 flex items-center justify-between flex-wrap gap-2">
                  <span>
                    Menampilkan akumulasi seluruh <strong>{periodCases.length} kasus</strong> SKDR yang tercatat di sistem lintas minggu (W01 s/d W{maxAvailableWeek}).
                  </span>
                  <span className="font-mono font-bold text-emerald-800">
                    {periodCases.length === 0
                      ? 'Menunggu Data'
                      : `100% Melapor • ${reportedWorkVillagesCount} Ada Kasus${
                          zeroCaseVillagesCount > 0 ? `, ${zeroCaseVillagesCount} Nol Kasus` : ''
                        }`}
                  </span>
                </div>
              ) : weekRangeMode === 'single' ? (
                <div>
                  <div className="flex items-center justify-between mb-1.5">
                    <span className="text-[11px] font-semibold text-slate-600">Pilih Minggu Epidemiologi (W):</span>
                    <span className="text-xs font-mono font-bold text-emerald-700">
                      W{selectedWeek} (Tahun {selectedYear})
                    </span>
                  </div>
                  <div className="flex gap-1.5 overflow-x-auto pb-2 scrollbar-thin">
                    {Array.from({ length: maxAvailableWeek }, (_, i) => i + 1).map((w) => {
                      const isSelected = selectedWeek === w;
                      return (
                        <button
                          key={w}
                          type="button"
                          onClick={() => setSelectedWeek(w)}
                          className={`px-3 py-1.5 rounded-lg text-xs font-mono font-bold shrink-0 transition-all cursor-pointer ${
                            isSelected
                              ? 'bg-emerald-700 text-white shadow-xs scale-105'
                              : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                          }`}
                        >
                          W{w < 10 ? '0' + w : w}
                        </button>
                      );
                    })}
                  </div>
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 p-3 bg-slate-50 rounded-xl border border-slate-200">
                  <div>
                    <label className="text-xs font-bold text-slate-700 block mb-1">Mulai Minggu Ke (Start):</label>
                    <select
                      value={startWeek}
                      onChange={(e) => setStartWeek(Number(e.target.value))}
                      className="w-full text-xs font-bold font-mono p-2 border border-slate-300 rounded-lg bg-white"
                    >
                      {Array.from({ length: maxAvailableWeek }, (_, i) => i + 1).map((w) => (
                        <option key={w} value={w}>
                          Minggu W{w < 10 ? '0' + w : w}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="text-xs font-bold text-slate-700 block mb-1">Sampai Minggu Ke (End):</label>
                    <select
                      value={endWeek}
                      onChange={(e) => setEndWeek(Number(e.target.value))}
                      className="w-full text-xs font-bold font-mono p-2 border border-slate-300 rounded-lg bg-white"
                    >
                      {Array.from({ length: maxAvailableWeek }, (_, i) => i + 1).map((w) => (
                        <option key={w} value={w}>
                          Minggu W{w < 10 ? '0' + w : w}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Controller 2: BULANAN */}
          {periodType === 'bulanan' && (
            <div>
              <div className="flex items-center justify-between mb-2">
                <span className="text-xs font-bold text-slate-700">Pilih Bulan Epidemiologi:</span>
                <span className="text-xs font-bold text-teal-900 bg-teal-100 border border-teal-300 px-2 py-0.5 rounded">
                  Bulan {MONTH_NAMES[selectedMonth - 1]} ({periodCases.length} Kasus)
                </span>
              </div>
              <div className="grid grid-cols-3 sm:grid-cols-6 lg:grid-cols-12 gap-1.5">
                {MONTH_NAMES.map((m, idx) => {
                  const mNum = idx + 1;
                  const isSelected = selectedMonth === mNum;
                  return (
                    <button
                      key={mNum}
                      type="button"
                      onClick={() => setSelectedMonth(mNum)}
                      className={`p-2 rounded-xl text-center transition-all cursor-pointer ${
                        isSelected
                          ? 'bg-teal-700 text-white font-bold shadow-xs'
                          : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                      }`}
                    >
                      <div className="text-xs font-bold truncate">{m.slice(0, 3)}</div>
                      <div className="text-[9px] opacity-75 font-mono">Bln {mNum}</div>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* Controller 3: TRIBULANAN */}
          {periodType === 'tribulanan' && (
            <div>
              <div className="flex items-center justify-between mb-2">
                <span className="text-xs font-bold text-slate-700">Pilih Periode Tribulan (Triwulan):</span>
                <span className="text-xs font-bold text-indigo-900 bg-indigo-100 border border-indigo-300 px-2 py-0.5 rounded">
                  Tribulan {['I', 'II', 'III', 'IV'][selectedTribulan - 1]} ({periodCases.length} Kasus)
                </span>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                {[
                  { id: 1, roman: 'I', label: 'Tribulan I (Jan - Mar)', weeks: 'W1 s/d W13' },
                  { id: 2, roman: 'II', label: 'Tribulan II (Apr - Jun)', weeks: 'W14 s/d W26' },
                  { id: 3, roman: 'III', label: 'Tribulan III (Jul - Sep)', weeks: 'W27 s/d W39' },
                  { id: 4, roman: 'IV', label: 'Tribulan IV (Okt - Des)', weeks: 'W40 s/d W52' },
                ].map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => setSelectedTribulan(t.id)}
                    className={`p-3 rounded-xl border text-left transition-all cursor-pointer ${
                      selectedTribulan === t.id
                        ? 'border-indigo-600 bg-indigo-50 text-indigo-950 font-bold shadow-xs ring-2 ring-indigo-300'
                        : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                    }`}
                  >
                    <div className="text-xs font-black flex items-center justify-between">
                      <span>{t.label}</span>
                      <span className="text-[10px] font-mono font-normal opacity-70">{t.weeks}</span>
                    </div>
                    <div className="text-[10.5px] text-slate-500 mt-1">Bahan Rapat Lokmin Lintas Sektor</div>
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Controller 4: SEMESTER */}
          {periodType === 'semester' && (
            <div>
              <div className="flex items-center justify-between mb-2">
                <span className="text-xs font-bold text-slate-700">Pilih Periode Semester (6 Bulanan):</span>
                <span className="text-xs font-bold text-blue-900 bg-blue-100 border border-blue-300 px-2 py-0.5 rounded">
                  Semester {['I', 'II'][selectedSemester - 1]} ({periodCases.length} Kasus)
                </span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {[
                  {
                    id: 1,
                    roman: 'I',
                    label: 'Semester I (Januari - Juni)',
                    weeks: 'W1 s/d W26',
                    desc: 'Evaluasi Tengah Tahun Awal & Kesiapsiagaan Musim Pancaroba',
                  },
                  {
                    id: 2,
                    roman: 'II',
                    label: 'Semester II (Juli - Desember)',
                    weeks: 'W27 s/d W52 (s.d W38 Berjalan)',
                    desc: 'Evaluasi Capaian Akhir Tahun, SPM Kesehatan & Morbiditas Musim Hujan',
                  },
                ].map((s) => (
                  <button
                    key={s.id}
                    type="button"
                    onClick={() => setSelectedSemester(s.id)}
                    className={`p-3.5 rounded-xl border text-left transition-all cursor-pointer ${
                      selectedSemester === s.id
                        ? 'border-blue-600 bg-blue-50 text-blue-950 font-bold shadow-xs ring-2 ring-blue-300'
                        : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                    }`}
                  >
                    <div className="flex items-center justify-between text-xs font-black">
                      <span>{s.label}</span>
                      <span className="text-[10px] font-mono text-blue-700 bg-white px-2 py-0.5 rounded border border-blue-200">
                        {s.weeks}
                      </span>
                    </div>
                    <div className="text-[11px] text-slate-600 mt-1">{s.desc}</div>
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Controller 5: TAHUNAN */}
          {periodType === 'tahunan' && (
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <span className="text-xs font-bold text-slate-800">Tahun Epidemiologi:</span>
                <p className="text-[11px] text-slate-500">
                  Rekapitulasi 1 tahun kalender penuh (52 minggu) untuk Profil Surveilans &amp; Perencanaan Anggaran Daerah.
                </p>
              </div>
              <div className="flex items-center gap-2 flex-wrap">
                {availableYears.map((yr) => (
                  <button
                    key={yr}
                    type="button"
                    onClick={() => setSelectedYear(yr)}
                    className={`px-4 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                      selectedYear === yr
                        ? 'bg-emerald-700 text-white shadow-xs font-black ring-2 ring-emerald-300'
                        : 'bg-white border border-slate-200 text-slate-700 hover:bg-slate-100'
                    }`}
                  >
                    Tahun {yr}
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Dissemination Toast Notice */}
        {showDisseminateSuccess && (
          <div className="mt-3 p-3 bg-emerald-100 border border-emerald-300 rounded-xl text-emerald-900 text-xs font-semibold flex items-center justify-between animate-in fade-in duration-200">
            <div className="flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0" />
              <span>
                <strong>Berhasil Didiseminasikan!</strong> Dokumen {periodTitle} telah diteruskan secara resmi ke Kepala {getPuskesmasDisplayName(currentUser?.unit)}, Bidang P2P{currentUser?.kecamatan ? `, dan Camat ${currentUser.kecamatan}` : ''}.
              </span>
            </div>
          </div>
        )}

        {/* PDF Export Feedback Notice */}
        {pdfFeedback && (
          <div
            className={`mt-3 p-3 rounded-xl text-xs font-semibold flex items-center gap-2 animate-in fade-in duration-200 border ${
              pdfFeedback.type === 'success'
                ? 'bg-emerald-50 border-emerald-300 text-emerald-900'
                : 'bg-amber-50 border-amber-300 text-amber-900'
            }`}
          >
            {pdfFeedback.type === 'success' ? (
              <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0" />
            ) : (
              <AlertTriangle className="w-4 h-4 text-amber-700 shrink-0" />
            )}
            <span>{pdfFeedback.text}</span>
          </div>
        )}
      </div>

      {/* ============================================================== */}
      {/* PANEL PILIHAN DESAIN BULETIN & PRATINJAU DOKUMEN               */}
      {/* ============================================================== */}
      <div className="bg-slate-50 border border-slate-200 rounded-2xl p-4 sm:p-5 no-print space-y-4">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 border-b border-slate-200 pb-3">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-emerald-600 text-white flex items-center justify-center font-bold shadow-2xs">
              <Layout className="w-4 h-4" />
            </div>
            <div>
              <h3 className="text-sm font-black text-slate-900">
                Pilihan Desain &amp; Format Cetak Buletin
              </h3>
              <p className="text-[11px] text-slate-500">
                Sesuaikan ukuran kertas, jumlah lembar, orientasi, dan atur pratinjau halaman sesuai kebutuhan pelaporan.
              </p>
            </div>
          </div>

          <div className="flex items-center flex-wrap gap-2 text-xs">
            <span className="px-3 py-1 rounded-lg bg-white border border-slate-300 font-mono font-bold text-slate-800 shadow-2xs">
              {paperSize} &bull; {orientation === 'portrait' ? 'Potret' : 'Lanskap'} &bull;{' '}
              {pageCount === 'auto' ? `Otomatis (~${estimatedAutoPages} Hal)` : `${pageCount} Lembar`}
              {pagesPerSheet > 1 && ` • ${pagesPerSheet} Hal/Kertas`}
            </span>
            <span className="text-[11px] text-emerald-900 bg-emerald-100 border border-emerald-300 font-bold px-2.5 py-1 rounded-lg flex items-center gap-1">
              <CheckCircle2 className="w-3.5 h-3.5 text-emerald-700" />
              <span>Anti-Potong</span>
            </span>
          </div>
        </div>

        {/* 3 Main Design Setting Blocks: Ukuran Kertas, Jumlah Halaman, Orientasi */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3.5">
          {/* 1. OPSI UKURAN KERTAS */}
          <div className="bg-white p-3.5 rounded-xl border border-slate-200 shadow-2xs space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-slate-800 flex items-center gap-1.5">
                <File className="w-3.5 h-3.5 text-emerald-700" />
                <span>1. Ukuran Kertas:</span>
              </span>
              <span className="text-[10px] font-mono text-slate-500">
                {PAPER_CONFIGS[paperSize].widthMm}×{PAPER_CONFIGS[paperSize].heightMm} mm
              </span>
            </div>

            <div className="grid grid-cols-2 gap-2">
              {(['A4', 'F4', 'Letter', 'Legal'] as PaperSize[]).map((size) => (
                <button
                  key={size}
                  type="button"
                  onClick={() => setPaperSize(size)}
                  className={`p-2 rounded-lg border text-left transition-all cursor-pointer ${
                    paperSize === size
                      ? 'border-emerald-600 bg-emerald-50/80 text-emerald-950 font-black shadow-2xs ring-1 ring-emerald-400'
                      : 'border-slate-200 bg-slate-50/50 hover:bg-slate-100 text-slate-700'
                  }`}
                >
                  <div className="text-xs font-bold flex items-center justify-between">
                    <span>{size}</span>
                    {size === 'A4' && (
                      <span className="text-[9px] font-normal px-1 py-0.2 bg-emerald-100 text-emerald-800 rounded">
                        Standar
                      </span>
                    )}
                    {size === 'F4' && (
                      <span className="text-[9px] font-normal px-1 py-0.2 bg-amber-100 text-amber-800 rounded">
                        Folio
                      </span>
                    )}
                  </div>
                  <div className="text-[9.5px] text-slate-500 mt-0.5 truncate">
                    {size === 'A4' ? '210×297 mm' : size === 'F4' ? '215×330 mm' : size === 'Letter' ? '216×279 mm' : '216×356 mm'}
                  </div>
                </button>
              ))}
            </div>
            <p className="text-[10px] text-slate-500 leading-tight">
              {PAPER_CONFIGS[paperSize].desc}
            </p>
          </div>

          {/* 2. OPSI JUMLAH HALAMAN (Otomatis, 1, 2, atau 3 Lembar) */}
          <div className="bg-white p-3.5 rounded-xl border border-slate-200 shadow-2xs space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-slate-800 flex items-center gap-1.5">
                <Layers className="w-3.5 h-3.5 text-teal-700" />
                <span>2. Jumlah Halaman:</span>
              </span>
              <span className="text-[10px] font-mono text-teal-800 font-bold bg-teal-50 px-1.5 py-0.5 rounded border border-teal-200">
                {pageCount === 'auto' ? `Otomatis (~${estimatedAutoPages} Hal)` : `${pageCount} Lembar`}
              </span>
            </div>

            <div className="grid grid-cols-2 gap-1.5">
              {(
                [
                  { count: 'auto', label: 'Otomatis', desc: 'Anti-potong sesuai isi' },
                  { count: 1, label: '1 Lembar', desc: 'Ringkas / Eksekutif' },
                  { count: 2, label: '2 Lembar', desc: 'Standar Surveilans' },
                  { count: 3, label: '3 Lembar', desc: 'Profil Komprehensif' },
                ] as { count: PageCountOption; label: string; desc: string }[]
              ).map((opt) => (
                <button
                  key={String(opt.count)}
                  type="button"
                  onClick={() => {
                    setPageCount(opt.count);
                    if (opt.count === 'auto') {
                      setPreviewViewMode('all');
                    } else if (activePreviewPage > opt.count) {
                      setActivePreviewPage(opt.count);
                    }
                  }}
                  className={`p-2 rounded-lg border text-center transition-all cursor-pointer ${
                    pageCount === opt.count
                      ? 'border-teal-600 bg-teal-50/80 text-teal-950 font-black shadow-2xs ring-1 ring-teal-400'
                      : 'border-slate-200 bg-slate-50/50 hover:bg-slate-100 text-slate-700'
                  }`}
                >
                  <div className="text-xs font-bold">{opt.label}</div>
                  <div className="text-[9px] text-slate-500 mt-0.5">{opt.desc}</div>
                </button>
              ))}
            </div>

            <p className="text-[10px] text-slate-500 leading-tight">
              {pageCount === 'auto' && 'Halaman PDF otomatis bertambah mengikuti banyaknya analisis, grafik, dan tabel sehingga tidak ada kurva/diagram yang terbelah.'}
              {pageCount === 1 && 'Edisi 1 lembar pas: Ringkasan eksekutif, top 5 kasus, alert terkini, & pengesahan.'}
              {pageCount === 2 && 'Edisi standar 2 lembar: Lembar 1 visual tren & KPI, Lembar 2 tabel rekap 24 penyakit & rekomendasi.'}
              {pageCount === 3 && 'Edisi komprehensif 3 lembar: Lembar 1 tren visual, Lembar 2 matriks desa/kelurahan, Lembar 3 log respon PE & tanda tangan.'}
            </p>
          </div>

          {/* 3. OPSI ORIENTASI (Potret / Lanskap) */}
          <div className="bg-white p-3.5 rounded-xl border border-slate-200 shadow-2xs space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-slate-800 flex items-center gap-1.5">
                <Layout className="w-3.5 h-3.5 text-indigo-700" />
                <span>3. Orientasi Lembar:</span>
              </span>
              <span className="text-[10px] font-mono text-indigo-800 font-bold bg-indigo-50 px-1.5 py-0.5 rounded border border-indigo-200">
                {orientation === 'portrait' ? 'Potret (Tegak)' : 'Lanskap (Memanjang)'}
              </span>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setOrientation('portrait')}
                className={`p-2 rounded-lg border text-left transition-all cursor-pointer ${
                  orientation === 'portrait'
                    ? 'border-indigo-600 bg-indigo-50/80 text-indigo-950 font-black shadow-2xs ring-1 ring-indigo-400'
                    : 'border-slate-200 bg-slate-50/50 hover:bg-slate-100 text-slate-700'
                }`}
              >
                <div className="text-xs font-bold flex items-center gap-1.5">
                  <div className="w-3 h-4 border-2 border-current rounded-xs"></div>
                  <span>Potret (Tegak)</span>
                </div>
                <div className="text-[9.5px] text-slate-500 mt-1">Standar surat &amp; buletin dinas</div>
              </button>

              <button
                type="button"
                onClick={() => setOrientation('landscape')}
                className={`p-2 rounded-lg border text-left transition-all cursor-pointer ${
                  orientation === 'landscape'
                    ? 'border-indigo-600 bg-indigo-50/80 text-indigo-950 font-black shadow-2xs ring-1 ring-indigo-400'
                    : 'border-slate-200 bg-slate-50/50 hover:bg-slate-100 text-slate-700'
                }`}
              >
                <div className="text-xs font-bold flex items-center gap-1.5">
                  <div className="w-4 h-3 border-2 border-current rounded-xs"></div>
                  <span>Lanskap (Lebar)</span>
                </div>
                <div className="text-[9.5px] text-slate-500 mt-1">Optimal tabel &amp; grafik luas</div>
              </button>
            </div>

            <p className="text-[10px] text-slate-500 leading-tight">
              Format {orientation === 'portrait' ? 'tegak lurus cocok untuk distribusi jajaran struktural' : 'memanjang horizontal sangat ideal untuk pembacaan matriks 9 desa/kelurahan'}.
            </p>
          </div>
        </div>

        {/* 4. OPSI TATA LETAK PER LEMBAR KERTAS (1, 2, atau 4 Halaman per Kertas) */}
        <div className="bg-white p-3.5 rounded-xl border border-slate-200 shadow-2xs space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs font-bold text-slate-800 flex items-center gap-1.5">
              <Layout className="w-3.5 h-3.5 text-amber-700" />
              <span>4. Halaman per Kertas (Cetak Hemat / Lipat PDF):</span>
            </span>
            <span className="text-[10px] font-mono text-amber-900 font-bold bg-amber-50 px-2 py-0.5 rounded border border-amber-200">
              {pagesPerSheet} Hal / Kertas &bull; Est. {Math.ceil(estimatedAutoPages / pagesPerSheet)} Lembar Fisik
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
            {(
              [
                {
                  val: 1 as PagesPerSheet,
                  title: '1 Halaman / Kertas',
                  desc: 'Standar resmi — paling jelas dibaca',
                  badge: 'Normal',
                },
                {
                  val: 2 as PagesPerSheet,
                  title: '2 Halaman / Kertas',
                  desc:
                    orientation === 'landscape'
                      ? 'Kiri & kanan (cocok Lanskap / lipat)'
                      : 'Atas & bawah dalam 1 lembar',
                  badge: 'Rekomendasi Hemat',
                },
                {
                  val: 4 as PagesPerSheet,
                  title: '4 Halaman / Kertas',
                  desc: 'Grid 2×2 — arsip hemat kertas',
                  badge: 'Opsional',
                },
              ]
            ).map((opt) => (
              <button
                key={opt.val}
                type="button"
                onClick={() => setPagesPerSheet(opt.val)}
                className={`p-2.5 rounded-lg border text-left transition-all cursor-pointer flex items-center gap-3 ${
                  pagesPerSheet === opt.val
                    ? 'border-amber-600 bg-amber-50/80 text-amber-950 font-black shadow-2xs ring-1 ring-amber-400'
                    : 'border-slate-200 bg-slate-50/50 hover:bg-slate-100 text-slate-700'
                }`}
              >
                {/* Mini grid icon showing physical layout */}
                <div
                  className={`shrink-0 rounded border border-current/60 p-0.5 gap-0.5 grid ${
                    orientation === 'landscape' ? 'w-8 h-6' : 'w-6 h-8'
                  } ${
                    opt.val === 1
                      ? 'grid-cols-1 grid-rows-1'
                      : opt.val === 2
                      ? orientation === 'landscape'
                        ? 'grid-cols-2 grid-rows-1'
                        : 'grid-cols-1 grid-rows-2'
                      : 'grid-cols-2 grid-rows-2'
                  }`}
                >
                  {Array.from({ length: opt.val }).map((_, i) => (
                    <span key={i} className="bg-current/25 rounded-[1px]" />
                  ))}
                </div>
                <div className="min-w-0 flex-1">
                  <div className="text-xs font-bold flex items-center justify-between gap-1">
                    <span className="truncate">{opt.title}</span>
                    <span className="text-[9px] font-normal px-1.5 py-0.5 bg-white/80 border border-slate-200 rounded shrink-0">
                      {opt.badge}
                    </span>
                  </div>
                  <div className="text-[9.5px] text-slate-500 mt-0.5">{opt.desc}</div>
                </div>
              </button>
            ))}
          </div>

          {pagesPerSheet === 4 && (
            <p className="text-[10.5px] text-amber-900 bg-amber-50 border border-amber-200 rounded-lg px-2.5 py-1.5 leading-snug">
              <strong>Catatan keterbacaan:</strong> Pada mode 4 halaman per kertas, teks tabel dan angka di grafik akan menyusut cukup kecil saat dicetak. Untuk distribusi resmi atau rapat, disarankan memakai <strong>1</strong> atau <strong>2 halaman per kertas</strong>.
            </p>
          )}
        </div>

        {/* PRATINJAU (PREVIEW) CONTROLLER BAR */}
        <div className="pt-3 border-t border-slate-200 flex flex-wrap items-center justify-between gap-3 text-xs">
          {/* Mode Tampilan Preview: Semua Lembar vs Fokus Per Lembar */}
          {pageCount !== 'auto' ? (
            <div className="flex items-center gap-2">
              <span className="font-bold text-slate-700">Mode Pratinjau:</span>
              <div className="inline-flex rounded-lg border border-slate-300 p-0.5 bg-white shadow-2xs">
                <button
                  type="button"
                  onClick={() => setPreviewViewMode('all')}
                  className={`px-3 py-1 rounded-md font-bold transition-all cursor-pointer ${
                    previewViewMode === 'all'
                      ? 'bg-slate-900 text-white shadow-2xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Semua Lembar ({pageCount})
                </button>
                <button
                  type="button"
                  onClick={() => setPreviewViewMode('single')}
                  className={`px-3 py-1 rounded-md font-bold transition-all cursor-pointer ${
                    previewViewMode === 'single'
                      ? 'bg-slate-900 text-white shadow-2xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Fokus Per Lembar
                </button>
              </div>
            </div>
          ) : (
            <div className="flex items-center gap-2 text-xs text-slate-700 font-semibold">
              <span className="px-2.5 py-1 rounded-lg bg-teal-50 border border-teal-200 text-teal-900 font-bold">
                Alur Otomatis Anti-Potong &bull; Est. {estimatedAutoPages} Halaman PDF
                {pagesPerSheet > 1
                  ? ` (${Math.ceil(estimatedAutoPages / pagesPerSheet)} Lembar Kertas)`
                  : ''}
              </span>
            </div>
          )}

          {/* Navigation for Single Page Mode */}
          {pageCount !== 'auto' && previewViewMode === 'single' && (
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                disabled={activePreviewPage <= 1}
                onClick={() => setActivePreviewPage((p) => Math.max(1, p - 1))}
                className="p-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer text-slate-700"
                title="Lembar Sebelumnya"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <div className="flex items-center gap-1">
                {Array.from({ length: pageCount }, (_, i) => i + 1).map((pNum) => (
                  <button
                    key={pNum}
                    type="button"
                    onClick={() => setActivePreviewPage(pNum)}
                    className={`px-2.5 py-1 rounded-md font-mono font-bold text-xs cursor-pointer transition-all ${
                      activePreviewPage === pNum
                        ? 'bg-emerald-700 text-white shadow-2xs'
                        : 'bg-white border border-slate-300 text-slate-700 hover:bg-slate-100'
                    }`}
                  >
                    Lembar {pNum}
                  </button>
                ))}
              </div>
              <button
                type="button"
                disabled={activePreviewPage >= pageCount}
                onClick={() => setActivePreviewPage((p) => Math.min(pageCount, p + 1))}
                className="p-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer text-slate-700"
                title="Lembar Selanjutnya"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>
          )}

          {/* Zoom Level Controller */}
          <div className="flex items-center gap-1.5">
            <span className="font-bold text-slate-600">Zoom:</span>
            {[75, 100, 125].map((z) => (
              <button
                key={z}
                type="button"
                onClick={() => setZoomPercent(z)}
                className={`px-2.5 py-1 rounded-md text-xs font-mono font-bold transition-all cursor-pointer ${
                  zoomPercent === z
                    ? 'bg-slate-800 text-white shadow-2xs'
                    : 'bg-white border border-slate-300 text-slate-700 hover:bg-slate-100'
                }`}
              >
                {z}%
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* ============================================================== */}
      {/* AREA DOKUMEN BULETIN RESMI (LEMBARAN REALISTIS CETAK)          */}
      {/* ============================================================== */}
      <div ref={sheetsContainerRef} className={`space-y-6 ${getSheetWrapperClasses()}`}>
        {/* ------------------------------------------------------------ */}
        {/* KASUS A: JUMLAH HALAMAN = 1 LEMBAR (RINGKAS EKSEKUTIF)       */}
        {/* ------------------------------------------------------------ */}
        {pageCount === 1 && (
          <div className="bulletin-sheet bg-white rounded-xl border border-slate-200 p-5 sm:p-8 shadow-sm space-y-4 print:p-0 print:border-none print:shadow-none print:space-y-3">
            {/* Visual Sheet Preview Ribbon (Hidden in Print) */}
            <div className="sheet-preview-bar no-print -mt-1 -mx-1 mb-2 p-2 bg-slate-100 border-b border-slate-200 rounded-t-xl flex items-center justify-between text-[11px] text-slate-700 font-mono">
              <div className="flex items-center gap-2">
                <span className="font-bold text-slate-900 uppercase">LEMBAR 1 DARI 1 (EDISI RINGKAS EKSEKUTIF)</span>
                <span>&bull;</span>
                <span>{paperSize}</span>
                <span>&bull;</span>
                <span>{orientation === 'portrait' ? 'Potret' : 'Lanskap'}</span>
              </div>
              <div className="text-[10px] text-slate-600">Format Pas 1 Lembar Cetak</div>
            </div>

            {/* 1. KOP SURAT RESMI */}
            <div data-pdf-block>
              <OfficialBulletinHeader currentUser={currentUser} />
            </div>

            {/* Sub-Header Dokumen */}
            <div data-pdf-block className="flex items-center justify-between gap-3 text-xs py-1.5 px-3 bg-slate-50 border border-slate-200 rounded-lg">
              <div className="font-black text-slate-900 uppercase tracking-wide">
                {periodTitle} &bull; Wilayah Kerja {getPuskesmasDisplayName(currentUser?.unit)}
              </div>
              <div className="font-mono text-slate-600 text-[10px] text-right whitespace-nowrap shrink-0">
                {getPeriodBadgeLabel(periodType)}
              </div>
            </div>

            {/* 2. 4 KARTU KPI UTAMA KONTRAS TINGGI */}
            <div data-pdf-block className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-xs">
              <div className="p-2.5 bg-slate-50 rounded-xl border border-slate-300">
                <span className="text-slate-600 block text-[10px] font-semibold">Total Kasus Periode</span>
                <strong className="text-lg font-black text-slate-900 font-mono tabular-nums mt-0.5 block">
                  {periodCases.length} Kasus
                </strong>
                <span className="text-[9.5px] text-slate-600">24 Penyakit Pantauan</span>
              </div>

              <div className="p-2.5 bg-emerald-50 rounded-xl border border-emerald-300">
                <span className="text-emerald-900 block text-[10px] font-bold">1. Kasus Baru (Rutin)</span>
                <strong className="text-lg font-black text-emerald-800 font-mono tabular-nums mt-0.5 block">
                  {periodNewCases.length} Kasus
                </strong>
                <span className="text-[9.5px] text-emerald-900 font-semibold">
                  {periodCases.length > 0 ? Math.round((periodNewCases.length / periodCases.length) * 100) : 0}% Laporan Rutin
                </span>
              </div>

              <div className="p-2.5 bg-rose-50 rounded-xl border border-rose-300">
                <span className="text-rose-900 block text-[10px] font-bold">2. Kasus Alert (Peringatan)</span>
                <strong className="text-lg font-black text-rose-800 font-mono tabular-nums mt-0.5 block">
                  {periodAlertCases.length} Kasus
                </strong>
                <span className="text-[9.5px] text-rose-900 font-semibold">
                  {activeAlerts.length} Sinyal &bull; Periksa &lt; 24 Jam
                </span>
              </div>

              <div className="p-2.5 bg-blue-50 rounded-xl border border-blue-300">
                <span className="text-blue-900 block text-[10px] font-semibold">Sebaran Kasus Wilayah</span>
                <strong className="text-lg font-black text-blue-800 font-mono tabular-nums mt-0.5 block">
                  {reportedWorkVillagesCount}/{totalWorkVillagesCount} Ada Kasus
                </strong>
                <span className="text-[9.5px] text-blue-900 font-semibold">
                  {periodCases.length === 0
                    ? 'Menunggu Data'
                    : zeroCaseVillagesCount > 0
                    ? `100% Melapor • ${zeroCaseVillagesCount} Nol Kasus (Zero Report)`
                    : '100% Melapor • Seluruh Desa Ada Kasus'}
                </span>
              </div>
            </div>

            {/* 3. GRAFIK KURVA TREN RINGKAS + DIAGRAM BATANG PERBANDINGAN */}
            <div data-pdf-block className={`grid grid-cols-1 ${orientation === 'landscape' ? 'lg:grid-cols-2' : 'sm:grid-cols-2'} gap-3`}>
              {/* Kurva Tren Singkat & Arah Perubahan */}
              <div className="border border-slate-200 rounded-xl p-3 bg-white flex flex-col justify-between space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] font-bold text-slate-900 flex items-center gap-1.5">
                    <TrendingUp className="w-3.5 h-3.5 text-emerald-700" />
                    <span>Kurva Tren Kasus Mingguan</span>
                  </span>
                  <span
                    className={`px-1.5 py-0.5 rounded border text-[9.5px] font-bold ${
                      trendAnalysis.tone === 'rose'
                        ? 'bg-rose-50 text-rose-800 border-rose-300'
                        : trendAnalysis.tone === 'emerald'
                        ? 'bg-emerald-50 text-emerald-800 border-emerald-300'
                        : 'bg-amber-50 text-amber-800 border-amber-300'
                    }`}
                  >
                    Arah: {trendAnalysis.direction}
                  </span>
                </div>

                {(() => {
                  const maxVal = Math.max(...trendData.map((d) => Math.max(d.total, 6)), 8);
                  const wSvg = 340;
                  const hSvg = 95;
                  const pL = 24;
                  const pR = 12;
                  const pT = 14;
                  const pB = 20;
                  const cw = wSvg - pL - pR;
                  const ch = hSvg - pT - pB;
                  const gx = (i: number) =>
                    trendData.length <= 1 ? pL + cw / 2 : pL + (i / (trendData.length - 1)) * cw;
                  const gy = (val: number) => pT + ch - (val / maxVal) * ch;
                  const linePts = trendData.map((d, i) => `${gx(i)},${gy(d.total)}`).join(' ');
                  return (
                    <svg viewBox={`0 0 ${wSvg} ${hSvg}`} className="w-full h-24 select-none">
                      <line x1={pL} y1={pT + ch} x2={wSvg - pR} y2={pT + ch} stroke="#CBD5E1" strokeWidth="1" />
                      <line x1={pL} y1={pT} x2={wSvg - pR} y2={pT} stroke="#E2E8F0" strokeDasharray="3 3" />
                      {trendData.length > 1 && (
                        <polyline fill="none" stroke="#047857" strokeWidth="2.2" points={linePts} />
                      )}
                      {trendData.map((d, idx) => (
                        <g key={d.week}>
                          <circle
                            cx={gx(idx)}
                            cy={gy(d.total)}
                            r={d.alertCount > 0 ? 3.8 : 3.2}
                            fill={d.alertCount > 0 ? '#BE123C' : '#047857'}
                            stroke="#FFFFFF"
                            strokeWidth="1.5"
                          />
                          <text
                            x={gx(idx)}
                            y={gy(d.total) - 6}
                            fontSize="8.5"
                            fontWeight="bold"
                            fontFamily="monospace"
                            fill={d.alertCount > 0 ? '#BE123C' : '#047857'}
                            textAnchor="middle"
                          >
                            {d.total}
                          </text>
                          <text
                            x={gx(idx)}
                            y={pT + ch + 13}
                            fontSize="8.5"
                            fontFamily="monospace"
                            fill="#475569"
                            textAnchor="middle"
                          >
                            {d.label}
                          </text>
                        </g>
                      ))}
                    </svg>
                  );
                })()}

                <div className="p-2 rounded-lg bg-slate-50 border border-slate-200 text-[10px] leading-snug text-slate-800">
                  <strong>Penjelasan Tren:</strong> {trendAnalysis.fullText}
                </div>
              </div>

              {/* Diagram Batang Perbandingan Top Penyakit & Wilayah */}
              <div className="border border-slate-200 rounded-xl p-3 bg-white flex flex-col justify-between space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] font-bold text-slate-900 flex items-center gap-1.5">
                    <Activity className="w-3.5 h-3.5 text-blue-700" />
                    <span>Perbandingan Penyakit &amp; Wilayah Terbanyak</span>
                  </span>
                  <span className="text-[9.5px] font-mono text-slate-600">{periodCases.length} Total</span>
                </div>

                {diseaseData.length === 0 ? (
                  <div className="py-5 text-center text-[10.5px] text-slate-500 bg-slate-50 rounded-lg border border-slate-200">
                    Belum ada laporan penyakit pada periode ini (0 kasus).
                  </div>
                ) : (
                  <div className="space-y-1.5">
                    {diseaseData.slice(0, 4).map((d) => (
                      <div key={d.code} className="space-y-0.5">
                        <div className="flex items-center justify-between text-[10px]">
                          <span className="font-semibold text-slate-800 truncate">{d.name}</span>
                          <span className="font-mono tabular-nums font-bold text-slate-900 shrink-0">
                            {d.count} ({d.percentage}%)
                          </span>
                        </div>
                        <div className="w-full h-1.5 bg-slate-100 rounded-full overflow-hidden">
                          <div
                            className="h-full rounded-full"
                            style={{ width: `${d.percentage}%`, backgroundColor: d.color }}
                          ></div>
                        </div>
                      </div>
                    ))}
                  </div>
                )}

                <div className="p-2 rounded-lg bg-blue-50/80 border border-blue-200 text-[10px] leading-snug text-slate-800">
                  <strong>Kesimpulan Diagram:</strong> {diseasePieConclusion.replace(/^Kesimpulan:\s*/i, '')}
                </div>
              </div>
            </div>

            {/* 4. GRID 2 TABEL: PENYAKIT TERBANYAK & SEBARAN DESA + PENJELASAN SINGKAT */}
            <div data-pdf-block className={`grid grid-cols-1 ${orientation === 'landscape' ? 'lg:grid-cols-2' : 'sm:grid-cols-2'} gap-3`}>
              {/* Kolom Kiri: Tabel Penyakit */}
              <div className="space-y-1.5">
                <h4 className="text-[11px] font-bold uppercase tracking-wider text-slate-900 border-b border-slate-300 pb-1 flex items-center justify-between">
                  <span className="flex items-center gap-1.5">
                    <Activity className="w-3.5 h-3.5 text-emerald-700" />
                    <span>Tabel Penyakit Terbanyak</span>
                  </span>
                  <span className="text-[9.5px] font-mono text-slate-600">{diseaseGrouped.length} Jenis</span>
                </h4>

                <div className="border border-slate-200 rounded-lg overflow-hidden text-xs">
                  <table className="w-full text-left">
                    <thead className="bg-slate-100 text-slate-800 font-bold border-b border-slate-200 text-[10px]">
                      <tr>
                        <th className="py-1.5 px-2">Penyakit</th>
                        <th className="py-1.5 px-1.5 text-center text-emerald-900">Baru</th>
                        <th className="py-1.5 px-1.5 text-center text-rose-900">Alert</th>
                        <th className="py-1.5 px-2 text-right">Total (%)</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 text-[10.5px]">
                      {diseaseGrouped.length === 0 ? (
                        <tr>
                          <td colSpan={4} className="py-3 text-center text-slate-500">
                            Nihil kasus pada periode ini (0 kasus).
                          </td>
                        </tr>
                      ) : (
                        diseaseGrouped.slice(0, 5).map((d) => (
                          <tr key={d.code}>
                            <td className="py-1 px-2 font-semibold text-slate-900 truncate max-w-[140px]">
                              [{d.code}] {d.name}
                            </td>
                            <td className="py-1 px-1.5 text-center font-mono tabular-nums font-bold text-emerald-800 bg-emerald-50/40">
                              {d.newCount}
                            </td>
                            <td className="py-1 px-1.5 text-center font-mono tabular-nums font-bold text-rose-800 bg-rose-50/40">
                              {d.alertCount}
                            </td>
                            <td className="py-1 px-2 text-right font-mono tabular-nums font-bold text-slate-900">
                              {d.count} ({periodCases.length > 0 ? ((d.count / periodCases.length) * 100).toFixed(0) : 0}%)
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>

                {/* Kotak Penjelasan Singkat Tabel Penyakit */}
                <div className="p-2 rounded-lg bg-emerald-50/70 border border-emerald-200 text-[10px] leading-snug text-slate-800">
                  <strong className="text-emerald-950">Penjelasan Singkat: </strong>
                  {diseaseTableSummary}
                </div>
              </div>

              {/* Kolom Kanan: Tabel Sebaran Wilayah & Status Alert */}
              <div className="space-y-1.5">
                <h4 className="text-[11px] font-bold uppercase tracking-wider text-slate-900 border-b border-slate-300 pb-1 flex items-center justify-between">
                  <span className="flex items-center gap-1.5">
                    <AlertTriangle className="w-3.5 h-3.5 text-rose-700" />
                    <span>Tabel Sebaran Wilayah &amp; Kondisi</span>
                  </span>
                  <span className="text-[9.5px] font-mono text-rose-800 font-bold">
                    {activeAlerts.length} Sinyal Alert
                  </span>
                </h4>

                <div className="border border-slate-200 rounded-lg overflow-hidden text-xs">
                  <table className="w-full text-left">
                    <thead className="bg-slate-100 text-slate-800 font-bold border-b border-slate-200 text-[10px]">
                      <tr>
                        <th className="py-1.5 px-2">Desa / Kelurahan</th>
                        <th className="py-1.5 px-1.5 text-center">Baru</th>
                        <th className="py-1.5 px-1.5 text-center">Alert</th>
                        <th className="py-1.5 px-2 text-right">Status</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 text-[10.5px]">
                      {villageRows.slice(0, 5).map((v) => {
                        const isAlert = v.alertCount > 0;
                        const isHigh = !isAlert && v.count > avgActiveVillageCount && v.count > 0;
                        return (
                          <tr key={v.village}>
                            <td className="py-1 px-2 font-semibold text-slate-900 truncate max-w-[130px]">
                              {v.village}
                            </td>
                            <td className="py-1 px-1.5 text-center font-mono tabular-nums text-emerald-800 font-bold">
                              {v.newCount}
                            </td>
                            <td className="py-1 px-1.5 text-center font-mono tabular-nums text-rose-800 font-bold">
                              {v.alertCount}
                            </td>
                            <td className="py-1 px-2 text-right">
                              <span
                                className={`inline-block px-1.5 py-0.2 rounded text-[9px] font-bold border ${
                                  isAlert
                                    ? 'bg-rose-50 text-rose-800 border-rose-300'
                                    : isHigh
                                    ? 'bg-amber-50 text-amber-800 border-amber-300'
                                    : v.count > 0
                                    ? 'bg-emerald-50 text-emerald-800 border-emerald-300'
                                    : 'bg-slate-50 text-slate-600 border-slate-200'
                                }`}
                              >
                                {isAlert ? 'Waspada' : isHigh ? 'Pantau' : v.count > 0 ? 'Terkendali' : 'Aman'}
                              </span>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>

                {/* Kotak Penjelasan Singkat Tabel Wilayah */}
                <div className="p-2 rounded-lg bg-amber-50/70 border border-amber-200 text-[10px] leading-snug text-slate-800">
                  <strong className="text-amber-950">Penjelasan Singkat: </strong>
                  {villageTableSummary}
                </div>
              </div>
            </div>

            {/* Peta Administrasi Sebaran Kasus Ringkas (Semua Unit) */}
            <div data-pdf-block>
              <BulletinEpiMap
                cases={periodCases}
                currentUser={currentUser}
                villages={masterVillages}
                periodLabel={periodTitle}
                compact={true}
              />
            </div>

            {/* 5. REKOMENDASI INTERVENSI KILAT UNTUK WARGA & DESA */}
            <div data-pdf-block className="p-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs space-y-1">
              <span className="font-bold text-slate-900 flex items-center gap-1.5 text-[11px]">
                <Building2 className="w-3.5 h-3.5 text-emerald-700" />
                <span>Ajakan &amp; Tindak Lanjut Bersama Warga:</span>
              </span>
              <p className="text-[10.5px] text-slate-700 leading-snug">
                1) Petugas Puskesmas segera melakukan PE (pemeriksaan langsung ke lapangan) kurang dari 24 jam jika ada tanda peringatan dini (Alert). 2) Warga bersama Kepala Desa/Lurah menggiatkan kerja bakti 3M Plus (menguras, menutup, dan mendaur ulang tempat air) serta memasak air minum hingga matang.
              </p>
            </div>

            {/* 6. LEMBAR PENGESAHAN TANDA TANGAN RINGKAS */}
            <OfficialSignatureBlock compact />

            {/* 7. FOOTER */}
            <SheetFooter sheetNum={1} totalSheets={1} />
          </div>
        )}

        {/* ------------------------------------------------------------ */}
        {/* KASUS B: JUMLAH HALAMAN = 2 LEMBAR (STANDAR SURVEILANS SKDR) */}
        {/* ------------------------------------------------------------ */}
        {pageCount === 2 && (
          <>
            {/* LEMBAR KE-1 DARI 2 */}
            {(isExportingAllSheets || previewViewMode === 'all' || activePreviewPage === 1) && (
              <div className="bulletin-sheet bg-white rounded-xl border border-slate-200 p-5 sm:p-8 shadow-sm space-y-4 print:p-0 print:border-none print:shadow-none print:space-y-3.5">
                <div className="sheet-preview-bar no-print -mt-1 -mx-1 mb-2 p-2 bg-slate-100 border-b border-slate-200 rounded-t-xl flex items-center justify-between text-[11px] text-slate-700 font-mono">
                  <div className="flex items-center gap-2">
                    <span className="font-bold text-slate-900 uppercase">LEMBAR KE-1 DARI 2 (STANDAR SURVEILANS)</span>
                    <span>&bull;</span>
                    <span>{paperSize}</span>
                    <span>&bull;</span>
                    <span>{orientation === 'portrait' ? 'Potret' : 'Lanskap'}</span>
                  </div>
                  <div className="text-[10px] text-slate-600">
                    Ringkasan Eksekutif, Status Alert, &amp; Grafik Epidemiologi
                  </div>
                </div>

                {/* 1. KOP SURAT RESMI */}
                <div data-pdf-block>
                  <OfficialBulletinHeader currentUser={currentUser} />
                </div>

                {/* Sub-Header Dokumen */}
                <div data-pdf-block className="flex items-center justify-between gap-3 text-xs py-1.5 px-3 bg-slate-50 border border-slate-200 rounded-lg">
                  <div className="font-black text-slate-900 uppercase tracking-wide">
                    {periodTitle} &bull; Wilayah Kerja {getPuskesmasDisplayName(currentUser?.unit)}
                  </div>
                  <div className="font-mono text-slate-600 text-[10px] text-right whitespace-nowrap shrink-0">
                    {getPeriodBadgeLabel(periodType)}
                  </div>
                </div>

                {/* 2. SECTION I: RINGKASAN EKSEKUTIF */}
                <div data-pdf-block className="space-y-2.5">
                  <h3 className="text-xs font-extrabold uppercase tracking-wider text-slate-900 border-b border-slate-300 pb-1 flex items-center gap-1.5">
                    <ShieldCheck className="w-4 h-4 text-emerald-700" />
                    <span>I. Ringkasan Kondisi Kesehatan Masyarakat (SKDR)</span>
                  </h3>

                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-xs">
                    <div className="p-3 bg-slate-50 rounded-xl border border-slate-300">
                      <span className="text-slate-600 block text-[10.5px] font-semibold">Total Kasus Periode</span>
                      <strong className="text-lg font-black text-slate-900 font-mono tabular-nums mt-0.5 block">
                        {periodCases.length} Kasus
                      </strong>
                      <span className="text-[9.5px] text-slate-600">24 Penyakit Potensial KLB (Wabah)</span>
                    </div>

                    <div className="p-3 bg-emerald-50 rounded-xl border border-emerald-300">
                      <span className="text-emerald-900 block text-[10.5px] font-bold">1. Kasus Baru (Rutin)</span>
                      <strong className="text-lg font-black text-emerald-800 font-mono tabular-nums mt-0.5 block">
                        {periodNewCases.length} Kasus
                      </strong>
                      <span className="text-[9.5px] text-emerald-900 font-semibold">
                        {periodCases.length > 0 ? Math.round((periodNewCases.length / periodCases.length) * 100) : 0}% Laporan Mingguan (W2)
                      </span>
                    </div>

                    <div className="p-3 bg-rose-50 rounded-xl border border-rose-300">
                      <span className="text-rose-900 block text-[10.5px] font-bold">2. Kasus Alert (Peringatan)</span>
                      <strong className="text-lg font-black text-rose-800 font-mono tabular-nums mt-0.5 block">
                        {periodAlertCases.length} Kasus
                      </strong>
                      <span className="text-[9.5px] text-rose-900 font-semibold">
                        {activeAlerts.length} Sinyal &bull; Periksa &lt; 24 Jam
                      </span>
                    </div>

                    <div className="p-3 bg-blue-50 rounded-xl border border-blue-300">
                      <span className="text-blue-900 block text-[10.5px] font-semibold">Sebaran Kasus Wilayah</span>
                      <strong className="text-lg font-black text-blue-800 font-mono tabular-nums mt-0.5 block">
                        {reportedWorkVillagesCount}/{totalWorkVillagesCount} Ada Kasus
                      </strong>
                      <span className="text-[9.5px] text-blue-900 font-semibold">
                        {periodCases.length === 0
                          ? 'Menunggu Data Periode'
                          : zeroCaseVillagesCount > 0
                          ? `100% Melapor • ${zeroCaseVillagesCount} Nol Kasus (Zero Report)`
                          : '100% Melapor • Seluruh Desa Ada Kasus'}
                      </span>
                    </div>
                  </div>

                  <p className="text-[11px] text-slate-700 leading-relaxed">
                    Pada periode <strong>{periodTitle.toLowerCase()}</strong> di wilayah kerja {getPuskesmasDisplayName(currentUser?.unit)}, tercatat sebanyak{' '}
                    <strong>{periodCases.length} warga sakit</strong> dari 24 penyakit yang dipantau untuk mencegah KLB (kejadian luar biasa / wabah). Jumlah tersebut terdiri dari{' '}
                    <strong className="text-emerald-800">{periodNewCases.length} Kasus Baru</strong> (pencatatan rutin harian) dan{' '}
                    <strong className="text-rose-800">{periodAlertCases.length} Kasus Alert</strong> (tanda peringatan dini yang wajib segera ditangani).{' '}
                    {periodCases.length > 0 ? (
                      <>
                        Seluruh <strong>{totalWorkVillagesCount} desa/kelurahan telah melaporkan data</strong>: kasus ditemukan di{' '}
                        <strong>{reportedWorkVillagesCount} desa/kelurahan</strong>
                        {zeroCaseVillagesCount > 0 ? (
                          <>
                            , sedangkan <strong>{zeroCaseVillagesCount} desa/kelurahan lainnya melaporkan nol kasus (Zero Report)</strong> pada periode ini
                          </>
                        ) : (
                          ' dan seluruhnya terdapat kasus'
                        )}
                        .
                      </>
                    ) : (
                      <>Menunggu rekapitulasi laporan masuk dari <strong>{totalWorkVillagesCount} desa/kelurahan</strong>.</>
                    )}
                  </p>
                </div>

                {/* 3. SECTION II: SINYAL PERINGATAN DINI & TABEL NAB */}
                <div className="space-y-2">
                  <h3 data-pdf-keep-with-next className="text-xs font-extrabold uppercase tracking-wider text-rose-950 border-b border-rose-300 pb-1 flex items-center justify-between">
                    <span className="flex items-center gap-1.5">
                      <AlertTriangle className="w-4 h-4 text-rose-700" />
                      <span>II. Sinyal Peringatan Dini (Alert) &amp; Batas Aman Mingguan (NAB)</span>
                    </span>
                    <span className="text-[10px] font-bold text-rose-800 bg-rose-50 border border-rose-200 px-2 py-0.5 rounded">
                      Pemeriksaan Lapangan &lt; 24 Jam
                    </span>
                  </h3>

                  {activeAlerts.length === 0 ? (
                    <div data-pdf-block className="p-3 bg-emerald-50 rounded-xl border border-emerald-300 text-[11px] text-emerald-950 flex items-center gap-2">
                      <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0" />
                      <span>
                        <strong>Kondisi Aman:</strong> Tidak ditemukan sinyal Alert (tanda peringatan dini) pada periode ini. Semua penyakit masih di bawah NAB (batas aman mingguan).
                      </span>
                    </div>
                  ) : (
                    <div data-pdf-block className="overflow-x-auto border border-rose-200 rounded-xl">
                      <table className="w-full text-left text-[11px]">
                        <thead className="bg-rose-50 text-rose-950 font-bold border-b border-rose-200">
                          <tr>
                            <th className="py-1.5 px-2.5">Penyakit</th>
                            <th className="py-1.5 px-2.5">Desa / Kelurahan</th>
                            <th className="py-1.5 px-2 text-center">Jumlah Kasus</th>
                            <th className="py-1.5 px-2 text-center">Batas Aman (NAB)</th>
                            <th className="py-1.5 px-2.5 text-right">Status Tindakan</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-rose-100">
                          {activeAlerts.slice(0, 4).map((alert, idx) => (
                            <tr key={idx} className="bg-white">
                              <td className="py-1.5 px-2.5 font-bold text-rose-950">
                                [{alert.diseaseCode}] {explainDiseaseTerm(alert.diseaseName)}
                              </td>
                              <td className="py-1.5 px-2.5 font-medium text-slate-800">{alert.village}</td>
                              <td className="py-1.5 px-2 text-center font-mono tabular-nums font-black text-rose-800">
                                {alert.currentCount}
                              </td>
                              <td className="py-1.5 px-2 text-center font-mono tabular-nums text-slate-700">
                                {alert.thresholdNAB === 0 ? '0*' : alert.thresholdNAB}
                              </td>
                              <td className="py-1.5 px-2.5 text-right">
                                <span className="inline-block px-2 py-0.5 rounded text-[9.5px] font-bold bg-rose-700 text-white">
                                  {(alert.pendingPeCount || 0) > 0 ? 'Segera PE' : 'Sudah PE'}
                                </span>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}

                  {/* Penjelasan Singkat Tabel Alert */}
                  <div data-pdf-block className="p-2 rounded-lg bg-rose-50/70 border border-rose-200 text-[10px] leading-snug text-slate-800 space-y-1">
                    <div>
                      <strong className="text-rose-950">Penjelasan Singkat: </strong>
                      {alertTableSummary}
                    </div>
                    {activeAlerts.some((a) => a.thresholdNAB === 0) && (
                      <div className="text-[9.5px] text-rose-900">
                        *<strong>0 (Alert Langsung):</strong> sinyal wajib PE &lt;24 jam per kasus alert, berbeda dari garis NAB agregat mingguan pada grafik tren.
                      </div>
                    )}
                  </div>
                </div>

                {/* 4. SECTION III: VISUALISASI LENGKAP (KURVA TREN, LINGKARAN, BATANG WILAYAH, DEMOGRAFI) */}
                <div className="space-y-2">
                  <h3 data-pdf-keep-with-next className="text-xs font-extrabold uppercase tracking-wider text-slate-900 border-b border-slate-300 pb-1 flex items-center justify-between">
                    <span className="flex items-center gap-1.5">
                      <TrendingUp className="w-4 h-4 text-emerald-700" />
                      <span>III. Grafik, Kurva Tren &amp; Diagram Kondisi Wilayah</span>
                    </span>
                    <span className="text-[10px] text-slate-600 font-medium">Lengkap dengan Penjelasan Warga</span>
                  </h3>

                  <EpidemiologyCharts
                    trendData={trendData}
                    diseaseData={diseaseData}
                    villageData={villageData}
                    demographicData={demographicData}
                    periodLabel={periodTitle}
                    villageAlertCounts={villageAlertCounts}
                    compact={true}
                  />
                </div>

                {/* FOOTER LEMBAR 1 */}
                <SheetFooter sheetNum={1} totalSheets={2} />
              </div>
            )}

            {/* Visual Page Break Separator on Screen */}
            {previewViewMode === 'all' && (
              <div className="page-break-divider no-print py-4 flex items-center justify-center">
                <div className="w-full border-t-2 border-dashed border-slate-300 relative flex items-center justify-center">
                  <span className="bg-slate-100 border border-slate-300 px-3 py-1 rounded-full text-[11px] font-bold text-slate-700 flex items-center gap-1.5 shadow-2xs">
                    <FileText className="w-3.5 h-3.5 text-slate-600" />
                    <span>Batas Lembar Ke-1 Selesai &bull; Halaman Ke-2 Berlanjut Saat Dicetak</span>
                  </span>
                </div>
              </div>
            )}

            {/* LEMBAR KE-2 DARI 2 */}
            {(isExportingAllSheets || previewViewMode === 'all' || activePreviewPage === 2) && (
              <div className="bulletin-sheet bg-white rounded-xl border border-slate-200 p-5 sm:p-8 shadow-sm space-y-4 print:p-0 print:border-none print:shadow-none print:space-y-3.5">
                <div className="sheet-preview-bar no-print -mt-1 -mx-1 mb-2 p-2 bg-slate-100 border-b border-slate-200 rounded-t-xl flex items-center justify-between text-[11px] text-slate-700 font-mono">
                  <div className="flex items-center gap-2">
                    <span className="font-bold text-slate-900 uppercase">LEMBAR KE-2 DARI 2 (STANDAR SURVEILANS)</span>
                    <span>&bull;</span>
                    <span>{paperSize}</span>
                    <span>&bull;</span>
                    <span>{orientation === 'portrait' ? 'Potret' : 'Lanskap'}</span>
                  </div>
                  <div className="text-[10px] text-slate-600">
                    Tabel Penyakit, Tabel Sebaran Desa, &amp; Lembar Pengesahan
                  </div>
                </div>

                {/* Secondary Header for Sheet 2 */}
                <div data-pdf-block><SecondarySheetHeader sheetNum={2} totalSheets={2} /></div>

                {/* 1. SECTION IV: TABEL RINCIAN PENYAKIT + PENJELASAN SINGKAT */}
                <div className="space-y-2">
                  <h3 data-pdf-keep-with-next className="text-xs font-extrabold uppercase tracking-wider text-slate-900 border-b border-slate-300 pb-1 flex items-center justify-between">
                    <span className="flex items-center gap-1.5">
                      <Activity className="w-4 h-4 text-emerald-700" />
                      <span>IV. Tabel Rekapitulasi Kasus Berdasarkan Jenis Penyakit</span>
                    </span>
                    <span className="text-[10px] text-slate-600 font-medium">
                      {diseaseGrouped.length} Jenis Penyakit Ditemukan
                    </span>
                  </h3>

                  <div data-pdf-block className="overflow-x-auto border border-slate-200 rounded-xl">
                    <table className="w-full text-left text-xs">
                      <thead className="bg-slate-100 text-slate-800 font-bold border-b border-slate-200 text-[10.5px]">
                        <tr>
                          <th className="py-1.5 px-2.5">Kode</th>
                          <th className="py-1.5 px-2.5">Nama Penyakit</th>
                          <th className="py-1.5 px-2.5 text-center">Kategori Pantauan</th>
                          <th className="py-1.5 px-2 text-center text-emerald-900">1. Kasus Baru</th>
                          <th className="py-1.5 px-2 text-center text-rose-900">2. Kasus Alert</th>
                          <th className="py-1.5 px-2.5 text-right">Total</th>
                          <th className="py-1.5 px-2.5 text-right">Persentase</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 text-[11px]">
                        {diseaseGrouped.length === 0 ? (
                          <tr>
                            <td colSpan={7} className="py-4 text-center text-slate-500">
                              Belum ada kasus yang tercatat pada periode ini (0 kasus).
                            </td>
                          </tr>
                        ) : (
                          diseaseGrouped.map((d) => (
                            <tr key={d.code}>
                              <td className="py-1.5 px-2.5 font-mono font-bold text-slate-900">{d.code}</td>
                              <td className="py-1.5 px-2.5 font-semibold text-slate-900">{d.name}</td>
                              <td className="py-1.5 px-2.5 text-center">
                                {d.isZero ? (
                                  <span className="px-2 py-0.5 rounded text-[9.5px] font-bold bg-rose-50 text-rose-800 border border-rose-300">
                                    Wajib Periksa (Zero Tolerance)
                                  </span>
                                ) : (
                                  <span className="px-2 py-0.5 rounded text-[9.5px] font-medium bg-slate-100 text-slate-700 border border-slate-200">
                                    Pantau Rutin (NAB)
                                  </span>
                                )}
                              </td>
                              <td className="py-1.5 px-2 text-center font-mono tabular-nums font-bold text-emerald-800 bg-emerald-50/40">
                                {d.newCount}
                              </td>
                              <td className="py-1.5 px-2 text-center font-mono tabular-nums font-bold text-rose-800 bg-rose-50/40">
                                {d.alertCount}
                              </td>
                              <td className="py-1.5 px-2.5 text-right font-mono tabular-nums font-bold text-slate-900">
                                {d.count}
                              </td>
                              <td className="py-1.5 px-2.5 text-right font-mono tabular-nums text-slate-700">
                                {periodCases.length > 0 ? ((d.count / periodCases.length) * 100).toFixed(1) : 0}%
                              </td>
                            </tr>
                          ))
                        )}
                      </tbody>
                    </table>
                  </div>

                  {/* Kotak Penjelasan Singkat Tabel Penyakit */}
                  <div data-pdf-block className="p-2.5 rounded-lg bg-emerald-50/80 border border-emerald-200 text-[10.5px] leading-snug text-slate-800">
                    <strong className="text-emerald-950">Penjelasan Singkat: </strong>
                    {diseaseTableSummary}
                  </div>
                </div>

                {/* 2. SECTION V: PETA & TABEL DISTRIBUSI DESA/KELURAHAN + PENJELASAN SINGKAT */}
                <div className="space-y-2">
                  <h3 data-pdf-keep-with-next className="text-xs font-extrabold uppercase tracking-wider text-slate-900 border-b border-slate-300 pb-1 flex items-center justify-between">
                    <span className="flex items-center gap-1.5">
                      <Users className="w-4 h-4 text-emerald-700" />
                      <span>V. Peta &amp; Tabel Sebaran Kasus per Wilayah Kerja</span>
                    </span>
                    <span className="text-[10px] text-slate-600 font-medium">
                      {villageRows.length} Desa / Kelurahan
                    </span>
                  </h3>

                  <div data-pdf-block>
                    <BulletinEpiMap
                      cases={periodCases}
                      currentUser={currentUser}
                      villages={masterVillages}
                      periodLabel={periodTitle}
                    />
                  </div>

                  <div data-pdf-block className="overflow-x-auto border border-slate-200 rounded-xl">
                    <table className="w-full text-left text-xs">
                      <thead className="bg-slate-100 text-slate-800 font-bold border-b border-slate-200 text-[10.5px]">
                        <tr>
                          <th className="py-1.5 px-2.5">Desa / Kelurahan</th>
                          <th className="py-1.5 px-2 text-center text-emerald-900">1. Kasus Baru</th>
                          <th className="py-1.5 px-2 text-center text-rose-900">2. Kasus Alert</th>
                          <th className="py-1.5 px-2.5 text-right">Total Kasus</th>
                          <th className="py-1.5 px-2.5 text-right">Kontribusi (%)</th>
                          <th className="py-1.5 px-2.5 text-right">Status Wilayah</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 text-[11px]">
                        {villageRows.map((v) => {
                          const isAlert = v.alertCount > 0;
                          const isHigh = !isAlert && v.count > avgActiveVillageCount && v.count > 0;
                          return (
                            <tr key={v.village}>
                              <td className="py-1.5 px-2.5 font-semibold text-slate-900">
                                {v.village}
                              </td>
                              <td className="py-1.5 px-2 text-center font-mono tabular-nums font-bold text-emerald-800 bg-emerald-50/30">
                                {v.newCount}
                              </td>
                              <td className="py-1.5 px-2 text-center font-mono tabular-nums font-bold text-rose-800 bg-rose-50/30">
                                {v.alertCount}
                              </td>
                              <td className="py-1.5 px-2.5 text-right font-mono tabular-nums font-bold text-slate-900">
                                {v.count}
                              </td>
                              <td className="py-1.5 px-2.5 text-right font-mono tabular-nums text-slate-700">
                                {v.percentage.toFixed(1)}%
                              </td>
                              <td className="py-1.5 px-2.5 text-right">
                                <span
                                  className={`inline-block px-2 py-0.5 rounded text-[9.5px] font-bold border ${
                                    isAlert
                                      ? 'bg-rose-50 text-rose-800 border-rose-300'
                                      : isHigh
                                      ? 'bg-amber-50 text-amber-800 border-amber-300'
                                      : v.count > 0
                                      ? 'bg-emerald-50 text-emerald-800 border-emerald-300'
                                      : 'bg-slate-50 text-slate-600 border-slate-200'
                                  }`}
                                >
                                  {isAlert
                                    ? 'Waspada Alert'
                                    : isHigh
                                    ? 'Perlu Pantau'
                                    : v.count > 0
                                    ? 'Terkendali'
                                    : 'Aman (0 Kasus)'}
                                </span>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>

                  {/* Kotak Penjelasan Singkat Tabel Wilayah */}
                  <div data-pdf-block className="p-2.5 rounded-lg bg-amber-50/80 border border-amber-200 text-[10.5px] leading-snug text-slate-800">
                    <strong className="text-amber-950">Penjelasan Singkat: </strong>
                    {villageTableSummary}
                  </div>
                </div>

                {/* 3. SECTION VI: REKOMENDASI TINDAK LANJUT OPERASIONAL */}
                <div data-pdf-block className="space-y-2">
                  <h3 className="text-xs font-extrabold uppercase tracking-wider text-slate-900 border-b border-slate-300 pb-1 flex items-center gap-1.5">
                    <Building2 className="w-4 h-4 text-emerald-700" />
                    <span>VI. Langkah Pencegahan &amp; Peran Bersama</span>
                  </h3>

                  <div className="grid grid-cols-1 md:grid-cols-3 gap-2.5 text-xs">
                    <div className="p-2.5 bg-emerald-50/50 rounded-xl border border-emerald-200 space-y-1">
                      <span className="font-bold text-emerald-950 block text-[11px]">
                        1. Puskesmas &amp; Tim Cepat (TGC):
                      </span>
                      <p className="text-slate-700 text-[10.5px] leading-snug">
                        Melakukan PE (pemeriksaan langsung ke rumah/lingkungan warga) kurang dari 24 jam pada kasus Alert, memeriksa jentik nyamuk, serta menyiapkan obat dan pemeriksaan laboratorium.
                      </p>
                    </div>

                    <div className="p-2.5 bg-amber-50/50 rounded-xl border border-amber-200 space-y-1">
                      <span className="font-bold text-amber-950 block text-[11px]">
                        2. Pemerintah Desa/Kelurahan &amp; Warga:
                      </span>
                      <p className="text-slate-700 text-[10.5px] leading-snug">
                        Menggerakkan gotong royong 3M Plus (menguras, menutup, mendaur ulang penampungan air), memasak air minum hingga matang, dan menjaga kebersihan makanan.
                      </p>
                    </div>

                    <div className="p-2.5 bg-blue-50/50 rounded-xl border border-blue-200 space-y-1">
                      <span className="font-bold text-blue-950 block text-[11px]">
                        3. Dinas Kesehatan (P2P):
                      </span>
                      <p className="text-slate-700 text-[10.5px] leading-snug">
                        Menyiapkan obat, bubuk pembunuh jentik, cairan oralit, serta koordinasi pemantauan lintas kecamatan agar penyakit tidak menyebar ke wilayah perbatasan.
                      </p>
                    </div>
                  </div>
                </div>

                {/* 4. LEMBAR PENGESAHAN RESMI TANDA TANGAN */}
                <OfficialSignatureBlock compact />

                {/* 5. FOOTER LEMBAR 2 */}
                <SheetFooter sheetNum={2} totalSheets={2} />
              </div>
            )}
          </>
        )}

        {/* ------------------------------------------------------------ */}
        {/* KASUS C: JUMLAH HALAMAN = OTOMATIS (ANTI-POTONG) ATAU 3 LEMBAR */}
        {/* ------------------------------------------------------------ */}
        {(pageCount === 'auto' || pageCount === 3) && (() => {
          const isAuto = pageCount === 'auto';

          const headerSection = (
            <div data-pdf-block className="space-y-3">
              <OfficialBulletinHeader currentUser={currentUser} />
              <div className="flex items-center justify-between gap-3 text-xs py-1.5 px-3 bg-slate-50 border border-slate-200 rounded-lg">
                <div className="font-black text-slate-900 uppercase tracking-wide">
                  {periodTitle} &bull; Wilayah Kerja {getPuskesmasDisplayName(currentUser?.unit)}
                </div>
                <div className="font-mono text-slate-600 text-[10px] text-right whitespace-nowrap shrink-0">
                  {getPeriodBadgeLabel(periodType)}
                </div>
              </div>
            </div>
          );

          const execSummarySection = (
            <div data-pdf-block className="space-y-2.5">
              <h3 className="text-xs font-extrabold uppercase tracking-wider text-slate-900 border-b border-slate-300 pb-1 flex items-center gap-1.5">
                <ShieldCheck className="w-4 h-4 text-emerald-700" />
                <span>I. Ringkasan Eksekutif &amp; Indikator Kesehatan Wilayah</span>
              </h3>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-xs">
                <div className="p-3 bg-slate-50 rounded-xl border border-slate-300">
                  <span className="text-slate-600 block text-[10.5px] font-semibold">Total Kasus Periode</span>
                  <strong className="text-lg font-black text-slate-900 font-mono tabular-nums mt-0.5 block">
                    {periodCases.length} Kasus
                  </strong>
                  <span className="text-[9.5px] text-slate-600">24 Penyakit Potensial KLB (Wabah)</span>
                </div>

                <div className="p-3 bg-emerald-50 rounded-xl border border-emerald-300">
                  <span className="text-emerald-900 block text-[10.5px] font-bold">1. Kasus Baru (Rutin)</span>
                  <strong className="text-lg font-black text-emerald-800 font-mono tabular-nums mt-0.5 block">
                    {periodNewCases.length} Kasus
                  </strong>
                  <span className="text-[9.5px] text-emerald-900 font-semibold">
                    Laporan Rutin Fasyankes (W2)
                  </span>
                </div>

                <div className="p-3 bg-blue-50 rounded-xl border border-blue-300">
                  <span className="text-blue-900 block text-[10.5px] font-semibold">Sebaran Kasus Wilayah</span>
                  <strong className="text-lg font-black text-blue-800 font-mono tabular-nums mt-0.5 block">
                    {reportedWorkVillagesCount}/{totalWorkVillagesCount} Ada Kasus
                  </strong>
                  <span className="text-[9.5px] text-blue-900 font-semibold">
                    {periodCases.length === 0
                      ? 'Menunggu Data Masuk'
                      : zeroCaseVillagesCount > 0
                      ? `100% Melapor • ${zeroCaseVillagesCount} Nol Kasus (Zero Report)`
                      : '100% Melapor • Seluruh Desa Ada Kasus'}
                  </span>
                </div>

                <div className="p-3 bg-rose-50 rounded-xl border border-rose-300">
                  <span className="text-rose-900 block text-[10.5px] font-bold">2. Kasus Alert (Peringatan)</span>
                  <strong className="text-lg font-black text-rose-800 font-mono tabular-nums mt-0.5 block">
                    {periodAlertCases.length} Kasus
                  </strong>
                  <span className="text-[9.5px] text-rose-900 font-semibold">
                    {activeAlerts.length} Sinyal &bull; Periksa &lt; 24 Jam
                  </span>
                </div>
              </div>

              <p className="text-[11px] text-slate-700 leading-relaxed">
                Buletin ini menyajikan laporan perkembangan penyakit di wilayah {getPuskesmasDisplayName(currentUser?.unit)} dengan bahasa yang ringkas agar mudah dipahami warga desa/kelurahan. Tercatat total{' '}
                <strong>{periodCases.length} warga sakit</strong> ({periodNewCases.length} kasus baru rutin dan {periodAlertCases.length} kasus Alert atau tanda peringatan dini).{' '}
                {periodCases.length > 0 ? (
                  <>
                    Seluruh <strong>{totalWorkVillagesCount} desa/kelurahan telah melaporkan data</strong>: kasus ditemukan di{' '}
                    <strong>{reportedWorkVillagesCount} desa/kelurahan</strong>
                    {zeroCaseVillagesCount > 0 ? (
                      <>
                        , sedangkan <strong>{zeroCaseVillagesCount} desa/kelurahan lainnya melaporkan nol kasus (Zero Report)</strong> pada periode ini
                      </>
                    ) : (
                      ' dan seluruhnya terdapat kasus'
                    )}
                    .
                  </>
                ) : (
                  <>Menunggu rekapitulasi laporan masuk dari <strong>{totalWorkVillagesCount} desa/kelurahan</strong>.</>
                )}
              </p>
            </div>
          );

          const chartsSection = (
            <div className="space-y-2.5">
              <h3 data-pdf-keep-with-next className="text-xs font-extrabold uppercase tracking-wider text-slate-900 border-b border-slate-300 pb-1 flex items-center justify-between">
                <span className="flex items-center gap-1.5">
                  <TrendingUp className="w-4 h-4 text-emerald-700" />
                  <span>II. Kurva Tren Mingguan, Diagram Penyakit, Wilayah &amp; Umur</span>
                </span>
                <span className="text-[10px] text-slate-600 font-medium">Penjelasan Lengkap</span>
              </h3>

              <EpidemiologyCharts
                trendData={trendData}
                diseaseData={diseaseData}
                villageData={villageData}
                demographicData={demographicData}
                periodLabel={periodTitle}
                villageAlertCounts={villageAlertCounts}
                compact={true}
              />
            </div>
          );

          const diseaseTableSection = (
            <div className="space-y-2">
              <h3 data-pdf-keep-with-next className="text-xs font-extrabold uppercase tracking-wider text-slate-900 border-b border-slate-300 pb-1 flex items-center justify-between">
                <span className="flex items-center gap-1.5">
                  <Activity className="w-4 h-4 text-emerald-700" />
                  <span>III. Tabel Rekapitulasi Penyakit Potensial KLB (Wabah)</span>
                </span>
                <span className="text-[10px] text-slate-600 font-medium">{diseaseGrouped.length} Jenis Penyakit</span>
              </h3>

              <div data-pdf-block className="overflow-x-auto border border-slate-200 rounded-xl">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-100 text-slate-800 font-bold border-b border-slate-200 text-[10.5px]">
                    <tr>
                      <th className="py-1.5 px-2.5">Kode</th>
                      <th className="py-1.5 px-2.5">Nama Penyakit</th>
                      <th className="py-1.5 px-2.5 text-center">Kategori Pantauan</th>
                      <th className="py-1.5 px-2 text-center text-emerald-900">1. Kasus Baru</th>
                      <th className="py-1.5 px-2 text-center text-rose-900">2. Kasus Alert</th>
                      <th className="py-1.5 px-2.5 text-right">Total Kasus</th>
                      <th className="py-1.5 px-2.5 text-right">Persentase (%)</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 text-[11px]">
                    {diseaseGrouped.length === 0 ? (
                      <tr>
                        <td colSpan={7} className="py-5 text-center text-slate-500">
                          Tidak ada kasus yang tercatat pada periode ini (0 kasus).
                        </td>
                      </tr>
                    ) : (
                      diseaseGrouped.map((d) => (
                        <tr key={d.code}>
                          <td className="py-1.5 px-2.5 font-mono font-bold text-slate-900">{d.code}</td>
                          <td className="py-1.5 px-2.5 font-semibold text-slate-900">{d.name}</td>
                          <td className="py-1.5 px-2.5 text-center">
                            {d.isZero ? (
                              <span className="px-2 py-0.5 rounded text-[9.5px] font-bold bg-rose-50 text-rose-800 border border-rose-300">
                                Wajib Periksa (Zero Tolerance)
                              </span>
                            ) : (
                              <span className="px-2 py-0.5 rounded text-[9.5px] font-medium bg-slate-100 text-slate-700 border border-slate-200">
                                Pantau Rutin (NAB)
                              </span>
                            )}
                          </td>
                          <td className="py-1.5 px-2 text-center font-mono tabular-nums font-bold text-emerald-800 bg-emerald-50/40">
                            {d.newCount}
                          </td>
                          <td className="py-1.5 px-2 text-center font-mono tabular-nums font-bold text-rose-800 bg-rose-50/40">
                            {d.alertCount}
                          </td>
                          <td className="py-1.5 px-2.5 text-right font-mono tabular-nums font-bold text-slate-900">
                            {d.count}
                          </td>
                          <td className="py-1.5 px-2.5 text-right font-mono tabular-nums text-slate-700">
                            {periodCases.length > 0 ? ((d.count / periodCases.length) * 100).toFixed(1) : 0}%
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>

              <div data-pdf-block className="p-2.5 rounded-lg bg-emerald-50/80 border border-emerald-200 text-[10.5px] leading-snug text-slate-800">
                <strong className="text-emerald-950">Penjelasan Singkat: </strong>
                {diseaseTableSummary}
              </div>
            </div>
          );

          const villageSection = (
            <div className="space-y-2">
              <h3 data-pdf-keep-with-next className="text-xs font-extrabold uppercase tracking-wider text-slate-900 border-b border-slate-300 pb-1 flex items-center justify-between">
                <span className="flex items-center gap-1.5">
                  <Building2 className="w-4 h-4 text-emerald-700" />
                  <span>IV. Peta &amp; Tabel Sebaran Kasus per Wilayah</span>
                </span>
                <span className="text-[10px] text-slate-600 font-medium">
                  {currentUser?.puskesmasId === 'all'
                    ? 'Kab. Sidenreng Rappang'
                    : currentUser?.kecamatan
                    ? `Kecamatan ${currentUser.kecamatan}`
                    : 'Wilayah Kerja Unit'}
                </span>
              </h3>

              <div data-pdf-block>
                <BulletinEpiMap
                  cases={periodCases}
                  currentUser={currentUser}
                  villages={masterVillages}
                  periodLabel={periodTitle}
                />
              </div>

              <div data-pdf-block className="overflow-x-auto border border-slate-200 rounded-xl">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-100 text-slate-800 font-bold border-b border-slate-200 text-[10.5px]">
                    <tr>
                      <th className="py-1.5 px-2.5">Nama Desa / Kelurahan</th>
                      <th className="py-1.5 px-2 text-center text-emerald-900">1. Kasus Baru</th>
                      <th className="py-1.5 px-2 text-center text-rose-900">2. Kasus Alert</th>
                      <th className="py-1.5 px-2.5 text-right">Total Kasus</th>
                      <th className="py-1.5 px-2.5 text-right">Kontribusi (%)</th>
                      <th className="py-1.5 px-2.5 text-right">Status Kondisi</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 text-[11px]">
                    {villageRows.map((v) => {
                      const isAlert = v.alertCount > 0;
                      const isHigh = !isAlert && v.count > avgActiveVillageCount && v.count > 0;
                      return (
                        <tr key={v.village}>
                          <td className="py-1.5 px-2.5 font-semibold text-slate-900">
                            {v.village}
                          </td>
                          <td className="py-1.5 px-2 text-center font-mono tabular-nums font-bold text-emerald-800 bg-emerald-50/30">
                            {v.newCount}
                          </td>
                          <td className="py-1.5 px-2 text-center font-mono tabular-nums font-bold text-rose-800 bg-rose-50/30">
                            {v.alertCount}
                          </td>
                          <td className="py-1.5 px-2.5 text-right font-mono tabular-nums font-bold text-slate-900">
                            {v.count}
                          </td>
                          <td className="py-1.5 px-2.5 text-right font-mono tabular-nums text-slate-700">
                            {v.percentage.toFixed(1)}%
                          </td>
                          <td className="py-1.5 px-2.5 text-right">
                            <span
                              className={`inline-block px-2 py-0.5 rounded text-[9.5px] font-bold border ${
                                isAlert
                                  ? 'bg-rose-50 text-rose-800 border-rose-300'
                                  : isHigh
                                  ? 'bg-amber-50 text-amber-800 border-amber-300'
                                  : v.count > 0
                                  ? 'bg-emerald-50 text-emerald-800 border-emerald-300'
                                  : 'bg-slate-50 text-slate-600 border-slate-200'
                              }`}
                            >
                              {isAlert
                                ? 'Waspada Alert'
                                : isHigh
                                ? 'Perlu Pantau'
                                : v.count > 0
                                ? 'Terkendali'
                                : 'Aman (0 Kasus)'}
                            </span>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              <div data-pdf-block className="p-2.5 rounded-lg bg-amber-50/80 border border-amber-200 text-[10.5px] leading-snug text-slate-800">
                <strong className="text-amber-950">Penjelasan Singkat: </strong>
                {villageTableSummary}
              </div>
            </div>
          );

          const alertSection = (
            <div className="space-y-2">
              <h3 data-pdf-keep-with-next className="text-xs font-extrabold uppercase tracking-wider text-rose-950 border-b border-rose-300 pb-1 flex items-center justify-between">
                <span className="flex items-center gap-1.5">
                  <AlertTriangle className="w-4 h-4 text-rose-700" />
                  <span>V. Tabel Log Sinyal Peringatan Dini (Alert) &amp; Pemeriksaan Lapangan (PE)</span>
                </span>
                <span className="text-[10px] font-bold text-rose-800 bg-rose-50 border border-rose-200 px-2 py-0.5 rounded">
                  Verifikasi &lt; 24 Jam
                </span>
              </h3>

              {activeAlerts.length === 0 ? (
                <div data-pdf-block className="p-3.5 bg-emerald-50 rounded-xl border border-emerald-300 text-xs text-emerald-950 flex items-center gap-2">
                  <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0" />
                  <span>
                    <strong>Kondisi Aman:</strong> Tidak ada sinyal Alert (tanda peringatan dini) pada periode ini. Semua penyakit berada di bawah NAB (batas aman mingguan).
                  </span>
                </div>
              ) : (
                <div data-pdf-block className="overflow-x-auto border border-rose-200 rounded-xl">
                  <table className="w-full text-left text-[11px]">
                    <thead className="bg-rose-50 text-rose-950 font-bold border-b border-rose-200">
                      <tr>
                        <th className="py-1.5 px-2.5">Penyakit</th>
                        <th className="py-1.5 px-2.5">Wilayah Desa / Kelurahan</th>
                        <th className="py-1.5 px-2 text-center">Minggu</th>
                        <th className="py-1.5 px-2 text-center">Jumlah</th>
                        <th className="py-1.5 px-2 text-center">NAB</th>
                        <th className="py-1.5 px-2.5 text-right">Status PE</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-rose-100">
                      {activeAlerts.map((alert, idx) => (
                        <tr key={idx} className="bg-white">
                          <td className="py-1.5 px-2.5 font-bold text-rose-950">
                            [{alert.diseaseCode}] {explainDiseaseTerm(alert.diseaseName)}
                          </td>
                          <td className="py-1.5 px-2.5 font-medium text-slate-800">{alert.village}</td>
                          <td className="py-1.5 px-2 text-center font-mono tabular-nums text-slate-700">
                            {alert.epiWeek ? `W${alert.epiWeek < 10 ? '0' + alert.epiWeek : alert.epiWeek}` : '-'}
                          </td>
                          <td className="py-1.5 px-2 text-center font-mono tabular-nums font-black text-rose-800">
                            {alert.currentCount}
                          </td>
                          <td className="py-1.5 px-2 text-center font-mono tabular-nums text-slate-700">
                            {alert.thresholdNAB === 0 ? '0*' : alert.thresholdNAB}
                          </td>
                          <td className="py-1.5 px-2.5 text-right">
                            <span
                              className={`inline-block px-2 py-0.5 rounded text-[9.5px] font-bold border ${
                                (alert.pendingPeCount || 0) > 0
                                  ? 'bg-rose-700 text-white border-rose-800'
                                  : 'bg-emerald-50 text-emerald-800 border-emerald-300'
                              }`}
                            >
                              {(alert.pendingPeCount || 0) > 0
                                ? `Perlu PE (${alert.pendingPeCount})`
                                : 'PE Selesai'}
                            </span>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}

              <div data-pdf-block className="p-2.5 rounded-lg bg-rose-50/80 border border-rose-200 text-[10.5px] leading-snug text-slate-800 space-y-1">
                <div>
                  <strong className="text-rose-950">Penjelasan Singkat: </strong>
                  {alertTableSummary}
                </div>
                {activeAlerts.some((a) => a.thresholdNAB === 0) && (
                  <div className="text-[9.5px] text-rose-900">
                    *<strong>0 (Alert Langsung):</strong> sinyal wajib PE &lt;24 jam per kasus alert, berbeda dari garis NAB agregat mingguan pada grafik tren.
                  </div>
                )}
              </div>
            </div>
          );

          const recommendationsSection = (
            <div data-pdf-block className="space-y-2">
              <h3 className="text-xs font-extrabold uppercase tracking-wider text-slate-900 border-b border-slate-300 pb-1 flex items-center gap-1.5">
                <Building2 className="w-4 h-4 text-emerald-700" />
                <span>VI. Rekomendasi Langkah Pencegahan Lintas Sektor &amp; Warga</span>
              </h3>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-2.5 text-xs">
                <div className="p-3 bg-emerald-50/50 rounded-xl border border-emerald-200 space-y-1">
                  <span className="font-bold text-emerald-950 block text-[11px]">
                    1. Puskesmas &amp; Tim Cepat (TGC):
                  </span>
                  <p className="text-slate-700 text-[10.5px] leading-snug">
                    Melakukan PE (pemeriksaan langsung ke lokasi penderita) kurang dari 24 jam pada kasus Alert, memeriksa jentik nyamuk, serta menyiapkan obat dan pemeriksaan laboratorium.
                  </p>
                </div>

                <div className="p-3 bg-amber-50/50 rounded-xl border border-amber-200 space-y-1">
                  <span className="font-bold text-amber-950 block text-[11px]">
                    2. Pemerintah Desa/Kelurahan &amp; Warga:
                  </span>
                  <p className="text-slate-700 text-[10.5px] leading-snug">
                    Menggerakkan gotong royong 3M Plus (menguras, menutup, mendaur ulang tempat air) di RT/RW, membiasakan cuci tangan pakai sabun, dan menjaga air minum tetap higienis.
                  </p>
                </div>

                <div className="p-3 bg-blue-50/50 rounded-xl border border-blue-200 space-y-1">
                  <span className="font-bold text-blue-950 block text-[11px]">
                    3. Dinas Kesehatan ({currentUser?.kabupaten || 'Bidang P2P'}):
                  </span>
                  <p className="text-slate-700 text-[10.5px] leading-snug">
                    Mendukung ketersediaan bubuk pembunuh jentik, cairan oralit, alat deteksi cepat, serta pengawasan kesehatan di perbatasan antar-kecamatan.
                  </p>
                </div>
              </div>
            </div>
          );

          if (isAuto) {
            return (
              <div className="bulletin-sheet bg-white rounded-xl border border-slate-200 p-5 sm:p-8 shadow-sm space-y-5 print:p-0 print:border-none print:shadow-none print:space-y-4">
                <div className="sheet-preview-bar no-print -mt-1 -mx-1 mb-2 p-2 bg-teal-50 border-b border-teal-200 rounded-t-xl flex flex-wrap items-center justify-between gap-2 text-[11px] text-teal-950 font-mono">
                  <div className="flex items-center gap-2">
                    <span className="font-bold uppercase">MODE OTOMATIS (ANTI-POTONG)</span>
                    <span>&bull;</span>
                    <span>{paperSize}</span>
                    <span>&bull;</span>
                    <span>{orientation === 'portrait' ? 'Potret' : 'Lanskap'}</span>
                    <span>&bull;</span>
                    <span>Est. {estimatedAutoPages} Halaman PDF</span>
                    {pagesPerSheet > 1 && (
                      <span>({Math.ceil(estimatedAutoPages / pagesPerSheet)} Lembar Kertas, {pagesPerSheet} Hal/Kertas)</span>
                    )}
                  </div>
                  <div className="text-[10px] text-teal-800">
                    Kurva, diagram, tabel &amp; tanda tangan otomatis utuh saat diunduh PDF
                  </div>
                </div>

                {headerSection}
                {execSummarySection}
                {chartsSection}
                {diseaseTableSection}
                {villageSection}
                {alertSection}
                {recommendationsSection}
                <OfficialSignatureBlock />
                <div data-pdf-block className="mt-6 pt-2 border-t border-slate-200 flex items-center justify-between text-[9.5px] text-slate-500 font-mono select-none">
                  <div>
                    Sistem Kewaspadaan Dini dan Respon (SKDR) &bull; {getPuskesmasDisplayName(currentUser?.unit)}
                  </div>
                </div>
              </div>
            );
          }

          return (
            <>
              {/* LEMBAR 1 DARI 3 */}
              {(isExportingAllSheets || previewViewMode === 'all' || activePreviewPage === 1) && (
                <div className="bulletin-sheet bg-white rounded-xl border border-slate-200 p-5 sm:p-8 shadow-sm space-y-4 print:p-0 print:border-none print:shadow-none print:space-y-3.5">
                  <div className="sheet-preview-bar no-print -mt-1 -mx-1 mb-2 p-2 bg-slate-100 border-b border-slate-200 rounded-t-xl flex items-center justify-between text-[11px] text-slate-700 font-mono">
                    <div className="flex items-center gap-2">
                      <span className="font-bold text-slate-900 uppercase">LEMBAR KE-1 DARI 3 (PROFIL KOMPREHENSIF)</span>
                      <span>&bull;</span>
                      <span>{paperSize}</span>
                      <span>&bull;</span>
                      <span>{orientation === 'portrait' ? 'Potret' : 'Lanskap'}</span>
                    </div>
                    <div className="text-[10px] text-slate-600">
                      Ringkasan Eksekutif, Kurva Tren, Diagram Lingkaran, &amp; Demografi
                    </div>
                  </div>
                  {headerSection}
                  {execSummarySection}
                  {chartsSection}
                  <SheetFooter sheetNum={1} totalSheets={3} />
                </div>
              )}

              {previewViewMode === 'all' && (
                <div className="page-break-divider no-print py-4 flex items-center justify-center">
                  <div className="w-full border-t-2 border-dashed border-slate-300 relative flex items-center justify-center">
                    <span className="bg-slate-100 border border-slate-300 px-3 py-1 rounded-full text-[11px] font-bold text-slate-700 flex items-center gap-1.5 shadow-2xs">
                      <FileText className="w-3.5 h-3.5 text-slate-600" />
                      <span>Batas Lembar Ke-1 Selesai &bull; Memasuki Lembar Ke-2</span>
                    </span>
                  </div>
                </div>
              )}

              {/* LEMBAR 2 DARI 3 */}
              {(isExportingAllSheets || previewViewMode === 'all' || activePreviewPage === 2) && (
                <div className="bulletin-sheet bg-white rounded-xl border border-slate-200 p-5 sm:p-8 shadow-sm space-y-4 print:p-0 print:border-none print:shadow-none print:space-y-3.5">
                  <div className="sheet-preview-bar no-print -mt-1 -mx-1 mb-2 p-2 bg-slate-100 border-b border-slate-200 rounded-t-xl flex items-center justify-between text-[11px] text-slate-700 font-mono">
                    <div className="flex items-center gap-2">
                      <span className="font-bold text-slate-900 uppercase">LEMBAR KE-2 DARI 3 (PROFIL KOMPREHENSIF)</span>
                      <span>&bull;</span>
                      <span>{paperSize}</span>
                      <span>&bull;</span>
                      <span>{orientation === 'portrait' ? 'Potret' : 'Lanskap'}</span>
                    </div>
                    <div className="text-[10px] text-slate-600">
                      Tabel Data Penyakit &amp; Tabel Sebaran Desa/Kelurahan
                    </div>
                  </div>
                  <div data-pdf-block><SecondarySheetHeader sheetNum={2} totalSheets={3} /></div>
                  {diseaseTableSection}
                  {villageSection}
                  <SheetFooter sheetNum={2} totalSheets={3} />
                </div>
              )}

              {previewViewMode === 'all' && (
                <div className="page-break-divider no-print py-4 flex items-center justify-center">
                  <div className="w-full border-t-2 border-dashed border-slate-300 relative flex items-center justify-center">
                    <span className="bg-slate-100 border border-slate-300 px-3 py-1 rounded-full text-[11px] font-bold text-slate-700 flex items-center gap-1.5 shadow-2xs">
                      <FileText className="w-3.5 h-3.5 text-slate-600" />
                      <span>Batas Lembar Ke-2 Selesai &bull; Memasuki Lembar Ke-3</span>
                    </span>
                  </div>
                </div>
              )}

              {/* LEMBAR 3 DARI 3 */}
              {(isExportingAllSheets || previewViewMode === 'all' || activePreviewPage === 3) && (
                <div className="bulletin-sheet bg-white rounded-xl border border-slate-200 p-5 sm:p-8 shadow-sm space-y-4 print:p-0 print:border-none print:shadow-none print:space-y-3.5">
                  <div className="sheet-preview-bar no-print -mt-1 -mx-1 mb-2 p-2 bg-slate-100 border-b border-slate-200 rounded-t-xl flex items-center justify-between text-[11px] text-slate-700 font-mono">
                    <div className="flex items-center gap-2">
                      <span className="font-bold text-slate-900 uppercase">LEMBAR KE-3 DARI 3 (PROFIL KOMPREHENSIF)</span>
                      <span>&bull;</span>
                      <span>{paperSize}</span>
                      <span>&bull;</span>
                      <span>{orientation === 'portrait' ? 'Potret' : 'Lanskap'}</span>
                    </div>
                    <div className="text-[10px] text-slate-600">
                      Tabel Respon Cepat PE, Panduan Lintas Sektor, &amp; Pengesahan
                    </div>
                  </div>
                  <div data-pdf-block><SecondarySheetHeader sheetNum={3} totalSheets={3} /></div>
                  {alertSection}
                  {recommendationsSection}
                  <OfficialSignatureBlock />
                  <SheetFooter sheetNum={3} totalSheets={3} />
                </div>
              )}
            </>
          );
        })()}
      </div>
    </div>
  );
};
