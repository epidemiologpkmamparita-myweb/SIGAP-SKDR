import React, { useState, useRef, useMemo, useEffect } from 'react';
import {
  X,
  UploadCloud,
  FileSpreadsheet,
  Download,
  CheckCircle2,
  AlertCircle,
  AlertTriangle,
  Clock,
  Database,
  FileCheck,
  Calendar,
  ChevronLeft,
  ChevronRight,
  Filter,
  Layers,
} from 'lucide-react';
import { SkdrCase, UploadLog, User } from '../types';
import { generateSkdrExcelTemplate, parseAndValidateExcel, ParsedCaseRow, TEMPLATE_16_COLUMNS } from '../utils/excelTemplate';
import {
  buildCaseAlertMap,
  buildCasePeriodMap,
  extractPeriodsFromCases,
  formatUploadLogPeriods,
  formatUploadLogPeriodsLong,
  resolveUploadLogAlertInfo,
  resolveUploadLogPeriods,
} from '../utils/uploadLogPeriod';
import { CURRENT_EPI_WEEK, CURRENT_YEAR } from '../data/initialSkdrData';
import {
  findMatchingCase,
  formatAgeGroupWithCode,
  formatWitaTimestamp,
  getCaseCategory,
  getEpiWeekDetails,
  getMonthFromDate,
  getQuarterFromMonth,
  isSamePatientCase,
  mergeCaseWithPromotion,
} from '../utils/epidemiology';
import { getFormalUnitName } from '../utils/puskesmasFormatter';

interface ExcelUploadModalProps {
  isOpen: boolean;
  onClose: () => void;
  onImportCases: (importedCases: SkdrCase[], log: UploadLog, promotedCases?: SkdrCase[]) => void;
  currentUser: User;
  uploadLogs: UploadLog[];
  existingCases?: SkdrCase[];
  defaultWeek?: number;
  defaultCategory?: 'auto' | 'Kasus Baru' | 'Kasus Alert';
}

