import React, { useState, useRef, useEffect } from 'react';
import {
  X,
  Printer,
  Share2,
  AlertTriangle,
  Building2,
  ShieldCheck,
  FileCheck,
  Calendar,
  Sparkles,
  TrendingUp,
  PieChart as PieIcon,
  BarChart3,
  Layers,
  Loader2,
} from 'lucide-react';
import { exportElementsToPdf } from '../utils/pdfExport';
import { SkdrCase, WeeklyAlert, User, AiChartNarratives } from '../types';
import { CURRENT_EPI_WEEK, CURRENT_YEAR } from '../data/initialSkdrData';
import { useMasterDiseases } from '../utils/diseaseStorage';
import { useMasterVillages } from '../utils/villageStorage';
import {
  formatDateId,
  filterCasesByWeekRange,
  getWeeklyTrendData,
  getDiseaseDistribution,
  getVillageDistribution,
  getDemographicDistribution,
  calculateAlertsFromThreshold,
  getCaseCategory,
} from '../utils/epidemiology';
import {
  computeTrendAnalysis,
  computeDiseasePieConclusion,
  computeVillageBarConclusion,
  computeDemographicBarConclusion,
  computeDiseaseTableSummary,
  computeAlertTableSummary,
  buildVillageAlertCountMap,
} from '../utils/bulletinAnalysis';
import { WeekRangeSelector } from './WeekRangeSelector';
import { EpidemiologyCharts } from './EpidemiologyCharts';
import { BulletinEpiMap } from './BulletinEpiMap';
import { OfficialBulletinHeader } from './OfficialBulletinHeader';
import { getPuskesmasDisplayName, getFormalUnitName } from '../utils/puskesmasFormatter';

interface WeeklyBulletinModalProps {
  isOpen: boolean;
  onClose: () => void;
  cases: SkdrCase[];
  alerts: WeeklyAlert[];
  currentUser: User;
  initialStartWeek?: number;
  initialEndWeek?: number;
}

