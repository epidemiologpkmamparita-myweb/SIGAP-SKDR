import React, { useState } from 'react';
import {
  X,
  Calendar,
  Clock,
  CheckCircle2,
  AlertCircle,
  HelpCircle,
  Search,
  ChevronRight,
  Download,
  Info,
  CalendarDays,
  FileSpreadsheet,
  ArrowRight,
  Sparkles
} from 'lucide-react';
import * as XLSX from 'xlsx';
import {
  generateYearlyEpiCalendar,
  getEpiWeek,
  getEpiWeekDetails,
  EpiWeekDetails,
} from '../utils/epidemiology';
import { CURRENT_EPI_WEEK, CURRENT_YEAR } from '../data/initialSkdrData';

interface EpiCalendarModalProps {
  isOpen: boolean;
  onClose: () => void;
  onOpenNewCaseWithWeek?: (week: number) => void;
  onOpenUploadWithWeek?: (week: number) => void;
  onViewBulletinWithWeek?: (week: number) => void;
}

export const EpiCalendarModal: React.FC<EpiCalendarModalProps> = ({
  isOpen,
  onClose,
  onOpenNewCaseWithWeek,
  onOpenUploadWithWeek,
  onViewBulletinWithWeek,
}) => {
  const [selectedYear, setSelectedYear] = useState<number>(CURRENT_YEAR);
  const [testDate, setTestDate] = useState<string>('2026-01-04');
  const [searchWeek, setSearchWeek] = useState<string>('');
  const [showExplanation, setShowExplanation] = useState<boolean>(true);

  if (!isOpen) return null;

  const calendarWeeks = generateYearlyEpiCalendar(selectedYear);
  const testDateResult = getEpiWeek(testDate);
  const testDateDetails = getEpiWeekDetails(testDateResult.week, testDateResult.year);

  const filteredWeeks = calendarWeeks.filter((w) => {
    if (!searchWeek) return true;
    return (
      w.week.toString() === searchWeek ||
      w.startDateFormatted.toLowerCase().includes(searchWeek.toLowerCase()) ||
      w.endDateFormatted.toLowerCase().includes(searchWeek.toLowerCase())
    );
  });

  const firstWeek = calendarWeeks[0];
  const lastWeek = calendarWeeks[calendarWeeks.length - 1];

  // Ekspor Kalender Epidemiologi ke Berkas Excel Resmi
  const handleExportExcel = () => {
    const exportRows = calendarWeeks.map((item) => ({
      'Minggu Epidemiologi': `W${item.week < 10 ? '0' + item.week : item.week}`,
      'Tahun Epidemiologi': item.year,
      'Tanggal Mulai (Hari Minggu)': item.startDateFormatted,
      'Tanggal Selesai (Hari Sabtu)': item.endDateFormatted,
      'Batas Akhir Laporan W2 SKDR': item.reportDeadlineFormatted,
      'Mulai (YYYY-MM-DD)': item.startDate.toISOString().split('T')[0],
      'Selesai (YYYY-MM-DD)': item.endDate.toISOString().split('T')[0],
    }));

    const ws = XLSX.utils.json_to_sheet(exportRows);
    ws['!cols'] = [
      { wch: 22 },
      { wch: 18 },
      { wch: 26 },
      { wch: 26 },
      { wch: 34 },
      { wch: 18 },
      { wch: 18 },
    ];
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, `Kalender_SKDR_${selectedYear}`);
    XLSX.writeFile(wb, `Kalender_Epidemiologi_SKDR_${selectedYear}.xlsx`);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-xs p-3 sm:p-5 overflow-y-auto">
      <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-5xl max-h-[92vh] flex flex-col overflow-hidden animate-in fade-in duration-200">
        
        {/* Header */}
        <div className="px-6 py-4 bg-gradient-to-r from-emerald-900 via-teal-900 to-slate-900 text-white flex items-center justify-between shrink-0 shadow-md">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-white/10 border border-white/20 flex items-center justify-center text-emerald-300 shadow-inner">
              <Calendar className="w-6 h-6" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-base sm:text-lg font-black tracking-tight">
                  Kalender Epidemiologi Resmi (SKDR)
                </h2>
                <span className="bg-emerald-500/20 text-emerald-300 border border-emerald-400/30 text-[10px] font-bold px-2 py-0.5 rounded-full uppercase">
                  Standar Kemenkes RI & WHO
                </span>
              </div>
              <p className="text-xs text-emerald-200/90 mt-0.5">
                Penentuan Minggu W01 s/d W52/W53 Otomatis &bull; Batas Lapor Form W2: Setiap Selasa 12:00 WITA
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="text-emerald-300 hover:text-white p-1 rounded-lg hover:bg-white/10 transition-colors cursor-pointer"
            title="Tutup Kalender"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Content Body */}
        <div className="p-6 overflow-y-auto space-y-6 flex-1 text-slate-800">
          
          {/* Highlight Rentang Kalender Tahun Terpilih */}
          <div className="bg-gradient-to-r from-emerald-50 via-teal-50 to-blue-50 border border-emerald-200/90 rounded-2xl p-4 shadow-2xs">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="space-y-1">
                <div className="flex items-center gap-2">
                  <CalendarDays className="w-4 h-4 text-emerald-700" />
                  <span className="text-xs font-bold text-slate-600 uppercase tracking-wider">
                    Periode Resmi Kalender Epidemiologi Tahun {selectedYear}:
                  </span>
                  <span className="px-2 py-0.5 bg-emerald-700 text-white font-mono text-xs font-extrabold rounded-md">
                    {calendarWeeks.length} Minggu (W01 s/d W{calendarWeeks.length < 10 ? '0' + calendarWeeks.length : calendarWeeks.length})
                  </span>
                </div>
                <div className="text-sm sm:text-base font-black text-slate-900 flex items-center gap-2 flex-wrap font-mono">
                  <span className="text-emerald-800 bg-white px-2.5 py-1 rounded-lg border border-emerald-300 shadow-2xs">
                    W01: {firstWeek?.startDateFormatted}
                  </span>
                  <ArrowRight className="w-4 h-4 text-slate-400 shrink-0" />
                  <span className="text-blue-800 bg-white px-2.5 py-1 rounded-lg border border-blue-300 shadow-2xs">
                    W{calendarWeeks.length}: {lastWeek?.endDateFormatted}
                  </span>
                </div>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                <select
                  value={selectedYear}
                  onChange={(e) => setSelectedYear(Number(e.target.value))}
                  className="px-3 py-2 text-xs font-bold border border-slate-300 rounded-xl bg-white shadow-2xs text-slate-800 focus:ring-2 focus:ring-emerald-500 outline-none"
                >
                  <option value={2023}>Tahun 2023</option>
                  <option value={2024}>Tahun 2024</option>
                  <option value={2025}>Tahun 2025 (53 Minggu)</option>
                  <option value={2026}>Tahun 2026 (4 Jan '26 - 2 Jan '27)</option>
                  <option value={2027}>Tahun 2027</option>
                  <option value={2028}>Tahun 2028</option>
                  <option value={2029}>Tahun 2029</option>
                  <option value={2030}>Tahun 2030</option>
                </select>

                <button
                  type="button"
                  onClick={handleExportExcel}
                  className="px-3 py-2 bg-emerald-700 hover:bg-emerald-800 text-white rounded-xl text-xs font-bold transition-colors flex items-center gap-1.5 shadow-2xs cursor-pointer"
                  title="Unduh Kalender Epidemiologi Lengkap ke Excel"
                >
                  <FileSpreadsheet className="w-3.5 h-3.5" />
                  <span>Unduh Excel</span>
                </button>
              </div>
            </div>
          </div>

          {/* Penjelasan Komprehensif: Mengapa Tiap Tahun Berbeda & Kasus Fakta 2026 */}
          <div className="bg-slate-50 border border-slate-200 rounded-2xl p-4 shadow-2xs">
            <div className="flex items-center justify-between mb-3">
              <h4 className="text-xs font-extrabold text-slate-900 flex items-center gap-2 uppercase tracking-wide">
                <Info className="w-4 h-4 text-emerald-700" />
                <span>Aturan Matematis Penentuan Kalender Epidemiologi Tiap Tahun (Kemenkes & WHO)</span>
              </h4>
              <button
                type="button"
                onClick={() => setShowExplanation(!showExplanation)}
                className="text-[11px] font-bold text-emerald-700 hover:underline cursor-pointer"
              >
                {showExplanation ? 'Sembunyikan' : 'Buka Penjelasan'}
              </button>
            </div>

            {showExplanation && (
              <div className="space-y-3 text-xs text-slate-700 leading-relaxed">
                <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                  <div className="bg-white p-3 rounded-xl border border-slate-200">
                    <span className="font-black block text-emerald-950 mb-1">
                      1. Siklus Tetap: Minggu s/d Sabtu
                    </span>
                    <p className="text-[11px] text-slate-600 leading-normal">
                      Satu Minggu Epidemiologi <strong>selalu dimulai hari Minggu pukul 00:00</strong> dan <strong>berakhir hari Sabtu pukul 23:59</strong>. Tidak pernah berubah hari di tengah minggu.
                    </p>
                  </div>

                  <div className="bg-white p-3 rounded-xl border border-slate-200">
                    <span className="font-black block text-emerald-950 mb-1">
                      2. Aturan Baku Minggu Pertama (W01)
                    </span>
                    <p className="text-[11px] text-slate-600 leading-normal">
                      Minggu ke-1 (W01) adalah minggu pertama yang memuat <strong>minimal 4 hari di tahun baru</strong> (atau minggu yang memuat hari Rabu pertama dalam tahun baru / memuat tanggal 4 Januari).
                    </p>
                  </div>

                  <div className="bg-white p-3 rounded-xl border border-slate-200">
                    <span className="font-black block text-emerald-950 mb-1">
                      3. Mengapa Ada Tahun 52 & 53 Minggu?
                    </span>
                    <p className="text-[11px] text-slate-600 leading-normal">
                      1 tahun kalender = 365 hari (366 hari kabisat) = 52 minggu + 1 atau 2 hari lebih. Sisa hari ini berakumulasi sehingga setiap 5–6 tahun sekali terbentuk <strong>tahun dengan 53 minggu (W53)</strong>.
                    </p>
                  </div>
                </div>

                {/* Box Khusus: Studi Kasus Fakta Tahun 2026 */}
                <div className="bg-emerald-950 text-white p-4 rounded-xl shadow-xs space-y-2">
                  <div className="flex items-center gap-2 text-emerald-300 font-black text-xs uppercase tracking-wide">
                    <Sparkles className="w-4 h-4 text-emerald-400" />
                    <span>Contoh Fakta Nyata: Kalender Epidemiologi Tahun 2026 (4 Jan 2026 – 2 Jan 2027)</span>
                  </div>
                  <div className="text-[11px] text-emerald-100/90 leading-relaxed space-y-1.5 font-medium">
                    <p>
                      • <strong>Mengapa 1 Januari 2026 tidak menjadi Minggu W01?</strong> Karena tanggal 1 Januari 2026 jatuh pada <strong>hari Kamis</strong> (Kamis=1 Jan, Jumat=2 Jan, Sabtu=3 Jan). Minggu tersebut baru memuat <strong>3 hari</strong> di tahun 2026 (kurang dari syarat minimal 4 hari). Oleh kaidah Kemenkes & WHO, tanggal 1–3 Januari 2026 dihitung sebagai hari terakhir dari <strong>Minggu W53 Tahun 2025</strong>.
                    </p>
                    <p>
                      • <strong>Kapan W01 Tahun 2026 Resmi Dimulai?</strong> Resmi dimulai pada hari Minggu berikutnya, yaitu <strong>4 Januari 2026</strong> s/d Sabtu 10 Januari 2026.
                    </p>
                    <p>
                      • <strong>Kapan W52 Tahun 2026 Berakhir?</strong> 52 minggu berikutnya berakhir persis pada <strong>Sabtu, 2 Januari 2027</strong>.
                    </p>
                    <p>
                      • <strong>Bagaimana dengan 3 Januari 2027?</strong> Tanggal 3 Januari 2027 (hari Minggu) secara otomatis menjadi awal dari <strong>Minggu W01 Tahun 2027</strong>!
                    </p>
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* Interactive Date Calculator (Uji Tanggal Apa Saja) */}
          <div className="bg-slate-50 border border-slate-200 rounded-2xl p-4 shadow-2xs">
            <h4 className="text-xs font-bold text-slate-800 mb-2.5 flex items-center gap-1.5 uppercase tracking-wider">
              <Clock className="w-4 h-4 text-emerald-700" />
              <span>Simulasi Uji Tanggal: Otomatis Menghitung Minggu &amp; Tahun Epidemiologi</span>
            </h4>
            <div className="flex flex-col sm:flex-row items-center gap-3">
              <div className="w-full sm:w-64">
                <input
                  type="date"
                  value={testDate}
                  onChange={(e) => setTestDate(e.target.value)}
                  className="w-full px-3 py-2 border border-slate-300 rounded-xl text-xs bg-white focus:ring-2 focus:ring-emerald-500 font-mono outline-none shadow-2xs font-semibold"
                />
              </div>

              <div className="w-full flex-1 bg-white p-3 rounded-xl border border-slate-200 text-xs flex flex-col md:flex-row md:items-center justify-between gap-2 shadow-2xs">
                <div>
                  <span className="text-slate-500">Hasil Konversi Tanggal: </span>
                  <strong className="text-emerald-800 font-mono font-bold text-sm">
                    Minggu W{testDateResult.week < 10 ? '0' + testDateResult.week : testDateResult.week} (Tahun {testDateResult.year})
                  </strong>
                  <span className="text-slate-400 mx-2">&bull;</span>
                  <span className="text-slate-700 font-semibold">
                    {testDateDetails.startDateFormatted} s/d {testDateDetails.endDateFormatted}
                  </span>
                </div>
                <span className="text-[11px] text-emerald-800 bg-emerald-50 border border-emerald-200 px-2.5 py-1 rounded-lg font-mono font-semibold shrink-0">
                  Batas Lapor: {testDateDetails.reportDeadlineFormatted}
                </span>
              </div>
            </div>

            {/* Quick Harmonized Actions */}
            <div className="mt-3 pt-3 border-t border-slate-200/80 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
              <div className="flex items-center gap-1.5 text-emerald-800 font-bold">
                <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                <span>Terharmonisasi 100%: Algoritma ini identik di Form Input Pasien, Upload Excel, Filter Dashboard &amp; Buletin.</span>
              </div>

              <div className="flex items-center gap-2 flex-wrap">
                {onOpenNewCaseWithWeek && (
                  <button
                    type="button"
                    onClick={() => onOpenNewCaseWithWeek(testDateResult.week)}
                    className="px-2.5 py-1 bg-emerald-700 hover:bg-emerald-800 text-white rounded-lg font-bold text-[11px] transition-colors cursor-pointer"
                  >
                    + Input Kasus W{testDateResult.week}
                  </button>
                )}
                {onOpenUploadWithWeek && (
                  <button
                    type="button"
                    onClick={() => onOpenUploadWithWeek(testDateResult.week)}
                    className="px-2.5 py-1 bg-blue-700 hover:bg-blue-800 text-white rounded-lg font-bold text-[11px] transition-colors cursor-pointer"
                  >
                    Upload Excel W{testDateResult.week}
                  </button>
                )}
                {onViewBulletinWithWeek && (
                  <button
                    type="button"
                    onClick={() => onViewBulletinWithWeek(testDateResult.week)}
                    className="px-2.5 py-1 bg-purple-700 hover:bg-purple-800 text-white rounded-lg font-bold text-[11px] transition-colors cursor-pointer"
                  >
                    Buka Buletin W{testDateResult.week}
                  </button>
                )}
              </div>
            </div>
          </div>

          {/* Full Year Epi-Weeks Table */}
          <div className="space-y-3">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <h3 className="text-xs sm:text-sm font-bold text-slate-900 flex items-center gap-2">
                <span>Tabel Lengkap Minggu Epidemiologi Tahun {selectedYear}</span>
                <span className="text-xs font-semibold text-slate-500">({calendarWeeks.length} Minggu)</span>
              </h3>

              <div className="flex items-center gap-2">
                <div className="relative">
                  <Search className="w-3.5 h-3.5 absolute left-2.5 top-2.5 text-slate-400" />
                  <input
                    type="text"
                    placeholder="Cari minggu (cth: 01, 52, Jan)..."
                    value={searchWeek}
                    onChange={(e) => setSearchWeek(e.target.value)}
                    className="pl-8 pr-3 py-1.5 text-xs border border-slate-300 rounded-xl bg-white outline-none focus:ring-2 focus:ring-emerald-500 font-medium"
                  />
                </div>
              </div>
            </div>

            <div className="border border-slate-200 rounded-xl overflow-hidden shadow-2xs bg-white">
              <div className="max-h-72 overflow-y-auto">
                <table className="w-full text-left text-xs border-collapse">
                  <thead className="bg-slate-100 text-slate-700 font-bold sticky top-0 border-b border-slate-200 z-10">
                    <tr>
                      <th className="py-2.5 px-3">Minggu Epi</th>
                      <th className="py-2.5 px-3">Mulai (Hari Minggu)</th>
                      <th className="py-2.5 px-3">Selesai (Hari Sabtu)</th>
                      <th className="py-2.5 px-3">Batas Akhir Lapor Form W2</th>
                      <th className="py-2.5 px-3 text-center">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {filteredWeeks.map((item) => {
                      const isCurrent = item.week === CURRENT_EPI_WEEK && selectedYear === CURRENT_YEAR;
                      const isFirst = item.week === 1;
                      const isLast = item.week === calendarWeeks.length;

                      return (
                        <tr
                          key={item.week}
                          className={`transition-colors ${
                            isCurrent
                              ? 'bg-emerald-50 font-semibold text-emerald-950'
                              : isFirst || isLast
                              ? 'bg-amber-50/40 hover:bg-amber-50'
                              : 'hover:bg-slate-50 text-slate-700'
                          }`}
                        >
                          <td className="py-2 px-3 font-mono font-bold">
                            <span className="flex items-center gap-1.5">
                              {isCurrent && <span className="w-2 h-2 rounded-full bg-emerald-600"></span>}
                              W{item.week < 10 ? `0${item.week}` : item.week}
                              {isFirst && (
                                <span className="px-1.5 py-0.2 rounded text-[9px] font-black bg-emerald-100 text-emerald-800 uppercase">
                                  Awal
                                </span>
                              )}
                              {isLast && (
                                <span className="px-1.5 py-0.2 rounded text-[9px] font-black bg-blue-100 text-blue-800 uppercase">
                                  Akhir
                                </span>
                              )}
                            </span>
                          </td>
                          <td className="py-2 px-3 font-mono font-medium">{item.startDateFormatted}</td>
                          <td className="py-2 px-3 font-mono font-medium">{item.endDateFormatted}</td>
                          <td className="py-2 px-3 font-mono text-slate-600">{item.reportDeadlineFormatted}</td>
                          <td className="py-2 px-3 text-center">
                            {isCurrent ? (
                              <span className="bg-emerald-600 text-white text-[10px] font-bold px-2.5 py-0.5 rounded-full shadow-2xs">
                                Minggu Berjalan
                              </span>
                            ) : item.week < CURRENT_EPI_WEEK && selectedYear === CURRENT_YEAR ? (
                              <span className="text-slate-400 text-[11px] font-medium">Selesai</span>
                            ) : (
                              <span className="text-slate-400 text-[11px] font-medium">Mendatang</span>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        </div>

        {/* Footer */}
        <div className="px-6 py-3.5 bg-slate-50 border-t border-slate-200 flex items-center justify-between text-xs text-slate-500 shrink-0">
          <span className="flex items-center gap-1.5 font-medium">
            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
            <span>Kalkulasi Otomatis Algoritma Epidemiologi Kemenkes RI (Sunday–Saturday Cycle)</span>
          </span>
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-1.5 bg-slate-200 hover:bg-slate-300 text-slate-800 rounded-xl text-xs font-bold transition-colors cursor-pointer"
          >
            Tutup
          </button>
        </div>

      </div>
    </div>
  );
};
