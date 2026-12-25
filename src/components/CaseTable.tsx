import React, { useState, useMemo, useEffect } from 'react';
import {
  Search,
  Filter,
  Download,
  CheckCircle2,
  AlertTriangle,
  Clock,
  Trash2,
  Edit2,
  FileCheck,
  ChevronLeft,
  ChevronRight,
  ShieldAlert,
  Table,
  TrendingUp,
  RotateCcw,
} from 'lucide-react';
import { SkdrCase, User } from '../types';
import { CURRENT_EPI_WEEK, CURRENT_YEAR } from '../data/initialSkdrData';
import { exportCasesToExcel } from '../utils/excelTemplate';
import { getFormalUnitName } from '../utils/puskesmasFormatter';
import {
  formatAgeGroupWithCode,
  getCaseCategory,
  getMonthFromDate,
  getQuarterFromMonth,
  normalizeDataSource,
  normalizeVillageKey,
} from '../utils/epidemiology';
import { DiseaseTrendTable } from './DiseaseTrendTable';
import { useMasterDiseases } from '../utils/diseaseStorage';
import { useMasterVillages } from '../utils/villageStorage';

interface CaseTableProps {
  cases: SkdrCase[];
  onEditCase: (c: SkdrCase) => void;
  onDeleteCase: (id: string) => void;
  onClearAllCases?: () => void;
  onToggleVerify: (id: string) => void;
  onTogglePE: (id: string) => void;
  currentUser: User;
  initialFilter?: { village?: string; diseaseCode?: string; category?: string };
  subTab?: 'register' | 'trend';
  onSubTabChange?: (tab: 'register' | 'trend') => void;
  isReadOnly?: boolean;
}

