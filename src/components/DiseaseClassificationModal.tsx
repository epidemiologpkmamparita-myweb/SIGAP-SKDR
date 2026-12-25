import React, { useState, useMemo, useRef, useEffect } from 'react';
import {
  X,
  Search,
  BookOpen,
  AlertTriangle,
  Download,
  Upload,
  Info,
  CheckCircle2,
  FileSpreadsheet,
  Filter,
  MapPin,
  Building2,
  Clock,
  Users,
  ListFilter,
  Settings,
  Plus,
  Edit2,
  Trash2,
  RotateCcw,
  Sparkles,
  Save,
  Check,
  HelpCircle,
  FileText,
  BadgeAlert,
} from 'lucide-react';
import {
  DATA_SOURCES,
  OFFICIAL_AGE_GROUPS,
  OFFICIAL_GENDERS,
} from '../data/initialSkdrData';
import { generateSkdrExcelTemplate } from '../utils/excelTemplate';
import { DiseaseInfo, User } from '../types';
import { getFormalUnitName } from '../utils/puskesmasFormatter';
import {
  useMasterDiseases,
  addMasterDisease,
  updateMasterDisease,
  deleteMasterDisease,
  resetMasterDiseasesToDefault,
  exportMasterDiseasesJSON,
  importMasterDiseasesJSON,
} from '../utils/diseaseStorage';
import { useMasterVillages } from '../utils/villageStorage';

interface DiseaseClassificationModalProps {
  isOpen: boolean;
  onClose: () => void;
  onOpenUpload?: () => void;
  onOpenVillageManagement?: () => void;
  initialTab?: 'icd10' | 'reference' | 'manage';
  currentUser?: User;
}