export const ExcelUploadModal: React.FC<ExcelUploadModalProps> = ({
  isOpen,
  onClose,
  onImportCases,
  currentUser,
  uploadLogs,
  existingCases = [],
  defaultWeek,
  defaultCategory,
}) => {
  const [activeTab, setActiveTab] = useState<'upload' | 'history'>('upload');
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [rawParsedResults, setRawParsedResults] = useState<ParsedCaseRow[]>([]);
  const [isProcessing, setIsProcessing] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Pilihan Minggu Target yang Diunggah (default 'filter' agar tanggal pasien dan minggu selalu sinkron)
  const [selectedTargetWeek, setSelectedTargetWeek] = useState<number | 'auto'>('auto');
  const [weekStrategy, setWeekStrategy] = useState<'assign' | 'filter'>('filter');
  // Pilihan Jenis Data IBS yang Diunggah
  const [categoryMode, setCategoryMode] = useState<'auto' | 'Kasus Baru' | 'Kasus Alert'>('auto');
  const skipDuplicates = true;
  const [uploadError, setUploadError] = useState<string | null>(null);

  useEffect(() => {
    if (isOpen) {
      if (defaultWeek && typeof defaultWeek === 'number' && defaultWeek >= 1 && defaultWeek <= 53) {
        setSelectedTargetWeek(defaultWeek);
      } else {
        setSelectedTargetWeek('auto');
      }
      if (defaultCategory) {
        setCategoryMode(defaultCategory);
      } else {
        setCategoryMode('auto');
      }
    } else {
      setSelectedFile(null);
      setRawParsedResults([]);
      setUploadError(null);
      setIsProcessing(false);
      setActiveTab('upload');
      setWeekStrategy('filter');
      if (fileInputRef.current) {
        fileInputRef.current.value = '';
      }
    }
  }, [isOpen, defaultWeek, defaultCategory]);

  // Compute effective parsed rows based on selected week, strategy, categoryMode,
  // and category-agnostic same-patient matching (auto-promote Baru -> Alert without duplicating).
  const effectiveParsedRows = useMemo(() => {
    if (rawParsedResults.length === 0) return [];

    type RowAction = 'new' | 'promote' | 'kept_alert' | 'duplicate' | 'error';
    type EvaluatedRow = ParsedCaseRow & {
      isDuplicate: boolean;
      rowAction: RowAction;
      duplicateReason?: string;
      promotedRecord?: SkdrCase;
    };

    const evaluated: EvaluatedRow[] = [];
    const acceptedInFile: Array<{ evalIdx: number; data: SkdrCase }> = [];
    const promotedExistingIds = new Set<string>();

    for (const row of rawParsedResults) {
      if (!row.isValid || !row.data) {
        evaluated.push({
          ...row,
          isDuplicate: false,
          rowAction: 'error',
          duplicateReason: undefined,
        });
        continue;
      }

      // Determine category (auto or override)
      let assignedCategory: 'Kasus Baru' | 'Kasus Alert' = row.data.caseCategory || 'Kasus Baru';
      if (categoryMode !== 'auto') {
        assignedCategory = categoryMode;
      }

      let updatedData: Partial<SkdrCase> = {
        ...row.data,
        caseCategory: assignedCategory,
        verified: true,
        peConducted: true,
      };

      if (selectedTargetWeek !== 'auto') {
        const targetW = Number(selectedTargetWeek);
        if (weekStrategy === 'filter') {
          if (row.data.epiWeek !== targetW) {
            evaluated.push({
              ...row,
              isValid: false,
              isDuplicate: false,
              rowAction: 'error',
              duplicateReason: undefined,
              errors: [
                ...row.errors,
                `Dilewati (Tanggal berada pada Minggu W${row.data.epiWeek}, bukan Minggu W${targetW})`,
              ],
            });
            continue;
          }
        } else {
          updatedData = {
            ...updatedData,
            epiWeek: targetW,
            year: row.data.year || CURRENT_YEAR,
          };
        }
      }

      // 1. Check against existing register in THIS unit only
      const existingMatch = findMatchingCase(updatedData, existingCases);
      if (existingMatch) {
        const { merged, action } = mergeCaseWithPromotion(existingMatch, updatedData as SkdrCase);
        if (action === 'promoted_to_alert') {
          if (promotedExistingIds.has(existingMatch.id)) {
            const dupMsg = 'Duplikat: pasien ini sudah dijadwalkan naik ke Kasus Alert pada baris sebelumnya di file ini';
            evaluated.push({
              ...row,
              isValid: false,
              isDuplicate: true,
              rowAction: 'duplicate',
              duplicateReason: dupMsg,
              data: updatedData,
              errors: [dupMsg],
            });
          } else {
            promotedExistingIds.add(existingMatch.id);
            evaluated.push({
              ...row,
              isValid: true,
              isDuplicate: false,
              rowAction: 'promote',
              duplicateReason: 'Meningkatkan catatan Kasus Baru yang sudah ada menjadi Kasus Alert (tanpa data ganda)',
              data: merged,
              promotedRecord: merged,
              errors: [],
            });
          }
          continue;
        }

        if (action === 'kept_alert') {
          const msg = 'Tetap Kasus Alert: pasien ini sudah tercatat sebagai Kasus Alert (status dipertahankan, tidak diduplikasi)';
          evaluated.push({
            ...row,
            isValid: false,
            isDuplicate: true,
            rowAction: 'kept_alert',
            duplicateReason: msg,
            data: existingMatch,
            errors: [msg],
          });
          continue;
        }

        const dupMsg = 'Duplikat: data pasien, tanggal, penyakit & wilayah sama sudah ada di register';
        if (skipDuplicates) {
          evaluated.push({
            ...row,
            isValid: false,
            isDuplicate: true,
            rowAction: 'duplicate',
            duplicateReason: dupMsg,
            data: updatedData,
            errors: [dupMsg],
          });
        } else {
          evaluated.push({
            ...row,
            isValid: true,
            isDuplicate: true,
            rowAction: 'duplicate',
            duplicateReason: dupMsg,
            data: updatedData,
          });
        }
        continue;
      }

      // 2. Check against earlier rows within the SAME uploaded file
      const inFileMatch = acceptedInFile.find((entry) => isSamePatientCase(entry.data, updatedData));
      if (inFileMatch) {
        const { merged, action } = mergeCaseWithPromotion(inFileMatch.data, updatedData as SkdrCase);
        if (action === 'promoted_to_alert') {
          inFileMatch.data = merged;
          evaluated[inFileMatch.evalIdx] = {
            ...evaluated[inFileMatch.evalIdx],
            data: merged,
            duplicateReason: 'Digabung dengan baris Alert dalam file ini (tanpa data ganda)',
          };
          const msg = 'Digabung ke baris sebelumnya & ditingkatkan menjadi Kasus Alert (tanpa data ganda)';
          evaluated.push({
            ...row,
            isValid: false,
            isDuplicate: true,
            rowAction: 'kept_alert',
            duplicateReason: msg,
            data: merged,
            errors: [msg],
          });
          continue;
        }

        if (action === 'kept_alert') {
          const msg = 'Sudah tercatat sebagai Kasus Alert di baris sebelumnya dalam file ini (tidak diduplikasi)';
          evaluated.push({
            ...row,
            isValid: false,
            isDuplicate: true,
            rowAction: 'kept_alert',
            duplicateReason: msg,
            data: inFileMatch.data,
            errors: [msg],
          });
          continue;
        }

        const dupMsg = 'Duplikat: baris yang sama muncul lebih dari sekali di file ini';
        if (skipDuplicates) {
          evaluated.push({
            ...row,
            isValid: false,
            isDuplicate: true,
            rowAction: 'duplicate',
            duplicateReason: dupMsg,
            data: updatedData,
            errors: [dupMsg],
          });
        } else {
          evaluated.push({
            ...row,
            isValid: true,
            isDuplicate: true,
            rowAction: 'duplicate',
            duplicateReason: dupMsg,
            data: updatedData,
          });
        }
        continue;
      }

      acceptedInFile.push({ evalIdx: evaluated.length, data: updatedData as SkdrCase });
      evaluated.push({
        ...row,
        isValid: true,
        isDuplicate: false,
        rowAction: 'new',
        duplicateReason: undefined,
        data: updatedData,
      });
    }

    return evaluated;
  }, [rawParsedResults, selectedTargetWeek, weekStrategy, categoryMode, existingCases, skipDuplicates]);

  const totalCount = effectiveParsedRows.length;
  const newRows = effectiveParsedRows.filter((r) => r.isValid && r.data && r.rowAction !== 'promote');
  const promotedRows = effectiveParsedRows.filter((r) => r.isValid && r.rowAction === 'promote' && r.promotedRecord);
  const validRows = effectiveParsedRows.filter((r) => r.isValid && r.data);
  const validCount = validRows.length;
  const newCasesCount = newRows.filter((r) => r.data && getCaseCategory(r.data as SkdrCase) === 'Kasus Baru').length;
  const alertCasesCount = newRows.filter((r) => r.data && getCaseCategory(r.data as SkdrCase) === 'Kasus Alert').length;
  const promoteCount = promotedRows.length;
  const keptAlertCount = effectiveParsedRows.filter((r) => r.rowAction === 'kept_alert').length;
  const duplicateCount = effectiveParsedRows.filter((r) => r.rowAction === 'duplicate').length;
  const errorCount = effectiveParsedRows.filter((r) => !r.isValid).length;

  if (!isOpen) return null;

  const handleFileProcess = async (file: File) => {
    setSelectedFile(file);
    setIsProcessing(true);
    setUploadError(null);
    try {
      const buffer = await file.arrayBuffer();
      const result = parseAndValidateExcel(buffer, categoryMode, {
        unitName: getFormalUnitName(currentUser?.unit),
        kecamatan: currentUser?.kecamatan,
        kabupaten: currentUser?.kabupaten,
        uploaderName: currentUser?.name,
      });
      setRawParsedResults(result.results);
    } catch {
      setUploadError('Gagal membaca file Excel. Pastikan format file adalah .xlsx atau .csv standar.');
    } finally {
      setIsProcessing(false);
    }
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(false);
    if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
      handleFileProcess(e.dataTransfer.files[0]);
    }
  };

  const handleCommitImport = () => {
    const commitToken = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    const newCases = newRows.map((r, idx) => ({
      ...(r.data as SkdrCase),
      id: `IMP-${commitToken}-${idx + 1}`,
      verified: true,
      peConducted: true,
    }));
    const promotedCases = promotedRows.map((r) => r.promotedRecord as SkdrCase);

    if (newCases.length === 0 && promotedCases.length === 0) {
      setUploadError('Tidak ada baris baru atau peningkatan status Alert yang dapat diproses. Periksa kembali file Anda.');
      return;
    }

    const weekPrefix = selectedTargetWeek === 'auto' ? '' : `[Minggu ${selectedTargetWeek}] `;
    const dataPeriods = extractPeriodsFromCases([...newCases, ...promotedCases]);
    const log: UploadLog = {
      id: `upl-${commitToken}`,
      timestamp: formatWitaTimestamp(),
      fileName: `${weekPrefix}${selectedFile?.name || 'Kasus_SKDR_Upload.xlsx'}`,
      recordsCount: totalCount,
      validCount: newCases.length + promotedCases.length,
      errorCount,
      uploadedBy: currentUser.name,
      status: errorCount === 0 ? 'Success' : (newCases.length + promotedCases.length) > 0 ? 'Partial' : 'Failed',
      importedCaseIds: newCases.map((c) => c.id),
      dataPeriods,
    };

    onImportCases(newCases, log, promotedCases);
    resetSelection();
    onClose();
  };

  const resetSelection = () => {
    setSelectedFile(null);
    setRawParsedResults([]);
    setUploadError(null);
    setIsProcessing(false);
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-xs p-4 overflow-y-auto">
      <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-4xl max-h-[90vh] flex flex-col overflow-hidden animate-in fade-in zoom-in-95 duration-200">
        {/* Header */}
        <div className={`px-6 py-4 text-white flex items-center justify-between shrink-0 ${
          categoryMode === 'Kasus Alert' ? 'bg-gradient-to-r from-rose-950 via-slate-900 to-slate-900' : 'bg-slate-900'
        }`}>
          <div className="flex items-center gap-3">
            <div className={`w-9 h-9 rounded-lg flex items-center justify-center text-white shadow-xs ${
              categoryMode === 'Kasus Alert' ? 'bg-rose-600' : 'bg-emerald-600'
            }`}>
              {categoryMode === 'Kasus Alert' ? (
                <AlertTriangle className="w-5 h-5 text-white animate-pulse" />
              ) : (
                <FileSpreadsheet className="w-5 h-5 text-white" />
              )}
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-base sm:text-lg font-bold">
                  {categoryMode === 'Kasus Baru'
                    ? 'Input Data Kasus (Format Ms Excel)'
                    : categoryMode === 'Kasus Alert'
                    ? 'Input Data Alert SKDR (Format Ms Excel)'
                    : 'Import Data Kasus & Alert SKDR (Excel / CSV)'}
                </h2>
                {categoryMode === 'Kasus Baru' && (
                  <span className="px-2 py-0.5 rounded-full text-[10px] font-black bg-emerald-500/20 text-emerald-300 border border-emerald-400/40">
                    1. KASUS BARU
                  </span>
                )}
                {categoryMode === 'Kasus Alert' && (
                  <span className="px-2 py-0.5 rounded-full text-[10px] font-black bg-rose-500/20 text-rose-300 border border-rose-400/40 animate-pulse">
                    2. KASUS ALERT
                  </span>
                )}
              </div>
              <p className="text-xs text-slate-400">
                {categoryMode === 'Kasus Alert'
                  ? 'Sinyal Peringatan Dini Potensial KLB & Kasus Zero Tolerance • Respon Cepat < 24 Jam'
                  : `${getFormalUnitName(currentUser?.unit)} • Validasi Otomatis Format SKDR`}
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="text-slate-400 hover:text-white p-1 rounded-lg hover:bg-slate-800 transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Tab switch */}
        <div className="px-6 border-b border-slate-200 flex gap-4 text-xs font-bold shrink-0">
          <button
            onClick={() => setActiveTab('upload')}
            className={`py-3 border-b-2 flex items-center gap-1.5 transition-colors cursor-pointer ${
              activeTab === 'upload'
                ? 'border-emerald-600 text-emerald-700'
                : 'border-transparent text-slate-500 hover:text-slate-900'
            }`}
          >
            <UploadCloud className="w-4 h-4" />
            Upload File & Preview
          </button>
          <button
            onClick={() => setActiveTab('history')}
            className={`py-3 border-b-2 flex items-center gap-1.5 transition-colors cursor-pointer ${
              activeTab === 'history'
                ? 'border-emerald-600 text-emerald-700'
                : 'border-transparent text-slate-500 hover:text-slate-900'
            }`}
          >
            <Clock className="w-4 h-4" />
            Riwayat Log Upload ({uploadLogs.length})
          </button>
        </div>

        {/* Tab 1: Upload & Preview */}
        {activeTab === 'upload' && (
          <div className="p-6 overflow-y-auto space-y-5 flex-1">
            {uploadError && (
              <div className="p-3.5 bg-rose-50 border border-rose-300 rounded-xl flex items-center justify-between text-xs text-rose-900 font-semibold animate-in fade-in">
                <div className="flex items-center gap-2">
                  <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0" />
                  <span>{uploadError}</span>
                </div>
                <button
                  type="button"
                  onClick={() => setUploadError(null)}
                  className="text-rose-500 hover:text-rose-800 ml-3"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            )}

            {/* Action Bar & Template Download */}
            <div className={`border rounded-xl p-4 flex flex-col md:flex-row md:items-center justify-between gap-4 ${
              categoryMode === 'Kasus Alert' ? 'bg-rose-50/70 border-rose-200' : 'bg-emerald-50 border-emerald-200'
            }`}>
              <div>
                <h4 className={`text-xs font-black ${categoryMode === 'Kasus Alert' ? 'text-rose-950' : 'text-emerald-950'}`}>
                  Format Terpadu Input Data SKDR (1 File Excel &bull; 16 Kolom Standar):
                </h4>
                <p className={`text-[11px] mt-0.5 leading-relaxed ${categoryMode === 'Kasus Alert' ? 'text-rose-800' : 'text-emerald-800'}`}>
                  Cukup isi 1 file Excel untuk <strong>Kasus Baru</strong> maupun <strong>Kasus Alert</strong> sekaligus. Pilih <strong>&ldquo;Baru&rdquo;</strong> atau <strong>&ldquo;Alert&rdquo;</strong> pada kolom ke-12 (<strong>Jenis Kasus</strong>) &mdash; sel Alert otomatis berwarna merah di Excel dan dipilah otomatis saat diunggah.
                </p>
              </div>
              <div className="flex items-center flex-wrap gap-2 shrink-0">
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
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-emerald-700 hover:bg-emerald-800 text-white rounded-lg text-xs font-bold shadow-xs transition-colors cursor-pointer"
                  title="Unduh 1 template Excel 16 kolom terpadu (Baru & Alert)"
                >
                  <Download className="w-4 h-4 text-emerald-200" />
                  <span>Download Template Terpadu (.xlsx)</span>
                </button>
              </div>
            </div>

            {/* Kotak Info Format 16 Kolom & Referensi */}
            <div className="bg-slate-50 border border-slate-200 rounded-xl p-3.5 space-y-2 text-xs">
              <div className="flex items-center gap-2">
                <FileCheck className="w-4 h-4 text-teal-700 shrink-0" />
                <span className="font-black text-slate-800">
                  Struktur 16 Kolom Standar (Dengan Fitur Drop-down List &amp; Rumus Tanggal Otomatis):
                </span>
              </div>
              <div className="font-mono text-[11px] text-slate-700 bg-white p-2.5 rounded-lg border border-slate-200 overflow-x-auto whitespace-nowrap">
                {TEMPLATE_16_COLUMNS.map((col, idx) => `${idx + 1}. ${col}`).join(' | ')}
              </div>
              <div className="bg-amber-50/80 border border-amber-200/90 rounded-lg p-2.5 text-[11px] text-amber-950 space-y-1">
                <div className="font-bold flex items-center gap-1 text-amber-900">
                  <span>*Fitur Drop-down List &amp; Sinkronisasi Otomatis pada Template Excel (.xlsx):</span>
                </div>
                <div className="leading-relaxed">
                  &bull; <strong>Drop-down List Aktif (Baris 2&ndash;501):</strong> Tersedia langsung pada kolom <em>Jenis Kelamin (L/P)</em>, <em>Golongan Umur (a s/d l)</em>, <em>Alamat Domisili (Kelola Wilayah Kerja)</em>, <em>Jenis/Nama Penyakit (Katalog Padanan ICD-10)</em>, <em>Sumber Data (10 unit)</em>, dan <em>Jenis Kasus (Baru/Alert)</em>.
                </div>
                <div className="leading-relaxed">
                  &bull; <strong>Sinkronisasi Otomatis (Umur, Tanggal &amp; Penyakit):</strong> Menginput <em>Umur (Tahun)</em> atau <em>Umur (Bulan)</em> otomatis mengisi <em>Golongan Umur (a s/d l)</em>; menginput <em>Tanggal</em> otomatis mengisi <em>Minggu Ke</em>, <em>Bulan Ke</em>, <em>Triwulan Ke</em>, dan <em>Tahun</em>; memilih <em>Jenis/Nama Penyakit</em> otomatis mengisi kode <em>ICD 10</em>.
                </div>
                <div className="leading-relaxed">
                  &bull; <strong>Golongan Umur (a s/d l):</strong> a. 0&ndash;7 Hari, b. 8&ndash;28 Hari, c. &lt;1 Tahun, d. 1&ndash;4 Tahun, e. 5&ndash;9 Tahun, f. 10&ndash;14 Tahun, g. 15&ndash;19 Tahun, h. 20&ndash;44 Tahun, i. 45&ndash;54 Tahun, j. 55&ndash;59 Tahun, k. 60&ndash;70 Tahun, l. &gt;70 Tahun.
                </div>
                <div className="leading-relaxed">
                  &bull; <strong>Sumber Data (10 Unit):</strong> RME PKM, RME Pustu, Manual UGD, Manual Rawat Inap, RSUD Nene Mallomo, RSU Anugrah, RSUD Arifin Nu&apos;mang, RSU Adinda, Surveilans Aktif Masyarakat, Jejaring Puskesmas.
                </div>
              </div>
            </div>

            {/* FITUR PILIHAN MINGGU EPIDEMIOLOGI UNTUK DATA YANG DIUNGGAH */}
            <div className="bg-slate-50 border border-slate-200 rounded-xl p-4 space-y-3">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                <div className="flex items-center gap-2.5">
                  <div className="w-7 h-7 rounded-lg bg-teal-600 text-white flex items-center justify-center font-bold text-xs shadow-2xs">
                    <Calendar className="w-4 h-4" />
                  </div>
                  <div>
                    <div className="text-xs font-black text-slate-900 flex items-center gap-2">
                      <span>Pilihan Minggu Epidemiologi Data yang Diunggah</span>
                      {selectedTargetWeek !== 'auto' ? (
                        <span className="px-2 py-0.5 rounded-full text-[10.5px] font-bold bg-teal-100 text-teal-900 border border-teal-300">
                          Minggu ke-{selectedTargetWeek}
                        </span>
                      ) : (
                        <span className="px-2 py-0.5 rounded-full text-[10.5px] font-bold bg-slate-200 text-slate-700">
                          Otomatis Sesuai Tanggal
                        </span>
                      )}
                    </div>
                    <p className="text-[11px] text-slate-500">
                      Tentukan target minggu epidemiologi (Minggu ke-1 s/d Minggu ke-52) untuk berkas yang diunggah.
                    </p>
                  </div>
                </div>

                {/* Quick week shortcuts */}
                <div className="flex items-center flex-wrap gap-1.5 self-start sm:self-auto text-xs">
                  <button
                    type="button"
                    onClick={() => setSelectedTargetWeek('auto')}
                    className={`px-2.5 py-1 rounded-lg font-bold text-[11px] transition-colors cursor-pointer ${
                      selectedTargetWeek === 'auto'
                        ? 'bg-slate-900 text-white shadow-2xs font-black'
                        : 'bg-white border border-slate-300 text-slate-700 hover:bg-slate-100'
                    }`}
                  >
                    Otomatis
                  </button>
                  <button
                    type="button"
                    onClick={() => setSelectedTargetWeek(CURRENT_EPI_WEEK)}
                    className={`px-2.5 py-1 rounded-lg font-bold text-[11px] transition-colors cursor-pointer flex items-center gap-1 ${
                      selectedTargetWeek === CURRENT_EPI_WEEK
                        ? 'bg-emerald-700 text-white shadow-2xs font-black'
                        : 'bg-emerald-50 border border-emerald-300 text-emerald-900 hover:bg-emerald-100'
                    }`}
                  >
                    <span className="w-1.5 h-1.5 rounded-full bg-emerald-400"></span>
                    Minggu Ini (W{CURRENT_EPI_WEEK})
                  </button>
                  <div className="flex items-center rounded-lg border border-slate-300 bg-white p-0.5">
                    <button
                      type="button"
                      disabled={selectedTargetWeek === 'auto' || selectedTargetWeek <= 1}
                      onClick={() => {
                        if (selectedTargetWeek !== 'auto' && selectedTargetWeek > 1) {
                          setSelectedTargetWeek(selectedTargetWeek - 1);
                        }
                      }}
                      className="p-1 text-slate-600 hover:bg-slate-100 disabled:opacity-30 rounded cursor-pointer"
                      title="Minggu Sebelumnya"
                    >
                      <ChevronLeft className="w-3.5 h-3.5" />
                    </button>
                    <span className="px-1.5 font-mono font-bold text-[11px] text-slate-700">
                      {selectedTargetWeek === 'auto' ? 'Auto' : `W${selectedTargetWeek}`}
                    </span>
                    <button
                      type="button"
                      disabled={selectedTargetWeek === 'auto' || selectedTargetWeek >= 53}
                      onClick={() => {
                        if (selectedTargetWeek === 'auto') {
                          setSelectedTargetWeek(1);
                        } else if (selectedTargetWeek < 53) {
                          setSelectedTargetWeek(selectedTargetWeek + 1);
                        }
                      }}
                      className="p-1 text-slate-600 hover:bg-slate-100 disabled:opacity-30 rounded cursor-pointer"
                      title="Minggu Berikutnya"
                    >
                      <ChevronRight className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              </div>

              {/* Dropdown Selector & Details */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2.5 border-t border-slate-200 text-xs">
                <div>
                  <label className="text-[11px] font-bold text-slate-700 block mb-1">
                    Pilih Dropdown Minggu (Minggu ke-1 s/d 53):
                  </label>
                  <select
                    value={selectedTargetWeek}
                    onChange={(e) => {
                      const val = e.target.value;
                      setSelectedTargetWeek(val === 'auto' ? 'auto' : Number(val));
                    }}
                    className="w-full p-2 border border-slate-300 rounded-lg bg-white font-mono font-bold text-slate-800 focus:ring-2 focus:ring-teal-500 text-xs outline-hidden"
                  >
                    <option value="auto">
                      ⚡ Otomatis (Hitung dari kolom tanggal tiap baris kasus)
                    </option>
                    {Array.from({ length: 53 }, (_, i) => i + 1).map((w) => {
                      const details = getEpiWeekDetails(w, CURRENT_YEAR);
                      return (
                        <option key={w} value={w}>
                          Minggu ke-{w < 10 ? '0' + w : w} ({details.startDateFormatted} - {details.endDateFormatted}) {w === CURRENT_EPI_WEEK ? '★ Berjalan' : ''}
                        </option>
                      );
                    })}
                  </select>
                </div>

                {selectedTargetWeek !== 'auto' ? (
                  <div className="bg-white p-2.5 rounded-lg border border-slate-200 flex flex-col justify-between shadow-2xs">
                    <div className="flex items-center justify-between text-[11px]">
                      <span className="font-bold text-slate-800">
                        Rentang Minggu ke-{selectedTargetWeek} ({CURRENT_YEAR}):
                      </span>
                      <span className="font-mono text-emerald-800 font-semibold bg-emerald-50 px-1.5 py-0.5 rounded border border-emerald-200">
                        {getEpiWeekDetails(selectedTargetWeek, CURRENT_YEAR).startDateFormatted} s/d {getEpiWeekDetails(selectedTargetWeek, CURRENT_YEAR).endDateFormatted}
                      </span>
                    </div>
                    <div className="mt-2 pt-1.5 border-t border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                      <span className="text-[10.5px] text-slate-600 font-bold">Metode Unggah:</span>
                      <div className="flex items-center gap-3 text-[11px]">
                        <label className="inline-flex items-center gap-1 cursor-pointer text-slate-700 hover:text-slate-900">
                          <input
                            type="radio"
                            name="weekStrategy"
                            value="assign"
                            checked={weekStrategy === 'assign'}
                            onChange={() => setWeekStrategy('assign')}
                            className="text-teal-600 focus:ring-teal-500"
                          />
                          <span>Tetapkan ke W{selectedTargetWeek}</span>
                        </label>
                        <label className="inline-flex items-center gap-1 cursor-pointer text-slate-700 hover:text-slate-900">
                          <input
                            type="radio"
                            name="weekStrategy"
                            value="filter"
                            checked={weekStrategy === 'filter'}
                            onChange={() => setWeekStrategy('filter')}
                            className="text-teal-600 focus:ring-teal-500"
                          />
                          <span>Hanya Filter W{selectedTargetWeek}</span>
                        </label>
                      </div>
                    </div>
                  </div>
                ) : (
                  <div className="bg-white p-2.5 rounded-lg border border-slate-200 flex items-center shadow-2xs">
                    <p className="text-[11px] text-slate-600 leading-relaxed">
                      Sistem membaca tanggal pada kolom <strong>Tanggal (YYYY-MM-DD)</strong> dan menentukan minggu epidemiologi masing-masing secara independen.
                    </p>
                  </div>
                )}
              </div>
            </div>

            {/* Dropzone */}
            {!selectedFile ? (
              <div
                onDragOver={(e) => {
                  e.preventDefault();
                  setIsDragging(true);
                }}
                onDragLeave={() => setIsDragging(false)}
                onDrop={handleDrop}
                onClick={() => fileInputRef.current?.click()}
                className={`border-2 border-dashed rounded-2xl p-8 text-center cursor-pointer transition-all ${
                  isDragging
                    ? 'border-emerald-500 bg-emerald-50/50'
                    : 'border-slate-300 hover:border-emerald-400 hover:bg-slate-50'
                }`}
              >
                <input
                  type="file"
                  ref={fileInputRef}
                  accept=".xlsx,.xls,.csv"
                  className="hidden"
                  onChange={(e) => {
                    if (e.target.files && e.target.files.length > 0) {
                      handleFileProcess(e.target.files[0]);
                    }
                  }}
                />
                <div className="w-14 h-14 mx-auto rounded-full bg-slate-100 flex items-center justify-center text-slate-600 mb-3">
                  <UploadCloud className="w-7 h-7 text-emerald-600" />
                </div>
                <h3 className="text-sm font-bold text-slate-800">
                  Pilih atau Tarik File Excel (.xlsx, .xls) / CSV ke sini
                </h3>
                <p className="text-xs text-slate-500 mt-1">
                  Sistem akan memvalidasi kesesuaian kolom, format tanggal, kode penyakit, dan kelompok umur secara otomatis.
                  {selectedTargetWeek !== 'auto' && (
                    <strong className="block text-teal-700 mt-1">
                      Target Unggah: Minggu ke-{selectedTargetWeek} ({weekStrategy === 'assign' ? 'Tetapkan seluruh baris' : 'Filter baris minggu ini'})
                    </strong>
                  )}
                </p>
              </div>
            ) : (
              /* Preview & Validation Results */
              <div className="space-y-4">
                <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 p-3.5 bg-slate-50 rounded-xl border border-slate-200">
                  <div className="flex items-center gap-2.5">
                    <FileCheck className="w-5 h-5 text-emerald-600" />
                    <div>
                      <div className="text-xs font-bold text-slate-900">{selectedFile.name}</div>
                      <div className="text-[11px] text-slate-500">
                        {(selectedFile.size / 1024).toFixed(1)} KB &bull; {totalCount} baris terdeteksi
                        {selectedTargetWeek !== 'auto' && ` • Target: Minggu ke-${selectedTargetWeek}`}
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center flex-wrap gap-2 text-xs">
                    <div className="flex items-center gap-1.5 bg-white px-2 py-1 rounded-lg border border-slate-300">
                      <span className="text-[11px] font-bold text-slate-600">Kategori:</span>
                      <select
                        value={categoryMode}
                        onChange={(e) => setCategoryMode(e.target.value as any)}
                        className="font-bold text-[11px] text-slate-800 outline-hidden bg-transparent cursor-pointer"
                      >
                        <option value="auto">⚡ Sesuai File / Otomatis</option>
                        <option value="Kasus Baru">1. Semua Kasus Baru</option>
                        <option value="Kasus Alert">2. Semua Kasus Alert</option>
                      </select>
                    </div>

                    <span className="text-xs font-bold text-emerald-800 bg-emerald-100 px-2 py-1 rounded-md flex items-center gap-1 border border-emerald-200">
                      <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" /> {newCasesCount} Baru
                    </span>

                    <span className="text-xs font-bold text-rose-800 bg-rose-100 px-2 py-1 rounded-md flex items-center gap-1 border border-rose-200">
                      <AlertTriangle className="w-3.5 h-3.5 text-rose-600" /> {alertCasesCount} Alert Baru
                    </span>

                    {promoteCount > 0 && (
                      <span className="text-xs font-bold text-rose-900 bg-rose-50 px-2 py-1 rounded-md flex items-center gap-1 border border-rose-300">
                        <AlertTriangle className="w-3.5 h-3.5 text-rose-600" /> {promoteCount} Naik ke Alert
                      </span>
                    )}

                    {keptAlertCount > 0 && (
                      <span className="text-xs font-bold text-indigo-800 bg-indigo-100 px-2 py-1 rounded-md flex items-center gap-1 border border-indigo-200">
                        <CheckCircle2 className="w-3.5 h-3.5 text-indigo-600" /> {keptAlertCount} Tetap Alert
                      </span>
                    )}

                    {duplicateCount > 0 && (
                      <span className="text-xs font-bold text-orange-800 bg-orange-100 px-2 py-1 rounded-md flex items-center gap-1 border border-orange-200">
                        <AlertCircle className="w-3.5 h-3.5 text-orange-600" /> {duplicateCount} Duplikat
                      </span>
                    )}

                    {errorCount > 0 && (
                      <span className="text-xs font-bold text-amber-800 bg-amber-100 px-2 py-1 rounded-md flex items-center gap-1 border border-amber-200">
                        <AlertCircle className="w-3.5 h-3.5 text-amber-600" /> {errorCount} Dilewati
                      </span>
                    )}

                    <button
                      onClick={resetSelection}
                      className="text-xs text-slate-500 hover:text-slate-800 font-semibold px-2 py-1 cursor-pointer"
                    >
                      Ganti File
                    </button>
                  </div>
                </div>

                {promoteCount > 0 && (
                  <div className="flex items-start gap-2.5 px-3.5 py-2.5 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-950">
                    <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
                    <span>
                      <strong>Auto-Promosi Tanpa Data Ganda:</strong> <strong>{promoteCount} kasus</strong> cocok dengan catatan <em>Kasus Baru</em> yang sudah ada di unit ini. Sistem akan langsung menaikkan statusnya menjadi <strong>Kasus Alert</strong> tanpa membuat baris ganda, sehingga total kasus tetap akurat.
                    </span>
                  </div>
                )}

                {duplicateCount > 0 && (
                  <div className="flex items-start gap-2.5 px-3.5 py-2.5 rounded-xl bg-orange-50 border border-orange-200 text-xs text-orange-950">
                    <AlertCircle className="w-4 h-4 text-orange-600 shrink-0 mt-0.5" />
                    <span>
                      <strong>Pencegahan Data Ganda Otomatis (Terkunci Aktif):</strong> Terdeteksi <strong>{duplicateCount} baris duplikat</strong> dengan kategori yang sama dan dilewati otomatis agar jumlah kasus di seluruh unit tidak pernah terhitung ganda.
                    </span>
                  </div>
                )}

                {/* Table Preview */}
                <div className="border border-slate-200 rounded-xl overflow-hidden shadow-xs">
                  <div className="max-h-72 overflow-y-auto overflow-x-auto">
                    <table className="w-full text-left text-xs">
                      <thead className="bg-slate-100 text-slate-700 font-bold sticky top-0 border-b border-slate-200 whitespace-nowrap">
                        <tr>
                          <th className="py-2.5 px-3">Status</th>
                          <th className="py-2.5 px-2.5">Nomor</th>
                          <th className="py-2.5 px-3">Tanggal</th>
                          <th className="py-2.5 px-3">Nama Lengkap</th>
                          <th className="py-2.5 px-3">JK / Umur / Gol. Umur</th>
                          <th className="py-2.5 px-3">Alamat Domisili</th>
                          <th className="py-2.5 px-3">ICD 10 &amp; Penyakit</th>
                          <th className="py-2.5 px-3">Sumber Data</th>
                          <th className="py-2.5 px-3">Jenis Kasus</th>
                          <th className="py-2.5 px-3">Minggu / Bln / Tw / Thn</th>
                          <th className="py-2.5 px-3">Keterangan</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {effectiveParsedRows.map((row, idx) => {
                          const d = row.data;
                          const monthVal = d?.month || (d?.date ? getMonthFromDate(d.date) : undefined);
                          const quarterVal = d?.quarter || (monthVal ? getQuarterFromMonth(monthVal) : undefined);
                          return (
                            <tr
                              key={idx}
                              className={row.isValid ? 'hover:bg-slate-50/60' : 'bg-rose-50/50 hover:bg-rose-50'}
                            >
                              <td className="py-2 px-3 whitespace-nowrap">
                                {row.rowAction === 'promote' ? (
                                  <span className="inline-flex items-center gap-1 text-[11px] font-bold text-rose-700">
                                    <AlertTriangle className="w-3.5 h-3.5" /> Naik ke Alert
                                  </span>
                                ) : row.rowAction === 'kept_alert' ? (
                                  <span className="inline-flex items-center gap-1 text-[11px] font-bold text-indigo-700">
                                    <CheckCircle2 className="w-3.5 h-3.5" /> Tetap Alert
                                  </span>
                                ) : row.isValid ? (
                                  row.isDuplicate ? (
                                    <span className="inline-flex items-center gap-1 text-[11px] font-bold text-orange-700">
                                      <AlertCircle className="w-3.5 h-3.5" /> Duplikat
                                    </span>
                                  ) : (
                                    <span className="inline-flex items-center gap-1 text-[11px] font-bold text-emerald-700">
                                      <CheckCircle2 className="w-3.5 h-3.5" /> Siap
                                    </span>
                                  )
                                ) : (
                                  <span className={`inline-flex items-center gap-1 text-[11px] font-bold ${row.isDuplicate ? 'text-orange-700' : 'text-rose-600'}`}>
                                    <AlertCircle className="w-3.5 h-3.5" /> {row.isDuplicate ? 'Duplikat' : 'Exclude'}
                                  </span>
                                )}
                              </td>
                              <td className="py-2 px-2.5 font-mono font-bold text-slate-700">
                                {d?.serialNumber ?? (String(row.rawRow['Nomor'] || row.rawRow['No.'] || idx + 1))}
                              </td>
                              <td className="py-2 px-3 font-mono whitespace-nowrap">
                                {d?.date || String(row.rawRow['Tanggal'] || row.rawRow['Tanggal (YYYY-MM-DD)'] || '-')}
                              </td>
                              <td className="py-2 px-3 font-medium text-slate-900 whitespace-nowrap">
                                {d?.patientName || String(row.rawRow['Nama Lengkap'] || row.rawRow['Nama Pasien'] || '-')}
                              </td>
                              <td className="py-2 px-3 whitespace-nowrap">
                                {d ? (
                                  <div>
                                    <span className="font-bold">{d.gender === 'Laki-laki' ? 'L' : 'P'}</span>
                                    {' / '}
                                    <span>{d.ageYears} th {d.ageMonths || 0} bln</span>
                                    <div className="text-[10px] text-teal-800 font-semibold">
                                      {formatAgeGroupWithCode(d.ageGroup!)}
                                    </div>
                                  </div>
                                ) : '-'}
                              </td>
                              <td className="py-2 px-3 whitespace-nowrap">
                                {d?.village || String(row.rawRow['Alamat Domisili'] || row.rawRow['Kelurahan'] || '-')}
                              </td>
                              <td className="py-2 px-3 font-medium whitespace-nowrap">
                                {d ? (
                                  <div>
                                    {d.icd10Code && (
                                      <span className="mr-1 text-[10.5px] font-mono font-bold text-teal-800 bg-teal-50 px-1 py-0.2 rounded border border-teal-200">
                                        {d.icd10Code}
                                      </span>
                                    )}
                                    <span className="font-bold text-slate-900">[{d.diseaseCode}] {d.diseaseName}</span>
                                  </div>
                                ) : '-'}
                              </td>
                              <td className="py-2 px-3 whitespace-nowrap text-slate-700">
                                {d?.dataSource || String(row.rawRow['Sumber Data'] || '-')}
                              </td>
                              <td className="py-2 px-3 whitespace-nowrap">
                                {d?.caseCategory === 'Kasus Alert' ? (
                                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10.5px] font-black bg-rose-100 text-rose-900 border border-rose-300">
                                    <AlertTriangle className="w-3 h-3 text-rose-600" /> Alert
                                  </span>
                                ) : (
                                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10.5px] font-bold bg-emerald-100 text-emerald-900 border border-emerald-300">
                                    <CheckCircle2 className="w-3 h-3 text-emerald-600" /> Baru
                                  </span>
                                )}
                              </td>
                              <td className="py-2 px-3 font-mono text-[10.5px] whitespace-nowrap text-teal-900">
                                {d ? `M${d.epiWeek} • B${monthVal} • Tw${quarterVal} • ${d.year}` : '-'}
                              </td>
                              <td className="py-2 px-3 text-[11px]">
                                {row.rowAction === 'promote' ? (
                                  <span className="text-rose-700 font-semibold">{row.duplicateReason}</span>
                                ) : row.errors.length > 0 ? (
                                  <span className={`${row.rowAction === 'kept_alert' ? 'text-indigo-700' : 'text-rose-600'} font-medium`}>
                                    {row.errors.join('; ')}
                                  </span>
                                ) : (
                                  <span className="text-emerald-700 font-semibold">Valid untuk diimpor</span>
                                )}
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                </div>

                {errorCount > 0 && (
                  <p className="text-xs text-amber-700 bg-amber-50 p-2.5 rounded-lg border border-amber-200">
                    * Catatan: Sistem hanya akan mengimpor baris yang berstatus <strong>Siap / Valid</strong> ({validCount} kasus). Baris yang memiliki galat atau dilewati oleh filter minggu ({errorCount} baris) tidak akan dimasukkan ke database.
                  </p>
                )}
              </div>
            )}
          </div>
        )}

        {/* Tab 2: Upload History Logs */}
        {activeTab === 'history' && (
          <div className="p-6 overflow-y-auto flex-1">
            <div className="border border-slate-200 rounded-xl overflow-hidden shadow-xs">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-100 text-slate-700 font-bold border-b border-slate-200">
                  <tr>
                    <th className="py-2.5 px-3">Waktu Upload</th>
                    <th className="py-2.5 px-3">Nama File</th>
                    <th className="py-2.5 px-3 whitespace-nowrap">Periode Data</th>
                    <th className="py-2.5 px-3">Total Baris</th>
                    <th className="py-2.5 px-3">Berhasil</th>
                    <th className="py-2.5 px-3">Gagal</th>
                    <th className="py-2.5 px-3">Petugas</th>
                    <th className="py-2.5 px-3">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {uploadLogs.length === 0 ? (
                    <tr>
                      <td colSpan={8} className="py-8 text-center text-slate-400 text-xs">
                        Belum ada riwayat unggahan berkas Excel.
                      </td>
                    </tr>
                  ) : (
                    (() => {
                      const casePeriodMap = buildCasePeriodMap(existingCases);
                      const caseAlertMap = buildCaseAlertMap(existingCases);
                      return uploadLogs.map((log, idx) => {
                        const periods = resolveUploadLogPeriods(log, casePeriodMap);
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
                      <tr key={`${log.id}-${idx}`} className="hover:bg-slate-50">
                        <td className="py-2.5 px-3 font-mono text-slate-500 whitespace-nowrap">{log.timestamp}</td>
                        <td className="py-2.5 px-3 font-medium text-slate-900">{log.fileName}</td>
                        <td className="py-2.5 px-3 whitespace-nowrap">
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
                        <td className="py-2.5 px-3 font-mono">{log.recordsCount}</td>
                        <td className="py-2.5 px-3 font-mono text-emerald-700 font-bold">{log.validCount}</td>
                        <td className="py-2.5 px-3 font-mono text-rose-600">{log.errorCount}</td>
                        <td className="py-2.5 px-3 text-slate-600">{log.uploadedBy}</td>
                        <td className="py-2.5 px-3">
                          <span
                            className={`px-2 py-0.5 rounded text-[11px] font-bold ${
                              log.status === 'Success'
                                ? 'bg-emerald-100 text-emerald-800'
                                : log.status === 'Partial'
                                ? 'bg-amber-100 text-amber-800'
                                : 'bg-rose-100 text-rose-800'
                            }`}
                          >
                            {log.status}
                          </span>
                        </td>
                      </tr>
                        );
                      });
                    })()
                  )}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* Footer */}
        <div className="px-6 py-3.5 bg-slate-50 border-t border-slate-200 flex items-center justify-between">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 border border-slate-300 rounded-lg text-xs font-semibold text-slate-700 hover:bg-slate-100 transition-colors cursor-pointer"
          >
            Tutup
          </button>

          {activeTab === 'upload' && selectedFile && (
            <button
              onClick={handleCommitImport}
              disabled={validCount === 0}
              className="inline-flex items-center gap-1.5 px-4 py-2 bg-emerald-700 hover:bg-emerald-800 disabled:bg-slate-300 text-white rounded-lg text-xs font-bold shadow-sm transition-colors cursor-pointer"
            >
              <Database className="w-4 h-4" />
              {promoteCount > 0 && newCasesCount === 0 && alertCasesCount === 0
                ? `Perbarui ${promoteCount} Kasus Menjadi Alert`
                : `Proses ${validCount} Kasus (${newCasesCount} Baru, ${alertCasesCount} Alert Baru${promoteCount > 0 ? `, ${promoteCount} Naik ke Alert` : ''})`}
              {selectedTargetWeek !== 'auto' ? ` ke W${selectedTargetWeek}` : ''}
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
