import React, { useState, useMemo, useRef } from 'react';
import {
  Download,
  Printer,
  Search,
  Filter,
  TrendingUp,
  Activity,
  AlertTriangle,
  Layers,
  ChevronDown,
  X,
  UserCheck,
  Calendar,
  Building2,
  Info,
  Loader2,
} from 'lucide-react';
import * as XLSX from 'xlsx';
import { exportElementsToPdf } from '../utils/pdfExport';
import { SkdrCase, User } from '../types';
import {
  CURRENT_EPI_WEEK,
  CURRENT_YEAR,
} from '../data/initialSkdrData';
import { getPuskesmasDisplayName } from '../utils/puskesmasFormatter';
import { normalizeVillageKey } from '../utils/epidemiology';
import { useMasterDiseases } from '../utils/diseaseStorage';
import { useMasterVillages } from '../utils/villageStorage';

interface DiseaseTrendTableProps {
  cases: SkdrCase[];
  onOpenCaseDetail?: (c: SkdrCase) => void;
  currentUser?: User;
}

export const DiseaseTrendTable: React.FC<DiseaseTrendTableProps> = ({
  cases,
  onOpenCaseDetail,
  currentUser,
}) => {
  const masterDiseases = useMasterDiseases();
  const masterVillages = useMasterVillages();
  const matrixCardRef = useRef<HTMLDivElement>(null);
  const matrixScrollWrapperRef = useRef<HTMLDivElement>(null);
  const [isExportingPdf, setIsExportingPdf] = useState(false);
  // Filters
  const [selectedVillage, setSelectedVillage] = useState<string>('all');
  const [selectedYear, setSelectedYear] = useState<number>(0); // 0 = Semua Tahun
  const [weekRangeMode, setWeekRangeMode] = useState<
    'current' | 'full52' | 'first15' | 'q1' | 'q2' | 'q3' | 'q4' | 'custom'
  >('full52');
  const [customStartWeek, setCustomStartWeek] = useState<number>(1);
  const [customEndWeek, setCustomEndWeek] = useState<number>(52);
  const [searchTerm, setSearchTerm] = useState<string>('');
  const [onlyActiveDiseases, setOnlyActiveDiseases] = useState<boolean>(false);

  const availableYears = useMemo(() => {
    const yrs = new Set<number>([CURRENT_YEAR, CURRENT_YEAR - 1]);
    cases.forEach((c) => {
      if (c.year) yrs.add(c.year);
    });
    return Array.from(yrs).sort((a, b) => b - a);
  }, [cases]);

  const maxDataWeek = useMemo(() => {
    let maxW = 52;
    for (const c of cases) {
      const w = Number(c.epiWeek);
      if (w > maxW && w <= 53) maxW = w;
    }
    return maxW;
  }, [cases]);

  // Selected cell modal
  const [inspectCell, setInspectCell] = useState<{
    diseaseCode: string;
    diseaseName: string;
    icd10: string;
    week: number;
    casesList: SkdrCase[];
  } | null>(null);

  // Determine week range to display
  const { startWeek, endWeek } = useMemo(() => {
    switch (weekRangeMode) {
      case 'current':
        return { startWeek: 1, endWeek: CURRENT_EPI_WEEK };
      case 'full52':
        return { startWeek: 1, endWeek: maxDataWeek };
      case 'first15':
        return { startWeek: 1, endWeek: 15 };
      case 'q1':
        return { startWeek: 1, endWeek: 13 };
      case 'q2':
        return { startWeek: 14, endWeek: 26 };
      case 'q3':
        return { startWeek: 27, endWeek: 39 };
      case 'q4':
        return { startWeek: 40, endWeek: maxDataWeek };
      case 'custom':
        return {
          startWeek: Math.min(customStartWeek, customEndWeek),
          endWeek: Math.max(customStartWeek, customEndWeek),
        };
      default:
        return { startWeek: 1, endWeek: maxDataWeek };
    }
  }, [weekRangeMode, customStartWeek, customEndWeek, maxDataWeek]);

  // Array of weeks to show as columns
  const weeksArray = useMemo(() => {
    const list: number[] = [];
    for (let w = startWeek; w <= endWeek; w++) {
      list.push(w);
    }
    return list;
  }, [startWeek, endWeek]);

  // Filter cases by year and normalized village
  const scopedCases = useMemo(() => {
    const targetVillageNorm = selectedVillage === 'all' ? '' : normalizeVillageKey(selectedVillage);
    return cases.filter((c) => {
      const yearMatch = selectedYear === 0 || c.year === selectedYear;
      const villageMatch =
        selectedVillage === 'all' ||
        c.village === selectedVillage ||
        normalizeVillageKey(c.village) === targetVillageNorm;
      return yearMatch && villageMatch;
    });
  }, [cases, selectedYear, selectedVillage]);

  // Map to store counts: key = `${diseaseCode}_${epiWeek}`, value = number of cases
  const { countsMap, casesByDiseaseWeek } = useMemo(() => {
    const counts = new Map<string, number>();
    const details = new Map<string, SkdrCase[]>();

    scopedCases.forEach((c) => {
      const key = `${c.diseaseCode}_${c.epiWeek}`;
      counts.set(key, (counts.get(key) || 0) + 1);

      if (!details.has(key)) {
        details.set(key, []);
      }
      details.get(key)!.push(c);
    });

    return { countsMap: counts, casesByDiseaseWeek: details };
  }, [scopedCases]);

  // Prepared matrix rows
  const matrixData = useMemo(() => {
    return masterDiseases.map((disease, index) => {
      const weeklyCounts: Record<number, number> = {};
      let total = 0;

      weeksArray.forEach((w) => {
        const count = countsMap.get(`${disease.code}_${w}`) || 0;
        weeklyCounts[w] = count;
        total += count;
      });

      return {
        no: index + 1,
        code: disease.code,
        name: disease.name,
        icd10: disease.icd10,
        isZeroTolerance: disease.isZeroTolerance,
        weeklyCounts,
        totalCases: total,
      };
    });
  }, [weeksArray, countsMap, masterDiseases]);

  // Filter matrix rows based on search and "only active" toggle
  const filteredMatrix = useMemo(() => {
    return matrixData.filter((row) => {
      const searchMatch =
        searchTerm === '' ||
        row.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
        (row.icd10 || '').toLowerCase().includes(searchTerm.toLowerCase()) ||
        row.code.toLowerCase().includes(searchTerm.toLowerCase());

      const activeMatch = !onlyActiveDiseases || row.totalCases > 0;

      return searchMatch && activeMatch;
    });
  }, [matrixData, searchTerm, onlyActiveDiseases]);

  // Weekly column totals (sum across all diseases for each week)
  const weeklyTotals = useMemo(() => {
    const totals: Record<number, number> = {};
    let grandTotal = 0;

    weeksArray.forEach((w) => {
      let sum = 0;
      filteredMatrix.forEach((row) => {
        sum += row.weeklyCounts[w] || 0;
      });
      totals[w] = sum;
      grandTotal += sum;
    });

    return { totals, grandTotal };
  }, [weeksArray, filteredMatrix]);

  // Key KPI stats
  const stats = useMemo(() => {
    const topDisease = [...matrixData].sort(
      (a, b) => b.totalCases - a.totalCases
    )[0];
    const activeDiseaseCount = matrixData.filter((d) => d.totalCases > 0).length;

    // Peak week
    let peakWeek = 1;
    let peakCount = 0;
    weeksArray.forEach((w) => {
      const cnt = weeklyTotals.totals[w] || 0;
      if (cnt > peakCount) {
        peakCount = cnt;
        peakWeek = w;
      }
    });

    return {
      topDisease:
        topDisease && topDisease.totalCases > 0
          ? `${topDisease.name} (${topDisease.totalCases} kasus)`
          : '-',
      activeCount: activeDiseaseCount,
      peakWeek:
        peakCount > 0 ? `W${peakWeek} (${peakCount} kasus)` : 'Tidak Ada',
      grandTotal: weeklyTotals.grandTotal,
    };
  }, [matrixData, weeksArray, weeklyTotals]);

  // Export to Excel function
  const handleExportExcel = () => {
    const wb = XLSX.utils.book_new();

    // Prepare rows for Excel
    const rows = filteredMatrix.map((row) => {
      const rowObj: Record<string, any> = {
        'NO.': row.no,
        'ICD-10': row.icd10,
        PENYAKIT: row.name,
      };

      weeksArray.forEach((w) => {
        rowObj[`M${w}`] = row.weeklyCounts[w] || 0;
      });

      rowObj['Total Kasus'] = row.totalCases;
      return rowObj;
    });

    // Add total footer row
    const footerObj: Record<string, any> = {
      'NO.': '',
      'ICD-10': '',
      PENYAKIT: 'TOTAL SELURUH KASUS',
    };
    weeksArray.forEach((w) => {
      footerObj[`M${w}`] = weeklyTotals.totals[w] || 0;
    });
    footerObj['Total Kasus'] = weeklyTotals.grandTotal;
    rows.push(footerObj);

    const ws = XLSX.utils.json_to_sheet(rows);

    // Styling column widths
    const colWidths = [
      { wch: 6 }, // NO.
      { wch: 22 }, // ICD-10
      { wch: 32 }, // PENYAKIT
      ...weeksArray.map(() => ({ wch: 6 })), // M1..Mn
      { wch: 12 }, // Total Kasus
    ];
    ws['!cols'] = colWidths;

    XLSX.utils.book_append_sheet(wb, ws, 'Trend_Kasus_Penyakit');

    const yearLabel = selectedYear === 0 ? 'Semua_Tahun' : String(selectedYear);
    const fileName = `Trend_Kasus_Penyakit_SKDR_${yearLabel}_${
      selectedVillage === 'all'
        ? 'Semua_Wilayah'
        : selectedVillage.replace(/\s+/g, '_')
    }_M${startWeek}-M${endWeek}.xlsx`;
    XLSX.writeFile(wb, fileName);
  };

  const handlePrint = async () => {
    if (isExportingPdf || !matrixCardRef.current) return;
    setIsExportingPdf(true);
    const card = matrixCardRef.current;
    const wrapper = matrixScrollWrapperRef.current;
    const prevCardOverflow = card.style.overflow;
    const prevWrapperOverflow = wrapper?.style.overflow || '';
    const prevWrapperMaxHeight = wrapper?.style.maxHeight || '';

    try {
      card.style.overflow = 'visible';
      if (wrapper) {
        wrapper.style.overflow = 'visible';
        wrapper.style.maxHeight = 'none';
      }
      const yearLabel = selectedYear === 0 ? 'Semua_Tahun' : String(selectedYear);
      await exportElementsToPdf({
        elements: [card],
        fileName: `Trend_Kasus_Penyakit_SKDR_${yearLabel}_M${startWeek}-M${endWeek}.pdf`,
        paperWidthMm: 210,
        paperHeightMm: 297,
        orientation: 'landscape',
        marginMm: 8,
      });
    } catch (err) {
      console.error('Gagal mengekspor PDF matriks:', err);
      try {
        window.print();
      } catch {}
    } finally {
      card.style.overflow = prevCardOverflow;
      if (wrapper) {
        wrapper.style.overflow = prevWrapperOverflow;
        wrapper.style.maxHeight = prevWrapperMaxHeight;
      }
      setIsExportingPdf(false);
    }
  };

  const handleCellClick = (
    diseaseCode: string,
    diseaseName: string,
    icd10: string,
    week: number
  ) => {
    const key = `${diseaseCode}_${week}`;
    const list = casesByDiseaseWeek.get(key) || [];
    if (list.length > 0) {
      setInspectCell({
        diseaseCode,
        diseaseName,
        icd10,
        week,
        casesList: list,
      });
    }
  };

  return (
    <div className="space-y-4">
      {/* 1. Header & Summary Stats */}
      <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-xs space-y-4">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-2">
              <span className="p-1.5 rounded-lg bg-blue-100 text-blue-700">
                <TrendingUp className="w-5 h-5" />
              </span>
              <h2 className="text-lg font-black text-slate-900 tracking-tight">
                Tabel Trend Angka Kasus Penyakit
              </h2>
            </div>
            <p className="text-xs text-slate-500 mt-1">
              Matriks frekuensi distribusi kasus 24 penyakit SKDR per minggu
              epidemiologi (M1 s/d M52) berdasarkan ICD-10
            </p>
          </div>

          {/* Quick Action Buttons */}
          <div className="flex items-center flex-wrap gap-2">
            <button
              type="button"
              onClick={handlePrint}
              disabled={isExportingPdf}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 disabled:opacity-70 text-slate-800 text-xs font-bold border border-slate-300 transition-colors shadow-2xs cursor-pointer"
              title="Simpan / Cetak tabel matriks trend kasus sebagai PDF (Landscape)"
            >
              {isExportingPdf ? (
                <Loader2 className="w-4 h-4 text-slate-600 animate-spin" />
              ) : (
                <Printer className="w-4 h-4 text-slate-600" />
              )}
              <span>{isExportingPdf ? 'Membuat PDF...' : 'Cetak / PDF Matriks'}</span>
            </button>
            <button
              type="button"
              onClick={handleExportExcel}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold shadow-xs transition-colors cursor-pointer"
              title="Unduh matriks ini dalam berkas Excel .xlsx"
            >
              <Download className="w-4 h-4" />
              <span>Ekspor Excel Matriks</span>
            </button>
          </div>
        </div>

        {/* KPI Mini Summary Cards */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-2 border-t border-slate-100">
          <div className="p-3 bg-blue-50/70 border border-blue-200/80 rounded-xl">
            <span className="text-[11px] font-bold text-blue-800 uppercase tracking-wide block">
              Total Kasus Terpilih
            </span>
            <div className="text-xl font-black text-blue-950 mt-0.5">
              {stats.grandTotal} <span className="text-xs font-medium">kasus</span>
            </div>
          </div>

          <div className="p-3 bg-purple-50/70 border border-purple-200/80 rounded-xl">
            <span className="text-[11px] font-bold text-purple-800 uppercase tracking-wide block">
              Penyakit Kasus Tertinggi
            </span>
            <div className="text-xs font-bold text-purple-950 mt-1 truncate" title={stats.topDisease}>
              {stats.topDisease}
            </div>
          </div>

          <div className="p-3 bg-amber-50/70 border border-amber-200/80 rounded-xl">
            <span className="text-[11px] font-bold text-amber-800 uppercase tracking-wide block">
              Minggu Puncak Kasus (Peak)
            </span>
            <div className="text-xs font-bold text-amber-950 mt-1">
              {stats.peakWeek}
            </div>
          </div>

          <div className="p-3 bg-emerald-50/70 border border-emerald-200/80 rounded-xl">
            <span className="text-[11px] font-bold text-emerald-800 uppercase tracking-wide block">
              Penyakit Aktif Ada Kasus
            </span>
            <div className="text-xl font-black text-emerald-950 mt-0.5">
              {stats.activeCount}{' '}
              <span className="text-xs font-medium text-emerald-700">/ 24 Penyakit</span>
            </div>
          </div>
        </div>
      </div>

      {/* 2. Filter Bar */}
      <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-xs space-y-3">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-3 items-center">
          {/* Search Disease / ICD-10 */}
          <div className="lg:col-span-4 relative">
            <Search className="w-4 h-4 absolute left-3 top-2.5 text-slate-400" />
            <input
              type="text"
              placeholder="Cari nama penyakit atau kode ICD-10..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="w-full pl-9 pr-3 py-2 border border-slate-300 rounded-xl text-xs focus:ring-2 focus:ring-blue-500 focus:border-blue-500 outline-hidden"
            />
          </div>

          {/* Desa / Kelurahan */}
          <div className="lg:col-span-3">
            <select
              value={selectedVillage}
              onChange={(e) => setSelectedVillage(e.target.value)}
              className="w-full px-3 py-2 border border-slate-300 rounded-xl text-xs bg-white focus:ring-2 focus:ring-blue-500 outline-hidden cursor-pointer"
            >
              <option value="all">Wilayah: Semua Desa / Kelurahan</option>
              {masterVillages.map((v) => (
                <option key={v.id} value={v.name}>
                  {v.name}
                </option>
              ))}
            </select>
          </div>

          {/* Tahun */}
          <div className="lg:col-span-2">
            <select
              value={selectedYear}
              onChange={(e) => setSelectedYear(Number(e.target.value))}
              className="w-full px-3 py-2 border border-slate-300 rounded-xl text-xs bg-white focus:ring-2 focus:ring-blue-500 outline-hidden cursor-pointer font-semibold"
            >
              <option value={0}>Semua Tahun</option>
              {availableYears.map((yr) => (
                <option key={yr} value={yr}>
                  Tahun {yr}
                </option>
              ))}
            </select>
          </div>

          {/* Rentang Minggu Dropdown */}
          <div className="lg:col-span-3">
            <select
              value={weekRangeMode}
              onChange={(e) => setWeekRangeMode(e.target.value as any)}
              className="w-full px-3 py-2 border border-slate-300 rounded-xl text-xs bg-white font-semibold text-slate-800 focus:ring-2 focus:ring-blue-500 outline-hidden cursor-pointer"
            >
              <option value="full52">Semua Minggu Penuh (M1 - M{maxDataWeek})</option>
              <option value="current">Hingga Minggu Berjalan (M1 - M{CURRENT_EPI_WEEK})</option>
              <option value="first15">15 Minggu Pertama (M1 - M15)</option>
              <option value="q1">Tribulan 1 (M1 - M13)</option>
              <option value="q2">Tribulan 2 (M14 - M26)</option>
              <option value="q3">Tribulan 3 (M27 - M39)</option>
              <option value="q4">Tribulan 4 (M40 - M{maxDataWeek})</option>
              <option value="custom">Rentang Kustom...</option>
            </select>
          </div>
        </div>

        {/* Custom Range Inputs (if custom selected) & Quick Toggles */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-2 border-t border-slate-100 text-xs">
          {weekRangeMode === 'custom' ? (
            <div className="flex items-center gap-2">
              <span className="font-semibold text-slate-700">Minggu Awal:</span>
              <input
                type="number"
                min={1}
                max={53}
                value={customStartWeek}
                onChange={(e) => setCustomStartWeek(Math.max(1, Math.min(53, Number(e.target.value))))}
                className="w-16 px-2 py-1 border border-slate-300 rounded-lg text-center font-bold"
              />
              <span className="font-semibold text-slate-700">s/d Akhir:</span>
              <input
                type="number"
                min={1}
                max={53}
                value={customEndWeek}
                onChange={(e) => setCustomEndWeek(Math.max(1, Math.min(53, Number(e.target.value))))}
                className="w-16 px-2 py-1 border border-slate-300 rounded-lg text-center font-bold"
              />
            </div>
          ) : (
            <div className="text-slate-500 flex items-center gap-2">
              <Info className="w-3.5 h-3.5 text-blue-600" />
              <span>
                Menampilkan kolom <strong>M{startWeek} s/d M{endWeek}</strong> ({weeksArray.length} minggu). Klik angka kasus untuk melihat daftar pasien.
              </span>
            </div>
          )}

          <label className="flex items-center gap-2 text-slate-700 font-semibold cursor-pointer select-none">
            <input
              type="checkbox"
              checked={onlyActiveDiseases}
              onChange={(e) => setOnlyActiveDiseases(e.target.checked)}
              className="rounded text-blue-600 focus:ring-blue-500"
            />
            <span>Hanya tampilkan penyakit dengan kasus &gt; 0</span>
          </label>
        </div>
      </div>

      {/* 3. THE TREND KASUS PENYAKIT TABLE CONTAINER (Exact Layout from Image) */}
      <div ref={matrixCardRef} className="bg-white rounded-2xl border-2 border-slate-300 shadow-sm overflow-hidden">
        {/* Table Title Banner - Persis seperti di gambar user */}
        <div className="text-center py-2.5 bg-slate-100 border-b-2 border-slate-300">
          <h2 className="text-base sm:text-lg font-black tracking-wider uppercase text-slate-900 font-sans">
            TREND KASUS PENYAKIT
          </h2>
          <div className="text-[11px] text-slate-600 font-medium">
            Wilayah: {selectedVillage === 'all' ? `Seluruh Wilayah Kerja ${getPuskesmasDisplayName(currentUser?.unit)}` : selectedVillage} &bull; {selectedYear === 0 ? 'Semua Tahun' : `Tahun ${selectedYear}`} &bull; Periode M{startWeek} - M{endWeek}
          </div>
        </div>

        {/* Scrollable Table Wrapper with Sticky Left Columns */}
        <div ref={matrixScrollWrapperRef} className="overflow-x-auto max-h-[70vh]">
          <table className="w-full border-collapse text-xs">
            <thead>
              <tr className="bg-slate-200/90 text-slate-900 border-b-2 border-slate-400 select-none text-[11px] font-black uppercase">
                {/* Column: NO. */}
                <th className="sticky left-0 z-30 bg-slate-200 border-r border-b-2 border-slate-300 px-2.5 py-2.5 text-center min-w-[44px] shadow-2xs">
                  NO.
                </th>

                {/* Column: ICD-10 */}
                <th className="sticky left-[44px] z-30 bg-slate-200 border-r border-b-2 border-slate-300 px-3 py-2.5 text-left min-w-[140px] max-w-[180px] shadow-2xs">
                  ICD-10
                </th>

                {/* Column: PENYAKIT */}
                <th className="sticky left-[184px] z-30 bg-slate-200 border-r-2 border-b-2 border-slate-400 px-3.5 py-2.5 text-left min-w-[190px] shadow-xs">
                  PENYAKIT
                </th>

                {/* Week Columns: M1, M2, M3, ... */}
                {weeksArray.map((w) => (
                  <th
                    key={w}
                    className={`border-r border-b-2 border-slate-300 px-2 py-2 text-center min-w-[42px] font-black ${
                      w === CURRENT_EPI_WEEK
                        ? 'bg-amber-200/80 text-amber-950 font-black'
                        : 'bg-slate-100 text-slate-800'
                    }`}
                    title={`Minggu Epidemiologi ke-${w}`}
                  >
                    M{w}
                  </th>
                ))}

                {/* Column: Total Kasus */}
                <th className="border-b-2 border-slate-400 px-3 py-2.5 text-center min-w-[85px] bg-slate-200 text-slate-950 font-black">
                  Total Kasus
                </th>
              </tr>
            </thead>

            <tbody className="divide-y divide-slate-200">
              {filteredMatrix.length === 0 ? (
                <tr>
                  <td
                    colSpan={weeksArray.length + 4}
                    className="p-8 text-center text-slate-500 text-xs italic"
                  >
                    Tidak ada data penyakit yang sesuai dengan filter pencarian.
                  </td>
                </tr>
              ) : (
                filteredMatrix.map((row) => (
                  <tr
                    key={row.code}
                    className="hover:bg-blue-50/40 transition-colors group"
                  >
                    {/* NO. Sticky */}
                    <td className="sticky left-0 z-20 bg-white group-hover:bg-blue-50/70 border-r border-slate-200 px-2.5 py-2 text-center font-bold text-slate-700">
                      {row.no}
                    </td>

                    {/* ICD-10 Sticky */}
                    <td
                      className="sticky left-[44px] z-20 bg-white group-hover:bg-blue-50/70 border-r border-slate-200 px-3 py-2 text-left font-mono text-[11px] text-slate-700 truncate max-w-[180px]"
                      title={row.icd10}
                    >
                      {row.icd10}
                    </td>

                    {/* PENYAKIT Sticky */}
                    <td className="sticky left-[184px] z-20 bg-white group-hover:bg-blue-50/70 border-r-2 border-slate-300 px-3.5 py-2 text-left shadow-xs">
                      <div className="flex items-center gap-1.5">
                        <span className="font-bold text-slate-900">
                          {row.name}
                        </span>
                        {row.isZeroTolerance && (
                          <span
                            className="inline-block px-1 py-0.2 rounded text-[9px] font-black uppercase bg-rose-100 text-rose-800 border border-rose-300"
                            title="Penyakit Zero Tolerance (1 Kasus Langsung Alert KLB)"
                          >
                            ZT
                          </span>
                        )}
                      </div>
                    </td>

                    {/* Weeks Cells (M1, M2, ...) */}
                    {weeksArray.map((w) => {
                      const count = row.weeklyCounts[w] || 0;
                      const hasCases = count > 0;

                      return (
                        <td
                          key={w}
                          onClick={() => {
                            if (hasCases) {
                              handleCellClick(
                                row.code,
                                row.name,
                                row.icd10 || '-',
                                w
                              );
                            }
                          }}
                          className={`border-r border-slate-200 px-1 py-1.5 text-center font-mono text-xs transition-colors ${
                            hasCases
                              ? row.isZeroTolerance
                                ? 'bg-rose-100/80 hover:bg-rose-200 text-rose-900 font-black cursor-pointer ring-1 ring-inset ring-rose-300'
                                : 'bg-emerald-100/70 hover:bg-emerald-200 text-emerald-950 font-black cursor-pointer ring-1 ring-inset ring-emerald-300'
                              : 'text-slate-400 bg-white'
                          }`}
                          title={
                            hasCases
                              ? `${row.name} - M${w}: ${count} kasus. Klik untuk melihat daftar pasien.`
                              : `${row.name} - M${w}: 0 kasus`
                          }
                        >
                          {count > 0 ? count : '0'}
                        </td>
                      );
                    })}

                    {/* Total Kasus */}
                    <td className="px-3 py-2 text-center font-bold font-mono text-xs bg-slate-50 text-slate-950">
                      <span
                        className={`inline-block px-2 py-0.5 rounded-md ${
                          row.totalCases > 0
                            ? 'bg-blue-100 text-blue-950 font-black'
                            : 'text-slate-400'
                        }`}
                      >
                        {row.totalCases}
                      </span>
                    </td>
                  </tr>
                ))
              )}
            </tbody>

            {/* Total Footer Row */}
            <tfoot>
              <tr className="bg-slate-200/95 border-t-2 border-slate-400 font-black text-slate-950 select-none">
                <td className="sticky left-0 z-20 bg-slate-200 border-r border-slate-300 px-2.5 py-3 text-center">
                  &Sigma;
                </td>
                <td className="sticky left-[44px] z-20 bg-slate-200 border-r border-slate-300 px-3 py-3 text-left font-bold text-slate-600">
                  REKAP
                </td>
                <td className="sticky left-[184px] z-20 bg-slate-200 border-r-2 border-slate-400 px-3.5 py-3 text-left uppercase tracking-wider text-xs shadow-xs">
                  TOTAL KASUS
                </td>

                {weeksArray.map((w) => {
                  const weekSum = weeklyTotals.totals[w] || 0;
                  return (
                    <td
                      key={w}
                      className={`border-r border-slate-300 px-1 py-3 text-center font-mono font-black text-xs ${
                        w === CURRENT_EPI_WEEK
                          ? 'bg-amber-200 text-amber-950 ring-1 ring-inset ring-amber-300'
                          : 'bg-slate-200 text-slate-900'
                      }`}
                    >
                      {weekSum}
                    </td>
                  );
                })}

                <td className="px-3 py-3 text-center font-black font-mono text-sm bg-slate-300 text-slate-950">
                  {weeklyTotals.grandTotal}
                </td>
              </tr>
            </tfoot>
          </table>
        </div>
      </div>

      {/* 4. Cell Click Modal - Inspect Individual Patients in that cell */}
      {inspectCell && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4 animate-in fade-in duration-150">
          <div className="bg-white rounded-2xl max-w-2xl w-full p-6 shadow-2xl border border-slate-200 space-y-4 max-h-[90vh] flex flex-col">
            <div className="flex items-start justify-between border-b border-slate-100 pb-3">
              <div>
                <div className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md bg-blue-100 text-blue-900 text-[11px] font-bold">
                  <span>Minggu Epidemiologi W{inspectCell.week}</span>
                </div>
                <h3 className="text-base font-bold text-slate-900 mt-1">
                  {inspectCell.diseaseName} ({inspectCell.icd10})
                </h3>
                <p className="text-xs text-slate-500">
                  Ditemukan {inspectCell.casesList.length} kasus terdaftar pada minggu ini
                </p>
              </div>
              <button
                type="button"
                onClick={() => setInspectCell(null)}
                className="p-1 rounded-lg hover:bg-slate-100 text-slate-400 hover:text-slate-600 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* List of cases */}
            <div className="overflow-y-auto space-y-2 flex-1 pr-1">
              {inspectCell.casesList.map((c, idx) => (
                <div
                  key={c.id || idx}
                  className="p-3 bg-slate-50 hover:bg-slate-100/80 rounded-xl border border-slate-200 flex items-center justify-between gap-3 text-xs"
                >
                  <div className="space-y-0.5">
                    <div className="flex items-center gap-2">
                      <strong className="text-slate-900 font-bold">
                        {c.patientName}
                      </strong>
                      <span className="text-[11px] px-1.5 py-0.2 rounded bg-white border border-slate-200 text-slate-600 font-medium">
                        {c.gender} &bull; {c.ageYears} th
                      </span>
                    </div>
                    <div className="text-slate-500 text-[11px] flex items-center gap-2">
                      <span className="flex items-center gap-1">
                        <Building2 className="w-3 h-3 text-slate-400" />
                        {c.village}
                      </span>
                      <span>&bull;</span>
                      <span className="flex items-center gap-1">
                        <Calendar className="w-3 h-3 text-slate-400" />
                        {c.date}
                      </span>
                    </div>
                    {c.symptomsNote && (
                      <p className="text-[11px] text-slate-600 italic">
                        &quot;{c.symptomsNote}&quot;
                      </p>
                    )}
                  </div>

                  <div className="text-right shrink-0 flex flex-col items-end gap-1">
                    <span
                      className={`inline-block px-2 py-0.5 rounded text-[10px] font-bold ${
                        c.status === 'Terkonfirmasi'
                          ? 'bg-rose-100 text-rose-800'
                          : 'bg-amber-100 text-amber-800'
                      }`}
                    >
                      {c.status}
                    </span>
                    <div className="text-[10px] text-slate-500">
                      {c.peConducted ? 'Sudah PE Lapangan' : 'Belum PE'}
                    </div>
                    {onOpenCaseDetail && (
                      <button
                        type="button"
                        onClick={() => {
                          setInspectCell(null);
                          onOpenCaseDetail(c);
                        }}
                        className="mt-0.5 px-2 py-0.5 rounded bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-200 font-bold text-[10px] transition-colors cursor-pointer"
                      >
                        Detail / Edit &rarr;
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>

            <div className="flex items-center justify-end pt-3 border-t border-slate-100">
              <button
                type="button"
                onClick={() => setInspectCell(null)}
                className="px-4 py-2 bg-slate-900 hover:bg-slate-800 text-white rounded-xl text-xs font-bold transition-colors cursor-pointer"
              >
                Tutup
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