export const DiseaseClassificationModal: React.FC<DiseaseClassificationModalProps> = ({
  isOpen,
  onClose,
  onOpenUpload,
  onOpenVillageManagement,
  initialTab = 'icd10',
  currentUser,
}) => {
  const masterDiseases = useMasterDiseases();
  const masterVillages = useMasterVillages();
  const isSuperAdmin = currentUser?.role === 'super_admin';
  const safeInitialTab = !isSuperAdmin && initialTab === 'manage' ? 'icd10' : initialTab;
  const [activeTab, setActiveTab] = useState<'icd10' | 'reference' | 'manage'>(safeInitialTab);

  // Sync initialTab when modal opens and block manage tab for non-super_admin
  useEffect(() => {
    if (isOpen && initialTab) {
      setActiveTab(!isSuperAdmin && initialTab === 'manage' ? 'icd10' : initialTab);
    }
  }, [isOpen, initialTab, isSuperAdmin]);

  useEffect(() => {
    if (!isSuperAdmin && activeTab === 'manage') {
      setActiveTab('icd10');
    }
  }, [isSuperAdmin, activeTab]);

  const [searchTerm, setSearchTerm] = useState('');
  const [filterZeroTolerance, setFilterZeroTolerance] = useState<'all' | 'zero' | 'threshold' | 'custom'>('all');

  // Form State for Adding / Editing Disease
  const [isFormOpen, setIsFormOpen] = useState(false);
  const [formMode, setFormMode] = useState<'add' | 'edit'>('add');
  const [editingTargetCode, setEditingTargetCode] = useState<string>('');

  const [formCode, setFormCode] = useState('');
  const [formName, setFormName] = useState('');
  const [formIcd10, setFormIcd10] = useState('');
  const [formIcd10Detail, setFormIcd10Detail] = useState('');
  const [formDescription, setFormDescription] = useState('');
  const [formAlertRule, setFormAlertRule] = useState('');
  const [formNotes, setFormNotes] = useState('');
  const [formIsZeroTolerance, setFormIsZeroTolerance] = useState(false);
  const [formError, setFormError] = useState('');

  // Confirmation Modals State
  const [confirmDeleteCode, setConfirmDeleteCode] = useState<string | null>(null);
  const [showResetConfirm, setShowResetConfirm] = useState(false);
  const [feedbackMessage, setFeedbackMessage] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  const fileInputRef = useRef<HTMLInputElement>(null);

  // Auto-hide feedback message
  useEffect(() => {
    if (feedbackMessage) {
      const timer = setTimeout(() => setFeedbackMessage(null), 4000);
      return () => clearTimeout(timer);
    }
  }, [feedbackMessage]);

  const filteredDiseases = useMemo(() => {
    return masterDiseases.filter((disease) => {
      const term = searchTerm.trim().toLowerCase();
      const termBase = term.split('.')[0];

      const matchesSearch =
        disease.name.toLowerCase().includes(term) ||
        disease.code.toLowerCase().includes(term) ||
        (disease.icd10 && disease.icd10.toLowerCase().includes(term)) ||
        (disease.icd10Detail && disease.icd10Detail.toLowerCase().includes(term)) ||
        // Aturan Desimal WHO 2010: Jika pengguna mencari sub-kode desimal (misal: A00.0, A00.1, A00.9), otomatis cocokkan dengan kode induk (A00)
        (Boolean(termBase) && termBase.length >= 3 && Boolean(disease.icd10) &&
          (disease.icd10 || '')
            .toLowerCase()
            .split(/[\s,]+/)
            .some((c) => c === termBase || term.startsWith(c + '.')));

      let matchesFilter = true;
      if (filterZeroTolerance === 'zero') {
        matchesFilter = !!disease.isZeroTolerance;
      } else if (filterZeroTolerance === 'threshold') {
        matchesFilter = !disease.isZeroTolerance;
      } else if (filterZeroTolerance === 'custom') {
        matchesFilter = !!disease.isCustom;
      }

      return matchesSearch && matchesFilter;
    });
  }, [masterDiseases, searchTerm, filterZeroTolerance]);

  if (!isOpen) return null;

  // Open Form for Adding New Disease
  const handleOpenAddForm = () => {
    if (!isSuperAdmin) return;
    setFormMode('add');
    setEditingTargetCode('');
    setFormCode('');
    setFormName('');
    setFormIcd10('');
    setFormIcd10Detail('');
    setFormDescription('Definisi kasus suspek atau terkonfirmasi berdasarkan pedoman surveilans SKDR.');
    setFormAlertRule('Peningkatan jumlah kasus melampaui Nilai Ambang Batas (NAB)');
    setFormNotes('');
    setFormIsZeroTolerance(false);
    setFormError('');
    setIsFormOpen(true);
  };

  // Open Form for Editing Existing Disease
  const handleOpenEditForm = (disease: DiseaseInfo) => {
    if (!isSuperAdmin) return;
    setFormMode('edit');
    setEditingTargetCode(disease.code);
    setFormCode(disease.code);
    setFormName(disease.name);
    setFormIcd10(disease.icd10 || '');
    setFormIcd10Detail(disease.icd10Detail || '');
    setFormDescription(disease.description || '');
    setFormAlertRule(disease.alertThresholdRule || '');
    setFormNotes(disease.notes || '');
    setFormIsZeroTolerance(!!disease.isZeroTolerance);
    setFormError('');
    setIsFormOpen(true);
  };

  // Submit Add or Edit
  const handleSubmitForm = (e: React.FormEvent) => {
    e.preventDefault();
    if (!isSuperAdmin) return;
    setFormError('');

    if (!formCode.trim()) {
      setFormError('Kode SKDR wajib diisi (contoh: AD, AE, atau B01).');
      return;
    }
    if (!formName.trim()) {
      setFormError('Nama Penyakit wajib diisi.');
      return;
    }

    if (formMode === 'add') {
      const result = addMasterDisease({
        code: formCode.trim().toUpperCase(),
        name: formName.trim(),
        icd10: formIcd10.trim(),
        icd10Detail: formIcd10Detail.trim(),
        description: formDescription.trim() || 'Definisi kasus surveilans SKDR.',
        unit: 'Kasus',
        alertThresholdRule: formAlertRule.trim() || (formIsZeroTolerance ? '>= 1 kasus (Zero Tolerance)' : 'Peningkatan melampaui ambang batas'),
        notes: formNotes.trim() || undefined,
        isZeroTolerance: formIsZeroTolerance,
      });

      if (!result.success) {
        setFormError(result.message);
        return;
      }
      setFeedbackMessage({ type: 'success', text: result.message });
      setIsFormOpen(false);
    } else {
      const result = updateMasterDisease(editingTargetCode, {
        code: formCode.trim().toUpperCase(),
        name: formName.trim(),
        icd10: formIcd10.trim(),
        icd10Detail: formIcd10Detail.trim(),
        description: formDescription.trim(),
        alertThresholdRule: formAlertRule.trim(),
        notes: formNotes.trim() || undefined,
        isZeroTolerance: formIsZeroTolerance,
      });

      if (!result.success) {
        setFormError(result.message);
        return;
      }
      setFeedbackMessage({ type: 'success', text: result.message });
      setIsFormOpen(false);
    }
  };

  // Handle Delete Confirmation
  const handleDeleteConfirm = () => {
    if (!isSuperAdmin || !confirmDeleteCode) return;
    const result = deleteMasterDisease(confirmDeleteCode);
    setConfirmDeleteCode(null);
    if (result.success) {
      setFeedbackMessage({ type: 'success', text: result.message });
    } else {
      setFeedbackMessage({ type: 'error', text: result.message });
    }
  };

  // Handle Reset to Default Kemenkes
  const handleResetConfirm = () => {
    if (!isSuperAdmin) return;
    resetMasterDiseasesToDefault();
    setShowResetConfirm(false);
    setFeedbackMessage({
      type: 'success',
      text: 'Master Data Penyakit pusat berhasil dikembalikan ke standar bawaan 24 Penyakit SKDR Kemenkes RI.',
    });
  };

  // Handle File Import
  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (!isSuperAdmin) return;
    const file = e.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = (event) => {
      const content = event.target?.result as string;
      const res = importMasterDiseasesJSON(content);
      if (res.success) {
        setFeedbackMessage({ type: 'success', text: res.message });
      } else {
        setFeedbackMessage({ type: 'error', text: res.message });
      }
    };
    reader.readAsText(file);
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
  };

  const customCount = masterDiseases.filter((d) => d.isCustom).length;

  return (
    <div
      id="disease-classification-modal-overlay"
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-xs p-3 sm:p-4 overflow-y-auto"
    >
      <div
        id="disease-classification-modal-container"
        className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-5xl max-h-[94vh] flex flex-col overflow-hidden animate-in fade-in zoom-in-95 duration-200"
      >
        {/* Header */}
        <div className="px-5 sm:px-6 py-4 bg-gradient-to-r from-emerald-800 via-teal-900 to-emerald-950 text-white flex items-center justify-between shadow-xs shrink-0">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-white/10 flex items-center justify-center border border-white/20 shrink-0">
              <BookOpen className="w-5 h-5 text-emerald-200" />
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-base sm:text-lg font-bold">
                  {isSuperAdmin
                    ? 'Katalog & Manajemen Master Penyakit SKDR'
                    : 'Katalog Penyakit SKDR & Padanan ICD-10'}
                </h2>
                <span className="px-2 py-0.5 rounded text-[11px] font-bold bg-emerald-700/80 text-emerald-100 border border-emerald-500/50">
                  Total: {masterDiseases.length} Penyakit
                </span>
                <span
                  className={`px-2 py-0.5 rounded text-[10px] font-extrabold uppercase tracking-wider ${
                    isSuperAdmin
                      ? 'bg-amber-400 text-amber-950'
                      : 'bg-sky-200 text-slate-900'
                  }`}
                >
                  {isSuperAdmin ? 'Master Pusat Dinkes' : 'Acuan Baca-Saja'}
                </span>
                {customCount > 0 && (
                  <span className="px-2 py-0.5 rounded text-[11px] font-bold bg-amber-500/90 text-amber-950 flex items-center gap-1 shadow-2xs">
                    <Sparkles className="w-3 h-3" />
                    {customCount} Diperbarui
                  </span>
                )}
              </div>
              <p className="text-xs text-emerald-200/90 mt-0.5">
                {isSuperAdmin
                  ? 'Perubahan oleh Admin Utama (Dinas Kesehatan) berlaku otomatis untuk seluruh unit bawahan'
                  : 'Standar penyakit dan kode ICD-10 dikelola terpusat oleh Dinas Kesehatan'}
              </p>
            </div>
          </div>
          <button
            id="close-disease-modal-btn"
            onClick={onClose}
            className="p-1.5 rounded-lg text-emerald-200 hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Tab Navigation */}
        <div className="flex items-center px-4 sm:px-6 bg-slate-100 border-b border-slate-200 gap-1 pt-2 overflow-x-auto no-scrollbar shrink-0">
          <button
            id="tab-icd10-btn"
            onClick={() => setActiveTab('icd10')}
            className={`py-2.5 px-3.5 sm:px-4 text-xs font-bold rounded-t-lg flex items-center gap-2 transition-all shrink-0 cursor-pointer ${
              activeTab === 'icd10'
                ? 'bg-white text-emerald-900 border-t-2 border-emerald-600 shadow-2xs'
                : 'text-slate-600 hover:text-slate-900 hover:bg-slate-200/60'
            }`}
          >
            <BookOpen className="w-4 h-4" />
            <span>Katalog & Padanan ICD-10</span>
            <span className="px-1.5 py-0.5 rounded-full text-[10px] bg-emerald-100 text-emerald-800 font-mono font-bold">
              {masterDiseases.length}
            </span>
          </button>

          {isSuperAdmin && (
            <button
              id="tab-manage-btn"
              onClick={() => setActiveTab('manage')}
              className={`py-2.5 px-3.5 sm:px-4 text-xs font-bold rounded-t-lg flex items-center gap-2 transition-all shrink-0 cursor-pointer ${
                activeTab === 'manage'
                  ? 'bg-white text-emerald-900 border-t-2 border-emerald-600 shadow-2xs'
                  : 'text-slate-600 hover:text-slate-900 hover:bg-slate-200/60'
              }`}
            >
              <Settings className="w-4 h-4 text-emerald-700" />
              <span>Kelola Master Data Penyakit & ICD-10</span>
              <span className="px-1.5 py-0.5 rounded-full text-[10px] bg-amber-100 text-amber-900 font-extrabold uppercase">
                Dinkes
              </span>
            </button>
          )}

          <button
            id="tab-reference-btn"
            onClick={() => setActiveTab('reference')}
            className={`py-2.5 px-3.5 sm:px-4 text-xs font-bold rounded-t-lg flex items-center gap-2 transition-all shrink-0 cursor-pointer ${
              activeTab === 'reference'
                ? 'bg-white text-emerald-900 border-t-2 border-emerald-600 shadow-2xs'
                : 'text-slate-600 hover:text-slate-900 hover:bg-slate-200/60'
            }`}
          >
            <ListFilter className="w-4 h-4" />
            <span>Referensi Baku (Wilayah, Umur, JK)</span>
          </button>
        </div>

        {/* Global Feedback Banner */}
        {feedbackMessage && (
          <div
            className={`px-6 py-2.5 flex items-center justify-between text-xs font-bold shrink-0 ${
              feedbackMessage.type === 'success'
                ? 'bg-emerald-600 text-white'
                : 'bg-rose-600 text-white'
            }`}
          >
            <div className="flex items-center gap-2">
              {feedbackMessage.type === 'success' ? (
                <CheckCircle2 className="w-4 h-4" />
              ) : (
                <AlertTriangle className="w-4 h-4" />
              )}
              <span>{feedbackMessage.text}</span>
            </div>
            <button
              onClick={() => setFeedbackMessage(null)}
              className="text-white hover:opacity-80 p-0.5"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        {/* TAB 1: Katalog Penyakit & ICD-10 */}
        {activeTab === 'icd10' && (
          <>
            {/* Toolbar: Search, Filters & Action Buttons */}
            <div className="p-3.5 sm:p-4 bg-slate-50 border-b border-slate-200 flex flex-col sm:flex-row items-center justify-between gap-3 shrink-0">
              <div className="flex flex-1 items-center gap-2 w-full sm:w-auto">
                <div className="relative flex-1">
                  <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    id="search-disease-input"
                    type="text"
                    placeholder="Cari kode SKDR (misal: A, C, Y, AA), nama penyakit, atau kode ICD-10..."
                    value={searchTerm}
                    onChange={(e) => setSearchTerm(e.target.value)}
                    className="w-full pl-9 pr-3 py-2 bg-white border border-slate-300 rounded-lg text-xs focus:ring-2 focus:ring-emerald-500 focus:border-emerald-500 outline-hidden font-medium"
                  />
                </div>

                <div className="flex items-center gap-1 bg-white p-1 rounded-lg border border-slate-200 text-xs">
                  <button
                    id="filter-all-btn"
                    onClick={() => setFilterZeroTolerance('all')}
                    className={`px-2.5 py-1 rounded text-xs font-semibold transition-colors cursor-pointer ${
                      filterZeroTolerance === 'all'
                        ? 'bg-emerald-800 text-white'
                        : 'text-slate-600 hover:bg-slate-100'
                    }`}
                  >
                    Semua ({masterDiseases.length})
                  </button>
                  <button
                    id="filter-zero-btn"
                    onClick={() => setFilterZeroTolerance('zero')}
                    className={`px-2.5 py-1 rounded text-xs font-semibold transition-colors cursor-pointer ${
                      filterZeroTolerance === 'zero'
                        ? 'bg-rose-700 text-white'
                        : 'text-rose-700 hover:bg-rose-50'
                    }`}
                  >
                    🚨 Zero Tolerance ({masterDiseases.filter((d) => d.isZeroTolerance).length})
                  </button>
                  <button
                    id="filter-threshold-btn"
                    onClick={() => setFilterZeroTolerance('threshold')}
                    className={`px-2.5 py-1 rounded text-xs font-semibold transition-colors cursor-pointer ${
                      filterZeroTolerance === 'threshold'
                        ? 'bg-amber-600 text-white'
                        : 'text-amber-800 hover:bg-amber-50'
                    }`}
                  >
                    Ambang NAB
                  </button>
                </div>
              </div>

              {/* Action buttons */}
              <div className="flex items-center gap-2 shrink-0 w-full sm:w-auto justify-end">
                {isSuperAdmin && (
                  <button
                    type="button"
                    onClick={handleOpenAddForm}
                    className="px-3 py-2 bg-emerald-700 hover:bg-emerald-800 text-white rounded-lg text-xs font-bold flex items-center gap-1.5 transition-colors shadow-xs cursor-pointer"
                    title="Tambah Jenis Penyakit Baru ke Master Data Pusat"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>+ Tambah Penyakit</span>
                  </button>
                )}
                <button
                  id="download-excel-template-from-modal"
                  onClick={() =>
                    generateSkdrExcelTemplate('Kasus Baru', {
                      unitName: getFormalUnitName(currentUser?.unit),
                      kecamatan: currentUser?.kecamatan,
                      kabupaten: currentUser?.kabupaten,
                      uploaderName: currentUser?.name,
                    })
                  }
                  className="px-3 py-2 bg-slate-700 hover:bg-slate-800 text-white rounded-lg text-xs font-bold flex items-center gap-1.5 transition-colors shadow-xs cursor-pointer"
                  title="Download Template Excel Input Data Kasus (16 Kolom)"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Template (.xlsx)</span>
                </button>
              </div>
            </div>

            {/* Informative Guidance Banner */}
            <div className="bg-emerald-50/80 border-b border-emerald-200 px-5 sm:px-6 py-2.5 text-xs text-emerald-950 flex items-start gap-2.5 shrink-0">
              <Info className="w-4 h-4 text-emerald-700 shrink-0 mt-0.5" />
              <div className="leading-relaxed">
                <strong className="text-emerald-900 font-bold">
                  Standar WHO ICD-10 Versi 2010 & Fleksibilitas Pembaruan SKDR:
                </strong>{' '}
                <span>
                  Kode 3 karakter (misal <code className="px-1 py-0.2 bg-white rounded border border-emerald-300 font-mono font-bold">A00</code>) otomatis mencakup seluruh desimal pertamanya (.0 s/d .9). Jika tahun depan terdapat perubahan nama penyakit atau revisi ICD-10 dari Kemenkes RI, klik tombol <strong>"Kelola Master Data"</strong> di atas atau tombol <strong>"Edit"</strong> di masing-masing kartu untuk mengubahnya secara mandiri!
                </span>
              </div>
            </div>

            {/* Disease List Cards */}
            <div className="flex-1 min-h-0 overflow-y-auto p-4 sm:p-6">
              <div className="space-y-3">
                {filteredDiseases.length === 0 ? (
                  <div className="text-center py-12 text-slate-500">
                    <BookOpen className="w-12 h-12 text-slate-300 mx-auto mb-3" />
                    <p className="font-semibold text-sm">Tidak ada penyakit yang sesuai dengan pencarian Anda.</p>
                    <p className="text-xs text-slate-400 mt-1">Coba gunakan kata kunci kode atau nama penyakit lain.</p>
                  </div>
                ) : (
                  filteredDiseases.map((disease) => (
                    <div
                      key={disease.code}
                      id={`disease-card-${disease.code}`}
                      className={`bg-white rounded-xl border p-4 transition-all ${
                        disease.isCustom
                          ? 'border-amber-300 bg-amber-50/20 shadow-2xs hover:border-amber-400'
                          : 'border-slate-200 hover:border-emerald-300 hover:shadow-xs'
                      }`}
                    >
                      <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                        <div className="flex items-start gap-3">
                          <div
                            className={`w-10 h-10 rounded-lg font-mono font-bold text-base flex items-center justify-center shrink-0 border shadow-2xs ${
                              disease.isZeroTolerance
                                ? 'bg-rose-100 text-rose-900 border-rose-200'
                                : 'bg-emerald-100 text-emerald-900 border-emerald-200'
                            }`}
                          >
                            {disease.code}
                          </div>
                          <div>
                            <div className="flex flex-wrap items-center gap-2">
                              <h3 className="font-bold text-slate-900 text-sm">{disease.name}</h3>
                              {disease.isZeroTolerance ? (
                                <span className="inline-flex items-center gap-1 px-2 py-0.5 bg-rose-100 text-rose-800 rounded-md text-[10px] font-bold border border-rose-200">
                                  🚨 Zero Tolerance (1 Kasus = Alert)
                                </span>
                              ) : (
                                <span className="inline-flex items-center gap-1 px-2 py-0.5 bg-amber-50 text-amber-800 rounded-md text-[10px] font-semibold border border-amber-200">
                                  Ambang Batas NAB
                                </span>
                              )}
                              <span className="font-mono text-[11px] font-bold bg-slate-100 text-slate-700 px-2 py-0.5 rounded border border-slate-200">
                                ICD-10: {disease.icd10 || '-'}
                              </span>
                              {disease.isCustom && (
                                <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-amber-100 text-amber-800 text-[10px] font-extrabold border border-amber-300">
                                  <Sparkles className="w-2.5 h-2.5" />
                                  Kustom
                                </span>
                              )}
                            </div>

                            <p className="text-xs text-slate-600 mt-1 leading-relaxed">{disease.description}</p>

                            {/* Detailed ICD-10 breakdown */}
                            {disease.icd10Detail && (
                              <div className="mt-2 text-[11px] bg-slate-50 p-2 rounded-lg border border-slate-200 text-slate-700 font-mono leading-relaxed">
                                <span className="font-sans font-semibold text-slate-800">Rincian Diagnosis ICD-10: </span>
                                {disease.icd10Detail}
                              </div>
                            )}

                            {/* Special Notes */}
                            {disease.notes && (
                              <div className="mt-2 text-[11px] bg-amber-50/80 p-2 rounded-lg border border-amber-200 text-amber-900 leading-relaxed font-medium flex items-start gap-1.5">
                                <span className="font-bold text-amber-700 shrink-0">⚠️ Catatan Khusus:</span>
                                <span>{disease.notes}</span>
                              </div>
                            )}
                          </div>
                        </div>

                        {/* Right side: Alert threshold and Quick Edit button */}
                        <div className="sm:text-right shrink-0 flex flex-col sm:items-end justify-between gap-2 bg-slate-50 sm:bg-transparent p-2.5 sm:p-0 rounded-lg sm:rounded-none border sm:border-0 border-slate-200">
                          <div>
                            <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block">
                              Kriteria Alert SKDR
                            </span>
                            <span className="text-xs font-semibold text-slate-800 block max-w-xs mt-0.5">
                              {disease.alertThresholdRule}
                            </span>
                          </div>
                          {isSuperAdmin && (
                            <button
                              type="button"
                              onClick={() => handleOpenEditForm(disease)}
                              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-300 text-xs font-bold transition-colors cursor-pointer self-start sm:self-auto"
                              title={`Edit nama atau ICD-10 ${disease.name} (Master Pusat)`}
                            >
                              <Edit2 className="w-3 h-3 text-emerald-700" />
                              <span>Edit Penyakit</span>
                            </button>
                          )}
                        </div>
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>
          </>
        )}

        {/* TAB 2: Kelola Master Data Penyakit & ICD-10 (KHUSUS ADMIN UTAMA DINAS KESEHATAN) */}
        {isSuperAdmin && activeTab === 'manage' && (
          <div className="flex-1 min-h-0 overflow-y-auto p-4 sm:p-6 space-y-5">
            {/* Banner Solusi Pasca Publish */}
            <div className="p-4 bg-gradient-to-r from-emerald-50 via-teal-50 to-blue-50 border border-emerald-200 rounded-xl text-xs space-y-2">
              <div className="flex items-start gap-2.5">
                <div className="w-7 h-7 rounded-lg bg-emerald-700 text-white flex items-center justify-center shrink-0 shadow-2xs mt-0.5">
                  <Sparkles className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="text-sm font-black text-emerald-950">
                    Master Penyakit Pusat — Dinas Kesehatan (Berlaku untuk Seluruh Unit)
                  </h3>
                  <p className="text-emerald-900 mt-1 leading-relaxed">
                    Jika sewaktu-waktu terdapat <strong>perubahan nama penyakit</strong>, <strong>penambahan penyakit baru</strong>, <strong>pengurangan penyakit</strong>, atau <strong>pembaruan kode ICD-10</strong> dari Kementerian Kesehatan RI, Admin Utama dapat langsung memperbaruinya di sini — termasuk saat berada di mode <strong>Semua Unit</strong>.
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-2.5 pt-1">
                <div className="bg-white/90 p-2.5 rounded-lg border border-emerald-200">
                  <div className="font-bold text-emerald-900 flex items-center gap-1.5 mb-0.5">
                    <span className="w-4 h-4 rounded-full bg-emerald-700 text-white flex items-center justify-center text-[10px]">1</span>
                    Tanpa Coding Ulang
                  </div>
                  <p className="text-[11px] text-slate-700">
                    Dinas Kesehatan langsung mengubah aturan penyakit atau kode ICD-10 tanpa menyentuh kode program.
                  </p>
                </div>
                <div className="bg-white/90 p-2.5 rounded-lg border border-emerald-200">
                  <div className="font-bold text-emerald-900 flex items-center gap-1.5 mb-0.5">
                    <span className="w-4 h-4 rounded-full bg-emerald-700 text-white flex items-center justify-center text-[10px]">2</span>
                    Sinkron ke Seluruh Fitur
                  </div>
                  <p className="text-[11px] text-slate-700">
                    Perubahan langsung berlaku otomatis di formulir input kasus, template Excel RME, tabel register, buletin mingguan, dan deteksi KLB.
                  </p>
                </div>
                <div className="bg-white/90 p-2.5 rounded-lg border border-emerald-200">
                  <div className="font-bold text-emerald-900 flex items-center gap-1.5 mb-0.5">
                    <span className="w-4 h-4 rounded-full bg-emerald-700 text-white flex items-center justify-center text-[10px]">3</span>
                    Backup & Reset Aman
                  </div>
                  <p className="text-[11px] text-slate-700">
                    Bisa diekspor ke file JSON sebagai cadangan tahunan, diimpor ke komputer lain, atau direset ke standar 24 penyakit Kemenkes.
                  </p>
                </div>
              </div>
            </div>

            {/* Management Action Bar */}
            <div className="flex flex-col sm:flex-row items-center justify-between gap-3 bg-slate-50 p-3 sm:p-4 rounded-xl border border-slate-200">
              <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto">
                <button
                  type="button"
                  onClick={handleOpenAddForm}
                  className="px-3.5 py-2 bg-emerald-700 hover:bg-emerald-800 text-white rounded-lg text-xs font-bold flex items-center gap-1.5 transition-colors shadow-xs cursor-pointer"
                >
                  <Plus className="w-4 h-4" />
                  <span>+ Tambah Penyakit Baru</span>
                </button>

                <button
                  type="button"
                  onClick={exportMasterDiseasesJSON}
                  className="px-3 py-2 bg-white hover:bg-slate-100 text-slate-800 border border-slate-300 rounded-lg text-xs font-bold flex items-center gap-1.5 transition-colors shadow-2xs cursor-pointer"
                  title="Ekspor daftar master penyakit ke berkas JSON untuk backup"
                >
                  <Download className="w-3.5 h-3.5 text-blue-700" />
                  <span>Ekspor Backup (.json)</span>
                </button>

                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="px-3 py-2 bg-white hover:bg-slate-100 text-slate-800 border border-slate-300 rounded-lg text-xs font-bold flex items-center gap-1.5 transition-colors shadow-2xs cursor-pointer"
                  title="Impor daftar master penyakit dari berkas JSON"
                >
                  <Upload className="w-3.5 h-3.5 text-purple-700" />
                  <span>Impor Konfigurasi (.json)</span>
                </button>
                <input
                  type="file"
                  ref={fileInputRef}
                  onChange={handleFileChange}
                  accept=".json,application/json"
                  className="hidden"
                />
              </div>

              <div className="flex items-center gap-2 w-full sm:w-auto justify-end">
                <button
                  type="button"
                  onClick={() => setShowResetConfirm(true)}
                  className="px-3 py-2 bg-amber-50 hover:bg-amber-100 text-amber-900 border border-amber-300 rounded-lg text-xs font-bold flex items-center gap-1.5 transition-colors cursor-pointer"
                  title="Kembalikan seluruh daftar penyakit ke standar 24 penyakit bawaan Kemenkes RI"
                >
                  <RotateCcw className="w-3.5 h-3.5 text-amber-700" />
                  <span>Reset ke Standar Kemenkes</span>
                </button>
              </div>
            </div>

            {/* Filter Tabs & Search */}
            <div className="flex flex-col sm:flex-row items-center justify-between gap-3">
              <div className="relative flex-1 w-full">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  placeholder="Cari kode SKDR, nama penyakit, atau kode ICD-10 yang ingin diedit..."
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  className="w-full pl-9 pr-3 py-2 bg-white border border-slate-300 rounded-lg text-xs focus:ring-2 focus:ring-emerald-500 outline-hidden font-medium"
                />
              </div>

              <div className="flex items-center gap-1 bg-white p-1 rounded-lg border border-slate-200 text-xs shrink-0">
                <button
                  onClick={() => setFilterZeroTolerance('all')}
                  className={`px-2.5 py-1 rounded text-xs font-semibold transition-colors cursor-pointer ${
                    filterZeroTolerance === 'all' ? 'bg-emerald-800 text-white' : 'text-slate-600 hover:bg-slate-100'
                  }`}
                >
                  Semua ({masterDiseases.length})
                </button>
                <button
                  onClick={() => setFilterZeroTolerance('custom')}
                  className={`px-2.5 py-1 rounded text-xs font-semibold transition-colors cursor-pointer ${
                    filterZeroTolerance === 'custom' ? 'bg-amber-600 text-white' : 'text-amber-800 hover:bg-amber-50'
                  }`}
                >
                  Diperbarui ({customCount})
                </button>
                <button
                  onClick={() => setFilterZeroTolerance('zero')}
                  className={`px-2.5 py-1 rounded text-xs font-semibold transition-colors cursor-pointer ${
                    filterZeroTolerance === 'zero' ? 'bg-rose-700 text-white' : 'text-rose-700 hover:bg-rose-50'
                  }`}
                >
                  Zero Tolerance
                </button>
              </div>
            </div>

            {/* Master Data Table */}
            <div className="bg-white rounded-xl border border-slate-200 overflow-hidden shadow-2xs">
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="bg-slate-100 border-b border-slate-200 text-slate-700 font-bold">
                      <th className="py-3 px-3 w-16 text-center">Kode</th>
                      <th className="py-3 px-4">Nama Penyakit Potensial KLB</th>
                      <th className="py-3 px-3">Kode ICD-10</th>
                      <th className="py-3 px-4">Ambang Batas / Kriteria Alert</th>
                      <th className="py-3 px-3 text-center">Tipe Respon</th>
                      <th className="py-3 px-3 text-center">Status</th>
                      <th className="py-3 px-3 text-center w-28">Aksi</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200">
                    {filteredDiseases.length === 0 ? (
                      <tr>
                        <td colSpan={7} className="py-8 text-center text-slate-500">
                          Tidak ditemukan data penyakit yang sesuai.
                        </td>
                      </tr>
                    ) : (
                      filteredDiseases.map((d) => (
                        <tr key={d.code} className="hover:bg-slate-50/80 transition-colors">
                          <td className="py-3 px-3 text-center">
                            <span className="inline-block px-2 py-1 rounded bg-slate-100 text-slate-800 font-mono font-bold text-xs border border-slate-300">
                              {d.code}
                            </span>
                          </td>
                          <td className="py-3 px-4">
                            <div className="font-bold text-slate-900 text-xs">{d.name}</div>
                            {d.description && (
                              <div className="text-[11px] text-slate-500 line-clamp-1 mt-0.5" title={d.description}>
                                {d.description}
                              </div>
                            )}
                          </td>
                          <td className="py-3 px-3">
                            <span className="font-mono font-bold text-emerald-800 bg-emerald-50 px-2 py-0.5 rounded border border-emerald-200 text-[11px]">
                              {d.icd10 || '-'}
                            </span>
                          </td>
                          <td className="py-3 px-4 text-slate-700 text-[11px]">
                            {d.alertThresholdRule}
                          </td>
                          <td className="py-3 px-3 text-center">
                            {d.isZeroTolerance ? (
                              <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-rose-100 text-rose-800 border border-rose-200">
                                🚨 1 Kasus (Zero)
                              </span>
                            ) : (
                              <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-amber-100 text-amber-800 border border-amber-200">
                                Ambang NAB
                              </span>
                            )}
                          </td>
                          <td className="py-3 px-3 text-center">
                            {d.isCustom ? (
                              <span className="px-2 py-0.5 rounded text-[10px] font-extrabold bg-amber-100 text-amber-900 border border-amber-300">
                                Diperbarui
                              </span>
                            ) : (
                              <span className="px-2 py-0.5 rounded text-[10px] font-medium bg-slate-100 text-slate-600">
                                Baku Kemenkes
                              </span>
                            )}
                          </td>
                          <td className="py-3 px-3 text-center">
                            <div className="flex items-center justify-center gap-1.5">
                              <button
                                type="button"
                                onClick={() => handleOpenEditForm(d)}
                                className="p-1.5 rounded-lg bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-300 transition-colors cursor-pointer"
                                title={`Edit ${d.name}`}
                              >
                                <Edit2 className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteCode(d.code)}
                                className="p-1.5 rounded-lg bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-300 transition-colors cursor-pointer"
                                title={`Hapus ${d.name}`}
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}

        {/* TAB 3: Referensi Baku Surveilans */}
        {activeTab === 'reference' && (
          <div className="flex-1 min-h-0 overflow-y-auto p-4 sm:p-6 space-y-6">
            <div className="p-4 bg-teal-50 border border-teal-200 rounded-xl text-xs text-teal-950 flex items-start gap-3">
              <CheckCircle2 className="w-5 h-5 text-teal-700 shrink-0 mt-0.5" />
              <div>
                <strong className="text-teal-900 text-sm">Referensi Baku Terverifikasi & Sinkron</strong>
                <p className="mt-0.5 text-teal-800 leading-relaxed">
                  Data berikut merupakan acuan baku yang telah diselaraskan dengan data referensi {getFormalUnitName(currentUser?.unit)}. Seluruh formulir entri, sinkronisasi data, dan template berkas Excel 16 kolom menggunakan standar terpadu ini.
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
              {/* 1. Referensi Wilayah Kerja */}
              <div className="bg-white rounded-xl border border-slate-200 overflow-hidden shadow-2xs">
                <div className="px-4 py-3 bg-slate-50 border-b border-slate-200 flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <MapPin className="w-4 h-4 text-emerald-700" />
                    <h3 className="text-xs font-bold text-slate-900 uppercase tracking-wide">
                      1. Referensi Wilayah Kerja ({masterVillages.length} Wilayah)
                    </h3>
                  </div>
                  {onOpenVillageManagement ? (
                    <button
                      type="button"
                      onClick={() => {
                        onClose();
                        onOpenVillageManagement();
                      }}
                      className="text-[11px] font-bold text-emerald-700 hover:text-emerald-900 hover:underline flex items-center gap-1 cursor-pointer"
                    >
                      <span>Kelola Wilayah &raquo;</span>
                    </button>
                  ) : (
                    <span className="text-[11px] font-bold text-slate-500">
                      {currentUser?.kecamatan ? `Kec. ${currentUser.kecamatan}` : 'Wilayah Kerja'}
                    </span>
                  )}
                </div>
                <div className="p-3">
                  <div className="divide-y divide-slate-100 text-xs max-h-72 overflow-y-auto">
                    {masterVillages.map((v, idx) => (
                      <div key={v.id} className="py-2 px-1.5 flex items-center justify-between hover:bg-slate-50 rounded">
                        <div className="flex items-center gap-2">
                          <span className="w-5 h-5 rounded-full bg-slate-100 text-slate-700 font-mono text-[11px] flex items-center justify-center font-bold">
                            {idx + 1}
                          </span>
                          <span className="font-semibold text-slate-900">{v.name}</span>
                          {v.isCustom && (
                            <span className="text-[9px] font-bold px-1 rounded bg-amber-100 text-amber-800">
                              Kustom
                            </span>
                          )}
                        </div>
                        <span
                          className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                            v.type === 'Kelurahan'
                              ? 'bg-blue-100 text-blue-800'
                              : v.type === 'Desa'
                              ? 'bg-emerald-100 text-emerald-800'
                              : 'bg-amber-100 text-amber-800'
                          }`}
                        >
                          {v.type}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              </div>

              {/* 2. Referensi Sumber Data */}
              <div className="bg-white rounded-xl border border-slate-200 overflow-hidden shadow-2xs">
                <div className="px-4 py-3 bg-slate-50 border-b border-slate-200 flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <Building2 className="w-4 h-4 text-blue-700" />
                    <h3 className="text-xs font-bold text-slate-900 uppercase tracking-wide">
                      2. Referensi Sumber Data ({DATA_SOURCES.length} Unit)
                    </h3>
                  </div>
                  <span className="text-[11px] font-bold text-slate-500">Unit Pelapor</span>
                </div>
                <div className="p-3">
                  <div className="divide-y divide-slate-100 text-xs">
                    {DATA_SOURCES.map((source, idx) => (
                      <div key={source} className="py-2 px-1.5 flex items-center justify-between hover:bg-slate-50 rounded">
                        <div className="flex items-center gap-2">
                          <span className="w-5 h-5 rounded-full bg-slate-100 text-slate-700 font-mono text-[11px] flex items-center justify-center font-bold">
                            {idx + 1}
                          </span>
                          <span className="font-semibold text-slate-900">{source}</span>
                        </div>
                        <span className="text-[10px] font-medium text-slate-500 bg-slate-100 px-2 py-0.5 rounded">
                          {source.includes('RME')
                            ? 'Elektronik'
                            : source.includes('RS')
                            ? 'Rujukan / RS'
                            : source.includes('Manual')
                            ? 'Internal Manual'
                            : source.includes('Surveilans')
                            ? 'Surveilans Aktif'
                            : 'Fasilitas Mitra'}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              </div>

              {/* 3. Referensi Kelompok Umur */}
              <div className="bg-white rounded-xl border border-slate-200 overflow-hidden shadow-2xs">
                <div className="px-4 py-3 bg-slate-50 border-b border-slate-200 flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <Clock className="w-4 h-4 text-purple-700" />
                    <h3 className="text-xs font-bold text-slate-900 uppercase tracking-wide">
                      3. Referensi Kelompok Umur (12 Kategori)
                    </h3>
                  </div>
                  <span className="text-[11px] font-bold text-slate-500">Standar SKDR</span>
                </div>
                <div className="p-3">
                  <div className="grid grid-cols-2 gap-2 text-xs">
                    {OFFICIAL_AGE_GROUPS.map((grp, idx) => (
                      <div
                        key={grp}
                        className="p-2 rounded bg-slate-50 border border-slate-100 flex items-center gap-2"
                      >
                        <span className="w-5 h-5 rounded-full bg-purple-100 text-purple-800 font-mono text-[10px] flex items-center justify-center font-bold shrink-0">
                          {idx + 1}
                        </span>
                        <span className="font-mono font-bold text-slate-800 text-[11px]">{grp}</span>
                      </div>
                    ))}
                  </div>
                </div>
              </div>

              {/* 4. Referensi Jenis Kelamin */}
              <div className="bg-white rounded-xl border border-slate-200 overflow-hidden shadow-2xs">
                <div className="px-4 py-3 bg-slate-50 border-b border-slate-200 flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <Users className="w-4 h-4 text-rose-700" />
                    <h3 className="text-xs font-bold text-slate-900 uppercase tracking-wide">
                      4. Referensi Jenis Kelamin
                    </h3>
                  </div>
                  <span className="text-[11px] font-bold text-slate-500">2 Kategori</span>
                </div>
                <div className="p-4 space-y-3">
                  <div className="p-3 rounded-lg border border-blue-200 bg-blue-50/50 flex items-center justify-between">
                    <div>
                      <div className="text-xs font-bold text-blue-900">Laki-laki (L)</div>
                      <div className="text-[11px] text-blue-700 mt-0.5">Diterima kode: "L", "Laki-laki", "Pria"</div>
                    </div>
                    <span className="px-2.5 py-1 rounded bg-blue-600 text-white font-mono font-bold text-xs">
                      L
                    </span>
                  </div>
                  <div className="p-3 rounded-lg border border-pink-200 bg-pink-50/50 flex items-center justify-between">
                    <div>
                      <div className="text-xs font-bold text-pink-900">Perempuan (P)</div>
                      <div className="text-[11px] text-pink-700 mt-0.5">Diterima kode: "P", "Perempuan", "Wanita"</div>
                    </div>
                    <span className="px-2.5 py-1 rounded bg-pink-600 text-white font-mono font-bold text-xs">
                      P
                    </span>
                  </div>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Footer */}
        <div className="px-5 sm:px-6 py-3.5 bg-slate-100 border-t border-slate-200 flex flex-col sm:flex-row items-center justify-between gap-2 text-xs text-slate-600">
          <div>
            Menampilkan <strong>{filteredDiseases.length}</strong> dari total <strong>{masterDiseases.length}</strong> penyakit SKDR terdaftar.
          </div>
          <div className="flex items-center gap-2">
            <button
              id="close-disease-modal-footer-btn"
              onClick={onClose}
              className="px-4 py-2 bg-white border border-slate-300 rounded-lg text-slate-700 hover:bg-slate-50 font-bold transition-colors cursor-pointer"
            >
              Tutup
            </button>
            <button
              id="download-excel-template-footer-btn"
              onClick={() =>
                generateSkdrExcelTemplate('all', {
                  unitName: getFormalUnitName(currentUser?.unit),
                  kecamatan: currentUser?.kecamatan,
                  kabupaten: currentUser?.kabupaten,
                  uploaderName: currentUser?.name,
                })
              }
              className="px-4 py-2 bg-emerald-700 hover:bg-emerald-800 text-white rounded-lg font-bold flex items-center gap-1.5 transition-colors shadow-xs cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Download Template Excel (16 Kolom)</span>
            </button>
          </div>
        </div>
      </div>

      {/* MODAL FORM: Tambah / Edit Penyakit */}
      {isFormOpen && (
        <div className="fixed inset-0 z-60 flex items-center justify-center bg-slate-950/70 p-3 sm:p-4 overflow-y-auto">
          <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-2xl overflow-hidden animate-in fade-in zoom-in-95 duration-150">
            <div className="px-6 py-4 bg-emerald-900 text-white flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-lg bg-emerald-800 flex items-center justify-center">
                  {formMode === 'add' ? <Plus className="w-4 h-4 text-emerald-200" /> : <Edit2 className="w-4 h-4 text-emerald-200" />}
                </div>
                <div>
                  <h3 className="font-bold text-base">
                    {formMode === 'add' ? 'Tambah Jenis Penyakit Baru SKDR' : `Edit Penyakit: ${editingTargetCode}`}
                  </h3>
                  <p className="text-xs text-emerald-200">
                    Konfigurasi tersimpan otomatis ke database aplikasi (sinkron runtime)
                  </p>
                </div>
              </div>
              <button
                onClick={() => setIsFormOpen(false)}
                className="text-emerald-200 hover:text-white p-1"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSubmitForm} className="p-5 sm:p-6 space-y-4">
              {formError && (
                <div className="p-3 bg-rose-50 border border-rose-300 rounded-xl text-rose-800 text-xs font-semibold flex items-center gap-2">
                  <AlertTriangle className="w-4 h-4 shrink-0 text-rose-600" />
                  <span>{formError}</span>
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Kode SKDR <span className="text-rose-500">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    disabled={formMode === 'edit'}
                    placeholder="Misal: AD, AE, dll"
                    value={formCode}
                    onChange={(e) => setFormCode(e.target.value.toUpperCase())}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs font-mono font-bold focus:ring-2 focus:ring-emerald-500 outline-hidden uppercase bg-white disabled:bg-slate-100"
                  />
                  <span className="text-[10px] text-slate-400">Kode unik sistem SKDR</span>
                </div>

                <div className="sm:col-span-2">
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Nama Penyakit Potensial KLB <span className="text-rose-500">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="Misal: Suspek Mpox (Monkeypox), Diare Akut..."
                    value={formName}
                    onChange={(e) => setFormName(e.target.value)}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs font-semibold focus:ring-2 focus:ring-emerald-500 outline-hidden bg-white"
                  />
                  <span className="text-[10px] text-slate-400">Nama resmi sesuai nomenklatur Kemenkes</span>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Kode ICD-10 Utama
                  </label>
                  <input
                    type="text"
                    placeholder="Contoh: A90, A91, B04, J09, A00"
                    value={formIcd10}
                    onChange={(e) => setFormIcd10(e.target.value)}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs font-mono focus:ring-2 focus:ring-emerald-500 outline-hidden bg-white"
                  />
                  <span className="text-[10px] text-emerald-800 font-medium block mt-1 leading-normal">
                    💡 <strong>Aturan Desimal WHO:</strong> Kode tanpa desimal (misal <code>A00</code>) otomatis mencakup seluruh desimal pertamanya (<code>A00.0</code>, <code>A00.1</code>, s/d <code>A00.9</code>). Pisahkan dengan koma jika lebih dari satu.
                  </span>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Kriteria Respon / Ambang Batas Alert
                  </label>
                  <input
                    type="text"
                    placeholder="Misal: >= 1 kasus (Zero Tolerance) / Peningkatan 2x lipat"
                    value={formAlertRule}
                    onChange={(e) => setFormAlertRule(e.target.value)}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs focus:ring-2 focus:ring-emerald-500 outline-hidden bg-white"
                  />
                  <span className="text-[10px] text-slate-400">Aturan pemicu sinyal EWS</span>
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Rincian Diagnosis ICD-10 (WHO 2010 Breakdown)
                </label>
                <textarea
                  rows={2}
                  placeholder="Misal: B04 (Monkeypox infection); Z20.8 (Contact with and exposure to other communicable diseases)"
                  value={formIcd10Detail}
                  onChange={(e) => setFormIcd10Detail(e.target.value)}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs font-mono focus:ring-2 focus:ring-emerald-500 outline-hidden bg-white resize-none"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Definisi Operasional Kasus
                </label>
                <textarea
                  rows={2}
                  placeholder="Gejala klinis, kriteria suspek atau konfirmasi laboratorium..."
                  value={formDescription}
                  onChange={(e) => setFormDescription(e.target.value)}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs focus:ring-2 focus:ring-emerald-500 outline-hidden bg-white resize-none"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Catatan Khusus / Pertanyaan Investigasi Lapangan (Opsional)
                </label>
                <input
                  type="text"
                  placeholder="Misal: Tanyakan riwayat kontak dengan hewan sakit atau riwayat perjalanan luar kota"
                  value={formNotes}
                  onChange={(e) => setFormNotes(e.target.value)}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs focus:ring-2 focus:ring-emerald-500 outline-hidden bg-white"
                />
              </div>

              {/* Zero Tolerance Checkbox */}
              <div className="p-3 bg-rose-50/70 border border-rose-200 rounded-xl flex items-start gap-3">
                <input
                  type="checkbox"
                  id="zero-tolerance-checkbox"
                  checked={formIsZeroTolerance}
                  onChange={(e) => {
                    const checked = e.target.checked;
                    setFormIsZeroTolerance(checked);
                    if (checked && !formAlertRule) {
                      setFormAlertRule('>= 1 kasus (Zero Tolerance Kedaruratan KLB)');
                    }
                  }}
                  className="mt-0.5 w-4 h-4 text-rose-600 rounded border-slate-300 focus:ring-rose-500 cursor-pointer"
                />
                <label htmlFor="zero-tolerance-checkbox" className="text-xs cursor-pointer select-none">
                  <div className="font-bold text-rose-900 flex items-center gap-1.5">
                    <BadgeAlert className="w-3.5 h-3.5 text-rose-600" />
                    Kategori Zero Tolerance (1 Kasus Langsung Sinyal Alert KLB)
                  </div>
                  <p className="text-[11px] text-rose-700 mt-0.5">
                    Centang jika penyakit ini berpotensi wabah darurat tinggi (seperti AFP, Difteri, Antraks, Kolera, Campak, Flu Burung, GHPR/Rabies). Penemuan 1 kasus akan memicu notifikasi siaga merah & respon PE &lt; 24 jam.
                  </p>
                </label>
              </div>

              <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-200">
                <button
                  type="button"
                  onClick={() => setIsFormOpen(false)}
                  className="px-4 py-2 border border-slate-300 text-slate-700 rounded-lg text-xs font-bold hover:bg-slate-50 transition-colors cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 bg-emerald-700 hover:bg-emerald-800 text-white rounded-lg text-xs font-bold flex items-center gap-1.5 transition-colors shadow-xs cursor-pointer"
                >
                  <Save className="w-4 h-4" />
                  <span>{formMode === 'add' ? 'Simpan Penyakit Baru' : 'Simpan Perubahan'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* CONFIRMATION MODAL: Hapus Penyakit */}
      {confirmDeleteCode && (
        <div className="fixed inset-0 z-70 flex items-center justify-center bg-slate-950/70 p-4">
          <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 max-w-md w-full p-5 space-y-4 animate-in fade-in zoom-in-95 duration-150">
            <div className="flex items-center gap-3 text-rose-700">
              <div className="w-10 h-10 rounded-xl bg-rose-100 flex items-center justify-center shrink-0">
                <Trash2 className="w-5 h-5 text-rose-600" />
              </div>
              <div>
                <h3 className="font-bold text-base text-slate-900">Konfirmasi Hapus Penyakit</h3>
                <p className="text-xs text-slate-500">Kode SKDR: {confirmDeleteCode}</p>
              </div>
            </div>
            <p className="text-xs text-slate-700 leading-relaxed">
              Apakah Anda yakin ingin menghapus penyakit dengan kode <strong>{confirmDeleteCode}</strong> dari Master Data SKDR? Penyakit ini tidak akan muncul lagi pada formulir entri kasus dan template unduhan baru.
            </p>
            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setConfirmDeleteCode(null)}
                className="px-4 py-2 border border-slate-300 text-slate-700 rounded-lg text-xs font-bold hover:bg-slate-50 cursor-pointer"
              >
                Batal
              </button>
              <button
                type="button"
                onClick={handleDeleteConfirm}
                className="px-4 py-2 bg-rose-700 hover:bg-rose-800 text-white rounded-lg text-xs font-bold flex items-center gap-1.5 cursor-pointer shadow-xs"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>Ya, Hapus Penyakit</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* CONFIRMATION MODAL: Reset ke Standar Kemenkes */}
      {showResetConfirm && (
        <div className="fixed inset-0 z-70 flex items-center justify-center bg-slate-950/70 p-4">
          <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 max-w-md w-full p-5 space-y-4 animate-in fade-in zoom-in-95 duration-150">
            <div className="flex items-center gap-3 text-amber-700">
              <div className="w-10 h-10 rounded-xl bg-amber-100 flex items-center justify-center shrink-0">
                <RotateCcw className="w-5 h-5 text-amber-600" />
              </div>
              <div>
                <h3 className="font-bold text-base text-slate-900">Reset ke Standar Kemenkes RI</h3>
                <p className="text-xs text-slate-500">24 Penyakit Resmi SKDR</p>
              </div>
            </div>
            <p className="text-xs text-slate-700 leading-relaxed">
              Tindakan ini akan mengembalikan seluruh daftar master penyakit ke format baku resmi 24 Penyakit Potensial KLB SKDR Kemenkes RI (Kode A s/d Z, AA s/d AC). Semua penambahan kustom akan dihapus.
            </p>
            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setShowResetConfirm(false)}
                className="px-4 py-2 border border-slate-300 text-slate-700 rounded-lg text-xs font-bold hover:bg-slate-50 cursor-pointer"
              >
                Batal
              </button>
              <button
                type="button"
                onClick={handleResetConfirm}
                className="px-4 py-2 bg-amber-600 hover:bg-amber-700 text-white rounded-lg text-xs font-bold flex items-center gap-1.5 cursor-pointer shadow-xs"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Ya, Reset Sekarang</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
