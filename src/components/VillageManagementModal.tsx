import React, { useState, useMemo, useRef, useEffect, useCallback } from 'react';
import {
  X,
  Search,
  MapPin,
  Building2,
  Users,
  Compass,
  FileSpreadsheet,
  Download,
  Upload,
  Plus,
  Edit2,
  Trash2,
  RotateCcw,
  RefreshCw,
  AlertTriangle,
  CheckCircle2,
  Info,
  ShieldAlert,
  ArrowRight,
  Globe,
  Database,
  HelpCircle,
  Hash,
  Activity,
  Layers,
  PhoneCall,
  UserCheck
} from 'lucide-react';
import { VillageInfo, SkdrCase, User } from '../types';
import {
  useMasterVillages,
  addMasterVillage,
  updateMasterVillage,
  deleteMasterVillage,
  resetMasterVillagesToDefault,
  exportMasterVillagesJSON,
  importMasterVillagesJSON,
  syncVillagesFromBoundaryFeatures
} from '../utils/villageStorage';
import { normalizeVillageKey } from '../utils/epidemiology';
import {
  formatKecamatanLabel,
  getFormalUnitName,
  getPuskesmasDisplayName,
  stripKecamatanPrefix,
} from '../utils/puskesmasFormatter';
import {
  StoredBoundariesMap,
  StoredUnitBoundary,
  BOUNDARIES_UPDATED_EVENT,
  UNIT_BOUNDARY_UPDATED_EVENT,
  fetchCentralBoundaries,
  fetchUnitBoundary,
} from '../utils/boundaryGeojson';
import { BoundaryUploadModal } from './BoundaryUploadModal';
import { UnitBoundaryUploadModal } from './UnitBoundaryUploadModal';
import type { DirectoryUnit } from './PuskesmasManagerModal';

interface VillageManagementModalProps {
  isOpen: boolean;
  onClose: () => void;
  cases: SkdrCase[];
  onOpenMap?: () => void;
  currentUser?: User;
  isAggregateMode?: boolean;
  availableUnits?: DirectoryUnit[];
}

const isLuarVillageEntry = (v: VillageInfo): boolean =>
  v.type === 'Luar Wilayah' ||
  v.id === 'v-10' ||
  v.id === 'luar-wilayah-all' ||
  v.name.trim().toLowerCase().includes('luar wilayah');

