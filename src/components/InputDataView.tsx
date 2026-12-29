import React, { useState, useMemo, useEffect } from 'react';
import {
  FileSpreadsheet,
  UploadCloud,
  PlusCircle,
  AlertTriangle,
  Radio,
  Eye,
  CheckCircle2,
  Clock,
  ShieldAlert,
  Search,
  Filter,
  Trash2,
  Edit2,
  PhoneCall,
  MessageSquare,
  Building2,
  Users,
  Share2,
  FileText,
  Check,
  ChevronRight,
  ChevronLeft,
  Download,
  Activity,
  X,
  MapPin,
  Calendar,
  AlertCircle,
  Send,
  Sparkles,
} from 'lucide-react';
import { UploadLog, SkdrCase, EbsReport, EbsSourceType, EbsUrgencyLevel, EbsVerificationStatus, User } from '../types';
import { CURRENT_EPI_WEEK, CURRENT_YEAR } from '../data/initialSkdrData';
import { generateSkdrExcelTemplate } from '../utils/excelTemplate';
import { getFormalUnitName } from '../utils/puskesmasFormatter';
import {
  buildCaseAlertMap,
  buildCasePeriodMap,
  formatUploadLogPeriods,
  formatUploadLogPeriodsLong,
  getUploadLogPeriodSearchText,
  resolveUploadLogAlertInfo,
  resolveUploadLogPeriods,
} from '../utils/uploadLogPeriod';
import { ConfirmActionModal } from './ConfirmActionModal';
import {
  formatAgeGroupWithCode,
  getEpiWeek,
  getEpiWeekDetails,
  getCaseCategory,
  getMonthFromDate,
  getQuarterFromMonth,
  normalizeDataSource,
} from '../utils/epidemiology';
import { useMasterDiseases } from '../utils/diseaseStorage';
import { useMasterVillages } from '../utils/villageStorage';

interface InputDataViewProps {
  uploadLogs: UploadLog[];
  cases: SkdrCase[];
  ebsReports: EbsReport[];
  currentUser: User;
  onOpenUpload: (targetWeek?: number, categoryMode?: 'auto' | 'Kasus Baru' | 'Kasus Alert') => void;
  onOpenNewCase: (targetWeek?: number, targetDiseaseCode?: string) => void;
  onDeleteCase?: (id: string) => void;
  onEditCase?: (c: SkdrCase) => void;
  onClearAllCases?: () => void;
  onDeleteLog: (log: UploadLog) => void;
  onClearAllLogs?: () => void;
  onAddEbsReport: (report: Omit<EbsReport, 'id' | 'createdAt'>) => void;
  onUpdateEbsReport: (id: string, updates: Partial<EbsReport>) => void;
  onDeleteEbsReport: (id: string) => void;
  initialSubTab?: 'ibs' | 'ebs';
  onSubTabChange?: (tab: 'ibs' | 'ebs') => void;
  initialWeek?: number | 'all';
  initialCategoryFilter?: 'all' | 'Kasus Baru' | 'Kasus Alert';
  initialViewMode?: 'logs' | 'cases';
  navNonce?: number;
  isReadOnly?: boolean;
}

