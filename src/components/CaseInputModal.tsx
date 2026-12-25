import React, { useState, useEffect, useMemo } from 'react';
import { X, Save, AlertCircle, Calendar, Activity } from 'lucide-react';
import { AgeGroup, SkdrCase, User } from '../types';
import { DATA_SOURCES, CURRENT_EPI_WEEK, CURRENT_YEAR } from '../data/initialSkdrData';
import {
  AGE_GROUP_OPTIONS_WITH_CODE,
  determineAgeGroup,
  getEpiWeek,
  getEpiWeekDetails,
  getMonthFromDate,
  getQuarterFromMonth,
  normalizeDataSource,
} from '../utils/epidemiology';
import { matchIcd10ToSkdr } from '../utils/excelTemplate';
import { useMasterDiseases } from '../utils/diseaseStorage';
import { useMasterVillages } from '../utils/villageStorage';

interface CaseInputModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSaveCase: (newCase: SkdrCase) => void;
  currentUser: User;
  editingCase?: SkdrCase | null;
  defaultWeek?: number;
  defaultCategory?: 'Kasus Baru' | 'Kasus Alert';
  defaultDiseaseCode?: string;
  nextNumber?: number;
}

const MONTH_NAMES_ID = [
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

export const CaseInputModal: React.FC<CaseInputModalProps> = ({
  isOpen,
  onClose,
  onSaveCase,
  currentUser,
  editingCase,
  defaultWeek,
  defaultCategory,
  defaultDiseaseCode,
  nextNumber = 1,
}) => {
  const masterDiseases = useMasterDiseases();
  const masterVillages = useMasterVillages();

  const getDefaultDateForWeek = (week: number, targetYear: number = CURRENT_YEAR) => {
    try {
      const details = getEpiWeekDetails(week, targetYear);
      const d = new Date(details.startDate);
      d.setDate(d.getDate() + 3);
      const y = d.getFullYear();
      const m = String(d.getMonth() + 1).padStart(2, '0');
      const day = String(d.getDate()).padStart(2, '0');
      return `${y}-${m}-${day}`;
    } catch {
      return new Date().toISOString().split('T')[0];
    }
  };

  const initialDate = useMemo(() => {
    if (editingCase?.date) return editingCase.date;
    if (typeof defaultWeek === 'number' && !Number.isNaN(defaultWeek)) {
      return getDefaultDateForWeek(defaultWeek, CURRENT_YEAR);
    }
    return new Date().toISOString().split('T')[0];
  }, [editingCase, defaultWeek]);

  // 16 Standard Fields
  const [serialNumber, setSerialNumber] = useState<number | string>(editingCase?.serialNumber ?? nextNumber);
  const [date, setDate] = useState<string>(initialDate);
  const [patientName, setPatientName] = useState(editingCase?.patientName || '');
  const [gender, setGender] = useState<'Laki-laki' | 'Perempuan'>(
    editingCase?.gender === 'P' || editingCase?.gender === 'Perempuan' ? 'Perempuan' : 'Laki-laki'
  );
  const [ageYears, setAgeYears] = useState<number | string>(editingCase?.ageYears ?? 10);
  const [ageMonths, setAgeMonths] = useState<number | string>(editingCase?.ageMonths ?? 0);
  const [ageGroup, setAgeGroup] = useState<AgeGroup>(editingCase?.ageGroup || '10–14 Tahun');
  const [village, setVillage] = useState(() => editingCase?.village || masterVillages[0]?.name || '');
  const [diseaseCode, setDiseaseCode] = useState(editingCase?.diseaseCode || masterDiseases[0]?.code || 'A');
  const [icd10Code, setIcd10Code] = useState<string>(
    editingCase?.icd10Code || masterDiseases.find((d) => d.code === (editingCase?.diseaseCode || 'A'))?.icd10?.split(',')[0].trim() || ''
  );
  const [dataSource, setDataSource] = useState(
    editingCase?.dataSource ? normalizeDataSource(editingCase.dataSource) : DATA_SOURCES[0]
  );
  const [caseCategory, setCaseCategory] = useState<'Kasus Baru' | 'Kasus Alert'>(editingCase?.caseCategory || 'Kasus Baru');
  const [epiWeek, setEpiWeek] = useState<number>(() => editingCase?.epiWeek || getEpiWeek(initialDate).week);
  const [month, setMonth] = useState<number>(() => editingCase?.month || getMonthFromDate(initialDate));
  const [quarter, setQuarter] = useState<number>(() => editingCase?.quarter || getQuarterFromMonth(getMonthFromDate(initialDate)));
  const [year, setYear] = useState<number>(
    () => editingCase?.year || parseInt(initialDate.slice(0, 4), 10) || getEpiWeek(initialDate).year
  );

  // Additional epidemiological audit fields
  const [nik, setNik] = useState(editingCase?.nik || '');
  const [symptomsNote, setSymptomsNote] = useState(editingCase?.symptomsNote || '');
  const [status, setStatus] = useState<'Suspek' | 'Probabel' | 'Terkonfirmasi'>(editingCase?.status || 'Suspek');
  const [verified, setVerified] = useState(editingCase?.verified ?? true);
  const [peConducted, setPeConducted] = useState(editingCase?.peConducted ?? true);
  const [errorMsg, setErrorMsg] = useState('');

  useEffect(() => {
    if (isOpen) {
      if (editingCase) {
        const dStr = editingCase.date;
        const mVal = editingCase.month || getMonthFromDate(dStr);
        setSerialNumber(editingCase.serialNumber ?? nextNumber);
        setDate(dStr);
        setPatientName(editingCase.patientName);
        setGender(editingCase.gender === 'P' || editingCase.gender === 'Perempuan' ? 'Perempuan' : 'Laki-laki');
        setAgeYears(editingCase.ageYears);
        setAgeMonths(editingCase.ageMonths ?? 0);
        setAgeGroup(editingCase.ageGroup || determineAgeGroup(editingCase.ageYears, editingCase.ageMonths ?? 0, editingCase.ageDays));
        setVillage(editingCase.village);
        setDiseaseCode(editingCase.diseaseCode);
        const matchedDis = masterDiseases.find((d) => d.code === editingCase.diseaseCode);
        setIcd10Code(editingCase.icd10Code || matchedDis?.icd10?.split(',')[0].trim() || '');
        setDataSource(normalizeDataSource(editingCase.dataSource));
        setCaseCategory(
          editingCase.caseCategory || (matchedDis?.isZeroTolerance ? 'Kasus Alert' : 'Kasus Baru')
        );
        setEpiWeek(editingCase.epiWeek || getEpiWeek(dStr).week);
        setMonth(mVal);
        setQuarter(editingCase.quarter || getQuarterFromMonth(mVal));
        setYear(editingCase.year || parseInt(dStr.slice(0, 4), 10) || getEpiWeek(dStr).year);
        setNik(editingCase.nik || '');
        setSymptomsNote(editingCase.symptomsNote || '');
        setStatus(editingCase.status);
        setVerified(editingCase.verified ?? true);
        setPeConducted(editingCase.peConducted ?? true);
        setErrorMsg('');
      } else {
        const validWeek = typeof defaultWeek === 'number' && !Number.isNaN(defaultWeek) && defaultWeek >= 1 && defaultWeek <= 53;
        const targetDate = validWeek ? getDefaultDateForWeek(defaultWeek, CURRENT_YEAR) : new Date().toISOString().split('T')[0];
        const epiInfo = getEpiWeek(targetDate);
        const mVal = getMonthFromDate(targetDate);
        const defaultDis =
          (defaultDiseaseCode ? masterDiseases.find((d) => d.code === defaultDiseaseCode) : undefined) ||
          masterDiseases.find((d) => d.code === 'A') ||
          masterDiseases[0];
        setSerialNumber(nextNumber);
        setDate(targetDate);
        setPatientName('');
        setGender('Laki-laki');
        setAgeYears(10);
        setAgeMonths(0);
        setAgeGroup(determineAgeGroup(10, 0));
        setVillage(masterVillages[0]?.name || '');
        setDiseaseCode(defaultDis?.code || 'A');
        setIcd10Code(defaultDis?.icd10?.split(',')[0].trim() || 'A09');
        setDataSource(DATA_SOURCES[0]);
        setCaseCategory(
          defaultDiseaseCode && defaultDis?.isZeroTolerance
            ? 'Kasus Alert'
            : defaultCategory || 'Kasus Baru'
        );
        setEpiWeek(validWeek ? defaultWeek! : epiInfo.week);
        setMonth(mVal);
        setQuarter(getQuarterFromMonth(mVal));
        setYear(parseInt(targetDate.slice(0, 4), 10) || epiInfo.year);
        setNik('');
        setSymptomsNote('');
        setStatus('Suspek');
        setVerified(true);
        setPeConducted(true);
        setErrorMsg('');
      }
    }
    // Intentionally omit masterDiseases, masterVillages, and nextNumber to avoid wiping form edits while modal is open
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen, editingCase?.id, defaultWeek, defaultCategory, defaultDiseaseCode]);

  if (!isOpen) return null;

  const currentYearsNum = typeof ageYears === 'string' ? parseInt(ageYears, 10) || 0 : ageYears;
  const currentMonthsNum = typeof ageMonths === 'string' ? parseInt(ageMonths, 10) || 0 : ageMonths;
  const selectedDisease = masterDiseases.find((d) => d.code === diseaseCode);

  // Build quick ICD-10 suggestions from Katalog Padanan ICD-10
  const icdSuggestions = masterDiseases.flatMap((d) =>
    (d.icd10 || '')
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean)
      .map((code) => ({ code, diseaseName: d.name, diseaseCode: d.code }))
  );

  const handleDateChange = (newDate: string) => {
    setDate(newDate);
    if (/^\d{4}-\d{2}-\d{2}$/.test(newDate)) {
      const epi = getEpiWeek(newDate);
      const mVal = getMonthFromDate(newDate);
      const yVal = parseInt(newDate.slice(0, 4), 10) || epi.year;
      setEpiWeek(epi.week);
      setMonth(mVal);
      setQuarter(getQuarterFromMonth(mVal));
      setYear(yVal);
    }
  };

  const handleWeekSelect = (targetW: number) => {
    setEpiWeek(targetW);
    const activeYear = year || CURRENT_YEAR;
    const newDate = getDefaultDateForWeek(targetW, activeYear);
    setDate(newDate);
    const mVal = getMonthFromDate(newDate);
    setMonth(mVal);
    setQuarter(getQuarterFromMonth(mVal));
    setYear(parseInt(newDate.slice(0, 4), 10) || activeYear);
  };

  const handleAgeYearsChange = (val: string) => {
    setAgeYears(val);
    const y = parseInt(val, 10) || 0;
    const m = currentMonthsNum;
    setAgeGroup(determineAgeGroup(y, m));
  };

  const handleAgeMonthsChange = (val: string) => {
    setAgeMonths(val);
    const m = parseInt(val, 10) || 0;
    const y = currentYearsNum;
    setAgeGroup(determineAgeGroup(y, m));
  };

  const handleDiseaseChange = (newCode: string) => {
    setDiseaseCode(newCode);
    const dis = masterDiseases.find((d) => d.code === newCode);
    if (dis?.icd10) {
      setIcd10Code(dis.icd10.split(',')[0].trim());
    }
    if (dis?.isZeroTolerance) {
      setCaseCategory('Kasus Alert');
    }
  };

  const handleIcd10Change = (val: string) => {
    setIcd10Code(val);
    const matched = matchIcd10ToSkdr(val, '', '', masterDiseases);
    if (matched) {
      setDiseaseCode(matched.code);
    }
  };

  const handleMonthChange = (newMonth: number) => {
    setMonth(newMonth);
    setQuarter(getQuarterFromMonth(newMonth));
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');

    if (!patientName.trim()) {
      setErrorMsg('Nama Lengkap pasien wajib diisi.');
      return;
    }

    if (nik.trim() && !/^\d{16}$/.test(nik.trim())) {
      setErrorMsg('NIK harus berjumlah tepat 16 digit angka jika diisi.');
      return;
    }

    if (!verified || !peConducted) {
      setErrorMsg('Data kasus yang diinput wajib sudah Terverifikasi oleh petugas dan sudah melalui tahap PE.');
      return;
    }

    const parsedSerial = typeof serialNumber === 'string' ? parseInt(serialNumber, 10) || nextNumber : serialNumber;

    const caseData: SkdrCase = {
      id: editingCase?.id || `CS-${year}-${epiWeek}-${Date.now().toString().slice(-4)}`,
      serialNumber: parsedSerial,
      date,
      epiWeek,
      month,
      quarter,
      year,
      caseCategory,
      patientName: patientName.trim(),
      nik: nik.trim() || undefined,
      gender,
      ageYears: currentYearsNum,
      ageMonths: currentMonthsNum,
      ageGroup,
      village,
      icd10Code: icd10Code.trim() || selectedDisease?.icd10?.split(',')[0].trim() || undefined,
      diseaseCode,
      diseaseName: selectedDisease?.name || 'Penyakit Tidak Dikenal',
      dataSource,
      symptomsNote: symptomsNote.trim() || undefined,
      status,
      verified,
      peConducted,
      reportedBy: currentUser.name,
      createdAt: editingCase?.createdAt || new Date().toISOString(),
    };

    onSaveCase(caseData);
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-xs p-4 overflow-y-auto">
      <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-3xl max-h-[92vh] flex flex-col overflow-hidden animate-in fade-in zoom-in-95 duration-200">
        {/* Header */}
        <div className="px-6 py-4 bg-emerald-800 text-white flex items-center justify-between">
          <div>
            <h2 className="text-lg font-bold">
              {editingCase ? 'Edit Data Kasus SKDR (16 Kolom)' : 'Form Input Kasus SKDR Baru (16 Kolom)'}
            </h2>
            <p className="text-xs text-emerald-200 mt-0.5">
              Format Input Data Terstandar {currentUser?.unit || 'Puskesmas Terpadu'}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="text-emerald-200 hover:text-white p-1 rounded-lg hover:bg-emerald-700 transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Body Form */}
        <form onSubmit={handleSubmit} className="p-6 overflow-y-auto space-y-4 flex-1">
          {errorMsg && (
            <div className="p-3 bg-rose-50 border border-rose-200 rounded-lg text-xs font-semibold text-rose-800 flex items-center gap-2">
              <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
              <span>{errorMsg}</span>
            </div>
          )}

          {/* Zero Tolerance Warning */}
          {selectedDisease?.isZeroTolerance && (
            <div className="p-3 bg-amber-50 border border-amber-300 rounded-lg text-xs text-amber-900 flex items-start gap-2.5">
              <AlertCircle className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
              <div>
                <strong>Perhatian: Penyakit Zero Tolerance ({selectedDisease.name})!</strong>
                <p className="mt-0.5 text-amber-800">
                  Temuan 1 kasus akan langsung memicu sinyal ALERT KLB di dashboard dan wajib dilakukan Penyelidikan Epidemiologi (PE) serta notifikasi Form W1 dalam &lt; 24 jam.
                </p>
              </div>
            </div>
          )}

          {/* Baris 1: 1. Nomor (Urutan), 2. Tanggal, 3. Nama Lengkap */}
          <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
            <div className="sm:col-span-2">
              <label className="block text-xs font-bold text-slate-700 mb-1">
                1. Nomor (Urutan)
              </label>
              <input
                type="number"
                min={1}
                value={serialNumber}
                onChange={(e) => setSerialNumber(e.target.value)}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm font-mono font-bold text-slate-800 focus:ring-2 focus:ring-emerald-500 outline-hidden"
              />
            </div>

            <div className="sm:col-span-4">
              <label className="block text-xs font-bold text-slate-700 mb-1">
                2. Tanggal <span className="text-rose-500">*</span>
              </label>
              <input
                type="date"
                required
                value={date}
                onChange={(e) => handleDateChange(e.target.value)}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm focus:ring-2 focus:ring-emerald-500 outline-hidden"
              />
            </div>

            <div className="sm:col-span-6">
              <label className="block text-xs font-bold text-slate-700 mb-1">
                3. Nama Lengkap <span className="text-rose-500">*</span>
              </label>
              <input
                type="text"
                required
                placeholder="Contoh: Muh. Aidil / Ny. Fatimah"
                value={patientName}
                onChange={(e) => setPatientName(e.target.value)}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm focus:ring-2 focus:ring-emerald-500 outline-hidden"
              />
            </div>
          </div>

          {/* Baris 2: 4. Jenis Kelamin (L/P), 5. Umur (Tahun), 6. Umur (Bulan), 7. Golongan Umur */}
          <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
            <div className="sm:col-span-3">
              <label className="block text-xs font-bold text-slate-700 mb-1">
                4. Jenis Kelamin (L/P) <span className="text-rose-500">*</span>
              </label>
              <select
                value={gender}
                onChange={(e) => setGender(e.target.value as 'Laki-laki' | 'Perempuan')}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm bg-white font-semibold text-slate-800 focus:ring-2 focus:ring-emerald-500 outline-hidden"
              >
                <option value="Laki-laki">L (Laki-laki)</option>
                <option value="Perempuan">P (Perempuan)</option>
              </select>
            </div>

            <div className="sm:col-span-2">
              <label className="block text-xs font-bold text-slate-700 mb-1">
                5. Umur (Tahun) <span className="text-rose-500">*</span>
              </label>
              <input
                type="number"
                min={0}
                max={125}
                value={ageYears}
                onChange={(e) => handleAgeYearsChange(e.target.value)}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm font-mono focus:ring-2 focus:ring-emerald-500 outline-hidden"
              />
            </div>

            <div className="sm:col-span-2">
              <label className="block text-xs font-bold text-slate-700 mb-1">
                6. Umur (Bulan)
              </label>
              <input
                type="number"
                min={0}
                max={1500}
                value={ageMonths}
                onChange={(e) => handleAgeMonthsChange(e.target.value)}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm font-mono focus:ring-2 focus:ring-emerald-500 outline-hidden"
              />
            </div>

            <div className="sm:col-span-5">
              <label className="block text-xs font-bold text-slate-700 mb-1 flex items-center justify-between gap-1">
                <span>
                  7. Golongan Umur (a s/d l) <span className="text-rose-500">*</span>
                </span>
                <span className="text-[10px] font-bold text-emerald-700 bg-emerald-50 px-1.5 py-0.5 rounded border border-emerald-200">
                  Sinkron Umur
                </span>
              </label>
              <select
                value={ageGroup}
                onChange={(e) => setAgeGroup(e.target.value as AgeGroup)}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm bg-white font-semibold text-emerald-950 focus:ring-2 focus:ring-emerald-500 outline-hidden"
              >
                {AGE_GROUP_OPTIONS_WITH_CODE.map((opt) => (
                  <option key={opt.code} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Baris 3: 8. Alamat Domisili (Kelola Wilayah Kerja), 9. ICD 10, 10. Jenis/Nama Penyakit */}
          <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
            <div className="sm:col-span-4">
              <label className="block text-xs font-bold text-slate-700 mb-1">
                8. Alamat Domisili <span className="text-rose-500">*</span>
              </label>
              <select
                value={village}
                onChange={(e) => setVillage(e.target.value)}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm bg-white focus:ring-2 focus:ring-emerald-500 outline-hidden"
              >
                {village && !masterVillages.some((v) => v.name === village) && (
                  <option value={village}>{village} (Arsip)</option>
                )}
                {masterVillages.map((v) => (
                  <option key={v.id} value={v.name}>
                    {v.name}
                  </option>
                ))}
              </select>
              <span className="text-[10px] text-slate-500 mt-0.5 block">
                Sumber: Kelola Wilayah Kerja
              </span>
            </div>

            <div className="sm:col-span-3">
              <label className="block text-xs font-bold text-slate-700 mb-1">
                9. ICD 10 <span className="text-rose-500">*</span>
              </label>
              <input
                type="text"
                list="icd10-catalog-list"
                value={icd10Code}
                onChange={(e) => handleIcd10Change(e.target.value)}
                placeholder="Misal: A09 / J06.9"
                className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm font-mono font-bold uppercase text-emerald-900 focus:ring-2 focus:ring-emerald-500 outline-hidden"
              />
              <datalist id="icd10-catalog-list">
                {icdSuggestions.map((item) => (
                  <option key={`${item.diseaseCode}-${item.code}`} value={item.code}>
                    {item.code} - {item.diseaseName}
                  </option>
                ))}
              </datalist>
              <span className="text-[10px] text-slate-500 mt-0.5 block">
                Katalog Padanan ICD-10
              </span>
            </div>

            <div className="sm:col-span-5">
              <label className="block text-xs font-bold text-slate-700 mb-1">
                10. Jenis/Nama Penyakit <span className="text-rose-500">*</span>
              </label>
              <select
                value={diseaseCode}
                onChange={(e) => handleDiseaseChange(e.target.value)}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm bg-white focus:ring-2 focus:ring-emerald-500 outline-hidden"
              >
                {diseaseCode && !masterDiseases.some((d) => d.code === diseaseCode) && (
                  <option value={diseaseCode}>[{diseaseCode}] {editingCase?.diseaseName || diseaseCode}</option>
                )}
                {masterDiseases.map((d) => (
                  <option key={d.code} value={d.code}>
                    [{d.code}] {d.name} {d.isZeroTolerance ? '🚨' : ''}
                  </option>
                ))}
              </select>
              <span className="text-[10px] text-slate-500 mt-0.5 block">
                Sinkron Katalog Padanan ICD-10
              </span>
            </div>
          </div>

          {/* Disease Reference Card */}
          {selectedDisease && (
            <div className="p-3 bg-slate-50 rounded-xl border border-slate-200 text-xs space-y-1.5">
              <div className="flex flex-wrap items-center justify-between gap-1 text-[11px]">
                <div className="flex items-center gap-1.5">
                  <span className="font-bold text-slate-800">Padanan Katalog ICD-10:</span>
                  <span className="font-mono bg-white px-2 py-0.5 rounded border border-slate-300 font-semibold text-emerald-800">
                    {selectedDisease.icd10 || '-'}
                  </span>
                </div>
                {selectedDisease.isZeroTolerance && (
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 bg-rose-100 text-rose-800 font-bold rounded text-[10px]">
                    🚨 Zero Tolerance (1 Kasus = ALERT)
                  </span>
                )}
              </div>
              {selectedDisease.icd10Detail && (
                <p className="text-[11px] text-slate-600 font-mono bg-white/80 p-1.5 rounded border border-slate-200/80 leading-relaxed">
                  {selectedDisease.icd10Detail}
                </p>
              )}
            </div>
          )}

          {/* Baris 4: 11. Sumber Data & 12. Jenis Kasus */}
          <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
            <div className="sm:col-span-6">
              <label className="block text-xs font-bold text-slate-700 mb-1">
                11. Sumber Data (10 Unit Resmi) <span className="text-rose-500">*</span>
              </label>
              <select
                value={dataSource}
                onChange={(e) => setDataSource(e.target.value)}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm bg-white focus:ring-2 focus:ring-emerald-500 outline-hidden"
              >
                {dataSource && !DATA_SOURCES.includes(dataSource) && (
                  <option value={dataSource}>{dataSource}</option>
                )}
                {DATA_SOURCES.map((source) => (
                  <option key={source} value={source}>
                    {source}
                  </option>
                ))}
              </select>
            </div>

            <div className="sm:col-span-6">
              <label className="block text-xs font-bold text-slate-700 mb-1 flex items-center gap-1.5">
                <Activity className="w-3.5 h-3.5 text-teal-600" />
                <span>12. Jenis Kasus <span className="text-rose-500">*</span></span>
              </label>
              <select
                value={caseCategory}
                onChange={(e) => setCaseCategory(e.target.value as 'Kasus Baru' | 'Kasus Alert')}
                className={`w-full px-3 py-2 border rounded-lg text-sm font-bold focus:ring-2 outline-hidden ${
                  caseCategory === 'Kasus Alert'
                    ? 'bg-rose-50 border-rose-400 text-rose-900 focus:ring-rose-500'
                    : 'bg-white border-slate-300 text-emerald-950 focus:ring-emerald-500'
                }`}
              >
                <option value="Kasus Baru">Baru (Kasus Rutin SKDR)</option>
                <option value="Kasus Alert">Alert (Sinyal KLB / Zero Tolerance)</option>
              </select>
            </div>
          </div>

          {/* Baris 5: 13. Minggu Ke, 14. Bulan Ke, 15. Triwulan Ke, 16. Tahun */}
          <div className="p-3.5 bg-emerald-50/70 border border-emerald-200 rounded-xl space-y-2.5">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div className="flex items-center gap-2 flex-wrap">
                <div className="w-6 h-6 rounded-md bg-emerald-600 text-white flex items-center justify-center font-bold text-xs shadow-2xs">
                  <Calendar className="w-3.5 h-3.5" />
                </div>
                <span className="text-xs font-bold text-emerald-950">
                  Periode Pelaporan (13–16)
                </span>
                <span className="px-2 py-0.5 rounded bg-emerald-100 text-emerald-900 border border-emerald-300 text-[10px] font-bold">
                  Tersinkronisasi otomatis saat input Tanggal
                </span>
              </div>
              <button
                type="button"
                onClick={() => handleWeekSelect(CURRENT_EPI_WEEK)}
                className={`px-2.5 py-1 rounded text-[11px] font-bold cursor-pointer transition-colors shrink-0 ${
                  epiWeek === CURRENT_EPI_WEEK
                    ? 'bg-emerald-700 text-white'
                    : 'bg-white border border-emerald-300 text-emerald-800 hover:bg-emerald-100'
                }`}
              >
                Minggu Berjalan (Minggu ke-{CURRENT_EPI_WEEK})
              </button>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <div>
                <label className="block text-[11px] font-bold text-emerald-950 mb-1">
                  13. Minggu Ke
                </label>
                <select
                  value={epiWeek}
                  onChange={(e) => handleWeekSelect(Number(e.target.value))}
                  className="w-full px-2.5 py-1.5 border border-emerald-300 rounded-lg text-xs font-bold bg-white text-slate-800 focus:ring-2 focus:ring-emerald-500 outline-hidden"
                >
                  {Array.from({ length: 53 }, (_, i) => i + 1).map((w) => (
                    <option key={w} value={w}>
                      Minggu ke-{w}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-[11px] font-bold text-emerald-950 mb-1">
                  14. Bulan Ke
                </label>
                <select
                  value={month}
                  onChange={(e) => handleMonthChange(Number(e.target.value))}
                  className="w-full px-2.5 py-1.5 border border-emerald-300 rounded-lg text-xs font-bold bg-white text-slate-800 focus:ring-2 focus:ring-emerald-500 outline-hidden"
                >
                  {MONTH_NAMES_ID.map((mName, idx) => (
                    <option key={idx + 1} value={idx + 1}>
                      Bulan ke-{idx + 1} ({mName})
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-[11px] font-bold text-emerald-950 mb-1">
                  15. Triwulan Ke
                </label>
                <select
                  value={quarter}
                  onChange={(e) => setQuarter(Number(e.target.value))}
                  className="w-full px-2.5 py-1.5 border border-emerald-300 rounded-lg text-xs font-bold bg-white text-slate-800 focus:ring-2 focus:ring-emerald-500 outline-hidden"
                >
                  {[1, 2, 3, 4].map((q) => (
                    <option key={q} value={q}>
                      Triwulan ke-{q}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-[11px] font-bold text-emerald-950 mb-1">
                  16. Tahun
                </label>
                <input
                  type="number"
                  min={2020}
                  max={2035}
                  value={year}
                  onChange={(e) => setYear(parseInt(e.target.value, 10) || CURRENT_YEAR)}
                  className="w-full px-2.5 py-1.5 border border-emerald-300 rounded-lg text-xs font-mono font-bold bg-white text-slate-800 focus:ring-2 focus:ring-emerald-500 outline-hidden"
                />
              </div>
            </div>
          </div>

          {/* Opsional: NIK & Catatan Klinis */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                NIK (Opsional, 16 Digit)
              </label>
              <input
                type="text"
                maxLength={16}
                placeholder="731404..."
                value={nik}
                onChange={(e) => setNik(e.target.value.replace(/\D/g, ''))}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs font-mono focus:ring-2 focus:ring-emerald-500 outline-hidden"
              />
            </div>

            <div className="sm:col-span-2">
              <label className="block text-xs font-bold text-slate-700 mb-1">
                Gejala Klinis / Catatan Tambahan (Opsional)
              </label>
              <input
                type="text"
                placeholder="Contoh: Demam 3 hari, uji tourniquet (+), trombosit 82.000..."
                value={symptomsNote}
                onChange={(e) => setSymptomsNote(e.target.value)}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs focus:ring-2 focus:ring-emerald-500 outline-hidden"
              />
            </div>
          </div>

          {/* Status & Checkboxes */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-2 border-t border-slate-200">
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                Status Kasus
              </label>
              <select
                value={status}
                onChange={(e) => setStatus(e.target.value as 'Suspek' | 'Probabel' | 'Terkonfirmasi')}
                className="w-full px-3 py-1.5 border border-slate-300 rounded-lg text-xs bg-white"
              >
                <option value="Suspek">Suspek</option>
                <option value="Probabel">Probabel</option>
                <option value="Terkonfirmasi">Terkonfirmasi (Lab/Klinis)</option>
              </select>
            </div>

            <div className="flex flex-col justify-center gap-0.5 pt-3">
              <div className="flex items-center gap-2">
                <input
                  type="checkbox"
                  id="verifiedCheck"
                  checked={verified}
                  disabled
                  readOnly
                  className="rounded border-slate-300 text-emerald-600 w-4 h-4 opacity-90 cursor-not-allowed"
                />
                <label htmlFor="verifiedCheck" className="text-xs font-semibold text-emerald-900">
                  Terverifikasi oleh Petugas
                </label>
              </div>
              <span className="text-[10px] text-slate-500 pl-6">Wajib aktif (otomatis terkunci)</span>
            </div>

            <div className="flex flex-col justify-center gap-0.5 pt-3">
              <div className="flex items-center gap-2">
                <input
                  type="checkbox"
                  id="peCheck"
                  checked={peConducted}
                  disabled
                  readOnly
                  className="rounded border-slate-300 text-blue-600 w-4 h-4 opacity-90 cursor-not-allowed"
                />
                <label htmlFor="peCheck" className="text-xs font-semibold text-blue-900">
                  Sudah Penyelidikan Lapangan (PE)
                </label>
              </div>
              <span className="text-[10px] text-slate-500 pl-6">Wajib aktif (otomatis terkunci)</span>
            </div>
          </div>
        </form>

        {/* Footer actions */}
        <div className="px-6 py-3.5 bg-slate-50 border-t border-slate-200 flex items-center justify-between">
          <div className="text-xs text-slate-500">
            Dicatat oleh: <strong className="text-slate-800">{currentUser.name}</strong>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 border border-slate-300 rounded-lg text-xs font-semibold text-slate-700 hover:bg-slate-100 transition-colors cursor-pointer"
            >
              Batal
            </button>
            <button
              type="button"
              onClick={handleSubmit}
              className="inline-flex items-center gap-1.5 px-4 py-2 bg-emerald-700 hover:bg-emerald-800 text-white rounded-lg text-xs font-bold shadow-sm transition-colors cursor-pointer"
            >
              <Save className="w-4 h-4" />
              Simpan Data Kasus
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