export const VillageManagementModal: React.FC<VillageManagementModalProps> = ({
  isOpen,
  onClose,
  cases,
  onOpenMap,
  currentUser,
  isAggregateMode = false,
  availableUnits = [],
}) => {
  const masterVillages = useMasterVillages();
  const [activeTab, setActiveTab] = useState<'list' | 'guide'>('list');
  const [searchTerm, setSearchTerm] = useState('');
  const [filterType, setFilterType] = useState<'all' | 'Kelurahan' | 'Desa' | 'Luar Wilayah'>('all');
  const [filterUnit, setFilterUnit] = useState<string>('all');

  // Form State for Add / Edit
  const [isFormOpen, setIsFormOpen] = useState(false);
  const [formMode, setFormMode] = useState<'add' | 'edit'>('add');
  const [editingTargetId, setEditingTargetId] = useState<string>('');
  const [formName, setFormName] = useState('');
  const [formType, setFormType] = useState<'Kelurahan' | 'Desa' | 'Luar Wilayah'>('Desa');
  const [formPopulation, setFormPopulation] = useState<number | string>(3000);
  const [formAreaKm2, setFormAreaKm2] = useState<number | string>(10.5);
  const [formLat, setFormLat] = useState<number | string>(-4.0080);
  const [formLng, setFormLng] = useState<number | string>(119.8150);
  const [formKemendagriCode, setFormKemendagriCode] = useState('');
  const [formBpsCode, setFormBpsCode] = useState('');
  const [formHeadOfVillage, setFormHeadOfVillage] = useState('');
  const [formPhone, setFormPhone] = useState('');
  const [formError, setFormError] = useState('');

  // Delete & Reset Confirmation State
  const [deletingVillage, setDeletingVillage] = useState<VillageInfo | null>(null);
  const [isResetConfirmOpen, setIsResetConfirmOpen] = useState(false);

  // Status Toast Feedback
  const [feedback, setFeedback] = useState<{
    type: 'success' | 'error' | 'info';
    message: string;
  } | null>(null);

  // File Input Ref for JSON Import
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Unit GeoJSON Boundary Sync State
  const [unitBoundary, setUnitBoundary] = useState<StoredUnitBoundary | null>(null);
  const [isUnitBoundaryOpen, setIsUnitBoundaryOpen] = useState(false);

  // Central GeoJSON Boundary State (Admin Utama / Dinas Kesehatan)
  const isSuperAdmin = currentUser?.role === 'super_admin';
  const [centralBoundaries, setCentralBoundaries] = useState<StoredBoundariesMap>({
    kabupaten: null,
    kecamatan: null,
    desa: null,
  });
  const [isCentralBoundaryOpen, setIsCentralBoundaryOpen] = useState(false);

  const loadUnitBoundary = useCallback(async () => {
    if (isAggregateMode || !currentUser?.puskesmasId) {
      setUnitBoundary(null);
      return;
    }
    const b = await fetchUnitBoundary();
    setUnitBoundary(b);
  }, [isAggregateMode, currentUser?.puskesmasId]);

  const loadCentralBoundaries = useCallback(async () => {
    if (!isSuperAdmin || !isAggregateMode) return;
    try {
      const data = await fetchCentralBoundaries();
      setCentralBoundaries(data || { kabupaten: null, kecamatan: null, desa: null });
    } catch {
      // keep existing state
    }
  }, [isSuperAdmin, isAggregateMode]);

  useEffect(() => {
    if (!isOpen) return;
    loadUnitBoundary();
    loadCentralBoundaries();
    const unitHandler = () => {
      loadUnitBoundary();
    };
    const centralHandler = () => {
      loadCentralBoundaries();
    };
    window.addEventListener(UNIT_BOUNDARY_UPDATED_EVENT, unitHandler);
    window.addEventListener(BOUNDARIES_UPDATED_EVENT, centralHandler);
    return () => {
      window.removeEventListener(UNIT_BOUNDARY_UPDATED_EVENT, unitHandler);
      window.removeEventListener(BOUNDARIES_UPDATED_EVENT, centralHandler);
    };
  }, [isOpen, loadUnitBoundary, loadCentralBoundaries]);

  const unitBoundaryCount = unitBoundary?.geojson?.features?.length || 0;

  const handleSyncFromUnitBoundary = () => {
    if (isAggregateMode) return;
    const features = unitBoundary?.geojson?.features || [];
    if (features.length === 0) {
      setIsUnitBoundaryOpen(true);
      return;
    }
    const res = syncVillagesFromBoundaryFeatures(features, unitBoundary?.nameProperty || null);
    setFeedback({
      type: res.added > 0 || res.updated > 0 ? 'success' : 'info',
      message: res.message,
    });
  };

  // Unit dropdown options for county-wide aggregate mode
  const unitOptions = useMemo(() => {
    const map = new Map<string, string>();
    availableUnits.forEach((u) => {
      if (u.id && u.name) map.set(u.id, u.name);
    });
    masterVillages.forEach((v) => {
      if (v.sourceUnitId && v.sourceUnitName && !map.has(v.sourceUnitId)) {
        map.set(v.sourceUnitId, v.sourceUnitName);
      }
    });
    return Array.from(map.entries())
      .map(([id, name]) => ({ id, name }))
      .sort((a, b) => a.name.localeCompare(b.name, 'id'));
  }, [availableUnits, masterVillages]);

  // Map of cases count — in aggregate mode isolate by sourceUnitId + normalized village key
  const casesCountByVillage = useMemo(() => {
    const map = new Map<string, number>();
    let luarWilayahTotal = 0;
    cases.forEach((c) => {
      const k = normalizeVillageKey(c.village);
      if (!k) return;
      if (isAggregateMode) {
        if (k.includes('luar wilayah')) {
          luarWilayahTotal += 1;
        } else {
          const compositeKey = `${c.sourceUnitId || ''}::${k}`;
          map.set(compositeKey, (map.get(compositeKey) || 0) + 1);
        }
      } else {
        map.set(k, (map.get(k) || 0) + 1);
      }
    });
    if (isAggregateMode) {
      map.set('__luar_wilayah_all__', luarWilayahTotal);
    }
    return map;
  }, [cases, isAggregateMode]);

  const getVillageCaseCount = (village: VillageInfo): number => {
    if (isAggregateMode) {
      if (isLuarVillageEntry(village)) {
        return casesCountByVillage.get('__luar_wilayah_all__') || 0;
      }
      return casesCountByVillage.get(`${village.sourceUnitId || ''}::${normalizeVillageKey(village.name)}`) || 0;
    }
    return casesCountByVillage.get(normalizeVillageKey(village.name)) || 0;
  };

  // Villages scoped by selected unit (when in aggregate mode)
  const unitScopedVillages = useMemo(() => {
    if (!isAggregateMode || filterUnit === 'all') return masterVillages;
    return masterVillages.filter((v) => v.sourceUnitId === filterUnit);
  }, [masterVillages, isAggregateMode, filterUnit]);

  // Cases scoped by selected unit (when in aggregate mode)
  const unitScopedCasesCount = useMemo(() => {
    if (!isAggregateMode || filterUnit === 'all') return cases.length;
    return cases.filter((c) => c.sourceUnitId === filterUnit).length;
  }, [cases, isAggregateMode, filterUnit]);

  // Filtered village list
  const filteredVillages = useMemo(() => {
    const q = searchTerm.toLowerCase();
    return unitScopedVillages.filter((v) => {
      const matchesSearch =
        !q ||
        v.name.toLowerCase().includes(q) ||
        (v.kemendagriCode && v.kemendagriCode.toLowerCase().includes(q)) ||
        (v.bpsCode && v.bpsCode.toLowerCase().includes(q)) ||
        (v.headOfVillage && v.headOfVillage.toLowerCase().includes(q)) ||
        (v.sourceUnitName && v.sourceUnitName.toLowerCase().includes(q));

      const matchesType = filterType === 'all' || v.type === filterType;
      return matchesSearch && matchesType;
    });
  }, [unitScopedVillages, searchTerm, filterType]);

  // Aggregate stats (scoped by selected unit in aggregate mode)
  const binaanVillages = useMemo(
    () => unitScopedVillages.filter((v) => !isLuarVillageEntry(v)),
    [unitScopedVillages]
  );

  const hasLuarRow = useMemo(
    () => unitScopedVillages.some((v) => isLuarVillageEntry(v)),
    [unitScopedVillages]
  );

  const totalPopulation = useMemo(() => {
    return binaanVillages.reduce((sum, v) => sum + (Number(v.population) || 0), 0);
  }, [binaanVillages]);

  const totalAreaKm2 = useMemo(() => {
    return binaanVillages.reduce((sum, v) => sum + (Number(v.areaKm2) || 0), 0);
  }, [binaanVillages]);

  const mappedPercentage = useMemo(() => {
    if (binaanVillages.length === 0) return 0;
    const valid = binaanVillages.filter(
      (v) =>
        Array.isArray(v.coordinates) &&
        v.coordinates.length === 2 &&
        Number.isFinite(Number(v.coordinates[0])) &&
        Number.isFinite(Number(v.coordinates[1])) &&
        (Number(v.coordinates[0]) !== 0 || Number(v.coordinates[1]) !== 0)
    ).length;
    return Math.round((valid / binaanVillages.length) * 100);
  }, [binaanVillages]);

  const totalUnitsRepresented = useMemo(() => {
    if (availableUnits.length > 0) return availableUnits.length;
    return new Set(masterVillages.map((v) => v.sourceUnitId).filter(Boolean)).size;
  }, [availableUnits, masterVillages]);

  if (!isOpen) return null;

  // Open Form for Adding New Village
  const handleOpenAddForm = () => {
    if (isAggregateMode) return;
    setFormMode('add');
    setEditingTargetId('');
    setFormName('');
    setFormType('Desa');
    setFormPopulation(3200);
    setFormAreaKm2(12.0);
    setFormLat(-4.0050);
    setFormLng(119.8200);
    setFormKemendagriCode('73.14.05.20xx');
    setFormBpsCode('7314050xxx');
    setFormHeadOfVillage('');
    setFormPhone('');
    setFormError('');
    setIsFormOpen(true);
  };

  // Open Form for Editing Existing Village
  const handleOpenEditForm = (village: VillageInfo) => {
    if (isAggregateMode) return;
    setFormMode('edit');
    setEditingTargetId(village.id);
    setFormName(village.name);
    setFormType(village.type);
    setFormPopulation(village.population || 0);
    setFormAreaKm2(village.areaKm2 || 0);
    setFormLat(village.coordinates ? village.coordinates[0] : -4.0080);
    setFormLng(village.coordinates ? village.coordinates[1] : 119.8150);
    setFormKemendagriCode(village.kemendagriCode || '');
    setFormBpsCode(village.bpsCode || '');
    setFormHeadOfVillage(village.headOfVillage || '');
    setFormPhone(village.phone || '');
    setFormError('');
    setIsFormOpen(true);
  };

  // Submit Add or Edit Form
  const handleSubmitForm = (e: React.FormEvent) => {
    e.preventDefault();
    setFormError('');

    const cleanName = formName.trim();
    if (!cleanName) {
      setFormError('Nama Desa / Kelurahan tidak boleh kosong.');
      return;
    }

    const pop = Number(formPopulation);
    if (isNaN(pop) || pop < 0) {
      setFormError('Jumlah penduduk harus berupa angka valid (minimal 0).');
      return;
    }

    const lat = Number(formLat);
    const lng = Number(formLng);
    if (isNaN(lat) || isNaN(lng)) {
      setFormError('Koordinat Latitude dan Longitude harus berupa angka desimal valid.');
      return;
    }

    const area = Number(formAreaKm2) || 0;

    if (formMode === 'add') {
      const res = addMasterVillage({
        name: cleanName,
        type: formType,
        population: pop,
        areaKm2: area,
        coordinates: [lat, lng],
        kemendagriCode: formKemendagriCode.trim() || '-',
        bpsCode: formBpsCode.trim() || '-',
        headOfVillage: formHeadOfVillage.trim() || undefined,
        phone: formPhone.trim() || undefined,
      });

      if (res.success) {
        setFeedback({ type: 'success', message: res.message });
        setIsFormOpen(false);
      } else {
        setFormError(res.message);
      }
    } else {
      const res = updateMasterVillage(editingTargetId, {
        name: cleanName,
        type: formType,
        population: pop,
        areaKm2: area,
        coordinates: [lat, lng],
        kemendagriCode: formKemendagriCode.trim() || '-',
        bpsCode: formBpsCode.trim() || '-',
        headOfVillage: formHeadOfVillage.trim() || undefined,
        phone: formPhone.trim() || undefined,
      });

      if (res.success) {
        setFeedback({ type: 'success', message: res.message });
        setIsFormOpen(false);
      } else {
        setFormError(res.message);
      }
    }
  };

  // Confirm and Execute Deletion
  const handleExecuteDelete = () => {
    if (isAggregateMode || !deletingVillage) return;
    const res = deleteMasterVillage(deletingVillage.id);
    if (res.success) {
      setFeedback({ type: 'success', message: res.message });
    } else {
      setFeedback({ type: 'error', message: res.message });
    }
    setDeletingVillage(null);
  };

  // Reset to Default Confirmation
  const handleResetToDefault = () => {
    if (isAggregateMode) return;
    setIsResetConfirmOpen(true);
  };

  const handleExecuteReset = () => {
    if (isAggregateMode) return;
    resetMasterVillagesToDefault();
    setIsResetConfirmOpen(false);
    setFeedback({
      type: 'info',
      message: `Daftar wilayah kerja berhasil direset ke daftar standar ${getPuskesmasDisplayName(currentUser?.unit)}.`,
    });
  };

  // Handle JSON Import
  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (isAggregateMode) return;
    const file = e.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = (event) => {
      try {
        const content = event.target?.result as string;
        const res = importMasterVillagesJSON(content);
        if (res.success) {
          setFeedback({ type: 'success', message: res.message });
        } else {
          setFeedback({ type: 'error', message: res.message });
        }
      } catch (err: any) {
        setFeedback({ type: 'error', message: `Gagal membaca file: ${err.message}` });
      }
    };
    reader.readAsText(file);
    // Reset input so same file can be selected again
    e.target.value = '';
  };

  return (
    <div className="fixed inset-0 z-50 overflow-y-auto bg-slate-900/70 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4">
      <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-5xl overflow-hidden flex flex-col max-h-[92vh] animate-in fade-in zoom-in-95 duration-200">
        
        {/* Modal Header */}
        <div className="px-6 py-4 bg-gradient-to-r from-emerald-800 via-teal-800 to-emerald-900 text-white flex items-center justify-between shrink-0 shadow-md">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-white/10 border border-white/20 flex items-center justify-center text-emerald-200 shrink-0">
              <MapPin className="w-6 h-6" />
            </div>
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <h2 className="text-lg font-black tracking-tight text-white">
                  {isAggregateMode
                    ? 'Rekap Wilayah Kerja Seluruh Unit'
                    : 'Kelola Master Wilayah Kerja Puskesmas'}
                </h2>
                <span
                  className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider ${
                    isAggregateMode
                      ? 'bg-sky-300 text-slate-950'
                      : 'bg-amber-400 text-amber-950'
                  }`}
                >
                  {isAggregateMode ? 'Baca-Saja' : 'Admin & Surveilans'}
                </span>
              </div>
              <p className="text-xs text-emerald-200/90 font-medium">
                {isAggregateMode
                  ? `${getFormalUnitName(currentUser?.unit)} • ${totalUnitsRepresented} unit • Mode Pemantauan Lintas Unit`
                  : [
                      getFormalUnitName(currentUser?.unit),
                      formatKecamatanLabel(currentUser?.kecamatan),
                      currentUser?.kabupaten || '',
                    ].filter(Boolean).join(' • ')}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="p-1.5 rounded-xl hover:bg-white/10 text-emerald-200 hover:text-white transition-colors cursor-pointer"
              title="Tutup Modal"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Tab Navigation */}
        <div className="bg-slate-100 border-b border-slate-200 px-6 flex items-center justify-between gap-4 shrink-0">
          <div className="flex items-center gap-2 py-2">
            <button
              type="button"
              onClick={() => setActiveTab('list')}
              className={`px-4 py-2 rounded-xl text-xs font-bold transition-all flex items-center gap-2 cursor-pointer ${
                activeTab === 'list'
                  ? 'bg-white text-emerald-950 shadow-xs border border-slate-200/80 font-black'
                  : 'text-slate-600 hover:text-slate-900 hover:bg-white/60'
              }`}
            >
              <Building2 className="w-4 h-4 text-emerald-700" />
              <span>
                {isAggregateMode
                  ? `Daftar Wilayah Seluruh Unit (${unitScopedVillages.length})`
                  : `Daftar & Pengelolaan Wilayah (${masterVillages.length})`}
              </span>
            </button>

            <button
              type="button"
              onClick={() => setActiveTab('guide')}
              className={`px-4 py-2 rounded-xl text-xs font-bold transition-all flex items-center gap-2 cursor-pointer ${
                activeTab === 'guide'
                  ? 'bg-white text-emerald-950 shadow-xs border border-slate-200/80 font-black'
                  : 'text-slate-600 hover:text-slate-900 hover:bg-white/60'
              }`}
            >
              <HelpCircle className="w-4 h-4 text-blue-700" />
              <span>Panduan Penambahan / Pengurangan Wilayah</span>
            </button>
          </div>

          {/* Quick Info */}
          <div className="hidden md:flex items-center gap-3 text-xs text-slate-500 font-semibold">
            <span className="flex items-center gap-1.5">
              <Users className="w-3.5 h-3.5 text-slate-400" />
              <span>Total Penduduk: <strong className="text-slate-800">{totalPopulation.toLocaleString('id-ID')}</strong> jiwa</span>
            </span>
            <span>•</span>
            <span className="flex items-center gap-1.5">
              <Compass className="w-3.5 h-3.5 text-slate-400" />
              <span>Luas: <strong className="text-slate-800">{totalAreaKm2.toFixed(1)}</strong> km²</span>
            </span>
          </div>
        </div>

        {/* Feedback Alert Toast */}
        {feedback && (
          <div
            className={`mx-6 mt-3 px-4 py-3 rounded-xl border flex items-center justify-between text-xs font-medium animate-in fade-in duration-150 shrink-0 ${
              feedback.type === 'success'
                ? 'bg-emerald-50 border-emerald-300 text-emerald-900'
                : feedback.type === 'error'
                ? 'bg-rose-50 border-rose-300 text-rose-900'
                : 'bg-blue-50 border-blue-300 text-blue-900'
            }`}
          >
            <div className="flex items-center gap-2.5">
              {feedback.type === 'success' ? (
                <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0" />
              ) : feedback.type === 'error' ? (
                <AlertTriangle className="w-4 h-4 text-rose-700 shrink-0" />
              ) : (
                <Info className="w-4 h-4 text-blue-700 shrink-0" />
              )}
              <span>{feedback.message}</span>
            </div>
            <button
              type="button"
              onClick={() => setFeedback(null)}
              className="text-slate-500 hover:text-slate-800 ml-4 cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        {/* Modal Body Content */}
        <div className="p-6 overflow-y-auto flex-1 space-y-5">
          {activeTab === 'list' && (
            <>
              {/* Summary Cards */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div className="bg-slate-50 border border-slate-200/80 rounded-xl p-3 shadow-2xs">
                  <div className="flex items-center justify-between text-slate-500 text-[11px] font-bold uppercase tracking-wider mb-1">
                    <span>Wilayah Binaan</span>
                    <Building2 className="w-4 h-4 text-emerald-700" />
                  </div>
                  <div className="text-xl font-black text-slate-900">
                    {binaanVillages.length}{' '}
                    <span className="text-xs font-medium text-slate-500">Desa/Kel</span>
                  </div>
                  <div className="text-[11px] text-emerald-700 font-semibold mt-0.5">
                    {hasLuarRow
                      ? '+ 1 Luar Wilayah Kerja'
                      : isAggregateMode && filterUnit !== 'all'
                      ? 'Unit terpilih'
                      : 'Tanpa Luar Wilayah'}
                  </div>
                </div>

                <div className="bg-slate-50 border border-slate-200/80 rounded-xl p-3 shadow-2xs">
                  <div className="flex items-center justify-between text-slate-500 text-[11px] font-bold uppercase tracking-wider mb-1">
                    <span>Total Penduduk</span>
                    <Users className="w-4 h-4 text-blue-700" />
                  </div>
                  <div className="text-xl font-black text-slate-900">
                    {totalPopulation.toLocaleString('id-ID')}
                  </div>
                  <div className="text-[11px] text-slate-500 font-medium mt-0.5">
                    Denominator Insidensi SKDR
                  </div>
                </div>

                <div className="bg-slate-50 border border-slate-200/80 rounded-xl p-3 shadow-2xs">
                  <div className="flex items-center justify-between text-slate-500 text-[11px] font-bold uppercase tracking-wider mb-1">
                    <span>Total Kasus Tercatat</span>
                    <Activity className="w-4 h-4 text-amber-700" />
                  </div>
                  <div className="text-xl font-black text-slate-900">
                    {unitScopedCasesCount}{' '}
                    <span className="text-xs font-medium text-slate-500">kasus</span>
                  </div>
                  <div className="text-[11px] text-slate-500 font-medium mt-0.5">
                    Tersebar di {unitScopedVillages.length} wilayah
                  </div>
                </div>

                <div className="bg-slate-50 border border-slate-200/80 rounded-xl p-3 shadow-2xs">
                  <div className="flex items-center justify-between text-slate-500 text-[11px] font-bold uppercase tracking-wider mb-1">
                    <span>Peta GIS & Koordinat</span>
                    <Globe className="w-4 h-4 text-teal-700" />
                  </div>
                  <div className="text-xl font-black text-teal-900">
                    {mappedPercentage}%{' '}
                    <span className="text-xs font-medium text-slate-500">terpetakan</span>
                  </div>
                  <div className="text-[11px] text-teal-700 font-semibold mt-0.5">
                    {isAggregateMode
                      ? `${totalUnitsRepresented} unit kabupaten`
                      : `Lat/Lng Geospasial ${stripKecamatanPrefix(currentUser?.kecamatan) || 'Wilayah Kerja'}`}
                  </div>
                </div>
              </div>

              {/* Action Toolbar */}
              <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3 pt-2">
                <div className="flex flex-1 items-center gap-2 flex-wrap">
                  <div className="relative flex-1 min-w-[200px] max-w-sm">
                    <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      value={searchTerm}
                      onChange={(e) => setSearchTerm(e.target.value)}
                      placeholder={
                        isAggregateMode
                          ? 'Cari desa, asal unit, kode BPS...'
                          : 'Cari desa, kode BPS, kemendagri...'
                      }
                      className="w-full pl-9 pr-3 py-2 text-xs border border-slate-300 rounded-xl focus:ring-2 focus:ring-emerald-500 focus:border-emerald-500 outline-none font-medium"
                    />
                  </div>

                  {isAggregateMode && (
                    <select
                      value={filterUnit}
                      onChange={(e) => setFilterUnit(e.target.value)}
                      className="px-3 py-2 text-xs border border-slate-300 rounded-xl bg-white font-semibold text-slate-700 focus:ring-2 focus:ring-emerald-500 outline-none max-w-[230px]"
                    >
                      <option value="all">Semua Unit ({unitOptions.length})</option>
                      {unitOptions.map((u) => (
                        <option key={u.id} value={u.id}>
                          {u.name}
                        </option>
                      ))}
                    </select>
                  )}

                  <select
                    value={filterType}
                    onChange={(e) => setFilterType(e.target.value as any)}
                    className="px-3 py-2 text-xs border border-slate-300 rounded-xl bg-white font-semibold text-slate-700 focus:ring-2 focus:ring-emerald-500 outline-none"
                  >
                    <option value="all">Semua Tipe Wilayah</option>
                    <option value="Kelurahan">Kelurahan Saja</option>
                    <option value="Desa">Desa Saja</option>
                    <option value="Luar Wilayah">Luar Wilayah</option>
                  </select>
                </div>

                <div className="flex items-center gap-2 flex-wrap sm:flex-nowrap">
                  {isAggregateMode && isSuperAdmin && (
                    <button
                      type="button"
                      onClick={() => setIsCentralBoundaryOpen(true)}
                      className="px-2.5 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 transition-colors cursor-pointer border bg-teal-50 hover:bg-teal-100 text-teal-900 border-teal-400"
                      title="Unggah atau kelola file GeoJSON resmi Kabupaten (1), Kecamatan (11), dan Desa/Kelurahan (106)"
                    >
                      <Layers className="w-3.5 h-3.5 text-teal-700" />
                      <span className="hidden md:inline whitespace-nowrap">
                        Batas Resmi Pusat
                      </span>
                    </button>
                  )}

                  {!isAggregateMode && (
                    <>
                      <button
                        type="button"
                        onClick={handleOpenAddForm}
                        className="px-3 py-2 bg-emerald-700 hover:bg-emerald-800 text-white rounded-xl text-xs font-bold flex items-center gap-1.5 transition-colors cursor-pointer shadow-xs"
                        title="Tambah Wilayah Kerja Baru (Pemekaran / Desa Binaan Baru)"
                      >
                        <Plus className="w-4 h-4" />
                        <span>Tambah Wilayah Baru</span>
                      </button>

                      {unitBoundaryCount > 0 && (
                        <button
                          type="button"
                          onClick={handleSyncFromUnitBoundary}
                          className="px-2.5 py-2 bg-sky-700 hover:bg-sky-800 text-white rounded-xl text-xs font-bold flex items-center gap-1.5 transition-colors cursor-pointer shadow-xs"
                          title="Tambahkan wilayah baru & isi koordinat tengah/luas otomatis dari poligon Batas Unit"
                        >
                          <RefreshCw className="w-3.5 h-3.5" />
                          <span className="whitespace-nowrap">Sinkron Batas Unit ({unitBoundaryCount})</span>
                        </button>
                      )}

                      <button
                        type="button"
                        onClick={() => setIsUnitBoundaryOpen(true)}
                        className={`px-2.5 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 transition-colors cursor-pointer border ${
                          unitBoundaryCount > 0
                            ? 'bg-sky-50 hover:bg-sky-100 text-sky-900 border-sky-300'
                            : 'bg-white hover:bg-sky-50 text-sky-800 border-sky-300'
                        }`}
                        title="Unggah atau kelola file GeoJSON Batas Wilayah Unit"
                      >
                        <Layers className="w-3.5 h-3.5 text-sky-700" />
                        <span className="hidden md:inline whitespace-nowrap">
                          {unitBoundaryCount > 0 ? 'Batas Unit ✓' : 'Batas Unit'}
                        </span>
                      </button>
                    </>
                  )}

                  <button
                    type="button"
                    onClick={exportMasterVillagesJSON}
                    className="px-2.5 py-2 bg-slate-100 hover:bg-slate-200 text-slate-800 rounded-xl text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer border border-slate-300"
                    title={
                      isAggregateMode
                        ? 'Ekspor Rekap Wilayah Kerja Seluruh Unit (JSON)'
                        : 'Ekspor Backup Master Wilayah Kerja (JSON)'
                    }
                  >
                    <Download className="w-3.5 h-3.5 text-slate-600" />
                    <span className="hidden md:inline">Ekspor JSON</span>
                  </button>

                  {!isAggregateMode && (
                    <>
                      <input
                        type="file"
                        ref={fileInputRef}
                        onChange={handleFileUpload}
                        accept=".json"
                        className="hidden"
                      />
                      <button
                        type="button"
                        onClick={() => fileInputRef.current?.click()}
                        className="px-2.5 py-2 bg-slate-100 hover:bg-slate-200 text-slate-800 rounded-xl text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer border border-slate-300"
                        title="Impor Konfigurasi Wilayah dari File JSON"
                      >
                        <Upload className="w-3.5 h-3.5 text-slate-600" />
                        <span className="hidden md:inline">Impor JSON</span>
                      </button>

                      <button
                        type="button"
                        onClick={handleResetToDefault}
                        className="px-2.5 py-2 bg-slate-100 hover:bg-rose-50 hover:text-rose-700 text-slate-600 rounded-xl text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer border border-slate-300"
                        title={`Kembalikan ke daftar wilayah standar ${getPuskesmasDisplayName(currentUser?.unit)}`}
                      >
                        <RotateCcw className="w-3.5 h-3.5 text-slate-500" />
                        <span className="hidden lg:inline">Reset Standar</span>
                      </button>
                    </>
                  )}
                </div>
              </div>

              {/* Table of Villages */}
              <div className="bg-white rounded-xl border border-slate-200 overflow-hidden shadow-2xs">
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead>
                      <tr className="bg-slate-50 border-b border-slate-200 text-slate-600 font-bold uppercase tracking-wider text-[11px]">
                        <th className="py-3 px-4 w-12 text-center">No</th>
                        <th className="py-3 px-4">Nama Wilayah Kerja</th>
                        <th className="py-3 px-4">Tipe</th>
                        <th className="py-3 px-4 text-right">Penduduk (Jiwa)</th>
                        <th className="py-3 px-4 text-right">Luas (km²)</th>
                        <th className="py-3 px-4">Koordinat Lat / Lng</th>
                        <th className="py-3 px-4">Kode Resmi</th>
                        <th className="py-3 px-4 text-center">Kasus Aktif</th>
                        {!isAggregateMode && (
                          <th className="py-3 px-4 text-center w-28">Aksi</th>
                        )}
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {filteredVillages.length === 0 ? (
                        <tr>
                          <td
                            colSpan={isAggregateMode ? 8 : 9}
                            className="py-8 text-center text-slate-500 font-medium"
                          >
                            {isAggregateMode && filterUnit !== 'all'
                              ? 'Belum ada wilayah kerja terdaftar untuk unit yang dipilih.'
                              : 'Tidak ditemukan wilayah kerja yang sesuai dengan kata kunci pencarian.'}
                          </td>
                        </tr>
                      ) : (
                        filteredVillages.map((village, idx) => {
                          const activeCases = getVillageCaseCount(village);
                          const isLuar = isLuarVillageEntry(village);

                          return (
                            <tr
                              key={village.id}
                              className="hover:bg-slate-50/80 transition-colors"
                            >
                              <td className="py-3 px-4 text-center font-mono font-bold text-slate-500">
                                {idx + 1}
                              </td>

                              <td className="py-3 px-4 font-semibold text-slate-900">
                                <div className="flex items-center gap-2 flex-wrap">
                                  <span>{village.name}</span>
                                </div>
                                {isAggregateMode && village.sourceUnitName && (
                                  <div className="mt-1">
                                    <span
                                      className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-bold border ${
                                        isLuar
                                          ? 'bg-amber-50 text-amber-800 border-amber-200'
                                          : 'bg-teal-50 text-teal-800 border-teal-200'
                                      }`}
                                    >
                                      <Building2 className="w-3 h-3 shrink-0" />
                                      <span>{village.sourceUnitName}</span>
                                    </span>
                                  </div>
                                )}
                                {village.headOfVillage && (
                                  <div className="text-[11px] text-slate-500 font-normal flex items-center gap-1 mt-0.5">
                                    <UserCheck className="w-3 h-3 text-slate-400" />
                                    <span>PJ/Poskesdes: {village.headOfVillage}</span>
                                  </div>
                                )}
                              </td>

                              <td className="py-3 px-4">
                                <span
                                  className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                                    village.type === 'Kelurahan'
                                      ? 'bg-blue-100 text-blue-800 border border-blue-200'
                                      : village.type === 'Desa'
                                      ? 'bg-emerald-100 text-emerald-800 border border-emerald-200'
                                      : 'bg-amber-100 text-amber-800 border border-amber-200'
                                  }`}
                                >
                                  {village.type}
                                </span>
                              </td>

                              <td className="py-3 px-4 text-right font-mono font-bold text-slate-800">
                                {village.population > 0
                                  ? Number(village.population).toLocaleString('id-ID')
                                  : '-'}
                              </td>

                              <td className="py-3 px-4 text-right font-mono text-slate-700">
                                {village.areaKm2 ? `${Number(village.areaKm2).toFixed(1)} km²` : '-'}
                              </td>

                              <td className="py-3 px-4 font-mono text-[11px] text-slate-600">
                                {village.coordinates ? (
                                  <span>
                                    {Number(village.coordinates[0]).toFixed(4)}, {Number(village.coordinates[1]).toFixed(4)}
                                  </span>
                                ) : (
                                  '-'
                                )}
                              </td>

                              <td className="py-3 px-4">
                                <div className="text-[11px] font-mono text-slate-700">
                                  {village.kemendagriCode && village.kemendagriCode !== '-' ? (
                                    <div>
                                      <span className="text-slate-400 text-[9px] uppercase">KMD: </span>
                                      <span>{village.kemendagriCode}</span>
                                    </div>
                                  ) : null}
                                  {village.bpsCode && village.bpsCode !== '-' ? (
                                    <div>
                                      <span className="text-slate-400 text-[9px] uppercase">BPS: </span>
                                      <span>{village.bpsCode}</span>
                                    </div>
                                  ) : null}
                                  {(!village.kemendagriCode || village.kemendagriCode === '-') &&
                                    (!village.bpsCode || village.bpsCode === '-') && (
                                      <span className="text-slate-400">-</span>
                                    )}
                                </div>
                              </td>

                              <td className="py-3 px-4 text-center">
                                <span
                                  className={`px-2 py-0.5 rounded-full text-[11px] font-bold font-mono ${
                                    activeCases > 0
                                      ? 'bg-emerald-100 text-emerald-800'
                                      : 'bg-slate-100 text-slate-600'
                                  }`}
                                >
                                  {activeCases} kasus
                                </span>
                              </td>

                              {!isAggregateMode && (
                                <td className="py-3 px-4 text-center">
                                  <div className="flex items-center justify-center gap-1.5">
                                    <button
                                      type="button"
                                      onClick={() => handleOpenEditForm(village)}
                                      className="p-1.5 rounded-lg text-slate-600 hover:text-emerald-700 hover:bg-emerald-50 transition-colors cursor-pointer"
                                      title={`Edit data ${village.name}`}
                                    >
                                      <Edit2 className="w-3.5 h-3.5" />
                                    </button>

                                    {village.isCustom && (
                                      <button
                                        type="button"
                                        onClick={() => setDeletingVillage(village)}
                                        className="p-1.5 rounded-lg text-slate-400 hover:text-rose-700 hover:bg-rose-50 transition-colors cursor-pointer"
                                        title={`Hapus ${village.name} dari Wilayah Kerja`}
                                      >
                                        <Trash2 className="w-3.5 h-3.5" />
                                      </button>
                                    )}
                                  </div>
                                </td>
                              )}
                            </tr>
                          );
                        })
                      )}
                    </tbody>
                  </table>
                </div>
              </div>

              {/* Informative Note */}
              {isAggregateMode ? (
                <div className="bg-sky-50/80 border border-sky-200 rounded-xl p-4 flex items-start gap-3 text-xs text-slate-800">
                  <Info className="w-5 h-5 text-sky-700 shrink-0 mt-0.5" />
                  <div className="space-y-1">
                    <div className="font-bold text-sky-950">
                      Mode Rekapitulasi Lintas Unit (Baca-Saja)
                    </div>
                    <div className="text-slate-700 leading-relaxed">
                      Daftar ini menggabungkan seluruh wilayah kerja dari unit di bawah Dinas Kesehatan beserta label <strong>Asal Unit</strong> masing-masing, sementara kategori <strong>Luar Wilayah Kerja</strong> diringkas menjadi satu baris total kabupaten. Untuk menambah, mengubah, atau menghapus wilayah kerja suatu unit, silakan tutup jendela ini lalu pilih unit terkait pada bilah <strong>Mode Pemantauan Dinas Kesehatan</strong>.
                    </div>
                  </div>
                </div>
              ) : (
                <div className="bg-emerald-50/70 border border-emerald-200 rounded-xl p-4 flex items-start gap-3 text-xs text-emerald-950">
                  <Info className="w-5 h-5 text-emerald-700 shrink-0 mt-0.5" />
                  <div className="space-y-1">
                    <div className="font-bold">
                      Sinkronisasi Dinamis & Otomatis ke Seluruh Fitur Surveilans
                    </div>
                    <div className="text-emerald-900/90 leading-relaxed">
                      Setiap penambahan, pengeditan, atau penghapusan wilayah kerja yang Anda lakukan di sini
                      langsung berlaku seketika di:
                      <strong className="font-bold text-emerald-950">
                        {' '}Form Input Pasien (Case Input), Peta Interaktif Geospasial {stripKecamatanPrefix(currentUser?.kecamatan) || 'Wilayah Kerja'}, Filter Register Kasus, Template Excel Impor/Ekspor, dan Buletin Epidemiologi Mingguan/Tahunan
                      </strong>.
                      Anda juga dapat mengunggah poligon GeoJSON di <strong>Batas Unit</strong> untuk mengisi nama desa/kelurahan, titik koordinat tengah, dan perkiraan luas wilayah secara otomatis.
                      Perubahan tersimpan aman dan langsung aktif lintas fitur.
                    </div>
                  </div>
                </div>
              )}
            </>
          )}

          {activeTab === 'guide' && (
            <div className="space-y-6">
              {/* Header Box */}
              <div className="bg-gradient-to-r from-blue-900 to-indigo-900 text-white rounded-xl p-5 shadow-sm">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-xl bg-white/10 flex items-center justify-center text-blue-200">
                    <ShieldAlert className="w-6 h-6" />
                  </div>
                  <div>
                    <h3 className="text-base font-black">
                      Standar Operasional: Perubahan Wilayah Kerja {getPuskesmasDisplayName(currentUser?.unit)}
                    </h3>
                    <p className="text-xs text-blue-200">
                      Panduan epidemiologi penanganan pemekaran desa, alih binaan wilayah, denominator insidensi, dan keamanan data historis.
                    </p>
                  </div>
                </div>
              </div>

              {/* FAQ Accordion / Cards */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                
                {/* FAQ 1 */}
                <div className="bg-white border border-slate-200 rounded-xl p-4 shadow-2xs space-y-2">
                  <div className="flex items-center gap-2 text-emerald-800 font-bold text-xs uppercase tracking-wide">
                    <Plus className="w-4 h-4 text-emerald-600" />
                    <span>1. Bagaimana Jika Ada Penambahan Wilayah Kerja?</span>
                  </div>
                  <div className="text-xs text-slate-700 leading-relaxed space-y-2">
                    <p>
                      <strong>Contoh Kasus:</strong> Terdapat pemekaran desa baru{formatKecamatanLabel(currentUser?.kecamatan) ? ` di ${formatKecamatanLabel(currentUser?.kecamatan)}` : ''}, pembangunan kawasan pemukiman baru, atau terbit Surat Keputusan (SK) Kepala Dinas Kesehatan{currentUser?.kabupaten ? ` ${currentUser.kabupaten}` : ''} yang menambah desa binaan baru ke {getPuskesmasDisplayName(currentUser?.unit)}.
                    </p>
                    <p>
                      <strong>Langkah yang Dilakukan:</strong>
                    </p>
                    <ol className="list-decimal pl-4 space-y-1 text-slate-600">
                      <li>Buka menu <strong>"Kelola Wilayah Kerja"</strong> di navigasi atas atau bilah sisi.</li>
                      <li>Klik tombol <strong>"+ Tambah Wilayah Baru"</strong>.</li>
                      <li>Isi Nama Desa/Kelurahan, Jumlah Penduduk terbaru dari data BPS/Dukcapil, dan koordinat Latitude/Longitude pusat desa.</li>
                      <li>Simpan. Seketika desa baru akan muncul di dropdown pencatatan kasus, template Excel otomatis terupdate, dan peta GIS langsung membuat titik pemantauan baru!</li>
                    </ol>
                  </div>
                </div>

                {/* FAQ 2 */}
                <div className="bg-white border border-slate-200 rounded-xl p-4 shadow-2xs space-y-2">
                  <div className="flex items-center gap-2 text-rose-800 font-bold text-xs uppercase tracking-wide">
                    <Trash2 className="w-4 h-4 text-rose-600" />
                    <span>2. Bagaimana Jika Ada Pengurangan Wilayah Kerja?</span>
                  </div>
                  <div className="text-xs text-slate-700 leading-relaxed space-y-2">
                    <p>
                      <strong>Contoh Kasus:</strong> Terjadi redistribusi wilayah binaan puskesmas{currentUser?.kabupaten ? ` di ${currentUser.kabupaten}` : ''}, misalnya satu desa dialihkan pengawasannya ke Puskesmas tetangga.
                    </p>
                    <p>
                      <strong>Langkah & Keamanan Data Historis:</strong>
                    </p>
                    <ol className="list-decimal pl-4 space-y-1 text-slate-600">
                      <li>Klik tombol <strong>Hapus</strong> (ikon tempat sampah) pada baris desa tersebut.</li>
                      <li>Sistem akan mendeteksi apakah pernah ada kasus tercatat di desa tersebut pada tahun berjalan maupun tahun sebelumnya.</li>
                      <li>
                        <strong className="text-emerald-700">Data Pasien Masa Lalu Tetap AMAN:</strong> Penghapusan wilayah hanya menghapus desa dari daftar input aktif masa depan. Semua riwayat kasus yang sudah pernah diinput tetap tersimpan rapi untuk kebutuhan audit epidemiologi dan tidak akan terhapus.
                      </li>
                    </ol>
                  </div>
                </div>

                {/* FAQ 3 */}
                <div className="bg-white border border-slate-200 rounded-xl p-4 shadow-2xs space-y-2">
                  <div className="flex items-center gap-2 text-blue-800 font-bold text-xs uppercase tracking-wide">
                    <Globe className="w-4 h-4 text-blue-600" />
                    <span>3. Bagaimana Jika Aplikasi Web Sudah Dipublikasikan (Live)?</span>
                  </div>
                  <div className="text-xs text-slate-700 leading-relaxed space-y-2">
                    <p>
                      <strong>Tidak Perlu Coding Ulang atau Deploy Ulang:</strong>
                    </p>
                    <p className="text-slate-600">
                      Aplikasi SKDR {getPuskesmasDisplayName(currentUser?.unit)} ini dirancang dengan teknologi <em>Dynamic Reactive Master Storage</em>. Data wilayah disimpan aman per ruang kerja Puskesmas dan disinkronkan secara real-time.
                    </p>
                    <p className="text-slate-600">
                      Anda cukup login sebagai Admin atau Petugas Surveilans, lalu ubah wilayah langsung di antarmuka web. Perubahan langsung aktif detik itu juga untuk seluruh operasional kerja harian.
                    </p>
                  </div>
                </div>

                {/* FAQ 4 */}
                <div className="bg-white border border-slate-200 rounded-xl p-4 shadow-2xs space-y-2">
                  <div className="flex items-center gap-2 text-amber-800 font-bold text-xs uppercase tracking-wide">
                    <Activity className="w-4 h-4 text-amber-600" />
                    <span>4. Dampak Terhadap Rumus Attack Rate & Insidensi</span>
                  </div>
                  <div className="text-xs text-slate-700 leading-relaxed space-y-2">
                    <p>
                      Dalam SKDR Kemenkes, perhitungan tingkat serangan (Attack Rate / Incidence Rate) memerlukan <strong>Denominator Jumlah Penduduk</strong>:
                    </p>
                    <div className="bg-slate-50 p-2.5 rounded-lg border border-slate-200 font-mono text-[11px] text-slate-800">
                      Incidence Rate = (Jumlah Kasus Baru / Jumlah Penduduk Wilayah) × 100.000
                    </div>
                    <p className="text-slate-600">
                      Oleh karena itu, jika Anda menambah desa baru atau memperbarui jumlah penduduk dari sensus tahunan BPS{currentUser?.kabupaten ? ` ${currentUser.kabupaten}` : ''}, rumus kalkulasi risiko di Buletin Resmi dan Peta GIS otomatis terhitung secara akurat tanpa kesalahan matematis.
                    </p>
                  </div>
                </div>

              </div>

              {/* Backup & Synchronization Section */}
              <div className="bg-slate-50 border border-slate-200 rounded-xl p-4">
                <h4 className="text-xs font-bold text-slate-900 uppercase tracking-wide mb-2 flex items-center gap-2">
                  <Database className="w-4 h-4 text-emerald-700" />
                  <span>Protokol Pencadangan & Transfer Data Antar Perangkat</span>
                </h4>
                <p className="text-xs text-slate-600 leading-relaxed mb-3">
                  Jika tim surveilans {getPuskesmasDisplayName(currentUser?.unit)} menggunakan beberapa laptop/komputer berbeda, Anda dapat menyinkronkan master wilayah kerja dengan cara:
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                  <div className="bg-white p-3 rounded-lg border border-slate-200">
                    <div className="font-bold text-slate-800 mb-1 flex items-center gap-1.5">
                      <Download className="w-3.5 h-3.5 text-emerald-600" />
                      <span>1. Ekspor Cadangan (JSON)</span>
                    </div>
                    <p className="text-slate-500 text-[11px]">
                      Klik tombol "Ekspor JSON" di tab Pengelolaan untuk mengunduh berkas konfigurasi wilayah kerja {getPuskesmasDisplayName(currentUser?.unit)} berstempel tanggal.
                    </p>
                  </div>

                  <div className="bg-white p-3 rounded-lg border border-slate-200">
                    <div className="font-bold text-slate-800 mb-1 flex items-center gap-1.5">
                      <Upload className="w-3.5 h-3.5 text-blue-600" />
                      <span>2. Impor di Komputer Lain</span>
                    </div>
                    <p className="text-slate-500 text-[11px]">
                      Buka aplikasi di komputer staf lain, klik "Impor JSON", dan pilih file hasil ekspor. Seluruh daftar wilayah langsung tersinkronkan 100% identik.
                    </p>
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Modal Footer */}
        <div className="px-6 py-3.5 bg-slate-50 border-t border-slate-200 flex items-center justify-between shrink-0">
          <div className="text-xs text-slate-500 font-medium">
            {isAggregateMode ? (
              <>
                Total Wilayah Terdata:{' '}
                <strong className="text-slate-800">{unitScopedVillages.length}</strong> lokasi (
                {filterUnit === 'all' ? `${totalUnitsRepresented} unit` : 'unit terpilih'} • Baca-saja)
              </>
            ) : (
              <>
                Total Wilayah Aktif: <strong className="text-slate-800">{masterVillages.length}</strong> lokasi ({getPuskesmasDisplayName(currentUser?.unit)})
              </>
            )}
          </div>

          <div className="flex items-center gap-2">
            {onOpenMap && (
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onOpenMap();
                }}
                className="px-3.5 py-1.5 bg-teal-50 hover:bg-teal-100 text-teal-800 border border-teal-300 rounded-xl text-xs font-bold transition-colors cursor-pointer flex items-center gap-1.5"
              >
                <Globe className="w-3.5 h-3.5" />
                <span>Lihat di Peta GIS</span>
              </button>
            )}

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

      {/* SUB-MODAL: Form Tambah / Edit Wilayah Kerja */}
      {isFormOpen && (
        <div className="fixed inset-0 z-60 bg-slate-950/75 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4">
          <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-xl overflow-hidden animate-in fade-in zoom-in-95 duration-150">
            <div className="px-5 py-4 bg-gradient-to-r from-emerald-800 to-teal-800 text-white flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <Building2 className="w-5 h-5 text-emerald-200" />
                <h3 className="text-sm font-black text-white">
                  {formMode === 'add' ? 'Tambah Wilayah Kerja Baru' : `Edit Data Wilayah: ${formName}`}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setIsFormOpen(false)}
                className="p-1 rounded-lg text-emerald-200 hover:text-white hover:bg-white/10"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSubmitForm} className="p-5 space-y-4 max-h-[80vh] overflow-y-auto">
              {formError && (
                <div className="p-3 bg-rose-50 border border-rose-300 rounded-xl text-xs text-rose-800 flex items-center gap-2">
                  <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0" />
                  <span>{formError}</span>
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div className="sm:col-span-2">
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Nama Wilayah Kerja (Desa / Kelurahan) <span className="text-rose-500">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    value={formName}
                    onChange={(e) => setFormName(e.target.value)}
                    placeholder="Contoh: Kelurahan/Desa ..."
                    className="w-full px-3 py-2 border border-slate-300 rounded-xl text-xs focus:ring-2 focus:ring-emerald-500 focus:border-emerald-500 font-medium"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Jenis Wilayah <span className="text-rose-500">*</span>
                  </label>
                  <select
                    value={formType}
                    onChange={(e) => setFormType(e.target.value as any)}
                    className="w-full px-3 py-2 border border-slate-300 rounded-xl text-xs bg-white focus:ring-2 focus:ring-emerald-500 font-semibold"
                  >
                    <option value="Desa">Desa</option>
                    <option value="Kelurahan">Kelurahan</option>
                    <option value="Luar Wilayah">Luar Wilayah</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Jumlah Penduduk (Jiwa) <span className="text-rose-500">*</span>
                  </label>
                  <input
                    type="number"
                    required
                    min={0}
                    value={formPopulation}
                    onChange={(e) => setFormPopulation(e.target.value)}
                    placeholder="Contoh: 3500"
                    className="w-full px-3 py-2 border border-slate-300 rounded-xl text-xs focus:ring-2 focus:ring-emerald-500 font-mono"
                  />
                  <span className="text-[10px] text-slate-400">Digunakan untuk denominator insidensi SKDR</span>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Luas Wilayah (km²)
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    min={0}
                    value={formAreaKm2}
                    onChange={(e) => setFormAreaKm2(e.target.value)}
                    placeholder="Contoh: 11.2"
                    className="w-full px-3 py-2 border border-slate-300 rounded-xl text-xs focus:ring-2 focus:ring-emerald-500 font-mono"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Kode Kemendagri / BPS
                  </label>
                  <input
                    type="text"
                    value={formKemendagriCode}
                    onChange={(e) => setFormKemendagriCode(e.target.value)}
                    placeholder="73.14.05.20xx"
                    className="w-full px-3 py-2 border border-slate-300 rounded-xl text-xs focus:ring-2 focus:ring-emerald-500 font-mono"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Koordinat Latitude (Lintang) <span className="text-rose-500">*</span>
                  </label>
                  <input
                    type="number"
                    step="0.0001"
                    required
                    value={formLat}
                    onChange={(e) => setFormLat(e.target.value)}
                    placeholder="-4.0080"
                    className="w-full px-3 py-2 border border-slate-300 rounded-xl text-xs focus:ring-2 focus:ring-emerald-500 font-mono"
                  />
                  <span className="text-[10px] text-slate-400">
                    Contoh format desimal: -4.0080
                  </span>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Koordinat Longitude (Bujur) <span className="text-rose-500">*</span>
                  </label>
                  <input
                    type="number"
                    step="0.0001"
                    required
                    value={formLng}
                    onChange={(e) => setFormLng(e.target.value)}
                    placeholder="119.8150"
                    className="w-full px-3 py-2 border border-slate-300 rounded-xl text-xs focus:ring-2 focus:ring-emerald-500 font-mono"
                  />
                  <span className="text-[10px] text-slate-400">
                    Contoh format desimal: 119.8150
                  </span>
                </div>

                <div className="sm:col-span-2">
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Nama Penanggung Jawab / Bidan Desa / Poskesdes
                  </label>
                  <input
                    type="text"
                    value={formHeadOfVillage}
                    onChange={(e) => setFormHeadOfVillage(e.target.value)}
                    placeholder="Contoh: Bd. Hj. Rosdiana, S.Tr.Keb"
                    className="w-full px-3 py-2 border border-slate-300 rounded-xl text-xs focus:ring-2 focus:ring-emerald-500"
                  />
                </div>
              </div>

              <div className="pt-4 border-t border-slate-200 flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setIsFormOpen(false)}
                  className="px-4 py-2 border border-slate-300 rounded-xl text-xs font-bold text-slate-700 hover:bg-slate-100 transition-colors"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 bg-emerald-700 hover:bg-emerald-800 text-white rounded-xl text-xs font-bold transition-colors shadow-xs"
                >
                  {formMode === 'add' ? 'Simpan Wilayah Baru' : 'Simpan Perubahan'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* SUB-MODAL: Konfirmasi Hapus Wilayah Kerja */}
      {deletingVillage && (
        <div className="fixed inset-0 z-70 bg-slate-950/80 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-md p-5 animate-in fade-in zoom-in-95 duration-150">
            <div className="w-12 h-12 rounded-xl bg-rose-100 text-rose-700 flex items-center justify-center mb-3">
              <AlertTriangle className="w-6 h-6" />
            </div>

            <h3 className="text-base font-black text-slate-900 mb-1">
              Hapus Wilayah Kerja?
            </h3>
            <p className="text-xs text-slate-600 leading-relaxed mb-3">
              Apakah Anda yakin ingin menghapus <strong className="text-slate-900 font-bold">{deletingVillage.name}</strong> dari daftar wilayah kerja {getPuskesmasDisplayName(currentUser?.unit)}?
            </p>

            {/* Check if active cases exist */}
            {(casesCountByVillage.get(normalizeVillageKey(deletingVillage.name)) || 0) > 0 && (
              <div className="p-3 bg-amber-50 border border-amber-300 rounded-xl text-xs text-amber-900 mb-4 space-y-1">
                <div className="font-bold flex items-center gap-1.5">
                  <ShieldAlert className="w-4 h-4 text-amber-700" />
                  <span>Perhatian Integritas Data Epidemiologi</span>
                </div>
                <p className="text-[11px] leading-relaxed">
                  Terdapat <strong className="font-bold">{casesCountByVillage.get(normalizeVillageKey(deletingVillage.name))} kasus tercatat</strong> pada wilayah ini.
                  Data riwayat kasus masa lalu <strong className="font-bold">TIDAK akan terhapus</strong> dari register sistem untuk menjaga integritas riwayat surveilans. Wilayah ini hanya akan dihapus dari pilihan formulir baru.
                </p>
              </div>
            )}

            <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
              <button
                type="button"
                onClick={() => setDeletingVillage(null)}
                className="px-4 py-2 border border-slate-300 rounded-xl text-xs font-bold text-slate-700 hover:bg-slate-100"
              >
                Batal
              </button>
              <button
                type="button"
                onClick={handleExecuteDelete}
                className="px-4 py-2 bg-rose-700 hover:bg-rose-800 text-white rounded-xl text-xs font-bold shadow-xs"
              >
                Ya, Hapus Wilayah
              </button>
            </div>
          </div>
        </div>
      )}

      {/* SUB-MODAL: Konfirmasi Reset Daftar Wilayah Standar */}
      {isResetConfirmOpen && (
        <div className="fixed inset-0 z-70 bg-slate-950/80 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-md p-5 animate-in fade-in zoom-in-95 duration-150">
            <div className="w-12 h-12 rounded-xl bg-amber-100 text-amber-700 flex items-center justify-center mb-3">
              <RotateCcw className="w-6 h-6" />
            </div>
            <h3 className="text-base font-black text-slate-900 mb-1">
              Reset Wilayah Kerja ke Standar?
            </h3>
            <p className="text-xs text-slate-600 leading-relaxed mb-4">
              Apakah Anda yakin ingin mengembalikan seluruh daftar wilayah kerja ke{' '}
              <strong>
                daftar standar {getPuskesmasDisplayName(currentUser?.unit)}
              </strong>? Data wilayah kustom tambahan akan disetel ulang, sedangkan data kasus pasien yang sudah tercatat tetap aman.
            </p>
            <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
              <button
                type="button"
                onClick={() => setIsResetConfirmOpen(false)}
                className="px-4 py-2 border border-slate-300 rounded-xl text-xs font-bold text-slate-700 hover:bg-slate-100 cursor-pointer"
              >
                Batal
              </button>
              <button
                type="button"
                onClick={handleExecuteReset}
                className="px-4 py-2 bg-amber-600 hover:bg-amber-700 text-white rounded-xl text-xs font-bold shadow-xs cursor-pointer"
              >
                Ya, Reset Standar
              </button>
            </div>
          </div>
        </div>
      )}
      {isAggregateMode && isSuperAdmin && (
        <BoundaryUploadModal
          isOpen={isCentralBoundaryOpen}
          onClose={() => setIsCentralBoundaryOpen(false)}
          boundaries={centralBoundaries}
        />
      )}
      {!isAggregateMode && currentUser?.puskesmasId && (
        <UnitBoundaryUploadModal
          isOpen={isUnitBoundaryOpen}
          onClose={() => setIsUnitBoundaryOpen(false)}
          unitName={currentUser?.unit || 'Unit Puskesmas'}
          unitBoundary={unitBoundary}
          matchedCentralCount={0}
          hasCentralDesaLayer={false}
          unitKecamatan={currentUser?.kecamatan}
          unitVillages={masterVillages}
          onSaved={loadUnitBoundary}
        />
      )}
    </div>
  );
};