export const InputDataView: React.FC<InputDataViewProps> = ({
  uploadLogs,
  cases,
  ebsReports,
  currentUser,
  onOpenUpload,
  onOpenNewCase,
  onDeleteCase,
  onEditCase,
  onClearAllCases,
  onDeleteLog,
  onClearAllLogs,
  onAddEbsReport,
  onUpdateEbsReport,
  onDeleteEbsReport,
  initialSubTab = 'ibs',
  onSubTabChange,
  initialWeek = 'all',
  initialCategoryFilter = 'all',
  initialViewMode = 'logs',
  navNonce = 0,
  isReadOnly = false,
}) => {
  const masterDiseases = useMasterDiseases();
  const masterVillages = useMasterVillages();
  const [activeSubTab, setActiveSubTab] = useState<'ibs' | 'ebs'>(initialSubTab);

  const handleSubTabChange = (tab: 'ibs' | 'ebs') => {
    setActiveSubTab(tab);
    onSubTabChange?.(tab);
  };

  // Time / Epi-Week & Year Filter State
  const [selectedWeek, setSelectedWeek] = useState<number | 'all'>(initialWeek);
  const [selectedYear, setSelectedYear] = useState<number | 'all'>('all');

  // IBS internal view state
  const [ibsViewMode, setIbsViewMode] = useState<'logs' | 'cases'>(initialViewMode);
  const [ibsSearch, setIbsSearch] = useState('');
  const [ibsCategoryFilter, setIbsCategoryFilter] = useState<'all' | 'Kasus Baru' | 'Kasus Alert'>(initialCategoryFilter);
  const [ibsDisplayLimit, setIbsDisplayLimit] = useState<number>(30);
  const [pendingDeleteCaseId, setPendingDeleteCaseId] = useState<string | null>(null);

  // Synchronize initial filter props cleanly when navigating from Dashboard or Sidebar
  useEffect(() => {
    setActiveSubTab(initialSubTab);
    setIbsCategoryFilter(initialCategoryFilter);
    setIbsViewMode(initialViewMode);
    if (navNonce > 0) {
      setSelectedWeek(initialWeek);
      setIbsSearch('');
    }
  }, [navNonce, initialSubTab, initialCategoryFilter, initialViewMode, initialWeek]);

  useEffect(() => {
    setIbsDisplayLimit(30);
  }, [selectedWeek, selectedYear, ibsSearch, ibsCategoryFilter]);

  // EBS state
  const [ebsSearch, setEbsSearch] = useState('');
  const [ebsStatusFilter, setEbsStatusFilter] = useState<string>('all');
  const [ebsUrgencyFilter, setEbsUrgencyFilter] = useState<string>('all');
  const [ebsVillageFilter, setEbsVillageFilter] = useState<string>('all');

  // Available years across recorded cases & EBS reports
  const availableYears = useMemo(() => {
    const yrs = new Set<number>();
    for (const c of cases) {
      const y = Number(c.year);
      if (y >= 2000 && y <= 2100) yrs.add(y);
    }
    for (const r of ebsReports) {
      const y = Number(r.year);
      if (y >= 2000 && y <= 2100) yrs.add(y);
    }
    yrs.add(CURRENT_YEAR);
    return Array.from(yrs).sort((a, b) => b - a);
  }, [cases, ebsReports]);

  // Single-pass week counts & max week across year-filtered cases
  const { weekCaseCountsMap, maxDisplayWeek } = useMemo(() => {
    const map = new Map<number, number>();
    let maxW = 52;
    for (const c of cases) {
      if (selectedYear !== 'all' && Number(c.year) !== Number(selectedYear)) continue;
      const w = Number(c.epiWeek);
      if (w >= 1 && w <= 53) {
        map.set(w, (map.get(w) || 0) + 1);
        if (w > maxW) maxW = w;
      }
    }
    return { weekCaseCountsMap: map, maxDisplayWeek: Math.min(53, Math.max(52, maxW)) };
  }, [cases, selectedYear]);

  // Filtered datasets by selectedYear & selectedWeek
  const casesInSelectedWeek = useMemo(() => {
    return cases.filter((c) => {
      if (selectedYear !== 'all' && Number(c.year) !== Number(selectedYear)) return false;
      if (selectedWeek !== 'all' && Number(c.epiWeek) !== Number(selectedWeek)) return false;
      return true;
    });
  }, [cases, selectedWeek, selectedYear]);

  const diseaseCountsInSelectedWeek = useMemo(() => {
    const map = new Map<string, number>();
    for (const c of casesInSelectedWeek) {
      map.set(c.diseaseCode, (map.get(c.diseaseCode) || 0) + 1);
    }
    return map;
  }, [casesInSelectedWeek]);

  const casePeriodMap = useMemo(() => buildCasePeriodMap(cases), [cases]);
  const caseAlertMap = useMemo(() => buildCaseAlertMap(cases), [cases]);

  const resolvedLogPeriodsByKey = useMemo(() => {
    const map = new Map<string, ReturnType<typeof resolveUploadLogPeriods>>();
    uploadLogs.forEach((log, idx) => {
      map.set(`${log.id}-${idx}`, resolveUploadLogPeriods(log, casePeriodMap));
      if (log.id && !map.has(log.id)) {
        map.set(log.id, resolveUploadLogPeriods(log, casePeriodMap));
      }
    });
    return map;
  }, [uploadLogs, casePeriodMap]);

  const uploadLogsInSelectedWeek = useMemo(() => {
    if (selectedWeek === 'all' && selectedYear === 'all') return uploadLogs;
    const weekCaseIdSet = new Set(casesInSelectedWeek.map((c) => c.id));
    const strictWeekRegex =
      selectedWeek !== 'all'
        ? new RegExp(`(?:^|[^a-z0-9])(?:w|m|minggu[_\\s-]?)0?${Number(selectedWeek)}(?!\\d)`, 'i')
        : null;
    return uploadLogs.filter((log) => {
      const periods = resolveUploadLogPeriods(log, casePeriodMap);
      if (periods.length > 0) {
        return periods.some((p) => {
          const matchYear = selectedYear === 'all' || p.year === Number(selectedYear);
          const matchWeek = selectedWeek === 'all' || p.week === Number(selectedWeek);
          return matchYear && matchWeek;
        });
      }
      const hasMatchingCase = (log.importedCaseIds || []).some((id) => weekCaseIdSet.has(id));
      if (hasMatchingCase) return true;
      const matchesYear =
        selectedYear === 'all' || String(log.timestamp || '').startsWith(String(selectedYear));
      if (!matchesYear) return false;
      if (!strictWeekRegex) return true;
      return strictWeekRegex.test(log.fileName || '');
    });
  }, [uploadLogs, casesInSelectedWeek, casePeriodMap, selectedWeek, selectedYear]);

  const ebsReportsInSelectedWeek = useMemo(() => {
    return ebsReports.filter((r) => {
      if (selectedYear !== 'all' && Number(r.year) !== Number(selectedYear)) return false;
      if (selectedWeek !== 'all' && Number(r.epiWeek) !== Number(selectedWeek)) return false;
      return true;
    });
  }, [ebsReports, selectedWeek, selectedYear]);

  // Modals for EBS
  const [isAddEbsModalOpen, setIsAddEbsModalOpen] = useState(false);
  const [selectedEbsForVerify, setSelectedEbsForVerify] = useState<EbsReport | null>(null);
  const [selectedEbsForDetail, setSelectedEbsForDetail] = useState<EbsReport | null>(null);
  const [pendingDeleteEbs, setPendingDeleteEbs] = useState<EbsReport | null>(null);

  // Form State for Add EBS
  const [newEbsForm, setNewEbsForm] = useState({
    title: '',
    eventDate: new Date().toISOString().split('T')[0],
    reportDate: new Date().toISOString().split('T')[0],
    sourceType: 'Hotline / WhatsApp Surveilans' as EbsSourceType,
    sourceDetail: '',
    reporterName: '',
    reporterContact: '',
    village: masterVillages[0]?.name || '',
    locationDetail: '',
    suspectedDiseaseOrSyndrome: '',
    unstructuredDescription: '',
    affectedCount: 1,
    hospitalizedCount: 0,
    deathCount: 0,
    urgency: 'Tinggi (1x24 Jam)' as EbsUrgencyLevel,
    status: 'Rumor Baru' as EbsVerificationStatus,
    verificationNotes: '',
    actionTaken: '',
  });

  // Verify modal state
  const [verifyStatus, setVerifyStatus] = useState<EbsVerificationStatus>('Dalam Verifikasi');
  const [verifyNotes, setVerifyNotes] = useState('');
  const [verifyAction, setVerifyAction] = useState('');

  // Memoized Filtered EBS reports
  const filteredEbsReports = useMemo(() => {
    const q = ebsSearch.trim().toLowerCase();
    return ebsReportsInSelectedWeek.filter((item) => {
      const matchSearch =
        !q ||
        item.title.toLowerCase().includes(q) ||
        item.unstructuredDescription.toLowerCase().includes(q) ||
        item.village.toLowerCase().includes(q) ||
        item.suspectedDiseaseOrSyndrome.toLowerCase().includes(q);
      const matchStatus = ebsStatusFilter === 'all' || item.status === ebsStatusFilter;
      const matchUrgency = ebsUrgencyFilter === 'all' || item.urgency === ebsUrgencyFilter;
      const matchVillage = ebsVillageFilter === 'all' || item.village === ebsVillageFilter;
      return matchSearch && matchStatus && matchUrgency && matchVillage;
    });
  }, [ebsReportsInSelectedWeek, ebsSearch, ebsStatusFilter, ebsUrgencyFilter, ebsVillageFilter]);

  // Memoized Filtered IBS cases and logs
  const filteredIbsCases = useMemo(() => {
    const q = ibsSearch.trim().toLowerCase();
    return casesInSelectedWeek.filter((c) => {
      const matchSearch =
        !q ||
        c.patientName.toLowerCase().includes(q) ||
        c.diseaseName.toLowerCase().includes(q) ||
        c.village.toLowerCase().includes(q) ||
        c.diseaseCode.toLowerCase().includes(q) ||
        (c.icd10Code || '').toLowerCase().includes(q);
      const matchCat = ibsCategoryFilter === 'all' || getCaseCategory(c) === ibsCategoryFilter;
      return matchSearch && matchCat;
    });
  }, [casesInSelectedWeek, ibsSearch, ibsCategoryFilter]);

  const filteredIbsLogs = useMemo(() => {
    const q = ibsSearch.trim().toLowerCase();
    if (!q) return uploadLogsInSelectedWeek;
    return uploadLogsInSelectedWeek.filter((log) => {
      const periods = resolveUploadLogPeriods(log, casePeriodMap);
      const alertInfo = resolveUploadLogAlertInfo(log, caseAlertMap);
      const alertSearch =
        alertInfo.kind === 'alert'
          ? 'alert kasus alert'
          : alertInfo.kind === 'mixed'
          ? 'alert campuran'
          : 'kasus baru regular';
      return (
        log.fileName.toLowerCase().includes(q) ||
        log.uploadedBy.toLowerCase().includes(q) ||
        getUploadLogPeriodSearchText(periods).includes(q) ||
        alertSearch.includes(q)
      );
    });
  }, [uploadLogsInSelectedWeek, ibsSearch, casePeriodMap, caseAlertMap]);

  // Memoized Statistics for IBS (single pass)
  const { totalIbsCases, totalIbsNewCases, totalIbsAlertCases, verifiedIbsCases } = useMemo(() => {
    let newCount = 0;
    let alertCount = 0;
    let verifiedCount = 0;
    for (const c of casesInSelectedWeek) {
      if (getCaseCategory(c) === 'Kasus Alert') alertCount += 1;
      else newCount += 1;
      if (c.verified) verifiedCount += 1;
    }
    return {
      totalIbsCases: casesInSelectedWeek.length,
      totalIbsNewCases: newCount,
      totalIbsAlertCases: alertCount,
      verifiedIbsCases: verifiedCount,
    };
  }, [casesInSelectedWeek]);

  const totalUploadSuccess = useMemo(
    () => uploadLogsInSelectedWeek.filter((l) => l.status === 'Success').length,
    [uploadLogsInSelectedWeek]
  );

  // Memoized Statistics for EBS (single pass)
  const { totalEbsReports, ebsNeedVerification, ebsVerifiedAlerts, ebsInInvestigation, ebsCompleted } = useMemo(() => {
    let needVerif = 0;
    let verified = 0;
    let inv = 0;
    let done = 0;
    for (const r of ebsReportsInSelectedWeek) {
      if (r.status === 'Rumor Baru' || r.status === 'Dalam Verifikasi') needVerif += 1;
      else if (r.status === 'Terverifikasi (Sinyal KLB)') verified += 1;
      else if (r.status === 'Investigasi PE Lapangan') inv += 1;
      else if (r.status === 'Selesai / Terkendali') done += 1;
    }
    return {
      totalEbsReports: ebsReportsInSelectedWeek.length,
      ebsNeedVerification: needVerif,
      ebsVerifiedAlerts: verified,
      ebsInInvestigation: inv,
      ebsCompleted: done,
    };
  }, [ebsReportsInSelectedWeek]);

  const handleCreateEbs = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newEbsForm.title.trim() || !newEbsForm.unstructuredDescription.trim()) return;

    const computedEpi = getEpiWeek(newEbsForm.eventDate || new Date());

    onAddEbsReport({
      eventDate: newEbsForm.eventDate,
      reportDate: newEbsForm.reportDate,
      epiWeek: computedEpi.week,
      year: computedEpi.year,
      title: newEbsForm.title,
      sourceType: newEbsForm.sourceType,
      sourceDetail: newEbsForm.sourceDetail || `${newEbsForm.sourceType}`,
      reporterName: newEbsForm.reporterName,
      reporterContact: newEbsForm.reporterContact,
      village: newEbsForm.village,
      locationDetail: newEbsForm.locationDetail || newEbsForm.village,
      suspectedDiseaseOrSyndrome: newEbsForm.suspectedDiseaseOrSyndrome || 'Sindrom Tidak Dikenal',
      unstructuredDescription: newEbsForm.unstructuredDescription,
      affectedCount: Number(newEbsForm.affectedCount) || 1,
      hospitalizedCount: Number(newEbsForm.hospitalizedCount) || 0,
      deathCount: Number(newEbsForm.deathCount) || 0,
      urgency: newEbsForm.urgency,
      status: newEbsForm.status,
      verificationNotes: newEbsForm.verificationNotes,
      actionTaken: newEbsForm.actionTaken,
      reportedBy: currentUser.name,
    });

    setIsAddEbsModalOpen(false);
    // Reset form
    setNewEbsForm({
      title: '',
      eventDate: new Date().toISOString().split('T')[0],
      reportDate: new Date().toISOString().split('T')[0],
      sourceType: 'Hotline / WhatsApp Surveilans',
      sourceDetail: '',
      reporterName: '',
      reporterContact: '',
      village: masterVillages[0]?.name || '',
      locationDetail: '',
      suspectedDiseaseOrSyndrome: '',
      unstructuredDescription: '',
      affectedCount: 1,
      hospitalizedCount: 0,
      deathCount: 0,
      urgency: 'Tinggi (1x24 Jam)',
      status: 'Rumor Baru',
      verificationNotes: '',
      actionTaken: '',
    });
  };

  const handleOpenVerifyModal = (report: EbsReport) => {
    setSelectedEbsForVerify(report);
    setVerifyStatus(report.status);
    setVerifyNotes(report.verificationNotes || '');
    setVerifyAction(report.actionTaken || '');
  };

  const handleSaveVerification = () => {
    if (!selectedEbsForVerify) return;

    onUpdateEbsReport(selectedEbsForVerify.id, {
      status: verifyStatus,
      verificationNotes: verifyNotes,
      actionTaken: verifyAction,
      verifiedBy: currentUser.name,
      verifiedAt: new Date().toISOString(),
    });

    setSelectedEbsForVerify(null);
  };

  return (
    <div className="space-y-5 animate-in fade-in duration-150">
      {/* Header Utama Input Data */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-xs p-5 md:p-6">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-2.5">
              <div className="w-10 h-10 rounded-xl bg-teal-100 border border-teal-300 text-teal-800 flex items-center justify-center font-bold shadow-2xs">
                <FileSpreadsheet className="w-5 h-5 text-teal-700" />
              </div>
              <div>
                <h1 className="text-xl font-black text-slate-900 leading-tight">
                  Input Data Surveilans SKDR
                </h1>
                <p className="text-xs text-slate-500 font-medium">
                  Integrasi Pemantauan Dua Lengan Epidemiologi: IBS (Terstruktur) & EBS (Kejadian / Rumor)
                </p>
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <span className="text-xs font-bold text-slate-600 px-3 py-1.5 rounded-lg bg-slate-100 border border-slate-200">
              Filter Minggu: <strong className="text-teal-800 font-mono">{selectedWeek === 'all' ? 'Semua Minggu' : `Minggu W${selectedWeek}`}</strong>
            </span>
            <span className="text-xs font-bold text-emerald-800 px-3 py-1.5 rounded-lg bg-emerald-50 border border-emerald-200">
              {getFormalUnitName(currentUser?.unit)}
            </span>
          </div>
        </div>

        {/* PILIHAN FILTER WAKTU BERDASARKAN MINGGU (W-EPI) */}
        <div className="mt-5 p-4 bg-slate-50 border border-slate-200 rounded-2xl space-y-3">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <div className="w-8 h-8 rounded-lg bg-teal-600 text-white flex items-center justify-center font-bold shadow-2xs">
                <Calendar className="w-4 h-4" />
              </div>
              <div>
                <div className="text-xs font-black text-slate-900 flex items-center gap-2">
                  <span>Pilihan Filter Waktu Berdasarkan Minggu Epidemiologi</span>
                  {selectedWeek !== 'all' ? (
                    <span className="px-2.5 py-0.5 rounded-full text-[10.5px] font-bold bg-teal-100 text-teal-900 border border-teal-300">
                      Minggu ke-{selectedWeek} Terpilih
                    </span>
                  ) : (
                    <span className="px-2.5 py-0.5 rounded-full text-[10.5px] font-bold bg-slate-200 text-slate-800">
                      Semua Minggu (W1 - W{maxDisplayWeek})
                    </span>
                  )}
                </div>
                <p className="text-[11px] text-slate-500">
                  Pilih minggu untuk memfilter data yang ditampilkan serta menentukan target minggu saat menginput data kasus baru.
                </p>
              </div>
            </div>

            {/* Quick shortcuts & navigation buttons */}
            <div className="flex items-center flex-wrap gap-2 text-xs">
              <button
                type="button"
                onClick={() => setSelectedWeek('all')}
                className={`px-3 py-1.5 rounded-lg font-bold transition-all cursor-pointer ${
                  selectedWeek === 'all'
                    ? 'bg-slate-900 text-white shadow-2xs font-black'
                    : 'bg-white border border-slate-200 text-slate-700 hover:bg-slate-100'
                }`}
              >
                Semua Minggu
              </button>

              <button
                type="button"
                onClick={() => setSelectedWeek(CURRENT_EPI_WEEK)}
                className={`px-3 py-1.5 rounded-lg font-bold transition-all cursor-pointer flex items-center gap-1.5 ${
                  selectedWeek === CURRENT_EPI_WEEK
                    ? 'bg-emerald-700 text-white shadow-2xs font-black'
                    : 'bg-emerald-50 text-emerald-800 border border-emerald-300 hover:bg-emerald-100'
                }`}
              >
                <span className="w-2 h-2 rounded-full bg-emerald-400"></span>
                <span>Minggu Berjalan (W{CURRENT_EPI_WEEK})</span>
              </button>

              <div className="flex items-center rounded-lg border border-slate-300 bg-white p-0.5 shadow-2xs">
                <button
                  type="button"
                  title="Minggu Sebelumnya"
                  disabled={selectedWeek === 1}
                  onClick={() => {
                    if (selectedWeek === 'all') setSelectedWeek(Math.max(1, CURRENT_EPI_WEEK - 1));
                    else setSelectedWeek((w) => Math.max(1, (w as number) - 1));
                  }}
                  className="p-1 rounded text-slate-600 hover:bg-slate-100 disabled:opacity-30 cursor-pointer"
                >
                  <ChevronLeft className="w-4 h-4" />
                </button>
                <span className="px-2 font-mono font-bold text-xs text-slate-800">
                  {selectedWeek === 'all' ? 'All' : `W${selectedWeek < 10 ? '0' + selectedWeek : selectedWeek}`}
                </span>
                <button
                  type="button"
                  title="Minggu Berikutnya"
                  disabled={selectedWeek === maxDisplayWeek}
                  onClick={() => {
                    if (selectedWeek === 'all') setSelectedWeek(1);
                    else setSelectedWeek((w) => Math.min(maxDisplayWeek, (w as number) + 1));
                  }}
                  className="p-1 rounded text-slate-600 hover:bg-slate-100 disabled:opacity-30 cursor-pointer"
                >
                  <ChevronRight className="w-4 h-4" />
                </button>
              </div>
            </div>
          </div>

          {/* Dropdown Selector & Date Range Info */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3 pt-2.5 border-t border-slate-200 text-xs">
            <div className="md:col-span-1 space-y-2">
              {availableYears.length > 1 && (
                <div>
                  <label className="text-[11px] font-bold text-slate-700 block mb-1">
                    Filter Tahun:
                  </label>
                  <select
                    value={selectedYear}
                    onChange={(e) => {
                      const val = e.target.value;
                      setSelectedYear(val === 'all' ? 'all' : Number(val));
                    }}
                    className="w-full p-2 border border-slate-300 rounded-lg bg-white font-mono font-bold text-slate-800 focus:ring-2 focus:ring-teal-500"
                  >
                    <option value="all">Semua Tahun</option>
                    {availableYears.map((yr) => (
                      <option key={yr} value={yr}>
                        Tahun {yr}
                      </option>
                    ))}
                  </select>
                </div>
              )}
              <div>
                <label className="text-[11px] font-bold text-slate-700 block mb-1">
                  Pilih Dari Dropdown Minggu (W01 - W{maxDisplayWeek}):
                </label>
                <select
                  value={selectedWeek}
                  onChange={(e) => {
                    const val = e.target.value;
                    setSelectedWeek(val === 'all' ? 'all' : Number(val));
                  }}
                  className="w-full p-2 border border-slate-300 rounded-lg bg-white font-mono font-bold text-slate-800 focus:ring-2 focus:ring-teal-500"
                >
                  <option value="all">Semua Minggu (W1 - W{maxDisplayWeek})</option>
                  {Array.from({ length: maxDisplayWeek }, (_, i) => i + 1).map((w) => {
                    const targetYear = selectedYear === 'all' ? CURRENT_YEAR : Number(selectedYear);
                    const details = getEpiWeekDetails(w, targetYear);
                    const wCaseCount = weekCaseCountsMap.get(w) || 0;
                    return (
                      <option key={w} value={w}>
                        Minggu ke-{w < 10 ? '0' + w : w} ({details.startDateFormatted} - {details.endDateFormatted}) {w === CURRENT_EPI_WEEK && targetYear === CURRENT_YEAR ? '★ Berjalan' : ''} [{wCaseCount} kasus]
                      </option>
                    );
                  })}
                </select>
              </div>
            </div>

            <div className="md:col-span-2 p-2.5 bg-white border border-slate-200 rounded-xl flex flex-col justify-center shadow-2xs">
              {selectedWeek !== 'all' ? (
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div>
                    <span className="font-bold text-slate-900 block text-xs">
                      Kalender Epidemiologi Minggu ke-{selectedWeek} (Tahun {selectedYear === 'all' ? CURRENT_YEAR : selectedYear}):
                    </span>
                    <span className="text-[11px] text-slate-600 font-mono">
                      Rentang Tanggal: {getEpiWeekDetails(selectedWeek, selectedYear === 'all' ? CURRENT_YEAR : Number(selectedYear)).startDateFormatted} s/d {getEpiWeekDetails(selectedWeek, selectedYear === 'all' ? CURRENT_YEAR : Number(selectedYear)).endDateFormatted}
                    </span>
                  </div>
                  <div className="text-right shrink-0">
                    <span className="px-2.5 py-0.5 rounded-md text-[11px] font-mono font-bold bg-teal-100 text-teal-900 border border-teal-200">
                      {casesInSelectedWeek.length} Kasus Terdata
                    </span>
                    <span className="block text-[10px] text-slate-500 mt-0.5">
                      Batas Lapor W2: {getEpiWeekDetails(selectedWeek, selectedYear === 'all' ? CURRENT_YEAR : Number(selectedYear)).reportDeadlineFormatted}
                    </span>
                  </div>
                </div>
              ) : (
                <div className="flex items-center justify-between">
                  <span className="text-xs text-slate-600">
                    Menampilkan seluruh data kumulatif dari <strong>Minggu ke-1 s/d Minggu ke-{maxDisplayWeek}</strong> (Lintas Tahun Tersinkronisasi).
                  </span>
                  <span className="px-2.5 py-0.5 rounded-md text-[11px] font-mono font-bold bg-slate-100 text-slate-800 border border-slate-200">
                    Total {cases.length} Kasus Terdaftar
                  </span>
                </div>
              )}
            </div>
          </div>

          {/* Compact week range summary — dropdown above is the single primary selector */}
          <div className="pt-2 flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-500">
            <span>
              Menampilkan{' '}
              <strong className="text-slate-700">
                {selectedWeek === 'all' ? `Semua Minggu (W01–W${maxDisplayWeek})` : `Minggu W${selectedWeek < 10 ? '0' + selectedWeek : selectedWeek}`}
              </strong>
            </span>
            <details className="group w-full mt-0.5">
              <summary className="cursor-pointer select-none text-[11px] font-semibold text-teal-700 hover:text-teal-800 list-none inline-flex items-center gap-1">
                <span>Pilih cepat per minggu (W01–W{maxDisplayWeek})</span>
                <span className="text-[10px] transition-transform group-open:rotate-180">&#9662;</span>
              </summary>
              <div className="flex items-center gap-1.5 overflow-x-auto pt-2 pb-1 scrollbar-thin">
              <button
                type="button"
                onClick={() => setSelectedWeek('all')}
                className={`px-3 py-1 rounded-lg text-xs font-bold shrink-0 transition-all cursor-pointer ${
                  selectedWeek === 'all'
                    ? 'bg-slate-900 text-white shadow-2xs font-black ring-2 ring-slate-400'
                    : 'bg-white border border-slate-200 text-slate-600 hover:bg-slate-100'
                }`}
              >
                Semua ({cases.length})
              </button>

              {Array.from({ length: maxDisplayWeek }, (_, i) => i + 1).map((w) => {
                const isSelected = selectedWeek === w;
                const isCurrent = w === CURRENT_EPI_WEEK;
                const wCaseCount = weekCaseCountsMap.get(w) || 0;

                return (
                  <button
                    key={w}
                    type="button"
                    onClick={() => setSelectedWeek(w)}
                    className={`px-2.5 py-1 rounded-lg text-xs font-mono shrink-0 transition-all cursor-pointer flex items-center gap-1 border ${
                      isSelected
                        ? 'bg-teal-700 border-teal-700 text-white font-black shadow-xs ring-2 ring-teal-300'
                        : isCurrent
                        ? 'bg-emerald-50 border-emerald-300 text-emerald-900 font-bold hover:bg-emerald-100'
                        : wCaseCount > 0
                        ? 'bg-white border-slate-300 text-slate-800 font-medium hover:bg-slate-100'
                        : 'bg-slate-100/70 border-slate-200 text-slate-400 hover:bg-slate-200'
                    }`}
                  >
                    <span>W{w < 10 ? '0' + w : w}</span>
                    {wCaseCount > 0 && (
                      <span
                        className={`text-[9.5px] px-1 py-0.2 rounded font-bold ${
                          isSelected ? 'bg-teal-900 text-teal-100' : 'bg-slate-100 text-slate-700'
                        }`}
                      >
                        {wCaseCount}
                      </span>
                    )}
                    {isCurrent && !isSelected && (
                      <span className="w-1.5 h-1.5 rounded-full bg-emerald-500"></span>
                    )}
                  </button>
                );
              })}
              </div>
            </details>
          </div>
        </div>

        {/* Tab Switcher: IBS vs EBS */}
        <div className="mt-5 grid grid-cols-1 md:grid-cols-2 gap-2.5 p-1 bg-slate-100/80 rounded-xl border border-slate-200/80">
          {/* Tombol Fitur IBS */}
          <button
            type="button"
            onClick={() => handleSubTabChange('ibs')}
            className={`p-3 rounded-lg text-left transition-colors cursor-pointer relative ${
              activeSubTab === 'ibs'
                ? 'bg-white shadow-xs border border-emerald-500/70 text-slate-900'
                : 'bg-transparent hover:bg-white/60 text-slate-600 hover:text-slate-900 border border-transparent'
            }`}
          >
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2.5 min-w-0">
                <div
                  className={`w-7 h-7 rounded-lg flex items-center justify-center shrink-0 ${
                    activeSubTab === 'ibs'
                      ? 'bg-emerald-700 text-white'
                      : 'bg-slate-200 text-slate-700'
                  }`}
                >
                  <Activity className="w-4 h-4" />
                </div>
                <div className="min-w-0">
                  <div className="text-sm font-bold text-slate-900 truncate">
                    IBS &middot; Surveilans Berbasis Indikator
                  </div>
                  <div className="text-[11px] text-slate-500 truncate">
                    Data rutin terstruktur 24 penyakit (Form W2)
                  </div>
                </div>
              </div>
              <span className="text-xs font-semibold tabular-nums px-2 py-0.5 rounded-md bg-slate-100 text-slate-700 shrink-0">
                {cases.length} kasus
              </span>
            </div>
          </button>

          {/* Tombol Fitur EBS */}
          <button
            type="button"
            onClick={() => handleSubTabChange('ebs')}
            className={`p-3 rounded-lg text-left transition-colors cursor-pointer relative ${
              activeSubTab === 'ebs'
                ? 'bg-white shadow-xs border border-amber-500/70 text-slate-900'
                : 'bg-transparent hover:bg-white/60 text-slate-600 hover:text-slate-900 border border-transparent'
            }`}
          >
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2.5 min-w-0">
                <div
                  className={`w-7 h-7 rounded-lg flex items-center justify-center shrink-0 ${
                    activeSubTab === 'ebs'
                      ? 'bg-amber-600 text-white'
                      : 'bg-slate-200 text-slate-700'
                  }`}
                >
                  <Radio className="w-4 h-4" />
                </div>
                <div className="min-w-0">
                  <div className="text-sm font-bold text-slate-900 truncate">
                    EBS &middot; Surveilans Berbasis Kejadian
                  </div>
                  <div className="text-[11px] text-slate-500 truncate">
                    Deteksi sinyal rumor, media &amp; laporan masyarakat
                  </div>
                </div>
              </div>
              <span className="text-xs font-semibold tabular-nums px-2 py-0.5 rounded-md bg-amber-50 text-amber-800 shrink-0">
                {ebsReports.length} laporan
              </span>
            </div>
          </button>
        </div>
      </div>

      {/* ============================================================== */}
      {/* SECTION 1: KONTEN FITUR IBS (Surveilans Berbasis Indikator)    */}
      {/* ============================================================== */}
      {activeSubTab === 'ibs' && (
        <div className="space-y-4 animate-in fade-in duration-150">
          {/* Ringkas & Satu Jalur: Header Aksi IBS + 2 Kartu Unggah (disembunyikan pada Mode Semua Unit baca-saja) */}
          {isReadOnly ? (
            <div className="bg-teal-50/80 rounded-2xl border border-teal-200 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h3 className="text-sm font-bold text-teal-950">
                  Mode Pantauan Gabungan (Baca-Saja)
                </h3>
                <p className="text-xs text-teal-800 mt-0.5">
                  Anda sedang melihat rekap IBS gabungan seluruh unit. Untuk mengunggah atau mengubah data unit, pilih salah satu unit pada pemilih unit di atas.
                </p>
              </div>
              <div className="flex items-center gap-2 shrink-0 flex-wrap">
                <button
                  type="button"
                  onClick={() =>
                    generateSkdrExcelTemplate('all', {
                      unitName: getFormalUnitName(currentUser?.unit),
                      kecamatan: currentUser?.kecamatan,
                      kabupaten: currentUser?.kabupaten,
                      uploaderName: currentUser?.name,
                    })
                  }
                  className="inline-flex items-center justify-center gap-1.5 px-3 py-1.5 bg-white hover:bg-emerald-50 text-emerald-800 border border-teal-300 text-xs font-semibold rounded-lg transition-colors cursor-pointer"
                  title="Unduh template resmi Excel 16 kolom untuk dibagikan ke seluruh unit"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Download Template</span>
                </button>
                <span className="inline-flex items-center px-2.5 py-1 rounded-full bg-teal-100 text-teal-900 border border-teal-300 text-[11px] font-bold shrink-0">
                  Rekap Semua Unit
                </span>
              </div>
            </div>
          ) : (
          <div className="bg-white rounded-2xl border border-slate-200 p-4 sm:p-5 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h3 className="text-base font-bold text-slate-900">
                  Input Data IBS (Form W2 &middot; 24 Penyakit)
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  Cukup gunakan 1 file Excel terpadu untuk Kasus Baru dan Sinyal Alert sekaligus, atau tambahkan kasus satu per satu secara manual.
                </p>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => onOpenNewCase(selectedWeek === 'all' ? CURRENT_EPI_WEEK : selectedWeek)}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-slate-900 hover:bg-slate-800 text-white font-semibold text-xs transition-colors cursor-pointer"
                  title="Input manual form satu per satu"
                >
                  <PlusCircle className="w-3.5 h-3.5 shrink-0" />
                  <span>Input Manual</span>
                </button>
              </div>
            </div>

            {/* 1 Jalur Terpadu: Kasus Baru & Kasus Alert */}
            <div className="bg-slate-50/70 p-4 sm:p-5 rounded-xl border border-slate-200 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
              <div className="flex items-start gap-3.5 min-w-0">
                <div className="w-10 h-10 rounded-xl bg-emerald-100 text-emerald-700 flex items-center justify-center shrink-0 border border-emerald-200">
                  <FileSpreadsheet className="w-5 h-5" />
                </div>
                <div className="min-w-0 space-y-1.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <h4 className="text-sm font-bold text-slate-900">
                      Input Data SKDR Terpadu (Kasus Baru &amp; Alert)
                    </h4>
                    <span className="inline-flex items-center px-2 py-0.5 rounded-md bg-emerald-50 text-emerald-800 border border-emerald-200 text-[10.5px] font-bold">
                      1 Template Excel
                    </span>
                  </div>
                  <p className="text-xs text-slate-600 leading-relaxed max-w-2xl">
                    Rekap kunjungan rutin (Poli, IGD, MTBS, Pustu, Poskesdes) sekaligus sinyal KLB / Zero Tolerance dalam <strong>1 file Excel (.xlsx / .csv)</strong>. Pada kolom ke-12 <strong>(Jenis Kasus)</strong>, cukup pilih <span className="font-bold text-emerald-800">Baru</span> atau <span className="font-bold text-rose-700">Alert</span> — sistem otomatis memilah dan mencegah data ganda (termasuk bila ada unggahan Alert susulan).
                  </p>
                  <div className="flex flex-wrap items-center gap-x-4 gap-y-1 pt-0.5 text-[11px] font-medium tabular-nums">
                    <span className="inline-flex items-center gap-1.5 text-slate-600">
                      <span className="w-2 h-2 rounded-full bg-emerald-500"></span>
                      Tercatat <strong className="text-emerald-800">{totalIbsNewCases}</strong> kasus baru
                    </span>
                    <span className="inline-flex items-center gap-1.5 text-rose-700">
                      <span className="w-2 h-2 rounded-full bg-rose-500"></span>
                      Tercatat <strong>{totalIbsAlertCases}</strong> kasus alert &middot; respon &lt; 24 jam
                    </span>
                  </div>
                </div>
              </div>

              <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => onOpenUpload(selectedWeek === 'all' ? undefined : selectedWeek, 'auto')}
                  className="inline-flex items-center justify-center gap-2 px-4 py-2.5 bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold rounded-lg transition-colors cursor-pointer shadow-xs"
                >
                  <UploadCloud className="w-4 h-4" />
                  <span>Upload Excel (Baru &amp; Alert)</span>
                </button>
                <button
                  type="button"
                  onClick={() =>
                    generateSkdrExcelTemplate('all', {
                      unitName: getFormalUnitName(currentUser?.unit),
                      kecamatan: currentUser?.kecamatan,
                      kabupaten: currentUser?.kabupaten,
                      uploaderName: currentUser?.name,
                    })
                  }
                  className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2.5 bg-white hover:bg-emerald-50 text-emerald-800 border border-slate-300 text-xs font-semibold rounded-lg transition-colors cursor-pointer"
                  title="Unduh 1 template resmi Excel 16 kolom (Kasus Baru & Alert)"
                >
                  <Download className="w-4 h-4" />
                  <span>Download Template</span>
                </button>
              </div>
            </div>
          </div>
          )}

          {/* KPI Statistik IBS */}
          <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
            <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-2xs">
              <div className="text-[11px] font-bold text-slate-500 uppercase tracking-wider">
                Total Register IBS {selectedWeek !== 'all' ? `(W${selectedWeek})` : ''}
              </div>
              <div className="text-2xl font-black text-slate-900 mt-1 font-mono">
                {totalIbsCases.toLocaleString('id-ID')}
              </div>
              <div className="text-[11px] text-teal-700 font-semibold mt-0.5">
                Kasus Terstruktur W2
              </div>
            </div>

            <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-2xs">
              <div className="text-[11px] font-bold text-emerald-800 uppercase tracking-wider flex items-center gap-1">
                <span className="w-2 h-2 rounded-full bg-emerald-500"></span>
                <span>1. Kasus Baru (Rutin)</span>
              </div>
              <div className="text-2xl font-black text-emerald-700 mt-1 font-mono">
                {totalIbsNewCases.toLocaleString('id-ID')}
              </div>
              <div className="text-[11px] text-slate-500 font-medium mt-0.5">
                {totalIbsCases > 0 ? Math.round((totalIbsNewCases / totalIbsCases) * 100) : 0}% surveilans rutin
              </div>
            </div>

            <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-2xs">
              <div className="text-[11px] font-bold text-rose-800 uppercase tracking-wider flex items-center gap-1">
                <span className="w-2 h-2 rounded-full bg-rose-500"></span>
                <span>2. Kasus Alert (Sinyal)</span>
              </div>
              <div className="text-2xl font-black text-rose-600 mt-1 font-mono">
                {totalIbsAlertCases.toLocaleString('id-ID')}
              </div>
              <div className="text-[11px] text-rose-700 font-medium mt-0.5">
                Respon TGC &lt; 24 Jam
              </div>
            </div>

            <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-2xs">
              <div className="text-[11px] font-bold text-slate-500 uppercase tracking-wider">
                Impor Excel {selectedWeek !== 'all' ? `(W${selectedWeek})` : ''}
              </div>
              <div className="text-2xl font-black text-teal-700 mt-1 font-mono">
                {totalUploadSuccess} Berkas
              </div>
              <div className="text-[11px] text-slate-500 font-medium mt-0.5">
                Audit Trail Simpus
              </div>
            </div>
          </div>

          {/* Quick Matrix 24 Indikator SKDR per Minggu (Muncul saat Minggu Tertentu Dipilih) */}
          {selectedWeek !== 'all' && (
            <div className="bg-white rounded-xl border border-slate-200 p-4 shadow-2xs space-y-3">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-slate-100 pb-2.5">
                <div className="flex items-center gap-2">
                  <div className="w-6 h-6 rounded-md bg-teal-100 text-teal-800 flex items-center justify-center font-bold text-xs">
                    <Activity className="w-3.5 h-3.5" />
                  </div>
                  <div>
                    <h4 className="text-xs font-black text-slate-900">
                      Pemantauan Input 24 Indikator SKDR &mdash; Minggu ke-{selectedWeek}
                    </h4>
                    <p className="text-[10.5px] text-slate-500">
                      Periksa penyakit yang sudah terdata dan klik "+ Input" pada penyakit untuk langsung mencatat kasus baru.
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-2 text-xs">
                  <span className="px-2 py-0.5 rounded font-mono font-bold bg-slate-100 text-slate-700 text-[11px]">
                    {casesInSelectedWeek.length} Kasus Masuk
                  </span>
                  {!isReadOnly && (
                    <button
                      type="button"
                      onClick={() => onOpenNewCase(selectedWeek)}
                      className="px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-[11px] transition-colors cursor-pointer"
                    >
                      + Input Kasus W{selectedWeek}
                    </button>
                  )}
                </div>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-2">
                {masterDiseases.map((d) => {
                  const count = diseaseCountsInSelectedWeek.get(d.code) || 0;
                  return (
                    <div
                      key={d.code}
                      className={`p-2 rounded-lg border text-xs flex flex-col justify-between transition-colors ${
                        count > 0
                          ? d.isZeroTolerance
                            ? 'bg-rose-50/80 border-rose-300 text-rose-950 font-bold'
                            : 'bg-emerald-50/80 border-emerald-300 text-emerald-950 font-bold'
                          : 'bg-slate-50/60 border-slate-200 text-slate-600 hover:bg-slate-100'
                      }`}
                    >
                      <div className="flex items-center justify-between text-[11px]">
                        <span className="font-mono font-bold text-slate-900">[{d.code}]</span>
                        <span
                          className={`px-1.5 py-0.2 rounded font-mono font-bold text-[10px] ${
                            count > 0
                              ? d.isZeroTolerance
                                ? 'bg-rose-600 text-white'
                                : 'bg-emerald-700 text-white'
                              : 'bg-slate-200 text-slate-500'
                          }`}
                        >
                          {count}
                        </span>
                      </div>
                      <div className="text-[10.5px] truncate mt-1 text-slate-800" title={d.name}>
                        {d.name}
                      </div>
                      <div className="mt-1 pt-1 border-t border-slate-200/60 flex items-center justify-between">
                        <span className="text-[9px] text-slate-400">
                          {d.isZeroTolerance ? 'Zero Tol.' : 'Rutin'}
                        </span>
                        {!isReadOnly && (
                          <button
                            type="button"
                            onClick={() => onOpenNewCase(selectedWeek, d.code)}
                            className="text-[10px] font-bold text-teal-700 hover:text-teal-900 hover:underline cursor-pointer"
                          >
                            + Input
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* Sub Navigation IBS: Log Impor Excel vs Rekap Kasus Terstruktur */}
          <div className="bg-white rounded-xl border border-slate-200 shadow-xs p-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-slate-100">
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setIbsViewMode('logs')}
                  className={`px-3.5 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                    ibsViewMode === 'logs'
                      ? 'bg-teal-700 text-white shadow-2xs'
                      : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                  }`}
                >
                  Riwayat &amp; Log Impor Excel RME ({uploadLogsInSelectedWeek.length})
                </button>
                <button
                  type="button"
                  onClick={() => setIbsViewMode('cases')}
                  className={`px-3.5 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                    ibsViewMode === 'cases'
                      ? 'bg-teal-700 text-white shadow-2xs'
                      : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                  }`}
                >
                  Ringkasan Register Pasien IBS ({casesInSelectedWeek.length})
                </button>
              </div>

              <div className="flex items-center flex-wrap gap-2">
                {ibsViewMode === 'cases' && (
                  <div className="flex items-center gap-1 bg-slate-100 p-1 rounded-lg text-xs">
                    <button
                      type="button"
                      onClick={() => setIbsCategoryFilter('all')}
                      className={`px-2 py-0.5 rounded-md font-bold text-[11px] transition-colors cursor-pointer ${
                        ibsCategoryFilter === 'all'
                          ? 'bg-white text-slate-900 shadow-2xs'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      Semua ({casesInSelectedWeek.length})
                    </button>
                    <button
                      type="button"
                      onClick={() => setIbsCategoryFilter('Kasus Baru')}
                      className={`px-2 py-0.5 rounded-md font-bold text-[11px] transition-colors cursor-pointer flex items-center gap-1 ${
                        ibsCategoryFilter === 'Kasus Baru'
                          ? 'bg-emerald-700 text-white shadow-2xs'
                          : 'text-emerald-800 hover:bg-emerald-50'
                      }`}
                    >
                      <span className="w-1.5 h-1.5 rounded-full bg-emerald-400"></span>
                      1. Baru ({totalIbsNewCases})
                    </button>
                    <button
                      type="button"
                      onClick={() => setIbsCategoryFilter('Kasus Alert')}
                      className={`px-2 py-0.5 rounded-md font-bold text-[11px] transition-colors cursor-pointer flex items-center gap-1 ${
                        ibsCategoryFilter === 'Kasus Alert'
                          ? 'bg-rose-700 text-white shadow-2xs'
                          : 'text-rose-800 hover:bg-rose-50'
                      }`}
                    >
                      <span className="w-1.5 h-1.5 rounded-full bg-rose-400"></span>
                      2. Alert ({totalIbsAlertCases})
                    </button>
                  </div>
                )}

                {!isReadOnly && ibsViewMode === 'logs' && uploadLogs.length > 0 && onClearAllLogs && (
                  <button
                    type="button"
                    onClick={onClearAllLogs}
                    className="px-2.5 py-1.5 text-[11px] font-bold text-rose-700 hover:text-white bg-rose-50 hover:bg-rose-600 rounded-lg border border-rose-200 transition-colors cursor-pointer flex items-center gap-1 shadow-2xs"
                    title="Kosongkan seluruh riwayat log impor secara permanen"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>Hapus Semua Log</span>
                  </button>
                )}

                {!isReadOnly && cases.length > 0 && onClearAllCases && (
                  <button
                    type="button"
                    onClick={onClearAllCases}
                    className="px-2.5 py-1.5 text-[11px] font-bold text-rose-700 hover:text-white bg-rose-50 hover:bg-rose-600 rounded-lg border border-rose-200 transition-colors cursor-pointer flex items-center gap-1 shadow-2xs"
                    title="Kosongkan seluruh data kasus SKDR secara permanen"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>Hapus Semua Kasus ({cases.length.toLocaleString('id-ID')})</span>
                  </button>
                )}

                <div className="relative">
                  <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                  <input
                    type="text"
                    placeholder={ibsViewMode === 'logs' ? 'Cari berkas, M51, 2026...' : 'Cari data IBS...'}
                    value={ibsSearch}
                    onChange={(e) => setIbsSearch(e.target.value)}
                    className="pl-8 pr-3 py-1.5 text-xs rounded-lg border border-slate-200 focus:outline-none focus:ring-1 focus:ring-teal-500 w-full sm:w-48"
                  />
                </div>
              </div>
            </div>

            {/* View 1: Tabel Log Impor Excel */}
            {ibsViewMode === 'logs' && (
              <div className="mt-4 space-y-3 overflow-x-auto">
                {uploadLogsInSelectedWeek.length === 0 && cases.length > 0 && onClearAllCases && (
                  <div className="p-3.5 bg-amber-50 border border-amber-200 rounded-xl flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs text-amber-950">
                    <div className="flex items-start gap-2.5">
                      <AlertCircle className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
                      <div>
                        <div className="font-bold text-amber-950">
                          Riwayat log impor kosong, namun masih tersimpan {cases.length.toLocaleString('id-ID')} data kasus pada Register IBS.
                        </div>
                        <p className="text-[11px] text-amber-800 mt-0.5">
                          Menghapus riwayat log sebelumnya hanya membersihkan catatan unggahan jika opsi penghapusan data kasus terkait belum dipilih. Anda dapat membersihkan seluruh register kasus sekarang.
                        </p>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={onClearAllCases}
                      className="inline-flex items-center gap-1.5 px-3 py-2 bg-rose-600 hover:bg-rose-700 text-white rounded-lg text-xs font-bold shadow-2xs transition-colors shrink-0 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>Hapus Semua Kasus ({cases.length.toLocaleString('id-ID')})</span>
                    </button>
                  </div>
                )}
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-50 text-slate-700 font-bold border-b border-slate-200">
                    <tr>
                      <th className="py-3 px-3">Waktu Impor</th>
                      <th className="py-3 px-3">Nama Berkas</th>
                      <th className="py-3 px-3 whitespace-nowrap">Periode Data</th>
                      <th className="py-3 px-3">Total Baris</th>
                      <th className="py-3 px-3 text-emerald-700">Valid</th>
                      <th className="py-3 px-3 text-rose-600">Galat</th>
                      <th className="py-3 px-3">Petugas Pengunggah</th>
                      <th className="py-3 px-3 text-right">Status &amp; Aksi</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {filteredIbsLogs.length === 0 ? (
                      <tr>
                        <td colSpan={8} className="py-10 text-center text-slate-400 text-xs">
                          {uploadLogsInSelectedWeek.length > 0
                            ? 'Tidak ada riwayat log impor yang cocok dengan kata kunci pencarian.'
                            : selectedWeek !== 'all'
                            ? `Belum ada riwayat impor berkas Excel khusus Minggu ke-${selectedWeek}.`
                            : 'Belum ada riwayat impor berkas Excel. Silakan klik tombol "Upload Excel (Baru & Alert)" di atas.'}
                        </td>
                      </tr>
                    ) : (
                      filteredIbsLogs.map((log, idx) => {
                        const periods =
                          resolvedLogPeriodsByKey.get(log.id) ||
                          resolveUploadLogPeriods(log, casePeriodMap);
                        const alertInfo = resolveUploadLogAlertInfo(log, caseAlertMap);
                        const isAlert = alertInfo.kind === 'alert';
                        const isMixed = alertInfo.kind === 'mixed';
                        const periodLabel = formatUploadLogPeriods(periods);
                        const periodTitle = isAlert
                          ? `Input Data Alert • ${formatUploadLogPeriodsLong(periods)}`
                          : isMixed
                          ? `Campuran (${alertInfo.alertCount} dari ${alertInfo.linkedCount} kasus berstatus Alert) • ${formatUploadLogPeriodsLong(periods)}`
                          : formatUploadLogPeriodsLong(periods);
                        return (
                        <tr key={`${log.id}-${idx}`} className="hover:bg-slate-50/80 transition-colors">
                          <td className="py-3 px-3 font-mono text-slate-500 text-[11px] whitespace-nowrap">
                            {log.timestamp}
                          </td>
                          <td className="py-3 px-3 font-semibold text-slate-900 max-w-[220px] truncate" title={log.fileName}>
                            {log.fileName}
                          </td>
                          <td className="py-3 px-3 whitespace-nowrap">
                            {periods.length > 0 || isAlert ? (
                              <span
                                title={periodTitle}
                                className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md border font-mono text-[11px] font-bold ${
                                  isAlert
                                    ? 'bg-rose-50 text-rose-700 border-rose-300'
                                    : isMixed
                                    ? 'bg-amber-50 text-amber-800 border-amber-300'
                                    : 'bg-teal-50 text-teal-800 border-teal-200'
                                }`}
                              >
                                {isAlert && (
                                  <span className="w-1.5 h-1.5 rounded-full bg-rose-600 shrink-0" />
                                )}
                                {isMixed && (
                                  <span className="w-1.5 h-1.5 rounded-full bg-amber-500 shrink-0" />
                                )}
                                <span>{periodLabel}</span>
                                {isAlert && (
                                  <span className="font-sans text-[9px] font-extrabold uppercase tracking-wider text-rose-600">
                                    • Alert
                                  </span>
                                )}
                                {isMixed && (
                                  <span className="font-sans text-[9px] font-bold text-amber-700">
                                    • +{alertInfo.alertCount} Alert
                                  </span>
                                )}
                              </span>
                            ) : (
                              <span className="text-slate-300 font-mono text-[11px]" title={periodTitle}>
                                —
                              </span>
                            )}
                          </td>
                          <td className="py-3 px-3 font-mono">{log.recordsCount}</td>
                          <td className="py-3 px-3 font-mono text-emerald-700 font-bold">
                            {log.validCount}
                          </td>
                          <td className="py-3 px-3 font-mono text-rose-600 font-bold">
                            {log.errorCount}
                          </td>
                          <td className="py-3 px-3 text-slate-600 font-medium">
                            {log.uploadedBy}
                          </td>
                          <td className="py-3 px-3 text-right">
                            <div className="flex items-center justify-end gap-2">
                              <span
                                className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                                  log.status === 'Success'
                                    ? 'bg-emerald-100 text-emerald-800'
                                    : log.status === 'Partial'
                                    ? 'bg-amber-100 text-amber-800'
                                    : 'bg-rose-100 text-rose-800'
                                }`}
                              >
                                {log.status === 'Success'
                                  ? 'Sukses'
                                  : log.status === 'Partial'
                                  ? 'Parsial'
                                  : 'Gagal'}
                              </span>
                              {!isReadOnly && (
                                <button
                                  type="button"
                                  onClick={() => onDeleteLog(log)}
                                  className="inline-flex items-center gap-1 p-1 rounded bg-slate-100 hover:bg-rose-50 text-rose-600 hover:text-rose-800 border border-slate-200 hover:border-rose-300 text-[11px] font-semibold transition-colors cursor-pointer"
                                  title="Hapus riwayat log impor ini"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              )}
                            </div>
                          </td>
                        </tr>
                        );
                      })
                    )}
                  </tbody>
                </table>
              </div>
            )}

            {/* View 2: Ringkasan Kasus Terstruktur */}
            {ibsViewMode === 'cases' && (
              <div className="mt-4 overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-50 text-slate-700 font-bold border-b border-slate-200">
                    <tr>
                      <th className="py-3 px-3">No. / Tanggal / Periode</th>
                      <th className="py-3 px-3">Jenis Kasus</th>
                      <th className="py-3 px-3">Nama Lengkap</th>
                      <th className="py-3 px-3">JK / Umur &amp; Gol. Umur</th>
                      <th className="py-3 px-3">Alamat Domisili</th>
                      <th className="py-3 px-3">ICD 10 &amp; Jenis/Nama Penyakit</th>
                      <th className="py-3 px-3">Sumber Data</th>
                      <th className="py-3 px-3">Status</th>
                      <th className="py-3 px-3 text-right">Aksi</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {filteredIbsCases.length === 0 ? (
                      <tr>
                        <td colSpan={9} className="py-12 text-center text-slate-400 text-xs">
                          <div className="flex flex-col items-center justify-center gap-2">
                            <FileSpreadsheet className="w-8 h-8 text-slate-300" />
                            <span className="font-bold text-slate-700">
                              {selectedWeek !== 'all'
                                ? `Belum ada kasus terstruktur yang diinput untuk Minggu ke-${selectedWeek}.`
                                : 'Tidak ada kasus yang cocok dengan kriteria pencarian.'}
                            </span>
                            {!isReadOnly && selectedWeek !== 'all' && (
                              <div className="flex items-center flex-wrap justify-center gap-2 mt-2">
                                <button
                                  type="button"
                                  onClick={() => onOpenUpload(selectedWeek, 'auto')}
                                  className="px-3.5 py-1.5 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white font-bold text-xs transition-colors cursor-pointer flex items-center gap-1.5 shadow-2xs"
                                >
                                  <UploadCloud className="w-3.5 h-3.5" />
                                  <span>Upload Excel Baru &amp; Alert (W{selectedWeek})</span>
                                </button>
                              </div>
                            )}
                          </div>
                        </td>
                      </tr>
                    ) : (
                      filteredIbsCases.slice(0, ibsDisplayLimit).map((c, idx) => {
                        const cat = c.caseCategory || getCaseCategory(c);
                        const isAlert = cat === 'Kasus Alert';
                        const monthVal = c.month || getMonthFromDate(c.date);
                        const quarterVal = c.quarter || getQuarterFromMonth(monthVal);
                        const icdDisplay =
                          c.icd10Code || masterDiseases.find((d) => d.code === c.diseaseCode)?.icd10?.split(',')[0].trim();
                        return (
                          <tr key={`${c.id}-${idx}`} className="hover:bg-slate-50/80 transition-colors">
                            <td className="py-2.5 px-3">
                              <div className="font-semibold text-slate-900">
                                <span className="font-mono text-teal-800 mr-1">#{c.serialNumber ?? idx + 1}</span>
                                {c.date}
                              </div>
                              <div className="text-[10px] text-teal-800 font-bold font-mono">
                                M{c.epiWeek} &bull; B{monthVal} &bull; Tw{quarterVal} &bull; {c.year}
                              </div>
                            </td>
                            <td className="py-2.5 px-3">
                              {isAlert ? (
                                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10.5px] font-black bg-rose-100 text-rose-800 border border-rose-300 shadow-2xs">
                                  <span className="w-1.5 h-1.5 rounded-full bg-rose-500"></span>
                                  Alert
                                </span>
                              ) : (
                                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10.5px] font-bold bg-emerald-100 text-emerald-800 border border-emerald-300 shadow-2xs">
                                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-500"></span>
                                  Baru
                                </span>
                              )}
                            </td>
                            <td className="py-2.5 px-3">
                              <div className="font-bold text-slate-900">{c.patientName}</div>
                              {c.nik && <div className="text-[10px] font-mono text-slate-500">{c.nik}</div>}
                            </td>
                            <td className="py-2.5 px-3 text-slate-700">
                              <div>
                                {c.gender === 'P' || c.gender === 'Perempuan' ? 'P' : 'L'} &bull; {c.ageYears} th {c.ageMonths || 0} bln
                              </div>
                              <div className="text-[10px] font-semibold text-teal-800">
                                {formatAgeGroupWithCode(c.ageGroup)}
                              </div>
                            </td>
                            <td className="py-2.5 px-3 text-slate-800 font-medium">{c.village}</td>
                            <td className="py-2.5 px-3">
                              <div>
                                {icdDisplay && (
                                  <span className="font-mono text-[10px] font-bold bg-teal-50 text-teal-800 px-1 py-0.2 rounded border border-teal-200 mr-1">
                                    {icdDisplay}
                                  </span>
                                )}
                                <span className="font-bold text-slate-900">[{c.diseaseCode}]</span>{' '}
                                <span className="text-slate-700">{c.diseaseName}</span>
                              </div>
                            </td>
                            <td className="py-2.5 px-3">
                              <span className="px-2 py-0.5 rounded bg-slate-100 text-slate-700 font-medium text-[11px]">
                                {normalizeDataSource(c.dataSource)}
                              </span>
                            </td>
                            <td className="py-2.5 px-3">
                              <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-emerald-100 text-emerald-800">
                                {c.status}
                              </span>
                            </td>
                            <td className="py-2.5 px-3 text-right whitespace-nowrap">
                              {isReadOnly ? (
                                <span className="text-[10px] font-semibold text-slate-400">Baca-Saja</span>
                              ) : (
                              <div className="flex items-center justify-end gap-1.5">
                                {onEditCase && (
                                  <button
                                    type="button"
                                    onClick={() => onEditCase(c)}
                                    className="p-1 rounded bg-slate-100 hover:bg-emerald-50 text-slate-600 hover:text-emerald-700 border border-slate-200 transition-colors cursor-pointer"
                                    title="Edit data kasus"
                                  >
                                    <Edit2 className="w-3.5 h-3.5" />
                                  </button>
                                )}
                                {onDeleteCase && (
                                  pendingDeleteCaseId === c.id ? (
                                    <div className="inline-flex items-center gap-1">
                                      <button
                                        type="button"
                                        onClick={() => {
                                          onDeleteCase(c.id);
                                          setPendingDeleteCaseId(null);
                                        }}
                                        className="px-1.5 py-0.5 rounded bg-rose-600 text-white text-[10px] font-bold hover:bg-rose-700 cursor-pointer"
                                      >
                                        Hapus
                                      </button>
                                      <button
                                        type="button"
                                        onClick={() => setPendingDeleteCaseId(null)}
                                        className="px-1.5 py-0.5 rounded bg-slate-200 text-slate-700 text-[10px] font-semibold hover:bg-slate-300 cursor-pointer"
                                      >
                                        Batal
                                      </button>
                                    </div>
                                  ) : (
                                    <button
                                      type="button"
                                      onClick={() => setPendingDeleteCaseId(c.id)}
                                      className="p-1 rounded bg-slate-100 hover:bg-rose-50 text-slate-600 hover:text-rose-700 border border-slate-200 transition-colors cursor-pointer"
                                      title="Hapus kasus ini"
                                    >
                                      <Trash2 className="w-3.5 h-3.5" />
                                    </button>
                                  )
                                )}
                              </div>
                              )}
                            </td>
                          </tr>
                        );
                      })
                    )}
                  </tbody>
                </table>
                <div className="p-3 text-center text-xs text-slate-500 bg-slate-50 rounded-b-xl border-t border-slate-100 flex flex-col sm:flex-row items-center justify-between gap-2">
                  <span>
                    Menampilkan <strong>{Math.min(ibsDisplayLimit, filteredIbsCases.length)}</strong> dari{' '}
                    <strong>{filteredIbsCases.length}</strong> data kasus terstruktur{' '}
                    {selectedWeek !== 'all' ? `Minggu ke-${selectedWeek}` : 'tersedia'}.
                  </span>
                  {filteredIbsCases.length > ibsDisplayLimit && (
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => setIbsDisplayLimit((prev) => prev + 50)}
                        className="px-3 py-1 rounded-lg bg-white hover:bg-slate-100 text-teal-800 border border-slate-300 font-bold text-[11px] cursor-pointer"
                      >
                        +50 Baris Lagi
                      </button>
                      <button
                        type="button"
                        onClick={() => setIbsDisplayLimit(filteredIbsCases.length)}
                        className="px-3 py-1 rounded-lg bg-teal-700 hover:bg-teal-800 text-white font-bold text-[11px] cursor-pointer"
                      >
                        Tampilkan Semua ({filteredIbsCases.length})
                      </button>
                    </div>
                  )}
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* ============================================================== */}
      {/* SECTION 2: KONTEN FITUR EBS (Surveilans Berbasis Kejadian)     */}
      {/* ============================================================== */}
      {activeSubTab === 'ebs' && (
        <div className="space-y-4 animate-in fade-in duration-150">
          {/* Banner Aksi Operasional EBS */}
          <div className="bg-gradient-to-r from-amber-900 via-orange-950 to-slate-900 rounded-2xl text-white p-5 shadow-sm">
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
              <div>
                <div className="flex items-center gap-2">
                  <span className="px-2.5 py-0.5 rounded-md text-[11px] font-extrabold bg-amber-400 text-amber-950 uppercase tracking-wider">
                    EBS Sinyal Cepat
                  </span>
                  <span className="text-xs text-amber-200 font-medium">
                    Deteksi Dini Kejadian Luar Biasa & Rumor Wabah
                  </span>
                </div>
                <h3 className="text-lg font-bold text-white mt-1">
                  Surveilans Berbasis Kejadian (Informasi Tidak Terstruktur)
                </h3>
                <p className="text-xs text-slate-300 max-w-2xl mt-0.5">
                  Menangkap sinyal bahaya, rumor kematian mendadak, keracunan makanan, gigitan hewan rabies, klaster sakit mendadak di media, masyarakat, hotline WA, dan fasyankes ad hoc sebelum terdaftar di rekam medis rutin.
                </p>
              </div>

              {!isReadOnly && (
                <div className="flex items-center flex-wrap gap-2.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => setIsAddEbsModalOpen(true)}
                    className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-amber-950 font-black text-xs transition-colors shadow-xs cursor-pointer"
                  >
                    <PlusCircle className="w-4 h-4 shrink-0" />
                    <span>Catat Kejadian / Rumor Baru</span>
                  </button>
                </div>
              )}
            </div>
          </div>

          {/* KPI Statistik EBS */}
          <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
            <div className="bg-white p-3.5 rounded-xl border border-slate-200 shadow-2xs">
              <div className="text-[10px] font-bold text-slate-500 uppercase tracking-wider">
                Total Laporan EBS
              </div>
              <div className="text-2xl font-black text-slate-900 mt-1">
                {totalEbsReports}
              </div>
              <div className="text-[10px] text-slate-500 font-medium mt-0.5">
                Semua sumber rumor
              </div>
            </div>

            <div className="bg-white p-3.5 rounded-xl border border-amber-200 bg-amber-50/30 shadow-2xs">
              <div className="text-[10px] font-bold text-amber-800 uppercase tracking-wider">
                Butuh Verifikasi
              </div>
              <div className="text-2xl font-black text-amber-700 mt-1">
                {ebsNeedVerification}
              </div>
              <div className="text-[10px] text-amber-800 font-bold mt-0.5">
                Target respon &lt;24 Jam
              </div>
            </div>

            <div className="bg-white p-3.5 rounded-xl border border-rose-200 bg-rose-50/30 shadow-2xs">
              <div className="text-[10px] font-bold text-rose-800 uppercase tracking-wider">
                Terverifikasi KLB
              </div>
              <div className="text-2xl font-black text-rose-700 mt-1">
                {ebsVerifiedAlerts}
              </div>
              <div className="text-[10px] text-rose-700 font-semibold mt-0.5">
                Sinyal KLB Positif
              </div>
            </div>

            <div className="bg-white p-3.5 rounded-xl border border-blue-200 bg-blue-50/30 shadow-2xs">
              <div className="text-[10px] font-bold text-blue-800 uppercase tracking-wider">
                Investigasi PE
              </div>
              <div className="text-2xl font-black text-blue-700 mt-1">
                {ebsInInvestigation}
              </div>
              <div className="text-[10px] text-blue-700 font-semibold mt-0.5">
                TGC di Lapangan
              </div>
            </div>

            <div className="bg-white p-3.5 rounded-xl border border-emerald-200 bg-emerald-50/30 shadow-2xs">
              <div className="text-[10px] font-bold text-emerald-800 uppercase tracking-wider">
                Selesai / Terkendali
              </div>
              <div className="text-2xl font-black text-emerald-700 mt-1">
                {ebsCompleted}
              </div>
              <div className="text-[10px] text-emerald-700 font-semibold mt-0.5">
                Risiko Tertangani
              </div>
            </div>
          </div>

          {/* Filter Bar EBS */}
          <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-2xs space-y-3">
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
              <div className="relative flex-1">
                <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                <input
                  type="text"
                  placeholder="Cari rumor kejadian, judul, dugaan penyakit, wilayah, atau narasi..."
                  value={ebsSearch}
                  onChange={(e) => setEbsSearch(e.target.value)}
                  className="pl-8 pr-3 py-2 text-xs rounded-lg border border-slate-200 focus:outline-none focus:ring-1 focus:ring-amber-500 w-full"
                />
              </div>

              <div className="flex items-center flex-wrap gap-2">
                <select
                  value={ebsStatusFilter}
                  onChange={(e) => setEbsStatusFilter(e.target.value)}
                  className="text-xs py-2 px-2.5 rounded-lg border border-slate-200 bg-white font-medium text-slate-700 focus:outline-none"
                >
                  <option value="all">Semua Status Verifikasi</option>
                  <option value="Rumor Baru">Rumor Baru</option>
                  <option value="Dalam Verifikasi">Dalam Verifikasi</option>
                  <option value="Terverifikasi (Sinyal KLB)">Terverifikasi (Sinyal KLB)</option>
                  <option value="Investigasi PE Lapangan">Investigasi PE Lapangan</option>
                  <option value="Selesai / Terkendali">Selesai / Terkendali</option>
                  <option value="Bukan KLB / Ditolak">Bukan KLB / Ditolak</option>
                </select>

                <select
                  value={ebsUrgencyFilter}
                  onChange={(e) => setEbsUrgencyFilter(e.target.value)}
                  className="text-xs py-2 px-2.5 rounded-lg border border-slate-200 bg-white font-medium text-slate-700 focus:outline-none"
                >
                  <option value="all">Semua Tingkat Urgensi</option>
                  <option value="Kritis (<24 Jam)">Kritis (&lt;24 Jam)</option>
                  <option value="Tinggi (1x24 Jam)">Tinggi (1x24 Jam)</option>
                  <option value="Sedang (2x24 Jam)">Sedang (2x24 Jam)</option>
                  <option value="Rendah (Rutin)">Rendah (Rutin)</option>
                </select>

                <select
                  value={ebsVillageFilter}
                  onChange={(e) => setEbsVillageFilter(e.target.value)}
                  className="text-xs py-2 px-2.5 rounded-lg border border-slate-200 bg-white font-medium text-slate-700 focus:outline-none"
                >
                  <option value="all">Semua Wilayah</option>
                  {masterVillages.map((v) => (
                    <option key={v.id} value={v.name}>
                      {v.name}
                    </option>
                  ))}
                </select>
              </div>
            </div>
          </div>

          {/* Daftar Laporan EBS */}
          <div className="space-y-3">
            {filteredEbsReports.length === 0 ? (
              <div className="bg-white rounded-xl border border-slate-200 p-10 text-center">
                <Radio className="w-10 h-10 text-slate-300 mx-auto mb-2" />
                <h4 className="text-sm font-bold text-slate-800">Tidak ada laporan EBS yang cocok</h4>
                <p className="text-xs text-slate-500 mt-1 max-w-md mx-auto">
                  Belum ada laporan sinyal/rumor kejadian yang sesuai dengan filter pencarian. Klik "Catat Kejadian / Rumor Baru" untuk membuat laporan kejadian.
                </p>
              </div>
            ) : (
              filteredEbsReports.map((report) => {
                const isCritical = report.urgency === 'Kritis (<24 Jam)';
                const isVerified = report.status === 'Terverifikasi (Sinyal KLB)';
                const isUnderPE = report.status === 'Investigasi PE Lapangan';

                return (
                  <div
                    key={report.id}
                    className={`bg-white rounded-xl border transition-all p-4 shadow-2xs hover:shadow-xs ${
                      isCritical
                        ? 'border-rose-400/80 bg-rose-50/15'
                        : isVerified
                        ? 'border-amber-400/80 bg-amber-50/15'
                        : isUnderPE
                        ? 'border-blue-400/80 bg-blue-50/15'
                        : 'border-slate-200'
                    }`}
                  >
                    <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-3">
                      <div className="space-y-2 flex-1">
                        {/* Top Badges */}
                        <div className="flex items-center flex-wrap gap-2">
                          <span
                            className={`px-2.5 py-0.5 rounded-full text-[10.5px] font-black uppercase tracking-wider flex items-center gap-1 ${
                              report.status === 'Terverifikasi (Sinyal KLB)'
                                ? 'bg-rose-100 text-rose-900 border border-rose-300'
                                : report.status === 'Investigasi PE Lapangan'
                                ? 'bg-blue-100 text-blue-900 border border-blue-300'
                                : report.status === 'Dalam Verifikasi'
                                ? 'bg-amber-100 text-amber-900 border border-amber-300'
                                : report.status === 'Selesai / Terkendali'
                                ? 'bg-emerald-100 text-emerald-900 border border-emerald-300'
                                : report.status === 'Bukan KLB / Ditolak'
                                ? 'bg-slate-100 text-slate-700 border border-slate-300'
                                : 'bg-purple-100 text-purple-900 border border-purple-300'
                            }`}
                          >
                            <span
                              className={`w-1.5 h-1.5 rounded-full ${
                                report.status === 'Terverifikasi (Sinyal KLB)'
                                  ? 'bg-rose-600 animate-ping'
                                  : report.status === 'Investigasi PE Lapangan'
                                  ? 'bg-blue-600'
                                  : 'bg-current'
                              }`}
                            ></span>
                            {report.status}
                          </span>

                          <span
                            className={`px-2 py-0.5 rounded-md text-[10px] font-bold ${
                              isCritical
                                ? 'bg-rose-600 text-white'
                                : report.urgency === 'Tinggi (1x24 Jam)'
                                ? 'bg-orange-500 text-white'
                                : 'bg-slate-200 text-slate-800'
                            }`}
                          >
                            Urgensi: {report.urgency}
                          </span>

                          <span className="px-2 py-0.5 rounded-md text-[10px] font-bold bg-slate-100 text-slate-700 border border-slate-200 flex items-center gap-1">
                            <Radio className="w-3 h-3 text-amber-600" />
                            <span>{report.sourceType}</span>
                          </span>

                          <span className="text-[11px] font-semibold text-slate-400">
                            ID: {report.id} • W{report.epiWeek}
                          </span>
                        </div>

                        {/* Title & Location */}
                        <div>
                          <h4 className="text-base font-black text-slate-900 leading-snug">
                            {report.title}
                          </h4>
                          <div className="flex items-center flex-wrap gap-x-4 gap-y-1 text-xs text-slate-600 mt-1">
                            <span className="flex items-center gap-1 font-semibold text-slate-800">
                              <MapPin className="w-3.5 h-3.5 text-rose-500" />
                              {report.village} ({report.locationDetail})
                            </span>
                            <span className="flex items-center gap-1 font-medium text-slate-500">
                              <Calendar className="w-3.5 h-3.5 text-slate-400" />
                              Tgl Kejadian: <strong className="text-slate-700">{report.eventDate}</strong>
                            </span>
                            <span className="text-slate-400">•</span>
                            <span className="text-slate-500">
                              Lapor: <strong className="text-slate-700">{report.reportDate}</strong>
                            </span>
                            <span className="text-slate-400">•</span>
                            <span className="font-bold text-amber-900 bg-amber-50 px-2 py-0.5 rounded border border-amber-200">
                              Dugaan: {report.suspectedDiseaseOrSyndrome}
                            </span>
                          </div>
                        </div>

                        {/* Narasi Tidak Terstruktur (Unstructured Data Block) */}
                        <div className="p-3 bg-slate-50 rounded-xl border border-slate-200/80 text-xs text-slate-700 leading-relaxed font-sans">
                          <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400 mb-1 flex items-center gap-1">
                            <MessageSquare className="w-3 h-3 text-amber-600" />
                            <span>Informasi Narasi Tidak Terstruktur (Rumor / Laporan Mentah):</span>
                          </div>
                          "{report.unstructuredDescription}"
                        </div>

                        {/* Metrics Affected */}
                        <div className="flex items-center flex-wrap gap-3 pt-1">
                          <div className="text-xs text-slate-700">
                            Terdampak:{' '}
                            <strong className="text-rose-700 font-black text-sm">
                              {report.affectedCount}
                            </strong>{' '}
                            orang
                          </div>
                          <div className="text-xs text-slate-700">
                            Dirawat di Fasyankes:{' '}
                            <strong className="text-amber-700 font-bold">
                              {report.hospitalizedCount}
                            </strong>
                          </div>
                          <div className="text-xs text-slate-700">
                            Meninggal:{' '}
                            <strong className={report.deathCount > 0 ? 'text-rose-700 font-black' : 'text-slate-600'}>
                              {report.deathCount}
                            </strong>
                          </div>
                          {report.reporterName && (
                            <div className="text-xs text-slate-500 ml-auto">
                              Pelapor: <strong className="text-slate-700">{report.reporterName}</strong>{' '}
                              {report.reporterContact && `(${report.reporterContact})`}
                            </div>
                          )}
                        </div>

                        {/* Verification Note if exists */}
                        {report.verificationNotes && (
                          <div className="p-2.5 rounded-lg bg-emerald-50/70 border border-emerald-200 text-xs text-emerald-950">
                            <div className="text-[10px] font-bold uppercase text-emerald-800 flex items-center gap-1 mb-0.5">
                              <CheckCircle2 className="w-3 h-3 text-emerald-600" />
                              <span>Hasil Verifikasi & Respon TGC ({report.verifiedBy || 'Petugas'}):</span>
                            </div>
                            <p>{report.verificationNotes}</p>
                            {report.actionTaken && (
                              <div className="mt-1 text-[11px] text-emerald-900 font-medium">
                                <strong>Tindakan Lapangan:</strong> {report.actionTaken}
                              </div>
                            )}
                          </div>
                        )}
                      </div>

                      {/* Action Buttons */}
                      <div className="flex lg:flex-col items-center gap-2 shrink-0 pt-2 lg:pt-0">
                        {!isReadOnly && (
                          <button
                            type="button"
                            onClick={() => handleOpenVerifyModal(report)}
                            className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-xs font-bold transition-colors shadow-2xs cursor-pointer"
                          >
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            <span>Verifikasi / Update</span>
                          </button>
                        )}

                        <button
                          type="button"
                          onClick={() => setSelectedEbsForDetail(report)}
                          className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-bold transition-colors border border-slate-200 cursor-pointer"
                        >
                          <Eye className="w-3.5 h-3.5 text-slate-600" />
                          <span>Detail</span>
                        </button>

                        {!isReadOnly && (
                          <button
                            type="button"
                            onClick={() => setPendingDeleteEbs(report)}
                            className="p-2 rounded-xl bg-slate-100 hover:bg-rose-50 text-slate-400 hover:text-rose-600 border border-slate-200 hover:border-rose-200 transition-colors cursor-pointer"
                            title="Hapus Laporan EBS ini"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>
      )}

      {/* ============================================================== */}
      {/* MODAL 1: TAMBAH LAPORAN EBS BARU (Informasi Tidak Terstruktur)  */}
      {/* ============================================================== */}
      {isAddEbsModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-xs p-4 overflow-y-auto">
          <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-2xl max-h-[90vh] overflow-y-auto">
            <div className="p-5 border-b border-slate-100 flex items-center justify-between sticky top-0 bg-white z-10">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-amber-100 text-amber-800 flex items-center justify-center font-bold">
                  <Radio className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-base font-black text-slate-900">
                    Catat Laporan Kejadian / Rumor Baru (EBS)
                  </h3>
                  <p className="text-xs text-slate-500">
                    Surveilans Berbasis Kejadian • Pengumpulan Informasi Tidak Terstruktur
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setIsAddEbsModalOpen(false)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleCreateEbs} className="p-5 space-y-4 text-xs">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Judul Sinyal / Rumor Kejadian <span className="text-rose-500">*</span>
                </label>
                <input
                  type="text"
                  required
                  placeholder="Contoh: Dugaan Keracunan Makanan Hajatan Aqiqah di Arateng"
                  value={newEbsForm.title}
                  onChange={(e) => setNewEbsForm({ ...newEbsForm, title: e.target.value })}
                  className="w-full p-2.5 rounded-xl border border-slate-300 focus:outline-none focus:ring-2 focus:ring-amber-500 font-medium"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Sumber Informasi <span className="text-rose-500">*</span>
                  </label>
                  <select
                    value={newEbsForm.sourceType}
                    onChange={(e) =>
                      setNewEbsForm({ ...newEbsForm, sourceType: e.target.value as EbsSourceType })
                    }
                    className="w-full p-2.5 rounded-xl border border-slate-300 focus:outline-none focus:ring-2 focus:ring-amber-500 bg-white"
                  >
                    <option value="Hotline / WhatsApp Surveilans">Hotline / WhatsApp Surveilans</option>
                    <option value="Masyarakat / Tokoh Warga">Masyarakat / Tokoh Warga</option>
                    <option value="Kader Kesehatan / Posyandu">Kader Kesehatan / Posyandu</option>
                    <option value="Media Sosial / Berita Online">Media Sosial / Berita Online</option>
                    <option value="Fasyankes Ad-Hoc / Bidan Desa">Fasyankes Ad-Hoc / Bidan Desa</option>
                    <option value="Tim Gerak Cepat (TGC)">Tim Gerak Cepat (TGC)</option>
                    <option value="Sekolah / Lintas Sektor">Sekolah / Lintas Sektor</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Rincian Sumber / Nama Pelapor
                  </label>
                  <input
                    type="text"
                    placeholder="Contoh: Laporan Tokoh Warga (Pak Kadus / Kader Posyandu)"
                    value={newEbsForm.sourceDetail}
                    onChange={(e) => setNewEbsForm({ ...newEbsForm, sourceDetail: e.target.value })}
                    className="w-full p-2.5 rounded-xl border border-slate-300 focus:outline-none focus:ring-2 focus:ring-amber-500 font-medium"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Kontak / Telepon Pelapor
                  </label>
                  <input
                    type="text"
                    placeholder="0812-xxxx-xxxx"
                    value={newEbsForm.reporterContact}
                    onChange={(e) => setNewEbsForm({ ...newEbsForm, reporterContact: e.target.value })}
                    className="w-full p-2.5 rounded-xl border border-slate-300 focus:outline-none focus:ring-2 focus:ring-amber-500"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Dugaan Penyakit / Sindrom
                  </label>
                  <input
                    type="text"
                    placeholder="Contoh: Keracunan Makanan / GHPR / Suspek Campak / Diare"
                    value={newEbsForm.suspectedDiseaseOrSyndrome}
                    onChange={(e) =>
                      setNewEbsForm({ ...newEbsForm, suspectedDiseaseOrSyndrome: e.target.value })
                    }
                    className="w-full p-2.5 rounded-xl border border-slate-300 focus:outline-none focus:ring-2 focus:ring-amber-500"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Wilayah / Desa <span className="text-rose-500">*</span>
                  </label>
                  <select
                    value={newEbsForm.village}
                    onChange={(e) => setNewEbsForm({ ...newEbsForm, village: e.target.value })}
                    className="w-full p-2.5 rounded-xl border border-slate-300 focus:outline-none focus:ring-2 focus:ring-amber-500 bg-white"
                  >
                    {masterVillages.map((v) => (
                      <option key={v.id} value={v.name}>
                        {v.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Titik Lokasi Spesifik
                  </label>
                  <input
                    type="text"
                    placeholder="RT / RW, Lingkungan, Dusun, atau Nama Tempat"
                    value={newEbsForm.locationDetail}
                    onChange={(e) => setNewEbsForm({ ...newEbsForm, locationDetail: e.target.value })}
                    className="w-full p-2.5 rounded-xl border border-slate-300 focus:outline-none focus:ring-2 focus:ring-amber-500"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Tanggal Terjadi Kejadian
                  </label>
                  <input
                    type="date"
                    value={newEbsForm.eventDate}
                    onChange={(e) => setNewEbsForm({ ...newEbsForm, eventDate: e.target.value })}
                    className="w-full p-2.5 rounded-xl border border-slate-300 focus:outline-none focus:ring-2 focus:ring-amber-500"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Tanggal Laporan Diterima
                  </label>
                  <input
                    type="date"
                    value={newEbsForm.reportDate}
                    onChange={(e) => setNewEbsForm({ ...newEbsForm, reportDate: e.target.value })}
                    className="w-full p-2.5 rounded-xl border border-slate-300 focus:outline-none focus:ring-2 focus:ring-amber-500"
                  />
                </div>
              </div>

              {/* Textarea Narasi Tidak Terstruktur */}
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Narasi Informasi Tidak Terstruktur (Deskripsi Bebas Kejadian / Rumor) <span className="text-rose-500">*</span>
                </label>
                <textarea
                  rows={4}
                  required
                  placeholder="Ceritakan detail informasi yang dilaporkan (kronologi, gejala, makanan/paparan yang dicurigai, situasi di masyarakat)..."
                  value={newEbsForm.unstructuredDescription}
                  onChange={(e) =>
                    setNewEbsForm({ ...newEbsForm, unstructuredDescription: e.target.value })
                  }
                  className="w-full p-3 rounded-xl border border-slate-300 focus:outline-none focus:ring-2 focus:ring-amber-500 leading-relaxed font-sans"
                />
              </div>

              {/* Dampak & Korban */}
              <div className="grid grid-cols-3 gap-3 p-3 bg-slate-50 rounded-xl border border-slate-200">
                <div>
                  <label className="block text-[11px] font-bold text-slate-700 mb-1">
                    Jumlah Terdampak
                  </label>
                  <input
                    type="number"
                    min="0"
                    value={newEbsForm.affectedCount}
                    onChange={(e) =>
                      setNewEbsForm({ ...newEbsForm, affectedCount: Number(e.target.value) })
                    }
                    className="w-full p-2 rounded-lg border border-slate-300 bg-white font-bold"
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-bold text-slate-700 mb-1">
                    Dirawat di RS/UGD
                  </label>
                  <input
                    type="number"
                    min="0"
                    value={newEbsForm.hospitalizedCount}
                    onChange={(e) =>
                      setNewEbsForm({ ...newEbsForm, hospitalizedCount: Number(e.target.value) })
                    }
                    className="w-full p-2 rounded-lg border border-slate-300 bg-white font-bold"
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-bold text-slate-700 mb-1">
                    Meninggal
                  </label>
                  <input
                    type="number"
                    min="0"
                    value={newEbsForm.deathCount}
                    onChange={(e) =>
                      setNewEbsForm({ ...newEbsForm, deathCount: Number(e.target.value) })
                    }
                    className="w-full p-2 rounded-lg border border-slate-300 bg-white font-bold text-rose-600"
                  />
                </div>
              </div>

              {/* Urgensi & Status Awal */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Tingkat Urgensi Respon
                  </label>
                  <select
                    value={newEbsForm.urgency}
                    onChange={(e) =>
                      setNewEbsForm({ ...newEbsForm, urgency: e.target.value as EbsUrgencyLevel })
                    }
                    className="w-full p-2.5 rounded-xl border border-slate-300 focus:outline-none focus:ring-2 focus:ring-amber-500 bg-white font-bold"
                  >
                    <option value="Kritis (<24 Jam)">Kritis (&lt;24 Jam) - Respon Darurat Segera</option>
                    <option value="Tinggi (1x24 Jam)">Tinggi (1x24 Jam) - Penyelidikan Cepat</option>
                    <option value="Sedang (2x24 Jam)">Sedang (2x24 Jam) - Verifikasi Terjadwal</option>
                    <option value="Rendah (Rutin)">Rendah (Rutin) - Pemantauan Biasa</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Status Verifikasi Awal
                  </label>
                  <select
                    value={newEbsForm.status}
                    onChange={(e) =>
                      setNewEbsForm({ ...newEbsForm, status: e.target.value as EbsVerificationStatus })
                    }
                    className="w-full p-2.5 rounded-xl border border-slate-300 focus:outline-none focus:ring-2 focus:ring-amber-500 bg-white font-bold"
                  >
                    <option value="Rumor Baru">Rumor Baru (Belum Dicek)</option>
                    <option value="Dalam Verifikasi">Dalam Verifikasi (Petugas Ditugaskan)</option>
                    <option value="Terverifikasi (Sinyal KLB)">Terverifikasi (Sinyal KLB Valid)</option>
                    <option value="Investigasi PE Lapangan">Investigasi PE Lapangan</option>
                  </select>
                </div>
              </div>

              <div className="pt-3 border-t border-slate-100 flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setIsAddEbsModalOpen(false)}
                  className="px-4 py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold transition-colors cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  className="px-5 py-2.5 rounded-xl bg-amber-600 hover:bg-amber-700 text-white font-black shadow-xs transition-colors cursor-pointer flex items-center gap-1.5"
                >
                  <Send className="w-4 h-4" />
                  <span>Simpan Laporan Kejadian EBS</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ============================================================== */}
      {/* MODAL 2: VERIFIKASI & UPDATE STATUS EBS                         */}
      {/* ============================================================== */}
      {selectedEbsForVerify && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-xs p-4 overflow-y-auto">
          <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-xl">
            <div className="p-5 border-b border-slate-100 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <div className="w-8 h-8 rounded-lg bg-amber-100 text-amber-800 flex items-center justify-center font-bold">
                  <CheckCircle2 className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="text-base font-black text-slate-900">
                    Verifikasi Sinyal & Tindak Lanjut EBS
                  </h3>
                  <p className="text-xs text-slate-500 font-mono">
                    ID: {selectedEbsForVerify.id}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setSelectedEbsForVerify(null)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-5 space-y-4 text-xs">
              <div className="p-3 bg-amber-50/60 rounded-xl border border-amber-200">
                <div className="font-black text-slate-900 text-sm">
                  {selectedEbsForVerify.title}
                </div>
                <div className="text-[11px] text-slate-600 mt-1">
                  Wilayah: <strong>{selectedEbsForVerify.village}</strong> • Terdampak:{' '}
                  <strong className="text-rose-700">{selectedEbsForVerify.affectedCount} orang</strong>
                </div>
                <div className="mt-2 text-slate-700 italic border-l-2 border-amber-400 pl-2">
                  "{selectedEbsForVerify.unstructuredDescription}"
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-800 mb-1">
                  Perbarui Status Verifikasi
                </label>
                <select
                  value={verifyStatus}
                  onChange={(e) => setVerifyStatus(e.target.value as EbsVerificationStatus)}
                  className="w-full p-2.5 rounded-xl border border-slate-300 font-bold bg-white text-slate-900 focus:outline-none focus:ring-2 focus:ring-amber-500"
                >
                  <option value="Rumor Baru">Rumor Baru (Perlu Ditindaklanjuti)</option>
                  <option value="Dalam Verifikasi">Dalam Verifikasi (Petugas Sedang Mengonfirmasi)</option>
                  <option value="Terverifikasi (Sinyal KLB)">Terverifikasi (Sinyal KLB Valid - Kirim TGC)</option>
                  <option value="Investigasi PE Lapangan">Investigasi PE Lapangan (Sedang Penyelidikan)</option>
                  <option value="Selesai / Terkendali">Selesai / Terkendali (Masalah Teratasi)</option>
                  <option value="Bukan KLB / Ditolak">Bukan KLB / Ditolak (Hoaks / Kejadian Biasa)</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-800 mb-1">
                  Catatan Verifikasi Lapangan (Hasil Konfirmasi Tim Surveilans)
                </label>
                <textarea
                  rows={3}
                  placeholder="Tuliskan temuan konfirmasi dokter, sanitarian, atau bidan desa..."
                  value={verifyNotes}
                  onChange={(e) => setVerifyNotes(e.target.value)}
                  className="w-full p-2.5 rounded-xl border border-slate-300 focus:outline-none focus:ring-2 focus:ring-amber-500 font-medium"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-800 mb-1">
                  Tindakan & Respon TGC (Tim Gerak Cepat)
                </label>
                <textarea
                  rows={2}
                  placeholder="Contoh: Pengambilan sampel makanan, tatalaksana rehidrasi di UGD, edukasi warga..."
                  value={verifyAction}
                  onChange={(e) => setVerifyAction(e.target.value)}
                  className="w-full p-2.5 rounded-xl border border-slate-300 focus:outline-none focus:ring-2 focus:ring-amber-500 font-medium"
                />
              </div>

              <div className="pt-3 border-t border-slate-100 flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setSelectedEbsForVerify(null)}
                  className="px-4 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold transition-colors cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="button"
                  onClick={handleSaveVerification}
                  className="px-5 py-2 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white font-black shadow-xs transition-colors cursor-pointer flex items-center gap-1.5"
                >
                  <Check className="w-4 h-4" />
                  <span>Simpan Verifikasi</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ============================================================== */}
      {/* MODAL 3: DETAIL LENGKAP LAPORAN EBS                            */}
      {/* ============================================================== */}
      {selectedEbsForDetail && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-xs p-4 overflow-y-auto">
          <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-xl">
            <div className="p-5 border-b border-slate-100 flex items-center justify-between">
              <div>
                <span className="text-[10px] font-bold uppercase tracking-wider text-amber-800 bg-amber-100 px-2 py-0.5 rounded">
                  EBS Detail Laporan
                </span>
                <h3 className="text-base font-black text-slate-900 mt-1">
                  {selectedEbsForDetail.title}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setSelectedEbsForDetail(null)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-5 space-y-3 text-xs">
              <div className="grid grid-cols-2 gap-2 p-3 bg-slate-50 rounded-xl border border-slate-200">
                <div>
                  <span className="text-slate-400 text-[11px]">ID Laporan:</span>
                  <div className="font-mono font-bold text-slate-800">{selectedEbsForDetail.id}</div>
                </div>
                <div>
                  <span className="text-slate-400 text-[11px]">Minggu Epidemiologi:</span>
                  <div className="font-bold text-slate-800">
                    W{selectedEbsForDetail.epiWeek} - {selectedEbsForDetail.year}
                  </div>
                </div>
                <div>
                  <span className="text-slate-400 text-[11px]">Tanggal Kejadian:</span>
                  <div className="font-bold text-slate-800">{selectedEbsForDetail.eventDate}</div>
                </div>
                <div>
                  <span className="text-slate-400 text-[11px]">Tanggal Lapor:</span>
                  <div className="font-bold text-slate-800">{selectedEbsForDetail.reportDate}</div>
                </div>
                <div>
                  <span className="text-slate-400 text-[11px]">Sumber:</span>
                  <div className="font-bold text-amber-900">{selectedEbsForDetail.sourceType}</div>
                </div>
                <div>
                  <span className="text-slate-400 text-[11px]">Dugaan Penyakit:</span>
                  <div className="font-bold text-slate-900">
                    {selectedEbsForDetail.suspectedDiseaseOrSyndrome}
                  </div>
                </div>
              </div>

              <div>
                <span className="text-[11px] font-bold text-slate-500 uppercase tracking-wider">
                  Informasi Tidak Terstruktur:
                </span>
                <p className="mt-1 p-3 rounded-xl bg-slate-50 border border-slate-200 text-slate-800 leading-relaxed font-sans">
                  "{selectedEbsForDetail.unstructuredDescription}"
                </p>
              </div>

              <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200">
                <span className="text-[11px] font-bold text-emerald-800 uppercase tracking-wider">
                  Status & Tindak Lanjut:
                </span>
                <div className="mt-1 font-bold text-emerald-950">
                  Status: {selectedEbsForDetail.status} (Urgensi: {selectedEbsForDetail.urgency})
                </div>
                {selectedEbsForDetail.verificationNotes && (
                  <p className="mt-1 text-slate-700">{selectedEbsForDetail.verificationNotes}</p>
                )}
                {selectedEbsForDetail.actionTaken && (
                  <p className="mt-1 text-slate-700">
                    <strong>Respon:</strong> {selectedEbsForDetail.actionTaken}
                  </p>
                )}
              </div>

              <div className="pt-2 flex justify-end">
                <button
                  type="button"
                  onClick={() => setSelectedEbsForDetail(null)}
                  className="px-4 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 font-bold transition-colors cursor-pointer"
                >
                  Tutup
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      <ConfirmActionModal
        isOpen={pendingDeleteEbs !== null}
        title="Hapus Laporan EBS"
        subtitle={pendingDeleteEbs ? `Minggu W${pendingDeleteEbs.epiWeek} - ${pendingDeleteEbs.year}` : undefined}
        message={
          <>
            Apakah Anda yakin ingin menghapus laporan kejadian/rumor EBS{' '}
            <strong>&ldquo;{pendingDeleteEbs?.title}&rdquo;</strong> secara permanen? Data yang
            dihapus tidak dapat dikembalikan.
          </>
        }
        confirmLabel="Ya, Hapus Laporan"
        tone="danger"
        onCancel={() => setPendingDeleteEbs(null)}
        onConfirm={() => {
          if (pendingDeleteEbs) {
            onDeleteEbsReport(pendingDeleteEbs.id);
          }
          setPendingDeleteEbs(null);
        }}
      />
    </div>
  );
};