export const CaseTable: React.FC<CaseTableProps> = ({
  cases,
  onEditCase,
  onDeleteCase,
  onClearAllCases,
  onToggleVerify,
  onTogglePE,
  currentUser,
  initialFilter,
  subTab,
  onSubTabChange,
  isReadOnly = false,
}) => {
  const masterDiseases = useMasterDiseases();
  const masterVillages = useMasterVillages();
  const [internalSubTab, setInternalSubTab] = useState<'register' | 'trend'>('register');
  const activeSubTab = subTab !== undefined ? subTab : internalSubTab;

  const handleSubTabChange = (t: 'register' | 'trend') => {
    setInternalSubTab(t);
    onSubTabChange?.(t);
  };

  // Dynamic available weeks from cases & CURRENT_EPI_WEEK
  const availableWeeks = useMemo(() => {
    const set = new Set<number>();
    set.add(CURRENT_EPI_WEEK);
    cases.forEach((c) => {
      if (c.epiWeek) set.add(c.epiWeek);
    });
    return Array.from(set).sort((a, b) => b - a);
  }, [cases]);

  const masterDiseasesMap = useMemo(() => {
    const m = new Map<string, (typeof masterDiseases)[number]>();
    masterDiseases.forEach((d) => m.set(d.code, d));
    return m;
  }, [masterDiseases]);

  const [searchTerm, setSearchTerm] = useState('');
  const [selectedWeek, setSelectedWeek] = useState<string>('all');
  const [selectedCategory, setSelectedCategory] = useState<string>(initialFilter?.category || 'all');
  const [selectedVillage, setSelectedVillage] = useState<string>(initialFilter?.village || 'all');
  const [selectedDisease, setSelectedDisease] = useState<string>(initialFilter?.diseaseCode || 'all');
  const [selectedStatus, setSelectedStatus] = useState<string>('all');
  const [selectedPeStatus, setSelectedPeStatus] = useState<string>('all');
  const [pendingDeleteId, setPendingDeleteId] = useState<string | null>(null);

  useEffect(() => {
    if (initialFilter) {
      setSelectedVillage(initialFilter.village || 'all');
      setSelectedDisease(initialFilter.diseaseCode || 'all');
      setSelectedCategory(initialFilter.category || 'all');
      setSelectedWeek('all');
      setSelectedStatus('all');
      setSelectedPeStatus('all');
      setSearchTerm('');
      setCurrentPage(1);
    }
  }, [initialFilter]);

  // Pagination
  const [currentPage, setCurrentPage] = useState(1);
  const pageSize = 15;

  // Filtered cases
  const filteredCases = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    const targetVillageNorm = selectedVillage === 'all' ? '' : normalizeVillageKey(selectedVillage);
    return cases.filter((c) => {
      // Search
      const searchMatch =
        !q ||
        c.patientName.toLowerCase().includes(q) ||
        (c.nik && c.nik.includes(q)) ||
        (c.symptomsNote && c.symptomsNote.toLowerCase().includes(q)) ||
        c.village.toLowerCase().includes(q) ||
        c.diseaseName.toLowerCase().includes(q) ||
        (c.icd10Code || '').toLowerCase().includes(q);

      // Filters
      const weekMatch = selectedWeek === 'all' || c.epiWeek.toString() === selectedWeek;
      const catMatch =
        selectedCategory === 'all' ||
        getCaseCategory(c) === selectedCategory ||
        (selectedCategory === 'alert' && getCaseCategory(c) === 'Kasus Alert') ||
        (selectedCategory === 'new' && getCaseCategory(c) === 'Kasus Baru');
      const villageMatch =
        selectedVillage === 'all' ||
        c.village.toLowerCase() === selectedVillage.toLowerCase() ||
        normalizeVillageKey(c.village) === targetVillageNorm;
      const diseaseMatch = selectedDisease === 'all' || c.diseaseCode === selectedDisease;
      const statusMatch = selectedStatus === 'all' || c.status === selectedStatus;
      const peMatch =
        selectedPeStatus === 'all' ||
        (selectedPeStatus === 'yes' && c.peConducted) ||
        (selectedPeStatus === 'no' && !c.peConducted);

      return searchMatch && weekMatch && catMatch && villageMatch && diseaseMatch && statusMatch && peMatch;
    });
  }, [cases, searchTerm, selectedWeek, selectedCategory, selectedVillage, selectedDisease, selectedStatus, selectedPeStatus]);

  const totalPages = Math.ceil(filteredCases.length / pageSize) || 1;

  useEffect(() => {
    setCurrentPage((prev) => (prev > totalPages ? totalPages : prev));
  }, [totalPages]);

  const paginatedCases = useMemo(
    () => filteredCases.slice((currentPage - 1) * pageSize, currentPage * pageSize),
    [filteredCases, currentPage]
  );

  const { verifiedCount, peConductedCount } = useMemo(() => {
    let ver = 0;
    let pe = 0;
    for (const c of filteredCases) {
      if (c.verified) ver += 1;
      if (c.peConducted) pe += 1;
    }
    return { verifiedCount: ver, peConductedCount: pe };
  }, [filteredCases]);

  return (
    <div className="space-y-4">
      {/* Sub-view Navigation Switcher */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-white p-2.5 rounded-2xl border border-slate-200 shadow-2xs">
        <div className="flex items-center flex-wrap gap-2">
          <button
            type="button"
            onClick={() => handleSubTabChange('register')}
            className={`inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer ${
              activeSubTab === 'register'
                ? 'bg-blue-700 text-white shadow-xs font-black'
                : 'bg-slate-50 hover:bg-slate-100 text-slate-700 border border-slate-200'
            }`}
          >
            <Table className="w-4 h-4" />
            <span>Register Detail Kasus ({filteredCases.length})</span>
          </button>

          <button
            type="button"
            onClick={() => handleSubTabChange('trend')}
            className={`inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer ${
              activeSubTab === 'trend'
                ? 'bg-blue-700 text-white shadow-xs font-black ring-2 ring-blue-300'
                : 'bg-slate-50 hover:bg-slate-100 text-slate-700 border border-slate-200'
            }`}
          >
            <TrendingUp className="w-4 h-4 text-amber-300" />
            <span>Trend Kasus Penyakit (Matriks M1 - M52)</span>
            <span className="px-1.5 py-0.2 rounded text-[10px] uppercase font-black bg-amber-400 text-amber-950">
              Tabel Angka
            </span>
          </button>
        </div>
      </div>

      {activeSubTab === 'trend' ? (
        <DiseaseTrendTable cases={cases} onOpenCaseDetail={onEditCase} currentUser={currentUser} />
      ) : (
        <>
          {/* Header & Quick Stats */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-white p-5 rounded-xl border border-slate-200 shadow-xs">
            <div>
              <h2 className="text-lg font-bold text-slate-900">
                Daftar Detail Kasus Surveilans SKDR
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Total {filteredCases.length} kasus &bull; {verifiedCount} Terverifikasi &bull; {peConductedCount} Penyelidikan Lapangan (PE) Selesai
              </p>
            </div>

            <div className="flex items-center flex-wrap gap-2">
              {!isReadOnly && onClearAllCases && cases.length > 0 && (
                <button
                  type="button"
                  onClick={onClearAllCases}
                  className="inline-flex items-center gap-1.5 px-3 py-2 bg-rose-50 hover:bg-rose-600 text-rose-700 hover:text-white border border-rose-200 text-xs font-bold rounded-xl shadow-2xs transition-colors cursor-pointer"
                  title="Hapus seluruh data kasus SKDR (Kosongkan Database)"
                >
                  <Trash2 className="w-4 h-4" />
                  <span>Kosongkan Semua Kasus</span>
                </button>
              )}
              <button
                onClick={() =>
                  exportCasesToExcel(filteredCases, undefined, {
                    unitName: getFormalUnitName(currentUser?.unit),
                    kecamatan: currentUser?.kecamatan,
                    kabupaten: currentUser?.kabupaten,
                    uploaderName: currentUser?.name,
                  })
                }
                disabled={filteredCases.length === 0}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-emerald-700 hover:bg-emerald-800 disabled:opacity-50 text-white text-xs font-bold rounded-xl shadow-xs transition-colors cursor-pointer"
                title="Ekspor seluruh baris kasus terfilter ini ke format Excel .xlsx"
              >
                <Download className="w-4 h-4 text-emerald-200" />
                <span>Unduh Berkas Excel ({filteredCases.length} Kasus)</span>
              </button>
            </div>
          </div>

      {/* Filter Controls */}
      <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-xs space-y-3">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3">
          {/* Search */}
          <div className="lg:col-span-2 relative">
            <Search className="w-4 h-4 absolute left-3 top-2.5 text-slate-400" />
            <input
              type="text"
              placeholder="Cari pasien, NIK, gejala..."
              value={searchTerm}
              onChange={(e) => {
                setSearchTerm(e.target.value);
                setCurrentPage(1);
              }}
              className="w-full pl-9 pr-3 py-2 border border-slate-300 rounded-lg text-xs focus:ring-2 focus:ring-emerald-500 focus:border-emerald-500 outline-hidden font-medium"
            />
          </div>

          {/* Jenis Kasus IBS */}
          <div>
            <select
              value={selectedCategory}
              onChange={(e) => {
                setSelectedCategory(e.target.value);
                setCurrentPage(1);
              }}
              className="w-full px-2.5 py-2 border border-slate-300 rounded-lg text-xs bg-white font-bold text-slate-800 focus:ring-2 focus:ring-emerald-500 outline-hidden"
            >
              <option value="all">Semua Jenis Kasus IBS</option>
              <option value="Kasus Baru">1. Kasus Baru (Rutin)</option>
              <option value="Kasus Alert">2. Kasus Alert (Sinyal KLB)</option>
            </select>
          </div>

          {/* Epi Week (Dinamis dari seluruh minggu kasus yang tersedia) */}
          <div>
            <select
              value={selectedWeek}
              onChange={(e) => {
                setSelectedWeek(e.target.value);
                setCurrentPage(1);
              }}
              className="w-full px-2.5 py-2 border border-slate-300 rounded-lg text-xs bg-white focus:ring-2 focus:ring-emerald-500 outline-hidden font-semibold"
            >
              <option value="all">Semua Minggu Epi</option>
              {availableWeeks.map((w) => (
                <option key={w} value={w.toString()}>
                  Minggu W{w < 10 ? '0' + w : w} {w === CURRENT_EPI_WEEK ? '(Aktif)' : ''}
                </option>
              ))}
            </select>
          </div>

          {/* Desa / Kelurahan */}
          <div>
            <select
              value={selectedVillage}
              onChange={(e) => {
                setSelectedVillage(e.target.value);
                setCurrentPage(1);
              }}
              className="w-full px-2.5 py-2 border border-slate-300 rounded-lg text-xs bg-white focus:ring-2 focus:ring-emerald-500 outline-hidden"
            >
              <option value="all">Semua Desa/Kelurahan Wilayah Kerja</option>
              {masterVillages.map((v) => (
                <option key={v.id} value={v.name}>
                  {v.name}
                </option>
              ))}
            </select>
          </div>

          {/* Disease */}
          <div>
            <select
              value={selectedDisease}
              onChange={(e) => {
                setSelectedDisease(e.target.value);
                setCurrentPage(1);
              }}
              className="w-full px-2.5 py-2 border border-slate-300 rounded-lg text-xs bg-white focus:ring-2 focus:ring-emerald-500 outline-hidden"
            >
              <option value="all">Semua Jenis Penyakit</option>
              {masterDiseases.map((d) => (
                <option key={d.code} value={d.code}>
                  [{d.code}] {d.name}
                </option>
              ))}
            </select>
          </div>

          {/* PE Status */}
          <div>
            <select
              value={selectedPeStatus}
              onChange={(e) => {
                setSelectedPeStatus(e.target.value);
                setCurrentPage(1);
              }}
              className="w-full px-2.5 py-2 border border-slate-300 rounded-lg text-xs bg-white focus:ring-2 focus:ring-emerald-500 outline-hidden"
            >
              <option value="all">Status Penyelidikan (PE)</option>
              <option value="yes">Sudah Dilakukan PE</option>
              <option value="no">Belum Dilakukan PE</option>
            </select>
          </div>
        </div>

        {/* Bilah Status Filter Aktif & Tombol Reset Cepat */}
        {(searchTerm || selectedWeek !== 'all' || selectedCategory !== 'all' || selectedVillage !== 'all' || selectedDisease !== 'all' || selectedStatus !== 'all' || selectedPeStatus !== 'all') && (
          <div className="flex items-center justify-between pt-2.5 border-t border-slate-100 text-xs">
            <div className="flex items-center gap-1.5 text-slate-500">
              <Filter className="w-3.5 h-3.5 text-blue-600" />
              <span>Menampilkan hasil terfilter: <strong>{filteredCases.length} dari {cases.length} kasus</strong></span>
            </div>
            <button
              type="button"
              onClick={() => {
                setSearchTerm('');
                setSelectedWeek('all');
                setSelectedCategory('all');
                setSelectedVillage('all');
                setSelectedDisease('all');
                setSelectedStatus('all');
                setSelectedPeStatus('all');
                setCurrentPage(1);
              }}
              className="text-xs text-rose-600 hover:text-rose-700 font-bold flex items-center gap-1 transition-colors cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Reset Semua Filter</span>
            </button>
          </div>
        )}
      </div>

      {/* Table Content */}
      <div className="bg-white rounded-xl border border-slate-200 shadow-xs overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-100 text-slate-700 font-bold border-b border-slate-200">
              <tr>
                <th className="py-3 px-3.5">Nomor &amp; Tanggal / Periode</th>
                <th className="py-3 px-3.5">Jenis Kasus</th>
                <th className="py-3 px-3.5">Nama Lengkap &amp; Golongan Umur</th>
                <th className="py-3 px-3.5">Alamat Domisili</th>
                <th className="py-3 px-3.5">ICD 10 &amp; Jenis/Nama Penyakit</th>
                <th className="py-3 px-3.5">Sumber Data</th>
                <th className="py-3 px-3.5">Status &amp; Verifikasi</th>
                <th className="py-3 px-3.5">Penyelidikan (PE)</th>
                <th className="py-3 px-3.5 text-right">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {paginatedCases.length === 0 ? (
                <tr>
                  <td colSpan={9} className="py-16 text-center text-slate-500">
                    <div className="flex flex-col items-center justify-center max-w-md mx-auto space-y-2">
                      <div className="w-12 h-12 rounded-2xl bg-slate-100 flex items-center justify-center text-slate-400">
                        <Table className="w-6 h-6" />
                      </div>
                      <div className="font-bold text-slate-700 text-sm">
                        {cases.length === 0
                          ? 'Belum ada data kasus SKDR terdaftar'
                          : 'Tidak ada data kasus yang cocok dengan kriteria filter'}
                      </div>
                      <p className="text-xs text-slate-400 leading-relaxed">
                        {cases.length === 0
                          ? 'Sistem bersih dari data dummy. Silakan tambahkan kasus baru melalui menu Input Data atau unggah berkas Ms Excel SKDR.'
                          : 'Coba sesuaikan kata kunci pencarian atau sesuaikan pilihan filter minggu, desa, atau jenis kasus.'}
                      </p>
                    </div>
                  </td>
                </tr>
              ) : (
                paginatedCases.map((c, idx) => {
                  const category = c.caseCategory || getCaseCategory(c);
                  const isAlert = category === 'Kasus Alert';
                  const displayNum = c.serialNumber ?? (currentPage - 1) * pageSize + idx + 1;
                  const monthVal = c.month || getMonthFromDate(c.date);
                  const quarterVal = c.quarter || getQuarterFromMonth(monthVal);
                  return (
                    <tr key={`${c.id}-${idx}`} className="hover:bg-slate-50/70 transition-colors">
                      {/* Nomor, Tanggal & Periode */}
                      <td className="py-3 px-3.5">
                        <div className="font-mono font-bold text-slate-900">
                          No. {displayNum} <span className="text-[10px] font-normal text-slate-400">({c.id})</span>
                        </div>
                        <div className="text-[11px] text-slate-600 mt-0.5">{c.date}</div>
                        <div className="text-[10px] font-mono font-semibold text-emerald-800 bg-emerald-50 inline-block px-1.5 py-0.2 rounded mt-0.5">
                          Minggu ke-{c.epiWeek} &bull; Bln {monthVal} &bull; Tw {quarterVal} &bull; {c.year}
                        </div>
                      </td>

                      {/* Jenis Kasus */}
                      <td className="py-3 px-3.5">
                        {isAlert ? (
                          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[10.5px] font-black bg-rose-100 text-rose-800 border border-rose-300 shadow-2xs">
                            <span className="w-1.5 h-1.5 rounded-full bg-rose-500"></span>
                            Alert
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[10.5px] font-bold bg-emerald-100 text-emerald-800 border border-emerald-300 shadow-2xs">
                            <span className="w-1.5 h-1.5 rounded-full bg-emerald-500"></span>
                            Baru
                          </span>
                        )}
                      </td>

                      {/* Nama Lengkap, JK, Umur & Golongan Umur */}
                      <td className="py-3 px-3.5">
                        <div className="font-bold text-slate-900">{c.patientName}</div>
                        <div className="text-[11px] text-slate-600 mt-0.5">
                          {c.gender === 'P' || c.gender === 'Perempuan' ? 'P (Perempuan)' : 'L (Laki-laki)'} &bull; {c.ageYears} th {c.ageMonths || 0} bln
                        </div>
                        <div className="text-[10.5px] font-semibold text-teal-800">
                          Gol: {formatAgeGroupWithCode(c.ageGroup)}
                        </div>
                        {c.nik && <div className="text-[10px] text-slate-400 font-mono">NIK: {c.nik}</div>}
                      </td>

                      {/* Alamat Domisili */}
                      <td className="py-3 px-3.5">
                        <div className="font-semibold text-slate-800">{c.village}</div>
                        {(c.address || c.rt || c.rw) && (
                          <div className="text-[10.5px] text-slate-500">
                            {c.address ? c.address : ''} {c.rt ? `RT ${c.rt}` : ''} {c.rw ? `RW ${c.rw}` : ''}
                          </div>
                        )}
                        <div className="text-[10px] text-slate-400">
                          {c.village.includes('Luar Wilayah') ? 'Luar Wilayah Kerja' : 'Wilayah Kerja Unit'}
                        </div>
                        {c.sourceUnitName && (
                          <div className="mt-1 inline-flex items-center px-1.5 py-0.5 rounded bg-slate-100 border border-slate-200 text-[10px] font-bold text-slate-700">
                            {c.sourceUnitName}
                          </div>
                        )}
                      </td>

                      {/* ICD 10 & Jenis/Nama Penyakit */}
                      <td className="py-3 px-3.5">
                        <div className="flex items-center gap-1.5">
                          <span className="w-5 h-5 rounded bg-emerald-100 text-emerald-800 font-mono font-bold text-[10px] flex items-center justify-center shrink-0">
                            {c.diseaseCode}
                          </span>
                          <span className="font-bold text-slate-900">{c.diseaseName}</span>
                        </div>
                        {(() => {
                          const diseaseDef = masterDiseasesMap.get(c.diseaseCode);
                          const icdDisplay = c.icd10Code || diseaseDef?.icd10;
                          return icdDisplay ? (
                            <div className="mt-0.5">
                              <span className="font-mono text-[10px] font-bold bg-teal-50 text-teal-800 px-1.5 py-0.2 rounded border border-teal-200">
                                ICD 10: {c.icd10Code || icdDisplay}
                              </span>
                            </div>
                          ) : null;
                        })()}
                        {c.symptomsNote && (
                          <div className="text-[11px] text-slate-500 mt-1 line-clamp-1 max-w-xs" title={c.symptomsNote}>
                            {c.symptomsNote}
                          </div>
                        )}
                      </td>

                      {/* Sumber Data */}
                      <td className="py-3 px-3.5 text-slate-700 font-medium">
                        {normalizeDataSource(c.dataSource)}
                      </td>

                      {/* Status & Verify */}
                      <td className="py-3 px-3.5">
                        {isReadOnly || c.verified ? (
                          <span
                            className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-bold ${
                              c.verified
                                ? 'bg-emerald-100 text-emerald-800'
                                : 'bg-amber-100 text-amber-800'
                            }`}
                            title={c.verified ? 'Data telah diverifikasi (terkunci sesuai aturan input SKDR)' : undefined}
                          >
                            <CheckCircle2 className="w-3 h-3" />
                            {c.verified ? 'Terverifikasi' : 'Belum Verif'}
                          </span>
                        ) : (
                          <button
                            onClick={() => onToggleVerify(c.id)}
                            className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-bold transition-colors bg-amber-100 text-amber-800 hover:bg-amber-200 cursor-pointer"
                            title="Klik untuk menandai Terverifikasi"
                          >
                            <CheckCircle2 className="w-3 h-3" />
                            Belum Verif
                          </button>
                        )}
                        <div className="text-[10px] text-slate-400 mt-0.5">{c.status}</div>
                      </td>

                      {/* PE Status */}
                      <td className="py-3 px-3.5">
                        {isReadOnly || c.peConducted ? (
                          <span
                            className={`inline-flex items-center gap-1 px-2 py-0.5 rounded text-[11px] font-semibold ${
                              c.peConducted
                                ? 'bg-blue-100 text-blue-800'
                                : 'bg-slate-100 text-slate-600'
                            }`}
                            title={c.peConducted ? 'Data telah melalui PE (terkunci sesuai aturan input SKDR)' : undefined}
                          >
                            {c.peConducted ? 'Sudah PE' : 'Belum PE'}
                          </span>
                        ) : (
                          <button
                            onClick={() => onTogglePE(c.id)}
                            className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[11px] font-semibold transition-colors bg-slate-100 text-slate-600 hover:bg-slate-200 cursor-pointer"
                            title="Klik untuk menandai Sudah PE"
                          >
                            Belum PE
                          </button>
                        )}
                      </td>

                      {/* Actions */}
                      <td className="py-3 px-3.5 text-right">
                        {isReadOnly ? (
                          <span className="text-[10px] font-semibold text-slate-400">Baca-Saja</span>
                        ) : (
                        <div className="flex items-center justify-end gap-1.5">
                          <button
                            onClick={() => onEditCase(c)}
                            className="p-1 text-slate-400 hover:text-emerald-700 hover:bg-emerald-50 rounded cursor-pointer"
                            title="Edit kasus"
                          >
                            <Edit2 className="w-3.5 h-3.5" />
                          </button>
                          {pendingDeleteId === c.id ? (
                            <div className="inline-flex items-center gap-1">
                              <button
                                type="button"
                                onClick={() => {
                                  onDeleteCase(c.id);
                                  setPendingDeleteId(null);
                                }}
                                className="px-1.5 py-0.5 rounded bg-rose-600 hover:bg-rose-700 text-white text-[10px] font-bold cursor-pointer"
                              >
                                Hapus
                              </button>
                              <button
                                type="button"
                                onClick={() => setPendingDeleteId(null)}
                                className="px-1.5 py-0.5 rounded bg-slate-200 hover:bg-slate-300 text-slate-700 text-[10px] font-semibold cursor-pointer"
                              >
                                Batal
                              </button>
                            </div>
                          ) : (
                            <button
                              type="button"
                              onClick={() => setPendingDeleteId(c.id)}
                              className="p-1 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded cursor-pointer"
                              title="Hapus kasus"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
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
        </div>

        {/* Pagination controls */}
        <div className="px-4 py-3 bg-slate-50 border-t border-slate-200 flex items-center justify-between text-xs text-slate-500">
          <div>
            Menampilkan baris {(currentPage - 1) * pageSize + 1} -{' '}
            {Math.min(currentPage * pageSize, filteredCases.length)} dari total {filteredCases.length} kasus
          </div>

          <div className="flex items-center gap-1">
            <button
              onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
              disabled={currentPage === 1}
              className="p-1.5 rounded border border-slate-200 bg-white hover:bg-slate-100 disabled:opacity-40 disabled:cursor-not-allowed"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <span className="px-2 font-mono font-bold text-slate-800">
              {currentPage} / {totalPages}
            </span>
            <button
              onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
              disabled={currentPage === totalPages}
              className="p-1.5 rounded border border-slate-200 bg-white hover:bg-slate-100 disabled:opacity-40 disabled:cursor-not-allowed"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      </div>
    </>
  )}
</div>
);
};