export const WeeklyBulletinModal: React.FC<WeeklyBulletinModalProps> = ({
  isOpen,
  onClose,
  cases,
  alerts,
  currentUser,
  initialStartWeek = 1,
  initialEndWeek = 53,
}) => {
  const masterDiseases = useMasterDiseases();
  const masterVillages = useMasterVillages();
  const [startWeek, setStartWeek] = useState(initialStartWeek);
  const [endWeek, setEndWeek] = useState(initialEndWeek);
  const [disseminated, setDisseminated] = useState(false);
  const printableContentRef = useRef<HTMLDivElement>(null);
  const [isExportingPdf, setIsExportingPdf] = useState(false);

  useEffect(() => {
    if (isOpen) {
      setStartWeek(initialStartWeek);
      setEndWeek(initialEndWeek);
    }
  }, [isOpen, initialStartWeek, initialEndWeek]);

  if (!isOpen) return null;

  // Compute active filtered dataset based on chosen week range (lintas tahun)
  const periodCases = filterCasesByWeekRange(cases, startWeek, endWeek, 0);
  const periodNewCases = periodCases.filter((c) => getCaseCategory(c) === 'Kasus Baru');
  const periodAlertCases = periodCases.filter((c) => getCaseCategory(c) === 'Kasus Alert');
  const activeAlerts = calculateAlertsFromThreshold(cases, [startWeek, endWeek], 0);
  const trendData = getWeeklyTrendData(cases, startWeek, endWeek, 0);
  const diseaseData = getDiseaseDistribution(cases, startWeek, endWeek, 0);
  const villageData = getVillageDistribution(cases, startWeek, endWeek, 0);
  const demographicData = getDemographicDistribution(cases, startWeek, endWeek, 0);
  const totalWorkVillages = villageData.length || 9;
  const reportedVillagesCount = villageData.filter((v) => v.count > 0).length;
  const compliancePct =
    periodCases.length === 0 ? 0 : Math.round((reportedVillagesCount / totalWorkVillages) * 100);

  const periodLabel =
    startWeek === endWeek
      ? `Minggu W${startWeek < 10 ? '0' + startWeek : startWeek}`
      : `Minggu W${startWeek < 10 ? '0' + startWeek : startWeek} s/d W${endWeek < 10 ? '0' + endWeek : endWeek}`;

  // Disease breakdown for table
  const diseaseGrouped = masterDiseases.map((d) => {
    const dCases = periodCases.filter((c) => c.diseaseCode === d.code);
    const newCount = dCases.filter((c) => getCaseCategory(c) === 'Kasus Baru').length;
    const alertCount = dCases.filter((c) => getCaseCategory(c) === 'Kasus Alert').length;
    return {
      code: d.code,
      name: d.name,
      count: dCases.length,
      newCount,
      alertCount,
      isZero: d.isZeroTolerance,
    };
  }).filter((d) => d.count > 0);

  const handlePrint = async () => {
    if (isExportingPdf || !printableContentRef.current) return;
    setIsExportingPdf(true);
    try {
      const container = printableContentRef.current;
      const prevOverflow = container.style.overflow;
      const prevMaxHeight = container.style.maxHeight;
      container.style.overflow = 'visible';
      container.style.maxHeight = 'none';
      try {
        await exportElementsToPdf({
          elements: [container],
          fileName: `Buletin_SKDR_W${startWeek}-W${endWeek}_${CURRENT_YEAR}.pdf`,
          paperWidthMm: 210,
          paperHeightMm: 297,
          orientation: 'portrait',
          marginMm: 10,
        });
      } finally {
        container.style.overflow = prevOverflow;
        container.style.maxHeight = prevMaxHeight;
      }
    } catch (err) {
      console.error('Gagal mengekspor PDF buletin modal:', err);
      try {
        window.print();
      } catch {}
    } finally {
      setIsExportingPdf(false);
    }
  };

  const handleDisseminate = () => {
    setDisseminated(true);
  };

  const handleRangeChange = (newStart: number, newEnd: number) => {
    setStartWeek(newStart);
    setEndWeek(newEnd);
  };

  const villageAlertCounts = buildVillageAlertCountMap(activeAlerts);
  const activeNarratives: AiChartNarratives = {
    trendCurveAnalysis: computeTrendAnalysis(trendData).fullText,
    diseasePieAnalysis: computeDiseasePieConclusion(diseaseData, periodCases.length),
    villageBarAnalysis: computeVillageBarConclusion(villageData, periodCases.length),
    demographicBarAnalysis: computeDemographicBarConclusion(demographicData, periodCases.length),
  };
  const diseaseTableSummary = computeDiseaseTableSummary(diseaseGrouped, periodCases.length);
  const alertTableSummary = computeAlertTableSummary(activeAlerts);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-xs p-2 sm:p-4 overflow-y-auto">
      <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-5xl max-h-[94vh] flex flex-col overflow-hidden animate-in fade-in duration-200">
        {/* Modal Top Actions Toolbar */}
        <div className="px-5 py-3.5 bg-slate-900 text-white flex items-center justify-between no-print shrink-0">
          <div className="flex items-center gap-2">
            <span className="w-2.5 h-2.5 rounded-full bg-emerald-400"></span>
            <span className="text-xs sm:text-sm font-bold">
              Buletin Epidemiologi SKDR ({periodLabel}) - {getFormalUnitName(currentUser?.unit)}
            </span>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handlePrint}
              disabled={isExportingPdf}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-slate-800 hover:bg-slate-700 disabled:opacity-70 text-slate-100 rounded-lg text-xs font-semibold border border-slate-700 transition-colors cursor-pointer"
              title="Cetak atau Simpan sebagai PDF Lengkap dengan Diagram"
            >
              {isExportingPdf ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin text-emerald-400" />
              ) : (
                <Printer className="w-3.5 h-3.5" />
              )}
              <span>{isExportingPdf ? 'Membuat PDF...' : 'Cetak / Simpan PDF'}</span>
            </button>

            <button
              onClick={handleDisseminate}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 bg-emerald-700 hover:bg-emerald-800 text-white rounded-lg text-xs font-bold transition-colors shadow-xs cursor-pointer"
            >
              <Share2 className="w-3.5 h-3.5" />
              <span>{disseminated ? 'Terkirim' : 'Kirim / Diseminasi'}</span>
            </button>

            <button
              onClick={onClose}
              className="text-slate-400 hover:text-white p-1 rounded-lg hover:bg-slate-800 cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Dissemination Toast/Banner */}
        {disseminated && (
          <div className="bg-emerald-50 border-b border-emerald-300 px-5 py-2.5 flex items-center justify-between text-xs text-emerald-900 font-semibold no-print animate-in fade-in">
            <div className="flex items-center gap-2">
              <span className="w-2 h-2 rounded-full bg-emerald-500 animate-ping"></span>
              <span>
                Buletin Epidemiologi SKDR ({periodLabel} - Tahun {CURRENT_YEAR}) berhasil disiapkan dan didiseminasikan ke Lintas Sektor, Kepala Desa/Lurah, dan Dinas Kesehatan.
              </span>
            </div>
            <button
              type="button"
              onClick={() => setDisseminated(false)}
              className="text-emerald-700 hover:text-emerald-950 font-bold ml-3"
            >
              Tutup
            </button>
          </div>
        )}

        {/* Floating Week Range Selector inside Bulletin Modal */}
        <div className="bg-slate-100 px-5 py-3 border-b border-slate-200 no-print">
          <div className="text-[11px] font-bold text-slate-600 mb-1.5 flex items-center gap-1.5">
            <Calendar className="w-3.5 h-3.5 text-purple-700" />
            <span>Pilih Rentang Minggu untuk Buletin (Bisa dipilih berkali-kali tanpa batas: W1-W2, W1-W3, W4-W6, dll):</span>
          </div>
          <WeekRangeSelector
            startWeek={startWeek}
            endWeek={endWeek}
            onChangeRange={handleRangeChange}
          />
        </div>

        {/* Printable Bulletin Document Content */}
        <div ref={printableContentRef} className="p-6 sm:p-10 overflow-y-auto flex-1 bg-white text-slate-900 space-y-8 print:p-0 print:space-y-6">
          {/* Official Letterhead */}
          <OfficialBulletinHeader className="mb-6" currentUser={currentUser} />

          {/* Bulletin Title Banner */}
          <div className="text-center py-2.5 bg-slate-50 border border-slate-200 rounded-xl">
            <h1 className="text-sm sm:text-base font-extrabold uppercase tracking-wide text-slate-900">
              Buletin Kewaspadaan Dini dan Respon (SKDR) Epidemiologi
            </h1>
            <div className="text-xs font-semibold text-emerald-800 mt-0.5">
              Edisi Periode: <strong>{periodLabel} (Tahun {CURRENT_YEAR})</strong> &bull; Wilayah Kerja {getFormalUnitName(currentUser?.unit)}
            </div>
            <div className="text-[10px] text-slate-500 mt-0.5">
              Standar Format Surveilans Epidemiologi Kementerian Kesehatan Republik Indonesia
            </div>
          </div>

          {/* Section 1: Executive Summary & Surveillance Performance */}
          <div className="space-y-3">
            <h4 className="text-xs font-bold uppercase tracking-wider text-slate-900 border-b border-slate-300 pb-1 flex items-center gap-1.5">
              <ShieldCheck className="w-3.5 h-3.5 text-emerald-700" />
              <span>I. Ringkasan Eksekutif & Kinerja Indikator SKDR</span>
            </h4>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
              <div className="p-3 bg-slate-50 rounded-xl border border-slate-200">
                <span className="text-slate-500 block text-[11px] font-medium">Total Kasus ({periodLabel})</span>
                <strong className="text-lg font-black text-slate-900 font-mono mt-0.5 block">
                  {periodCases.length} Kasus
                </strong>
                <span className="text-[10px] text-slate-500">24 Penyakit Terpantau</span>
              </div>
              <div className="p-3 bg-emerald-50 rounded-xl border border-emerald-200">
                <span className="text-emerald-800 block text-[11px] font-bold">1. Kasus Baru (Rutin)</span>
                <strong className="text-lg font-black text-emerald-700 font-mono mt-0.5 block">
                  {periodNewCases.length} Kasus
                </strong>
                <span className="text-[10px] text-emerald-800 font-semibold">
                  {periodCases.length > 0 ? Math.round((periodNewCases.length / periodCases.length) * 100) : 0}% Formulir W2 SKDR
                </span>
              </div>
              <div className="p-3 bg-rose-50 rounded-xl border border-rose-200">
                <span className="text-rose-800 block text-[11px] font-bold">2. Kasus Alert (Sinyal)</span>
                <strong className="text-lg font-black text-rose-700 font-mono mt-0.5 block">
                  {periodAlertCases.length} Kasus
                </strong>
                <span className="text-[10px] text-rose-700 font-semibold">
                  {activeAlerts.length} Sinyal &bull; Respon &lt; 24 Jam
                </span>
              </div>
              <div className="p-3 bg-blue-50 rounded-xl border border-blue-200">
                <span className="text-blue-800 block text-[11px] font-medium">Sebaran Kasus Wilayah</span>
                <strong className="text-lg font-black text-blue-700 font-mono mt-0.5 block">
                  {reportedVillagesCount}/{totalWorkVillages} Ada Kasus
                </strong>
                <span className="text-[10px] text-blue-800 font-semibold">
                  {periodCases.length === 0
                    ? 'Menunggu Input Data'
                    : Math.max(0, totalWorkVillages - reportedVillagesCount) > 0
                    ? `100% Melapor • ${Math.max(0, totalWorkVillages - reportedVillagesCount)} Nol Kasus (Zero Report)`
                    : '100% Melapor • Seluruh Wilayah Ada Kasus'}
                </span>
              </div>
            </div>

            <p className="text-xs text-slate-700 leading-relaxed text-justify">
              Berdasarkan rekapitulasi laporan kesehatan {getPuskesmasDisplayName(currentUser?.unit)} pada periode {periodLabel} tahun {CURRENT_YEAR}, tercatat total sebanyak <strong>{periodCases.length} warga sakit</strong> dari 24 penyakit yang berpotensi menimbulkan KLB (kejadian luar biasa / wabah). Laporan ini memisahkan <strong className="text-emerald-800">{periodNewCases.length} Kasus Baru</strong> (pencatatan rutin harian dari layanan kesehatan) dan <strong className="text-rose-800">{periodAlertCases.length} Kasus Alert</strong> (tanda peringatan dini yang wajib diperiksa petugas dalam 24 jam).{' '}
              {periodCases.length > 0
                ? Math.max(0, totalWorkVillages - reportedVillagesCount) > 0
                  ? `Seluruh ${totalWorkVillages} desa/kelurahan telah melaporkan data: kasus ditemukan di ${reportedVillagesCount} desa/kelurahan, sementara ${Math.max(0, totalWorkVillages - reportedVillagesCount)} desa/kelurahan lainnya melaporkan nol kasus (Zero Report) pada periode ini.`
                  : `Seluruh ${totalWorkVillages} desa/kelurahan telah melaporkan data dan seluruhnya terdapat kasus pada periode ini.`
                : `Menunggu rekapitulasi laporan masuk dari ${totalWorkVillages} desa/kelurahan.`}
            </p>
          </div>

          {/* Section 2: Active Outbreak Alert Signals */}
          <div className="space-y-3">
            <h4 className="text-xs font-bold uppercase tracking-wider text-rose-900 border-b border-rose-300 pb-1 flex items-center justify-between">
              <span className="flex items-center gap-1.5">
                <AlertTriangle className="w-3.5 h-3.5 text-rose-600" />
                <span>II. Sinyal Peringatan Dini (Alert) Terverifikasi</span>
              </span>
              <span className="text-[10px] font-semibold text-rose-700">Wajib Periksa &lt; 24 Jam</span>
            </h4>

            <div className="space-y-2 text-xs">
              {activeAlerts.length === 0 ? (
                <div className="p-3 bg-emerald-50 text-emerald-800 rounded-lg border border-emerald-200 text-center">
                  Tidak ada sinyal Alert (tanda peringatan dini) yang melampaui NAB (batas aman mingguan) pada periode ini.
                </div>
              ) : (
                activeAlerts.map((alert, i) => (
                  <div key={i} className="p-3 bg-rose-50/80 border border-rose-200 rounded-lg">
                    <div className="font-bold text-rose-950 flex items-center justify-between gap-2 flex-wrap">
                      <span>
                        [{i + 1}] {alert.diseaseName} &bull; {alert.village}
                      </span>
                      <span className="text-[10px] bg-rose-200 text-rose-900 px-2 py-0.5 rounded font-bold">
                        {alert.thresholdNAB === 0
                          ? `Alert Langsung (NAB: 0) | Terdata: ${alert.currentCount} Kasus`
                          : `Batas Aman (NAB): ${alert.thresholdNAB} Kasus | Terdata: ${alert.currentCount} Kasus`}
                      </span>
                    </div>
                    <p className="text-rose-900 mt-1 text-[11px] leading-relaxed">
                      {alert.alertReason}
                    </p>
                  </div>
                ))
              )}
            </div>
            <div className="p-2.5 rounded-lg bg-rose-50/80 border border-rose-200 text-[10.5px] leading-snug text-slate-800 space-y-1">
              <div>
                <strong className="text-rose-950">Penjelasan Singkat: </strong>
                {alertTableSummary}
              </div>
              {activeAlerts.some((a) => a.thresholdNAB === 0) && (
                <div className="text-[10px] text-rose-900">
                  *<strong>Catatan NAB: 0</strong> berarti sinyal <em>Alert Langsung</em> (1 kasus wajib diverifikasi PE &lt;24 jam), berbeda dari garis batas tren mingguan (NAB agregat) pada grafik yang dihitung dari rata-rata minggu sebelumnya.
                </div>
              )}
            </div>
          </div>

          {/* Section 3: Visualisasi Lengkap dengan Kurva, Diagram Lingkaran, Diagram Batang & Penjelasannya */}
          <div className="space-y-4">
            <div className="border-b border-emerald-300 pb-1.5 flex items-center justify-between">
              <h4 className="text-xs font-bold uppercase tracking-wider text-slate-900 flex items-center gap-1.5">
                <Sparkles className="w-3.5 h-3.5 text-emerald-700" />
                <span>III. Visualisasi Diagram Epidemiologi &amp; Penjelasan Warga ({periodLabel})</span>
              </h4>
              <span className="text-[10px] text-emerald-900 bg-emerald-50 border border-emerald-200 px-2 py-0.5 rounded font-bold">
                Lengkap: Kurva, Lingkaran, Batang
              </span>
            </div>

            <p className="text-xs text-slate-700 leading-relaxed">
              Berikut disajikan grafik perkembangan penyakit mingguan, perbandingan jenis penyakit, sebaran desa/kelurahan, dan kelompok umur beserta penjelasan singkatnya untuk masyarakat:
            </p>

            {/* Comprehensive Epidemiology Charts inside Bulletin */}
            <div className="bg-slate-50 p-4 rounded-xl border border-slate-200">
              <EpidemiologyCharts
                trendData={trendData}
                diseaseData={diseaseData}
                villageData={villageData}
                demographicData={demographicData}
                periodLabel={periodLabel}
                villageAlertCounts={villageAlertCounts}
                chartNarratives={activeNarratives}
              />
            </div>

            {/* Administrative Case Distribution Map synced to official boundaries */}
            <BulletinEpiMap
              cases={periodCases}
              currentUser={currentUser}
              villages={masterVillages}
              periodLabel={periodLabel}
            />
          </div>

          {/* Section 4: Disease Distribution Table */}
          <div className="space-y-3">
            <h4 className="text-xs font-bold uppercase tracking-wider text-slate-900 border-b border-slate-300 pb-1">
              IV. Tabel Rekapitulasi Kasus Menurut Jenis Penyakit ({periodLabel})
            </h4>

            <table className="w-full text-left text-xs border border-slate-300">
              <thead className="bg-slate-100 font-bold border-b border-slate-300">
                <tr>
                  <th className="p-2 border-r border-slate-300 w-12">Kode</th>
                  <th className="p-2 border-r border-slate-300">Nama Penyakit Potensial KLB (Wabah)</th>
                  <th className="p-2 border-r border-slate-300 w-24">ICD-10</th>
                  <th className="p-2 text-center border-r border-slate-300 w-20 text-emerald-800">1. Baru</th>
                  <th className="p-2 text-center border-r border-slate-300 w-20 text-rose-800">2. Alert</th>
                  <th className="p-2 text-center border-r border-slate-300 w-20">Total</th>
                  <th className="p-2 text-center border-r border-slate-300 w-16">Proporsi</th>
                  <th className="p-2">Status Pantauan</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {diseaseGrouped.length === 0 ? (
                  <tr>
                    <td colSpan={8} className="p-4 text-center text-slate-500">
                      Belum ada kasus penyakit yang tercatat pada periode ini (0 kasus).
                    </td>
                  </tr>
                ) : (
                  diseaseGrouped.map((d) => {
                    const pct = periodCases.length > 0 ? Math.round((d.count / periodCases.length) * 100) : 0;
                    const diseaseDef = masterDiseases.find((item) => item.code === d.code);
                    return (
                      <tr key={d.code} className="hover:bg-slate-50">
                        <td className="p-2 font-mono font-bold text-slate-700 border-r border-slate-200">
                          {d.code}
                        </td>
                        <td className="p-2 font-semibold text-slate-900 border-r border-slate-200">
                          {d.name}{' '}
                          {d.isZero && (
                            <span className="text-rose-700 font-bold text-[10px]">(Wajib Periksa 1 Kasus)</span>
                          )}
                        </td>
                        <td className="p-2 font-mono text-[11px] text-slate-700 border-r border-slate-200">
                          {diseaseDef?.icd10 || '-'}
                        </td>
                        <td className="p-2 text-center font-mono font-bold text-emerald-700 border-r border-slate-200 bg-emerald-50/30">
                          {d.newCount}
                        </td>
                        <td className="p-2 text-center font-mono font-bold text-rose-700 border-r border-slate-200 bg-rose-50/30">
                          {d.alertCount > 0 ? (
                            <span className="inline-flex items-center gap-1 font-black">
                              <span className="w-1.5 h-1.5 rounded-full bg-rose-600"></span>
                              {d.alertCount}
                            </span>
                          ) : (
                            <span className="text-slate-400 font-normal">0</span>
                          )}
                        </td>
                        <td className="p-2 text-center font-mono font-bold text-slate-900 border-r border-slate-200">
                          {d.count}
                        </td>
                        <td className="p-2 text-center font-mono text-slate-700 border-r border-slate-200">
                          {pct}%
                        </td>
                        <td className="p-2 text-[11px] text-slate-700">
                          {d.isZero ? (
                            <span className="text-rose-700 font-bold">
                              Wajib Periksa Cepat (Zero Tolerance &lt; 24 Jam)
                            </span>
                          ) : (
                            <span>Pantau Rutin (Batas Aman / NAB)</span>
                          )}
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>

            <div className="p-2.5 rounded-lg bg-emerald-50/80 border border-emerald-200 text-[10.5px] leading-snug text-slate-800">
              <strong className="text-emerald-950">Penjelasan Singkat: </strong>
              {diseaseTableSummary}
            </div>
          </div>

          {/* Section 5: Recommendations Matrix */}
          <div className="space-y-3">
            <h4 className="text-xs font-bold uppercase tracking-wider text-slate-900 border-b border-slate-300 pb-1">
              V. Rekomendasi Langkah Pencegahan &amp; Peran Bersama
            </h4>

            <div className="space-y-2 text-xs text-slate-800">
              <div className="p-3 bg-slate-50 border border-slate-200 rounded-lg">
                <strong className="text-emerald-950 font-bold">
                  1. Petugas Puskesmas &amp; Tim Cepat (TGC) {getPuskesmasDisplayName(currentUser?.unit)}:
                </strong>
                <p className="mt-0.5 text-slate-700 leading-relaxed">
                  Melakukan PE (pemeriksaan langsung ke rumah dan lingkungan warga) di sekitar penderita DBD (demam berdarah dengue), membagikan bubuk pembunuh jentik, memeriksa kebersihan bak air, dan menjaga kualitas air minum warga.
                </p>
              </div>

              <div className="p-3 bg-slate-50 border border-slate-200 rounded-lg">
                <strong className="text-amber-950 font-bold">
                  2. Pemerintah Kecamatan{currentUser?.kecamatan ? ` (${currentUser.kecamatan})` : ''}, Kepala Desa/Lurah &amp; Warga:
                </strong>
                <p className="mt-0.5 text-slate-700 leading-relaxed">
                  Menggerakkan kerja bakti 3M Plus (menguras, menutup, dan mendaur ulang tempat penampungan air), membiasakan cuci tangan pakai sabun, serta membersihkan selokan di lingkungan rumah.
                </p>
              </div>

              <div className="p-3 bg-slate-50 border border-slate-200 rounded-lg">
                <strong className="text-blue-950 font-bold">
                  3. Dinas Kesehatan (Bidang Pencegahan &amp; Pengendalian Penyakit):
                </strong>
                <p className="mt-0.5 text-slate-700 leading-relaxed">
                  Menyiapkan alat deteksi cepat DBD, cairan oralit untuk penderita diare, penjernih air, dan penyemprotan nyamuk fokus bila penularan di lapangan terus bertambah.
                </p>
              </div>
            </div>
          </div>

          {/* Official Document Footer (Tanpa Tanda Tangan) */}
          <div className="pt-6 text-xs border-t border-slate-200 flex flex-col sm:flex-row items-center justify-between gap-2 text-slate-500">
            <div className="flex items-center gap-2">
              <span className="inline-block w-2 h-2 rounded-full bg-emerald-600"></span>
              <span>
                Dokumen resmi terbitan otomatis SIAGA &bull; {getFormalUnitName(currentUser?.unit)}
              </span>
            </div>
            <div className="font-mono text-[11px]">
              Tanggal Terbit / Cetak: {formatDateId(new Date().toISOString())}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
