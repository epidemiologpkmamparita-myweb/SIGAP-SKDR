import React, { useState, useMemo, useEffect, useRef } from 'react';
import { Navbar, NotificationItem } from './components/Navbar';
import { Sidebar } from './components/Sidebar';
import { DashboardOverview } from './components/DashboardOverview';
import { CaseTable } from './components/CaseTable';
import { CaseInputModal } from './components/CaseInputModal';
import { ExcelUploadModal } from './components/ExcelUploadModal';
import { AiEpidemiologyPanel } from './components/AiEpidemiologyPanel';
import { WeeklyBulletinModal } from './components/WeeklyBulletinModal';
import { LoginModal } from './components/LoginModal';
import { EpiCalendarModal } from './components/EpiCalendarModal';
import { DiseaseClassificationModal } from './components/DiseaseClassificationModal';
import { VillageManagementModal } from './components/VillageManagementModal';
import { AdminProfileModal } from './components/AdminProfileModal';
import { InputDataView } from './components/InputDataView';
import { BulletinView } from './components/BulletinView';
import { SkdrCase, UploadLog, User, EbsReport, BulletinPeriodType, DiseaseInfo } from './types';
import { calculateWeeklyAlerts, findMatchingCase, mergeCaseWithPromotion } from './utils/epidemiology';
import {
  buildCaseAlertMap,
  buildCasePeriodMap,
  extractPeriodsFromCases,
  formatUploadLogPeriods,
  resolveUploadLogAlertInfo,
  resolveUploadLogPeriods,
  sanitizeUploadLogPeriods,
} from './utils/uploadLogPeriod';
import { getPuskesmasDisplayName, getFormalUnitName, stripKecamatanPrefix } from './utils/puskesmasFormatter';
import { useDashboardTheme, getReadableTextOn, getMutedTextOn, hexToRgba, isDarkColor } from './utils/dashboardTheme';
import { DashboardColorModal } from './components/DashboardColorModal';
import { OfflineIndicator } from './components/OfflineIndicator';
import { MobileBottomNav } from './components/MobileBottomNav';
import { PuskesmasManagerModal, type DirectoryUnit } from './components/PuskesmasManagerModal';
import { onAuthStateChanged } from 'firebase/auth';
import { auth } from './lib/firebase';
import {
  apiFetch,
  clearAllAuthSessionState,
  getAuthToken,
  setActiveUnitId,
  setAuthToken,
  setOnUnauthorizedHandler,
} from './utils/authSession';
import { setActiveTenantVillageScope } from './utils/villageStorage';
import { setActiveTenantDiseaseScope } from './utils/diseaseStorage';
import { setActiveTenantKopScope } from './components/OfficialBulletinHeader';
import {
  FileText,
  Phone,
  Clock,
  FileSpreadsheet,
  UploadCloud,
  Trash2,
  Sparkles,
  AlertTriangle,
  CheckCircle2,
  X,
} from 'lucide-react';

function ensureUniqueCaseIds(list: SkdrCase[]): SkdrCase[] {
  const seen = new Set<string>();
  let suffixCounter = 1;
  return list.map((item) => {
    let nextId = String(item.id || '').trim() || `CS-${Date.now()}-${suffixCounter++}`;
    if (seen.has(nextId)) {
      let candidate = `${nextId}-dup${suffixCounter++}`;
      while (seen.has(candidate)) {
        candidate = `${nextId}-dup${suffixCounter++}`;
      }
      nextId = candidate;
    }
    seen.add(nextId);
    return nextId === item.id ? item : { ...item, id: nextId };
  });
}

function ensureUniqueLogIds(list: UploadLog[]): UploadLog[] {
  const seen = new Set<string>();
  let counter = 1;
  return list.map((item) => {
    let nextId = String(item.id || '').trim() || `upl-${Date.now()}-${counter++}`;
    while (seen.has(nextId)) {
      nextId = `${item.id}-${counter++}`;
    }
    seen.add(nextId);
    return nextId === item.id ? item : { ...item, id: nextId };
  });
}

const DINKES_ID = 'dinkes-sidrap';
const AMPARITA_ID = 'pkm-amparita';

function getTenantStorageKeys(puskesmasId?: string | null) {
  const id = puskesmasId || AMPARITA_ID;
  if (id === AMPARITA_ID) {
    return {
      casesKey: 'skdr_cases_v3',
      logsKey: 'skdr_upload_logs_v2',
      ebsKey: 'skdr_ebs_reports_v1',
    };
  }
  return {
    casesKey: `skdr_cases_v4_${id}`,
    logsKey: `skdr_upload_logs_v3_${id}`,
    ebsKey: `skdr_ebs_reports_v2_${id}`,
  };
}

function purgeLegacyPatientStorage(puskesmasId?: string | null): void {
  try {
    const keysToRemove: string[] = [];
    for (let i = 0; i < localStorage.length; i++) {
      const key = localStorage.key(i);
      if (!key) continue;
      if (
        key.startsWith('skdr_cases_') ||
        key.startsWith('skdr_upload_logs_') ||
        key.startsWith('skdr_ebs_reports_')
      ) {
        keysToRemove.push(key);
      }
    }
    if (puskesmasId) {
      const { casesKey, logsKey, ebsKey } = getTenantStorageKeys(puskesmasId);
      keysToRemove.push(casesKey, logsKey, ebsKey);
    }
    new Set(keysToRemove).forEach((k) => localStorage.removeItem(k));
  } catch {
    // ignore storage errors
  }
}

function readScopedCasesFromStorage(puskesmasId?: string | null): SkdrCase[] {
  const { casesKey } = getTenantStorageKeys(puskesmasId);
  try {
    const saved = localStorage.getItem(casesKey);
    if (saved) {
      const parsed = JSON.parse(saved);
      if (Array.isArray(parsed)) {
        const isMockCase = (c: any) => {
          if (!c || !c.id || typeof c.id !== 'string') return true;
          if (c.id.startsWith('c-w') || c.id.startsWith('hist-') || c.id.startsWith('mock-') || c.id.startsWith('demo-')) return true;
          if (c.symptomsNote && typeof c.symptomsNote === 'string' && c.symptomsNote.startsWith('Laporan surveilans W')) return true;
          if (['Andi Tenri Sau, A.Md.RMIK', 'Nurul Fadilah, S.KM', 'dr. H. Muh. Rusli', 'Siti Fatimah, S.Tr.Keb'].includes(c.reportedBy)) return true;
          if (/^CS-2026-3[4-8]-00[1-9]$|^CS-2026-38-010$/.test(c.id)) return true;
          return false;
        };
        return ensureUniqueCaseIds(parsed.filter((c: any) => !isMockCase(c)));
      }
    }
  } catch {}
  return [];
}

function readScopedLogsFromStorage(puskesmasId?: string | null): UploadLog[] {
  const { logsKey } = getTenantStorageKeys(puskesmasId);
  try {
    const saved = localStorage.getItem(logsKey);
    if (saved) {
      const parsed = JSON.parse(saved);
      if (Array.isArray(parsed)) {
        return ensureUniqueLogIds(
          parsed.filter(
            (l: any) =>
              l.id !== 'upl-001' &&
              l.id !== 'upl-002' &&
              l.id !== 'upl-003' &&
              l.fileName !== 'SKDR_Amparita_W37_2026.xlsx' &&
              l.fileName !== 'Laporan_Pustu_Arateng_W36.xlsx' &&
              l.fileName !== 'Data_SKDR_W35_Raw.xlsx'
          )
        );
      }
    }
  } catch {}
  return [];
}

function readScopedEbsFromStorage(puskesmasId?: string | null): EbsReport[] {
  const { ebsKey } = getTenantStorageKeys(puskesmasId);
  try {
    const saved = localStorage.getItem(ebsKey);
    if (saved) {
      const parsed = JSON.parse(saved);
      if (Array.isArray(parsed)) {
        return parsed.filter(
          (r: any) => r && r.id && !['ebs-001', 'ebs-002', 'ebs-003', 'ebs-004', 'ebs-005'].includes(r.id)
        );
      }
    }
  } catch {}
  return [];
}

export default function App() {
  const dashboardTheme = useDashboardTheme();
  const [isColorModalOpen, setIsColorModalOpen] = useState(false);

  const isDarkCard = isDarkColor(dashboardTheme.cardBg);
  const isDarkNav = isDarkColor(dashboardTheme.navbarBg);
  const canvasText = getReadableTextOn(dashboardTheme.canvasBg);
  const navText = getReadableTextOn(dashboardTheme.navbarBg);
  const navMuted = getMutedTextOn(dashboardTheme.navbarBg);

  const themeCssVars = useMemo<Record<string, string>>(() => ({
    '--skdr-primary': dashboardTheme.primaryColor,
    '--skdr-primary-text': getReadableTextOn(dashboardTheme.primaryColor),
    '--skdr-primary-soft': hexToRgba(dashboardTheme.primaryColor, isDarkCard ? 0.22 : 0.11),
    '--skdr-primary-border': hexToRgba(dashboardTheme.primaryColor, 0.42),
    '--skdr-topbar-bg': dashboardTheme.topBarBg,
    '--skdr-topbar-text': getReadableTextOn(dashboardTheme.topBarBg),
    '--skdr-nav-bg': dashboardTheme.navbarBg,
    '--skdr-nav-text': getReadableTextOn(dashboardTheme.navbarBg),
    '--skdr-canvas-bg': dashboardTheme.canvasBg,
    '--skdr-canvas-text': getReadableTextOn(dashboardTheme.canvasBg),
    '--skdr-card-bg': dashboardTheme.cardBg,
    '--skdr-card-subtle': isDarkCard ? 'rgba(15, 23, 42, 0.56)' : 'rgba(248, 250, 252, 0.92)',
    '--skdr-card-text': getReadableTextOn(dashboardTheme.cardBg),
    '--skdr-card-muted': getMutedTextOn(dashboardTheme.cardBg),
    '--skdr-card-border': dashboardTheme.cardBorder,
    '--skdr-banner-bg': dashboardTheme.bannerBg,
    '--skdr-banner-text': getReadableTextOn(dashboardTheme.bannerBg),
    '--skdr-banner-border': dashboardTheme.bannerBorder,
    '--skdr-new-case': dashboardTheme.newCaseColor,
    '--skdr-new-case-text': getReadableTextOn(dashboardTheme.newCaseColor),
    '--skdr-alert-case': dashboardTheme.alertCaseColor,
    '--skdr-alert-case-text': getReadableTextOn(dashboardTheme.alertCaseColor),
    '--skdr-coverage': dashboardTheme.coverageColor,
    '--skdr-male': dashboardTheme.maleColor,
    '--skdr-female': dashboardTheme.femaleColor,
  }), [dashboardTheme, isDarkCard]);

  useEffect(() => {
    const rootEl = document.documentElement;
    Object.entries(themeCssVars).forEach(([key, val]) => {
      rootEl.style.setProperty(key, val);
    });
    document.body.style.backgroundColor = dashboardTheme.canvasBg;
  }, [themeCssVars, dashboardTheme.canvasBg]);

  // Floating Toast Notification
  const [toast, setToast] = useState<{
    show: boolean;
    title: string;
    message?: string;
  }>({ show: false, title: '' });

  const showToast = (title: string, message?: string) => {
    setToast({ show: true, title, message });
  };

  useEffect(() => {
    if (toast.show) {
      const timer = setTimeout(() => {
        setToast((prev) => ({ ...prev, show: false }));
      }, 4000);
      return () => clearTimeout(timer);
    }
  }, [toast.show]);
  const GUEST_USER: User = {
    id: 'guest',
    puskesmasId: null,
    puskesmasCode: null,
    name: '',
    role: 'admin',
    roleTitle: 'Petugas Surveilans & SKDR',
    email: '',
    unit: '',
    kecamatan: '',
    kabupaten: '',
    provinsi: '',
    phone: '',
    nip: '',
  };

  // Helper to strip any sensitive fields before storing profile metadata
  const sanitizeUserProfile = (raw: any): User => {
    const { password: _omitPassword, ...rest } = raw || {};
    const puskesmasId = rest.puskesmasId !== undefined ? rest.puskesmasId : null;
    const isAmparitaUnit = puskesmasId === AMPARITA_ID;
    const rawEmail = typeof rest.email === 'string' && rest.email.trim() ? rest.email.trim() : '';
    const migratedEmail = rawEmail === 'admin.skdr@puskesmasamparita.id' ? 'herilepid2014@gmail.com' : rawEmail;
    const validRoles = ['super_admin', 'admin', 'surveilans', 'kapus'] as const;
    const role = validRoles.includes(rest.role) ? rest.role : 'admin';

    return {
      ...rest,
      id: rest.id || 'usr-active',
      dbId: typeof rest.dbId === 'number' ? rest.dbId : undefined,
      puskesmasId,
      puskesmasCode: rest.puskesmasCode ?? (isAmparitaUnit ? 'amparita' : null),
      name: rest.name || '',
      role,
      roleTitle: rest.roleTitle || 'Petugas Surveilans & SKDR',
      email: migratedEmail,
      unit: rest.unit || (isAmparitaUnit ? 'UPT Puskesmas Amparita' : ''),
      kecamatan: rest.kecamatan || (isAmparitaUnit ? 'Tellulimpo E' : ''),
      kabupaten: rest.kabupaten || (isAmparitaUnit ? 'Kab. Sidenreng Rappang' : ''),
      provinsi: rest.provinsi || (isAmparitaUnit ? 'Sulawesi Selatan' : ''),
    };
  };

  // Authentication Gate States (token stays strictly in JS memory, never in localStorage)
  const [isAuthenticated, setIsAuthenticated] = useState<boolean>(false);
  const [isCheckingAuth, setIsCheckingAuth] = useState<boolean>(true);
  const [needsInitialSetup, setNeedsInitialSetup] = useState<boolean>(false);
  const [needsOnboarding, setNeedsOnboarding] = useState<boolean>(false);
  const [onboardingUser, setOnboardingUser] = useState<User | null>(null);
  const [managedByEnv, setManagedByEnv] = useState<boolean>(false);
  const [authStatusBanner, setAuthStatusBanner] = useState<string | null>(null);
  const isAuthenticatedRef = useRef<boolean>(false);
  isAuthenticatedRef.current = isAuthenticated;
  const workspaceLoadedForIdRef = useRef<string | null>(null);

  // Dynamic Users State (profile metadata only, zero passwords stored in localStorage)
  const [users, setUsers] = useState<User[]>([]);

  // Navigation & User State
  const [activeTab, setActiveTab] = useState<'dashboard' | 'cases' | 'ai' | 'bulletin' | 'upload-logs'>('dashboard');
  const [isSidebarOpen, setIsSidebarOpen] = useState<boolean>(() => {
    try {
      const saved = localStorage.getItem('skdr_sidebar_open_v1');
      return saved !== null ? saved === 'true' : true;
    } catch {
      return true;
    }
  });

  const handleToggleSidebar = () => {
    setIsSidebarOpen((prev) => {
      const next = !prev;
      try {
        localStorage.setItem('skdr_sidebar_open_v1', String(next));
      } catch {}
      return next;
    });
  };
  const [currentUser, setCurrentUser] = useState<User>(GUEST_USER);
  const ALL_UNITS_ID = 'all';
  const [managedUnits, setManagedUnits] = useState<DirectoryUnit[]>([]);
  const [activeUnitId, setActiveUnitIdState] = useState<string | null>(null);

  const isAggregateMode =
    currentUser.role === 'super_admin' && activeUnitId === ALL_UNITS_ID;
  const canBulkClearData = !isAggregateMode && currentUser.role !== 'super_admin';

  const childManagedUnits = useMemo(
    () => managedUnits.filter((u) => !u.isHeadquarters && u.code !== 'dinkes'),
    [managedUnits]
  );

  const totalCountyCases = useMemo(
    () => childManagedUnits.reduce((sum, u) => sum + Number(u.totalCases || 0), 0),
    [childManagedUnits]
  );

  const selectedManagedUnit = useMemo(() => {
    if (currentUser.role !== 'super_admin' || !activeUnitId || activeUnitId === ALL_UNITS_ID) return null;
    return managedUnits.find((u) => u.id === activeUnitId) || null;
  }, [currentUser.role, activeUnitId, managedUnits]);

  const effectiveUser = useMemo<User>(() => {
    if (isAggregateMode) {
      return {
        ...currentUser,
        puskesmasId: ALL_UNITS_ID,
        puskesmasCode: ALL_UNITS_ID,
      };
    }
    if (!selectedManagedUnit) return currentUser;
    return {
      ...currentUser,
      puskesmasId: selectedManagedUnit.id,
      puskesmasCode: selectedManagedUnit.code,
      unit: selectedManagedUnit.name,
      kecamatan: selectedManagedUnit.kecamatan,
      kabupaten: selectedManagedUnit.kabupaten,
      provinsi: selectedManagedUnit.provinsi,
    };
  }, [currentUser, selectedManagedUnit, isAggregateMode]);

  const effectivePuskesmasId = effectiveUser.puskesmasId || currentUser.puskesmasId;
  const effectivePuskesmasIdRef = useRef<string | null | undefined>(effectivePuskesmasId);
  effectivePuskesmasIdRef.current = effectivePuskesmasId;

  const guardAggregateWrite = (): boolean => {
    if (!isAggregateMode) return true;
    showToast(
      'Mode Rekap Baca-Saja',
      'Pilih salah satu unit (mis. UPT Puskesmas Amparita) di dropdown Mode Pemantauan untuk menambah, mengedit, atau menghapus data.'
    );
    return false;
  };

  const handleSelectAllUnits = () => {
    setActiveUnitId(ALL_UNITS_ID);
    setActiveUnitIdState(ALL_UNITS_ID);
    setCases([]);
    setUploadLogs([]);
    setEbsReports([]);
    setActiveTab('dashboard');
    showToast('Mode Rekap Kabupaten', 'Menampilkan total gabungan data dari seluruh unit di bawah Dinas Kesehatan (baca-saja).');
  };

  const handleSwitchUnit = (unit: DirectoryUnit) => {
    setActiveUnitId(unit.id);
    setActiveUnitIdState(unit.id);
    setCases([]);
    setUploadLogs([]);
    setEbsReports([]);
    setActiveTab('dashboard');
    showToast('Unit Dipantau Diubah', `Menampilkan ruang data ${getFormalUnitName(unit.name)}.`);
  };

  // Dynamically update document.title so browser tab reflects the logged-in institution identity
  useEffect(() => {
    if (isAuthenticated && currentUser.unit) {
      document.title = `SIAGA · ${getFormalUnitName(currentUser.unit)}`;
    } else {
      document.title = 'SIAGA';
    }
  }, [isAuthenticated, currentUser.unit]);

  // Tenant-Isolated Data States
  const [cases, setCases] = useState<SkdrCase[]>([]);
  const [uploadLogs, setUploadLogs] = useState<UploadLog[]>([]);
  const [ebsReports, setEbsReports] = useState<EbsReport[]>([]);

  // Patient cases, upload logs, and EBS reports stay strictly in React memory
  // and persist exclusively in Cloud SQL PostgreSQL (never written to localStorage).
  const [casesSubTab, setCasesSubTab] = useState<'register' | 'trend'>('register');
  const [inputDataSubTab, setInputDataSubTab] = useState<'ibs' | 'ebs'>('ibs');
  const [inputDataCategoryFilter, setInputDataCategoryFilter] = useState<'all' | 'Kasus Baru' | 'Kasus Alert'>('all');
  const [inputDataViewMode, setInputDataViewMode] = useState<'logs' | 'cases'>('logs');
  const [inputDataNavNonce, setInputDataNavNonce] = useState<number>(0);
  const [bulletinPeriodType, setBulletinPeriodType] = useState<BulletinPeriodType>('mingguan');

  // Real-time Database Sync and Notifications System
  const [syncStatus, setSyncStatus] = useState<'synced' | 'syncing' | 'offline'>('synced');
  const [notifications, setNotifications] = useState<NotificationItem[]>([
    {
      id: 'notif-1',
      type: 'update',
      title: 'Sistem Kewaspadaan Dini Aktif',
      message: 'Sistem memantau 24 penyakit potensial KLB dan ambang batas SKDR secara real-time.',
      timestamp: new Date().toISOString(),
      read: true,
      linkTab: 'upload-logs',
    },
    {
      id: 'notif-2',
      type: 'ai',
      title: 'Analisis AI & EWS Siap',
      message: 'AI Epidemiologi siap melakukan deteksi klaster dan peramalan tren waktu.',
      timestamp: new Date().toISOString(),
      read: true,
      linkTab: 'ai',
    },
  ]);

  const latestSyncRef = useRef({ cases, uploadLogs, ebsReports });
  latestSyncRef.current = { cases, uploadLogs, ebsReports };
  const dataVersionRef = useRef<string | null>(null);
  const syncQueueRef = useRef<Promise<void>>(Promise.resolve());

  const reloadWorkspaceAfterConflict = async (expectedUnitId: string) => {
    try {
      const res = await apiFetch('/api/database');
      if (!res.ok) return;
      const json = await res.json();
      const workspace = json?.data;
      if (!workspace || effectivePuskesmasIdRef.current !== expectedUnitId) return;
      const serverCases: SkdrCase[] = Array.isArray(workspace.cases) ? workspace.cases : [];
      const serverLogs: UploadLog[] = Array.isArray(workspace.uploadLogs) ? workspace.uploadLogs : [];
      const serverEbs: EbsReport[] = Array.isArray(workspace.ebsReports) ? workspace.ebsReports : [];
      dataVersionRef.current = typeof workspace.dataVersion === 'string' ? workspace.dataVersion : null;
      setCases(ensureUniqueCaseIds(serverCases));
      setUploadLogs(ensureUniqueLogIds(serverLogs));
      setEbsReports(serverEbs);
      if (Array.isArray(workspace.notifications)) {
        setNotifications(workspace.notifications);
      }
      setSyncStatus('synced');
    } catch {
      setSyncStatus('offline');
    }
  };

  // Sync data to server endpoint serially per tab with optimistic version checking
  const syncWithServer = (
    updatedCases?: SkdrCase[],
    updatedLogs?: UploadLog[],
    updatedEbs?: EbsReport[],
    newNotif?: any,
    extraUnitFields?: {
      villagesJson?: any;
      diseasesJson?: any;
      kopImageData?: string | null;
    }
  ) => {
    const unitIdAtCall = effectivePuskesmasIdRef.current;
    if (!isAuthenticatedRef.current || !unitIdAtCall || unitIdAtCall === ALL_UNITS_ID) return;

    const runSync = async () => {
      if (!isAuthenticatedRef.current || effectivePuskesmasIdRef.current !== unitIdAtCall) return;
      setSyncStatus('syncing');
      const currentSnapshot = latestSyncRef.current;
      try {
        const payload: Record<string, any> = {};
        if (updatedCases !== undefined) payload.cases = updatedCases;
        if (updatedLogs !== undefined) payload.uploadLogs = updatedLogs;
        if (updatedEbs !== undefined) payload.ebsReports = updatedEbs;
        if (
          updatedCases === undefined &&
          updatedLogs === undefined &&
          updatedEbs === undefined &&
          !extraUnitFields &&
          !newNotif
        ) {
          payload.cases = currentSnapshot.cases;
          payload.uploadLogs = currentSnapshot.uploadLogs;
          payload.ebsReports = currentSnapshot.ebsReports;
        }
        if (newNotif) payload.newNotification = newNotif;
        if (extraUnitFields?.villagesJson !== undefined) payload.villagesJson = extraUnitFields.villagesJson;
        if (extraUnitFields?.kopImageData !== undefined) payload.kopImageData = extraUnitFields.kopImageData;

        const hasRecordMutation =
          payload.cases !== undefined ||
          payload.uploadLogs !== undefined ||
          payload.ebsReports !== undefined;
        if (hasRecordMutation && dataVersionRef.current) {
          payload.baseVersion = dataVersionRef.current;
        }

        const res = await apiFetch('/api/database/sync', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload),
        });
        if (res.ok) {
          const okData = await res.json().catch(() => ({}));
          if (typeof okData?.dataVersion === 'string' && effectivePuskesmasIdRef.current === unitIdAtCall) {
            dataVersionRef.current = okData.dataVersion;
          }
          setSyncStatus('synced');
        } else if (res.status === 409) {
          const errData = await res.json().catch(() => ({}));
          await reloadWorkspaceAfterConflict(unitIdAtCall);
          showToast(
            'Data Diperbarui Petugas Lain',
            errData?.error ||
              'Petugas lain di unit yang sama baru saja menyimpan data. Layar otomatis memuat data terbaru — silakan ulangi tindakan Anda.'
          );
        } else {
          setSyncStatus('offline');
          const errData = await res.json().catch(() => ({}));
          showToast(
            'Gagal Sinkronisasi Server',
            errData?.error || 'Perubahan belum tersimpan di server. Periksa koneksi lalu coba lagi.'
          );
        }
      } catch {
        setSyncStatus('offline');
        showToast(
          'Koneksi Server Terputus',
          'Perubahan sementara hanya ada di layar. Jangan muat ulang halaman sebelum koneksi kembali normal.'
        );
      }
    };

    syncQueueRef.current = syncQueueRef.current.then(runSync, runSync);
  };

  // Central Master Penyakit SKDR save (strictly super_admin / Dinas Kesehatan, works in 'all' mode too)
  const saveCentralDiseasesToServer = async (nextDiseases: DiseaseInfo[]) => {
    if (!isAuthenticatedRef.current || currentUser.role !== 'super_admin') return;
    setSyncStatus('syncing');
    try {
      const res = await apiFetch('/api/master/diseases', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ diseases: nextDiseases }),
      });
      if (res.ok) {
        setSyncStatus('synced');
        showToast(
          'Master Penyakit Pusat Tersimpan',
          'Perubahan otomatis berlaku untuk seluruh unit di bawah Dinas Kesehatan.'
        );
      } else {
        setSyncStatus('offline');
      }
    } catch {
      setSyncStatus('offline');
    }
  };

  const addSurveillanceNotification = (notif: {
    type: 'alert' | 'update' | 'pe' | 'ai';
    title: string;
    message: string;
    linkTab?: 'dashboard' | 'cases' | 'ai' | 'bulletin' | 'upload-logs';
  }) => {
    const newItem: NotificationItem = {
      id: `notif-${Date.now()}`,
      timestamp: new Date().toISOString(),
      read: false,
      ...notif,
    };
    setNotifications((prev) => [newItem, ...prev]);
    showToast(notif.title, notif.message);
    syncWithServer(undefined, undefined, undefined, newItem);
  };

  const handleMarkNotificationRead = (id: string) => {
    if (id === 'all') {
      setNotifications((prev) => prev.map((n) => ({ ...n, read: true })));
    } else {
      setNotifications((prev) => prev.map((n) => (n.id === id ? { ...n, read: true } : n)));
    }
    if (isAuthenticatedRef.current) {
      apiFetch('/api/notifications/mark-read', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id }),
      }).catch(() => {});
    }
  };

  // Register global 401 unauthorized handler & listen to Firebase Auth state on mount
  useEffect(() => {
    setOnUnauthorizedHandler(() => {
      workspaceLoadedForIdRef.current = null;
      isAuthenticatedRef.current = false;
      setIsAuthenticated(false);
      setNeedsOnboarding(false);
      setOnboardingUser(null);
      setIsAdminProfileOpen(false);
      setIsPuskesmasManagerOpen(false);
      setCurrentUser(GUEST_USER);
      setManagedUnits([]);
      setActiveUnitId(null);
      setActiveUnitIdState(null);
      setUsers([]);
      setCases([]);
      setUploadLogs([]);
      setEbsReports([]);
      purgeLegacyPatientStorage();
      setAuthStatusBanner('Sesi login Anda telah berakhir. Silakan masuk kembali.');
    });

    const unsubscribe = onAuthStateChanged(auth, async (fbUser) => {
      // If user already signed in with PostgreSQL session token, do not overwrite with Firebase empty state
      if (getAuthToken()) {
        setIsCheckingAuth(false);
        return;
      }

      try {
        if (fbUser) {
          const idToken = await fbUser.getIdToken();
          const res = await fetch('/api/auth/status', {
            headers: { Authorization: `Bearer ${idToken}` },
          });
          const data = await res.json().catch(() => ({}));
          if (data?.authenticated && data?.user) {
            const safeServerUser = sanitizeUserProfile(data.user);
            setManagedByEnv(Boolean(data?.managedByEnv));
            setNeedsInitialSetup(false);
            if (!safeServerUser.puskesmasId) {
              setOnboardingUser(safeServerUser);
              setNeedsOnboarding(true);
              setIsAuthenticated(false);
            } else {
              setNeedsOnboarding(false);
              setOnboardingUser(null);
              setCurrentUser(safeServerUser);
              setUsers([safeServerUser]);
              setAuthStatusBanner(null);
              isAuthenticatedRef.current = true;
              setIsAuthenticated(true);
            }
            setIsCheckingAuth(false);
            return;
          }
        }

        const res = await fetch('/api/auth/status');
        const data = await res.json().catch(() => ({}));
        setNeedsInitialSetup(Boolean(data?.needsInitialSetup));
        setManagedByEnv(Boolean(data?.managedByEnv));
      } catch {
        setNeedsInitialSetup(false);
      } finally {
        setIsCheckingAuth(false);
      }
    });

    return () => {
      unsubscribe();
      setOnUnauthorizedHandler(null);
    };
  }, []);

  // Load unit directory for Dinas Kesehatan (super_admin) and default to Amparita so existing data stays visible
  useEffect(() => {
    if (!isAuthenticated || currentUser.role !== 'super_admin') {
      setManagedUnits([]);
      setActiveUnitId(null);
      setActiveUnitIdState(null);
      return;
    }

    let cancelled = false;
    apiFetch('/api/puskesmas/directory')
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (cancelled || !Array.isArray(data?.units)) return;
        const list: DirectoryUnit[] = data.units;
        setManagedUnits(list);
        const childUnits = list.filter((u) => !u.isHeadquarters && u.code !== 'dinkes');
        setActiveUnitIdState((prev) => {
          if (prev === ALL_UNITS_ID) {
            setActiveUnitId(ALL_UNITS_ID);
            return ALL_UNITS_ID;
          }
          if (prev && list.some((u) => u.id === prev)) {
            setActiveUnitId(prev);
            return prev;
          }
          // Default Dinas Kesehatan Admin Utama to read-only county-wide aggregate ("Semua Unit")
          setActiveUnitId(ALL_UNITS_ID);
          return ALL_UNITS_ID;
        });
      })
      .catch(() => {});

    return () => {
      cancelled = true;
    };
  }, [isAuthenticated, currentUser.role]);

  // Fetch isolated Puskesmas workspace from Cloud SQL PostgreSQL after login or unit switch
  useEffect(() => {
    const pid = effectivePuskesmasId;
    if (!isAuthenticated || !pid) return;

    let cancelled = false;
    workspaceLoadedForIdRef.current = null;
    dataVersionRef.current = null;
    setSyncStatus('syncing');

    apiFetch('/api/database')
      .then((res) => (res.ok ? res.json() : null))
      .then(async (res) => {
        if (cancelled) return;
        const workspace = res?.data;
        if (!workspace) {
          setSyncStatus('offline');
          return;
        }

        let serverCases: SkdrCase[] = Array.isArray(workspace.cases) ? workspace.cases : [];
        let serverLogs: UploadLog[] = Array.isArray(workspace.uploadLogs) ? workspace.uploadLogs : [];
        let serverEbs: EbsReport[] = Array.isArray(workspace.ebsReports) ? workspace.ebsReports : [];

        // One-time seamless migration for Amparita if browser had pre-Cloud-SQL local cases and DB is empty
        let migratedOk = true;
        if (pid === AMPARITA_ID && serverCases.length === 0 && serverLogs.length === 0 && serverEbs.length === 0) {
          const localCases = readScopedCasesFromStorage(AMPARITA_ID);
          const localLogs = readScopedLogsFromStorage(AMPARITA_ID);
          const localEbs = readScopedEbsFromStorage(AMPARITA_ID);
          if (localCases.length > 0 || localLogs.length > 0 || localEbs.length > 0) {
            serverCases = localCases;
            serverLogs = localLogs;
            serverEbs = localEbs;
            const syncRes = await apiFetch('/api/database/sync', {
              method: 'POST',
              body: JSON.stringify({
                cases: localCases,
                uploadLogs: localLogs,
                ebsReports: localEbs,
              }),
            }).catch(() => null);
            migratedOk = Boolean(syncRes?.ok);
            if (syncRes?.ok) {
              const migJson = await syncRes.json().catch(() => ({}));
              if (typeof migJson?.dataVersion === 'string') {
                workspace.dataVersion = migJson.dataVersion;
              }
            }
          }
        }

        // Immediately remove legacy patient records from browser localStorage once Cloud SQL is authoritative
        if (migratedOk) {
          purgeLegacyPatientStorage();
        }

        workspaceLoadedForIdRef.current = pid;
        dataVersionRef.current = typeof workspace.dataVersion === 'string' ? workspace.dataVersion : null;
        setCases(ensureUniqueCaseIds(serverCases));
        setUploadLogs(ensureUniqueLogIds(serverLogs));
        setEbsReports(serverEbs);

        if (Array.isArray(workspace.notifications) && workspace.notifications.length > 0) {
          setNotifications(workspace.notifications);
        } else {
          setNotifications([]);
        }

        // Bind tenant-scoped master data & letterhead Kop synced directly to Cloud SQL
        // In aggregate ("Semua Unit") mode, callbacks are disabled so data stays strictly read-only
        const isAllView = pid === ALL_UNITS_ID;
        setActiveTenantVillageScope(
          pid,
          workspace.unit?.villagesJson || null,
          isAllView
            ? null
            : (nextVillages) => {
                syncWithServer(undefined, undefined, undefined, undefined, { villagesJson: nextVillages });
              }
        );
        // Master Penyakit is central (Dinas Kesehatan). Only super_admin may edit, including in 'all' mode.
        setActiveTenantDiseaseScope(
          'central',
          workspace.unit?.diseasesJson || null,
          currentUser.role === 'super_admin'
            ? (nextDiseases) => {
                saveCentralDiseasesToServer(nextDiseases);
              }
            : null
        );
        setActiveTenantKopScope(
          pid,
          workspace.unit?.kopImageData ?? null,
          isAllView
            ? null
            : (nextKop) => {
                syncWithServer(undefined, undefined, undefined, undefined, { kopImageData: nextKop });
              }
        );

        setSyncStatus('synced');
      })
      .catch(() => {
        if (cancelled) return;
        // Do not fall back to browser-stored patient records when offline
        workspaceLoadedForIdRef.current = pid;
        setActiveTenantVillageScope(pid, null, null);
        setActiveTenantDiseaseScope(pid, null, null);
        setActiveTenantKopScope(pid, undefined, null);
        setSyncStatus('offline');
      });

    return () => {
      cancelled = true;
    };
  }, [isAuthenticated, effectivePuskesmasId]);

  const handleAddEbsReport = (reportData: Omit<EbsReport, 'id' | 'createdAt'>) => {
    if (!guardAggregateWrite()) return;
    const newReport: EbsReport = {
      ...reportData,
      id: `ebs-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      createdAt: new Date().toISOString(),
    };
    const next = [newReport, ...latestSyncRef.current.ebsReports];
    latestSyncRef.current = { ...latestSyncRef.current, ebsReports: next };
    setEbsReports(next);
    syncWithServer(latestSyncRef.current.cases, latestSyncRef.current.uploadLogs, next);
    addSurveillanceNotification({
      type: reportData.urgency?.includes('Kritis') ? 'alert' : 'update',
      title: 'Laporan EBS Baru Diterima',
      message: `${reportData.title} di ${reportData.village}`,
      linkTab: 'upload-logs',
    });
  };

  const handleUpdateEbsReport = (id: string, updates: Partial<EbsReport>) => {
    if (!guardAggregateWrite()) return;
    const next = latestSyncRef.current.ebsReports.map((item) => (item.id === id ? { ...item, ...updates } : item));
    latestSyncRef.current = { ...latestSyncRef.current, ebsReports: next };
    setEbsReports(next);
    syncWithServer(latestSyncRef.current.cases, latestSyncRef.current.uploadLogs, next);
  };

  const handleDeleteEbsReport = (id: string) => {
    if (!guardAggregateWrite()) return;
    const next = latestSyncRef.current.ebsReports.filter((item) => item.id !== id);
    latestSyncRef.current = { ...latestSyncRef.current, ebsReports: next };
    setEbsReports(next);
    syncWithServer(latestSyncRef.current.cases, latestSyncRef.current.uploadLogs, next);
  };

  // Modals
  const [isInputModalOpen, setIsInputModalOpen] = useState(false);
  const [defaultInputWeek, setDefaultInputWeek] = useState<number | undefined>(undefined);
  const [defaultInputCategory, setDefaultInputCategory] = useState<'Kasus Baru' | 'Kasus Alert'>('Kasus Baru');
  const [defaultInputDiseaseCode, setDefaultInputDiseaseCode] = useState<string | undefined>(undefined);
  const [isUploadModalOpen, setIsUploadModalOpen] = useState(false);
  const [defaultUploadWeek, setDefaultUploadWeek] = useState<number | undefined>(undefined);
  const [defaultUploadCategory, setDefaultUploadCategory] = useState<'auto' | 'Kasus Baru' | 'Kasus Alert'>('auto');
  const [bulletinTargetWeek, setBulletinTargetWeek] = useState<number | undefined>(undefined);
  const [isBulletinModalOpen, setIsBulletinModalOpen] = useState(false);
  const [isEpiCalendarModalOpen, setIsEpiCalendarModalOpen] = useState(false);
  const [isDiseaseCatalogOpen, setIsDiseaseCatalogOpen] = useState(false);
  const [diseaseCatalogInitialTab, setDiseaseCatalogInitialTab] = useState<'icd10' | 'reference' | 'manage'>('icd10');
  const [isVillageManagementOpen, setIsVillageManagementOpen] = useState(false);
  const [isAdminProfileOpen, setIsAdminProfileOpen] = useState(false);
  const [adminProfileTab, setAdminProfileTab] = useState<'profile' | 'password'>('profile');
  const [isPuskesmasManagerOpen, setIsPuskesmasManagerOpen] = useState(false);
  const [editingCase, setEditingCase] = useState<SkdrCase | null>(null);

  const handleOpenDiseaseCatalog = (tab: 'icd10' | 'reference' | 'manage' = 'icd10') => {
    const safeTab = currentUser.role !== 'super_admin' && tab === 'manage' ? 'icd10' : tab;
    setDiseaseCatalogInitialTab(safeTab);
    setIsDiseaseCatalogOpen(true);
  };

  const handleOpenVillageManagement = () => {
    setIsVillageManagementOpen(true);
  };

  const handleOpenUpload = (targetWeek?: number, categoryMode?: 'auto' | 'Kasus Baru' | 'Kasus Alert') => {
    setDefaultUploadWeek(targetWeek);
    setDefaultUploadCategory(categoryMode || 'auto');
    setIsUploadModalOpen(true);
  };

  // Log & Case Deletion Modal States (default false so deleting log history never wipes cases accidentally)
  const [logToDelete, setLogToDelete] = useState<UploadLog | null>(null);
  const [deleteAssociatedCases, setDeleteAssociatedCases] = useState<boolean>(false);
  const [isClearCasesModalOpen, setIsClearCasesModalOpen] = useState<boolean>(false);
  const [isClearLogsModalOpen, setIsClearLogsModalOpen] = useState<boolean>(false);
  const [clearLogsDeleteCases, setClearLogsDeleteCases] = useState<boolean>(false);

  // Table filter from dashboard drilldown
  const [tableFilter, setTableFilter] = useState<{ village?: string; diseaseCode?: string } | undefined>(undefined);

  // Compute active alerts dynamically across all weeks and recorded years for global synchronization
  const alerts = useMemo(() => {
    return calculateWeeklyAlerts(cases, 'all', 0);
  }, [cases]);

  // Only signals that still have cases pending PE (decreases & clears as PE is completed)
  const pendingPeAlerts = useMemo(() => {
    return alerts.filter((a) => (a.pendingPeCount ?? 0) > 0);
  }, [alerts]);
  const pendingPeAlertCount = pendingPeAlerts.length;

  // Handlers for Case operations
  const handleSaveCase = (newOrUpdatedCase: SkdrCase) => {
    if (!guardAggregateWrite()) return;
    const currentCases = latestSyncRef.current.cases;
    const existsIndex = currentCases.findIndex((c) => c.id === newOrUpdatedCase.id);
    let nextCases: SkdrCase[];

    if (existsIndex >= 0) {
      const otherCases = currentCases.filter((c) => c.id !== newOrUpdatedCase.id);
      const duplicateOnEdit = findMatchingCase(newOrUpdatedCase, otherCases);
      if (duplicateOnEdit) {
        const { merged, action } = mergeCaseWithPromotion(duplicateOnEdit, newOrUpdatedCase);
        if (action === 'promoted_to_alert') {
          nextCases = currentCases
            .filter((c) => c.id !== newOrUpdatedCase.id)
            .map((c) => (c.id === duplicateOnEdit.id ? merged : c));
          latestSyncRef.current = { ...latestSyncRef.current, cases: nextCases };
          setCases(nextCases);
          syncWithServer(nextCases, latestSyncRef.current.uploadLogs, latestSyncRef.current.ebsReports);
          showToast(
            'Kasus Digabung & Naik ke Alert',
            `Perubahan cocok dengan catatan Kasus Baru ${merged.patientName} sehingga digabung menjadi satu Kasus Alert tanpa data ganda.`
          );
          setEditingCase(null);
          return;
        }
        showToast(
          'Edit Dibatalkan (Data Ganda)',
          `Identitas pasien ${duplicateOnEdit.patientName} (${duplicateOnEdit.diseaseName}) pada tanggal & wilayah tersebut sudah ada di register.`
        );
        setEditingCase(null);
        return;
      }
      nextCases = [...currentCases];
      nextCases[existsIndex] = { ...newOrUpdatedCase, verified: true, peConducted: true };
    } else {
      const matched = findMatchingCase(newOrUpdatedCase, currentCases);
      if (matched) {
        const { merged, action } = mergeCaseWithPromotion(matched, newOrUpdatedCase);
        if (action === 'promoted_to_alert') {
          nextCases = currentCases.map((c) => (c.id === matched.id ? merged : c));
          latestSyncRef.current = { ...latestSyncRef.current, cases: nextCases };
          setCases(nextCases);
          syncWithServer(nextCases, latestSyncRef.current.uploadLogs, latestSyncRef.current.ebsReports);
          showToast(
            'Kasus Ditingkatkan ke Alert',
            `Pasien ${merged.patientName} sudah tercatat sebagai Kasus Baru dan otomatis diperbarui menjadi Kasus Alert tanpa data ganda.`
          );
          addSurveillanceNotification({
            type: 'alert',
            title: 'Status Kasus Naik ke Alert',
            message: `Pasien ${merged.patientName} (${merged.diseaseName}) di ${merged.village} - W${merged.epiWeek} diperbarui ke Kasus Alert tanpa duplikasi.`,
            linkTab: 'cases',
          });
          setEditingCase(null);
          return;
        }
        if (action === 'kept_alert') {
          showToast(
            'Sudah Tercatat sebagai Kasus Alert',
            `Pasien ${matched.patientName} sudah ada sebagai Kasus Alert. Status dipertahankan dan tidak dibuat data ganda.`
          );
          setEditingCase(null);
          return;
        }
        showToast(
          'Data Ganda Dicegah',
          `Pasien ${matched.patientName} (${matched.diseaseName}) pada tanggal & wilayah yang sama sudah tercatat di register.`
        );
        setEditingCase(null);
        return;
      }
      nextCases = [{ ...newOrUpdatedCase, verified: true, peConducted: true }, ...currentCases];
    }

    latestSyncRef.current = { ...latestSyncRef.current, cases: nextCases };
    setCases(nextCases);
    syncWithServer(nextCases, latestSyncRef.current.uploadLogs, latestSyncRef.current.ebsReports);

    const isAlert = newOrUpdatedCase.caseCategory === 'Kasus Alert';
    addSurveillanceNotification({
      type: isAlert ? 'alert' : 'update',
      title: isAlert ? 'Sinyal Kasus Alert Diinput' : 'Data Kasus Berhasil Disimpan',
      message: `Pasien ${newOrUpdatedCase.patientName} (${newOrUpdatedCase.diseaseName}) di ${newOrUpdatedCase.village} - W${newOrUpdatedCase.epiWeek}`,
      linkTab: 'upload-logs',
    });

    setEditingCase(null);
  };

  const handleDeleteCase = (id: string) => {
    if (!guardAggregateWrite()) return;
    const nextCases = latestSyncRef.current.cases.filter((c) => c.id !== id);
    latestSyncRef.current = { ...latestSyncRef.current, cases: nextCases };
    setCases(nextCases);
    syncWithServer(nextCases, latestSyncRef.current.uploadLogs, latestSyncRef.current.ebsReports);
    addSurveillanceNotification({
      type: 'update',
      title: 'Data Kasus Dihapus',
      message: `Catatan kasus #${id} telah dihapus dari database SKDR.`,
      linkTab: 'cases',
    });
  };

  const handleClearAllCases = () => {
    if (!guardAggregateWrite()) return;
    setIsClearCasesModalOpen(true);
  };

  const handleConfirmClearAllCases = () => {
    if (!guardAggregateWrite()) {
      setIsClearCasesModalOpen(false);
      return;
    }
    latestSyncRef.current = { ...latestSyncRef.current, cases: [] };
    setCases([]);
    purgeLegacyPatientStorage(currentUser.puskesmasId);
    syncWithServer([], latestSyncRef.current.uploadLogs, latestSyncRef.current.ebsReports);
    setIsClearCasesModalOpen(false);
    showToast('Data Dikosongkan', 'Seluruh data kasus SKDR telah dihapus permanen dan kembali menjadi 0 kasus.');
  };

  const handleToggleVerify = (id: string) => {
    if (!guardAggregateWrite()) return;
    const targetCase = latestSyncRef.current.cases.find((c) => c.id === id);
    if (!targetCase || targetCase.verified) {
      showToast(
        'Status Terkunci (Terverifikasi)',
        'Sesuai aturan input data SKDR, setiap data yang sudah masuk wajib tetap berstatus Terverifikasi.'
      );
      return;
    }
    const nextCases = latestSyncRef.current.cases.map((c) => (c.id === id ? { ...c, verified: true } : c));
    latestSyncRef.current = { ...latestSyncRef.current, cases: nextCases };
    setCases(nextCases);
    syncWithServer(nextCases, latestSyncRef.current.uploadLogs, latestSyncRef.current.ebsReports);
    addSurveillanceNotification({
      type: 'update',
      title: 'Status Verifikasi Diperbarui',
      message: `Kasus #${id} telah diverifikasi resmi.`,
      linkTab: 'cases',
    });
  };

  const handleTogglePE = (id: string) => {
    if (!guardAggregateWrite()) return;
    const targetCase = latestSyncRef.current.cases.find((c) => c.id === id);
    if (!targetCase || targetCase.peConducted) {
      showToast(
        'Status Terkunci (Sudah PE)',
        'Sesuai aturan input data SKDR, setiap data yang sudah masuk wajib tetap berstatus Sudah PE.'
      );
      return;
    }
    const nextCases = latestSyncRef.current.cases.map((c) => (c.id === id ? { ...c, peConducted: true } : c));
    latestSyncRef.current = { ...latestSyncRef.current, cases: nextCases };
    setCases(nextCases);
    syncWithServer(nextCases, latestSyncRef.current.uploadLogs, latestSyncRef.current.ebsReports);
    addSurveillanceNotification({
      type: 'pe',
      title: 'Penyelidikan Epidemiologi (PE) Diperbarui',
      message: `Penyelidikan lapangan kasus #${id} selesai dilaksanakan (Sudah PE).`,
      linkTab: 'cases',
    });
  };

  const handleImportCases = (importedCases: SkdrCase[], log: UploadLog, promotedCases: SkdrCase[] = []) => {
    if (!guardAggregateWrite()) return;
    const currentCases = [...latestSyncRef.current.cases];
    const currentLogs = latestSyncRef.current.uploadLogs;
    const existingIds = new Set(currentCases.map((c) => c.id));
    const uniqueToken = `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    let seq = 1;

    // 1. Apply explicit in-place promotions (Kasus Baru -> Kasus Alert)
    let promotedCount = 0;
    const promotedMap = new Map<string, SkdrCase>();
    for (const pc of promotedCases) {
      if (pc?.id) promotedMap.set(pc.id, { ...pc, verified: true, peConducted: true });
    }
    const workingCases = currentCases.map((c) => {
      const updated = promotedMap.get(c.id);
      if (updated) {
        promotedCount += 1;
        return updated;
      }
      return c;
    });

    // 2. Defensive dedup/promotion pass for incoming rows against current unit records
    const safeImportedCases: SkdrCase[] = [];
    for (const rawCase of importedCases) {
      const normalizedIncoming: SkdrCase = { ...rawCase, verified: true, peConducted: true };
      const existingMatch = findMatchingCase(normalizedIncoming, workingCases);
      if (existingMatch) {
        const { merged, action } = mergeCaseWithPromotion(existingMatch, normalizedIncoming);
        if (action === 'promoted_to_alert') {
          const idx = workingCases.findIndex((c) => c.id === existingMatch.id);
          if (idx >= 0) {
            workingCases[idx] = merged;
            promotedCount += 1;
          }
        }
        continue;
      }

      const incomingMatch = findMatchingCase(normalizedIncoming, safeImportedCases);
      if (incomingMatch) {
        const { merged, action } = mergeCaseWithPromotion(incomingMatch, normalizedIncoming);
        if (action === 'promoted_to_alert') {
          const idx = safeImportedCases.findIndex((c) => c.id === incomingMatch.id);
          if (idx >= 0) safeImportedCases[idx] = merged;
        }
        continue;
      }

      let nextId = String(normalizedIncoming.id || '').trim();
      if (!nextId || existingIds.has(nextId)) {
        nextId = `IMP-${uniqueToken}-${seq++}`;
        while (existingIds.has(nextId)) {
          nextId = `IMP-${uniqueToken}-${seq++}`;
        }
      }
      existingIds.add(nextId);
      safeImportedCases.push(nextId === normalizedIncoming.id ? normalizedIncoming : { ...normalizedIncoming, id: nextId });
    }

    const safeLogId =
      !log.id || currentLogs.some((l) => l.id === log.id)
        ? `upl-${uniqueToken}`
        : log.id;
    const safePeriods = sanitizeUploadLogPeriods([
      ...(log.dataPeriods || []),
      ...extractPeriodsFromCases([...safeImportedCases, ...promotedCases]),
    ]);
    const safeLog: UploadLog = {
      ...log,
      id: safeLogId,
      validCount: safeImportedCases.length + promotedCount,
      importedCaseIds: safeImportedCases.map((c) => c.id),
      dataPeriods: safePeriods.length > 0 ? safePeriods : undefined,
    };

    const nextCases = [...safeImportedCases, ...workingCases];
    const nextLogs = [safeLog, ...currentLogs];
    latestSyncRef.current = { ...latestSyncRef.current, cases: nextCases, uploadLogs: nextLogs };
    setCases(nextCases);
    setUploadLogs(nextLogs);
    syncWithServer(nextCases, nextLogs, latestSyncRef.current.ebsReports);

    const newAlertCount = safeImportedCases.filter((c) => c.caseCategory === 'Kasus Alert').length;
    const totalAlertImpact = newAlertCount + promotedCount;
    const summaryParts: string[] = [];
    if (safeImportedCases.length > 0) {
      summaryParts.push(`menambahkan ${safeImportedCases.length} kasus baru${newAlertCount > 0 ? ` (${newAlertCount} Alert)` : ''}`);
    }
    if (promotedCount > 0) {
      summaryParts.push(`menaikkan ${promotedCount} kasus menjadi Kasus Alert tanpa data ganda`);
    }
    const msg = summaryParts.length > 0
      ? `Berhasil ${summaryParts.join(' dan ')}.`
      : 'Tidak ada data baru yang ditambahkan (semua baris sudah tercatat).';

    addSurveillanceNotification({
      type: totalAlertImpact > 0 ? 'alert' : 'update',
      title: promotedCount > 0 && safeImportedCases.length === 0 ? 'Status Alert Diperbarui' : 'Import Data Excel Selesai',
      message: msg,
      linkTab: 'upload-logs',
    });
  };

  const handleConfirmDeleteLog = () => {
    if (!guardAggregateWrite()) {
      setLogToDelete(null);
      return;
    }
    if (!logToDelete) return;
    const currentCases = latestSyncRef.current.cases;
    const currentLogs = latestSyncRef.current.uploadLogs;
    let nextCases = currentCases;
    if (deleteAssociatedCases && logToDelete.importedCaseIds && logToDelete.importedCaseIds.length > 0) {
      const caseIdsSet = new Set(logToDelete.importedCaseIds);
      nextCases = currentCases.filter((c) => !caseIdsSet.has(c.id));
      setCases(nextCases);
    }
    const nextLogs = currentLogs.filter((l) => l.id !== logToDelete.id);
    latestSyncRef.current = { ...latestSyncRef.current, cases: nextCases, uploadLogs: nextLogs };
    setUploadLogs(nextLogs);
    syncWithServer(nextCases, nextLogs, latestSyncRef.current.ebsReports);
    showToast('Log Impor Dihapus', `Riwayat log impor "${logToDelete.fileName}" telah dihapus permanen.`);
    setLogToDelete(null);
    setDeleteAssociatedCases(false);
  };

  const handleClearAllLogs = () => {
    if (!guardAggregateWrite()) return;
    setClearLogsDeleteCases(false);
    setIsClearLogsModalOpen(true);
  };

  const handleConfirmClearAllLogs = () => {
    if (!guardAggregateWrite()) {
      setIsClearLogsModalOpen(false);
      return;
    }
    const currentCases = latestSyncRef.current.cases;
    const currentLogs = latestSyncRef.current.uploadLogs;
    let nextCases = currentCases;
    let deletedCount = 0;
    if (clearLogsDeleteCases) {
      const importedIds = new Set(currentLogs.flatMap((l) => l.importedCaseIds || []));
      if (importedIds.size > 0) {
        nextCases = currentCases.filter((c) => !importedIds.has(c.id));
        deletedCount = currentCases.length - nextCases.length;
        setCases(nextCases);
      }
    }
    latestSyncRef.current = { ...latestSyncRef.current, cases: nextCases, uploadLogs: [] };
    setUploadLogs([]);
    syncWithServer(nextCases, [], latestSyncRef.current.ebsReports);
    setIsClearLogsModalOpen(false);
    showToast(
      'Riwayat Log Dikosongkan',
      clearLogsDeleteCases && deletedCount > 0
        ? `Seluruh riwayat log impor dan ${deletedCount} data kasus terkait telah dibersihkan.`
        : 'Seluruh riwayat log impor telah dibersihkan. Data kasus register tetap aman.'
    );
  };

  const adminUser = useMemo(() => currentUser, [currentUser]);

  const handleSaveAdminUser = async (
    updatedUser: User,
    options?: { keepOpen?: boolean; toastTitle?: string; toastMessage?: string }
  ): Promise<{ ok: boolean; error?: string }> => {
    let safeUser = sanitizeUserProfile({
      ...currentUser,
      ...updatedUser,
      role: currentUser.role,
      puskesmasId: currentUser.puskesmasId,
      dbId: currentUser.dbId,
    });

    if (isAuthenticatedRef.current) {
      try {
        const res = await apiFetch('/api/auth/profile', {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(safeUser),
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok || !data?.user) {
          const errMsg = data?.error || 'Gagal menyimpan pembaruan profil ke server.';
          showToast('Gagal Simpan Profil', errMsg);
          return { ok: false, error: errMsg };
        }
        safeUser = sanitizeUserProfile(data.user);
      } catch {
        const errMsg = 'Gagal menghubungi server untuk menyimpan profil. Periksa koneksi Anda.';
        showToast('Gagal Simpan Profil', errMsg);
        return { ok: false, error: errMsg };
      }
    }

    setUsers([safeUser]);
    setCurrentUser(safeUser);

    if (!options?.keepOpen) {
      setIsAdminProfileOpen(false);
      setActiveTab('dashboard');
    }
    showToast(
      options?.toastTitle || 'Edit Profil Berhasil',
      options?.toastMessage ||
        `Identitas ${safeUser.name} & unit ${getPuskesmasDisplayName(safeUser.unit)} telah tersinkronisasi.`
    );
    return { ok: true };
  };

  const handleChangeAdminPassword = async (
    currentPassword: string,
    newPassword: string
  ): Promise<{ ok: boolean; error?: string }> => {
    try {
      const res = await apiFetch('/api/auth/change-password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ currentPassword, newPassword }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        return { ok: false, error: data?.error || 'Gagal mengganti kata sandi.' };
      }
      if (data?.managedByEnv === false) {
        setManagedByEnv(false);
      }
      showToast('Password Berhasil Diperbarui', 'Password baru akun Anda telah tersimpan di server.');
      return { ok: true };
    } catch {
      return { ok: false, error: 'Gagal menghubungi server autentikasi.' };
    }
  };

  const handleSelectUser = (user: User) => {
    const safeUser = sanitizeUserProfile(user);
    setCurrentUser(safeUser);
  };

  const handleLoginSuccess = (payload: {
    token: string | null;
    user: User;
    managedByEnv: boolean;
    needsOnboarding?: boolean;
  }) => {
    setAuthToken(payload.token);
    const safeServerUser = sanitizeUserProfile(payload.user);
    setManagedByEnv(payload.managedByEnv);
    setNeedsInitialSetup(false);
    setAuthStatusBanner(null);

    if (payload.needsOnboarding || !safeServerUser.puskesmasId) {
      setCurrentUser(safeServerUser);
      setOnboardingUser(safeServerUser);
      setNeedsOnboarding(true);
      isAuthenticatedRef.current = false;
      setIsAuthenticated(false);
      return;
    }

    setNeedsOnboarding(false);
    setOnboardingUser(null);
    setUsers([safeServerUser]);
    setCurrentUser(safeServerUser);
    isAuthenticatedRef.current = true;
    setIsAuthenticated(true);
    setActiveTab('dashboard');
    showToast('Log In Berhasil', `Selamat datang, ${safeServerUser.name} (${getFormalUnitName(safeServerUser.unit)})`);
  };

  const handleOnboardingComplete = (registeredUser: User) => {
    const safeUser = sanitizeUserProfile(registeredUser);
    setNeedsOnboarding(false);
    setOnboardingUser(null);
    setUsers([safeUser]);
    setCurrentUser(safeUser);
    isAuthenticatedRef.current = true;
    setIsAuthenticated(true);
    setActiveTab('dashboard');
    showToast('Unit Puskesmas Aktif', `${getFormalUnitName(safeUser.unit)} siap digunakan dengan ruang data terisolasi.`);
  };

  const handleLogout = async () => {
    try {
      await apiFetch('/api/auth/logout', { method: 'POST' });
    } catch {
      // ignore network error on logout
    }
    await clearAllAuthSessionState();
    workspaceLoadedForIdRef.current = null;
    isAuthenticatedRef.current = false;
    setIsAuthenticated(false);
    setNeedsOnboarding(false);
    setOnboardingUser(null);
    setCurrentUser(GUEST_USER);
    setManagedUnits([]);
    setActiveUnitId(null);
    setActiveUnitIdState(null);
    setUsers([]);
    setCases([]);
    setUploadLogs([]);
    setEbsReports([]);
    setNotifications([]);
    purgeLegacyPatientStorage();
    setIsAdminProfileOpen(false);
    setIsPuskesmasManagerOpen(false);
    setIsInputModalOpen(false);
    setIsUploadModalOpen(false);
    setIsBulletinModalOpen(false);
    setIsEpiCalendarModalOpen(false);
    setIsDiseaseCatalogOpen(false);
    setIsVillageManagementOpen(false);
    setIsColorModalOpen(false);
    setAuthStatusBanner('Anda berhasil keluar.');
    try {
      const res = await fetch('/api/auth/status');
      const data = await res.json();
      setNeedsInitialSetup(Boolean(data?.needsInitialSetup));
      setManagedByEnv(Boolean(data?.managedByEnv));
    } catch {}
  };

  const handleOpenAdminProfile = (tab: 'profile' | 'password' = 'profile') => {
    setAdminProfileTab(tab);
    setIsAdminProfileOpen(true);
  };

  const handleTabChange = (tab: 'dashboard' | 'cases' | 'ai' | 'bulletin' | 'upload-logs') => {
    if (tab === 'cases') {
      setTableFilter(undefined);
    }
    if (tab === 'bulletin') {
      setBulletinTargetWeek(undefined);
    }
    if (tab === 'upload-logs') {
      setInputDataCategoryFilter('all');
      setInputDataViewMode('logs');
      setInputDataNavNonce((n) => n + 1);
    }
    setActiveTab(tab);
    try {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } catch {}
  };

  const handleViewCaseTableWithFilter = (filter?: { village?: string; diseaseCode?: string; category?: string }) => {
    setTableFilter(filter ? { ...filter } : undefined);
    setCasesSubTab('register');
    setActiveTab('cases');
    try {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } catch {}
  };

  const handleNavigateToAlertData = (target: 'input-data' | 'cases' = 'input-data') => {
    if (target === 'input-data') {
      setActiveTab('upload-logs');
      setInputDataSubTab('ibs');
      setInputDataCategoryFilter('Kasus Alert');
      setInputDataViewMode('cases');
      setInputDataNavNonce((n) => n + 1);
      showToast(
        'Dialihkan ke Data Alert',
        'Menampilkan daftar data Kasus Alert yang di-input/upload pada Fitur Input Data.'
      );
    } else {
      handleViewCaseTableWithFilter({ category: 'Kasus Alert' });
      showToast(
        'Dialihkan ke Register Kasus Alert',
        'Menampilkan data Kasus Alert pada tabel register kasus.'
      );
    }
  };

  if (!isAuthenticated) {
    return (
      <div
        className="skdr-themed-app min-h-screen font-sans"
        style={{
          backgroundColor: dashboardTheme.canvasBg,
          color: canvasText,
          ...(themeCssVars as React.CSSProperties),
        }}
      >
        <LoginModal
          isOpen={true}
          needsInitialSetup={needsInitialSetup}
          needsOnboarding={needsOnboarding}
          onboardingUser={onboardingUser}
          isCheckingAuth={isCheckingAuth}
          statusBanner={authStatusBanner}
          onLoginSuccess={handleLoginSuccess}
          onOnboardingComplete={handleOnboardingComplete}
          onSwitchAccount={handleLogout}
          currentUser={currentUser}
        />
      </div>
    );
  }

  return (
    <div
      className="skdr-themed-app min-h-screen flex flex-col font-sans selection:bg-emerald-200 transition-colors duration-200"
      data-skdr-dark-card={isDarkCard ? 'true' : 'false'}
      data-skdr-custom-surface={dashboardTheme.cardBg !== '#FFFFFF' || dashboardTheme.cardBorder !== '#E2E8F0' ? 'true' : 'false'}
      data-skdr-custom-primary={dashboardTheme.primaryColor !== '#0F766E' ? 'true' : 'false'}
      style={{
        backgroundColor: dashboardTheme.canvasBg,
        color: canvasText,
        ...(themeCssVars as React.CSSProperties),
      }}
    >
      {/* Main Navbar */}
      <Navbar
        activeTab={activeTab}
        setActiveTab={handleTabChange}
        currentUser={currentUser}
        onSelectUser={handleSelectUser}
        alertCount={pendingPeAlertCount}
        pendingAlertSignals={pendingPeAlerts}
        users={users}
        isSidebarOpen={isSidebarOpen}
        onToggleSidebar={handleToggleSidebar}
        onOpenAdminProfile={handleOpenAdminProfile}
        onOpenPuskesmasManager={() => setIsPuskesmasManagerOpen(true)}
        managedUnits={managedUnits}
        activeUnitId={effectivePuskesmasId}
        onSwitchUnit={handleSwitchUnit}
        onSelectAllUnits={handleSelectAllUnits}
        notifications={notifications}
        onMarkNotificationRead={handleMarkNotificationRead}
        syncStatus={syncStatus}
        onLogout={handleLogout}
        onOpenNewCase={() => {
          setEditingCase(null);
          setDefaultInputWeek(undefined);
          setDefaultInputCategory('Kasus Baru');
          setDefaultInputDiseaseCode(undefined);
          setIsInputModalOpen(true);
        }}
        onOpenUpload={() => {
          setDefaultUploadWeek(undefined);
          setDefaultUploadCategory('auto');
          setIsUploadModalOpen(true);
        }}
        onOpenBulletin={() => handleTabChange('bulletin')}
        onOpenAiPanel={() => handleTabChange('ai')}
        onOpenEpiCalendar={() => setIsEpiCalendarModalOpen(true)}
        onOpenDiseaseCatalog={handleOpenDiseaseCatalog}
        onOpenVillageManagement={handleOpenVillageManagement}
      />

      {/* Main Content Area with Left Sidebar (Hide/Unhide) */}
      <div className="flex-1 flex w-full relative">
        <Sidebar
          currentUser={currentUser}
          activeTab={activeTab}
          setActiveTab={handleTabChange}
          isOpen={isSidebarOpen}
          onToggle={handleToggleSidebar}
          alertCount={pendingPeAlertCount}
          onOpenNewCase={() => {
            setEditingCase(null);
            setDefaultInputWeek(undefined);
            setDefaultInputCategory('Kasus Baru');
            setDefaultInputDiseaseCode(undefined);
            setIsInputModalOpen(true);
          }}
          onOpenUpload={() => {
            setDefaultUploadWeek(undefined);
            setDefaultUploadCategory('auto');
            setIsUploadModalOpen(true);
          }}
          onOpenDiseaseCatalog={handleOpenDiseaseCatalog}
          onOpenVillageManagement={handleOpenVillageManagement}
          onOpenEpiCalendar={() => setIsEpiCalendarModalOpen(true)}
          onOpenColorManager={() => setIsColorModalOpen(true)}
          onOpenPuskesmasManager={() => setIsPuskesmasManagerOpen(true)}
          casesSubTab={casesSubTab}
          onSelectCasesSubTab={(tab) => {
            setTableFilter(undefined);
            setActiveTab('cases');
            setCasesSubTab(tab);
          }}
          inputDataSubTab={inputDataSubTab}
          onSelectInputDataSubTab={(tab) => {
            setActiveTab('upload-logs');
            setInputDataSubTab(tab);
            setInputDataCategoryFilter('all');
            setInputDataViewMode('logs');
            setInputDataNavNonce((n) => n + 1);
          }}
          bulletinPeriodType={bulletinPeriodType}
          onSelectBulletinPeriodType={(type) => {
            setBulletinTargetWeek(undefined);
            setActiveTab('bulletin');
            setBulletinPeriodType(type);
          }}
          onLogout={handleLogout}
        />

        {/* Main Container */}
        <main className="flex-1 min-w-0 max-w-[1700px] w-full mx-auto p-4 sm:p-6 lg:p-8 transition-all duration-300 pb-24 md:pb-8">
        {/* Dinas Kesehatan Unit Monitoring Context Bar (super_admin only) */}
        {currentUser.role === 'super_admin' && managedUnits.length > 0 && (
          <div className="mb-4 px-4 py-2.5 rounded-xl bg-slate-900 text-white border border-slate-800 shadow-xs flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 min-w-0">
              <span className="w-2 h-2 rounded-full bg-emerald-400 shrink-0" />
              <div className="text-xs leading-tight min-w-0">
                <span className="font-bold text-slate-300 uppercase tracking-wider text-[10px] mr-2">
                  Mode Pemantauan Dinas Kesehatan
                </span>
                {isAggregateMode ? (
                  <span className="font-semibold text-white">
                    Menampilkan rekap gabungan{' '}
                    <strong className="text-emerald-300">
                      Semua Unit ({childManagedUnits.length} unit • {totalCountyCases} kasus)
                    </strong>{' '}
                    <span className="text-slate-300 font-normal">&bull; Baca-saja</span>
                  </span>
                ) : (
                  <span className="font-semibold text-white">
                    Data unit yang sedang dipantau:{' '}
                    <strong className="text-emerald-300">
                      {selectedManagedUnit ? getFormalUnitName(selectedManagedUnit.name) : getFormalUnitName(effectiveUser.unit)}
                    </strong>
                  </span>
                )}
              </div>
            </div>
            <div className="flex items-center gap-2 shrink-0 flex-wrap">
              <select
                aria-label="Pilih unit yang dipantau"
                value={effectivePuskesmasId || ALL_UNITS_ID}
                onChange={(e) => {
                  if (e.target.value === ALL_UNITS_ID) {
                    handleSelectAllUnits();
                    return;
                  }
                  const chosen = managedUnits.find((u) => u.id === e.target.value);
                  if (chosen) handleSwitchUnit(chosen);
                }}
                className="px-2.5 py-1.5 rounded-lg bg-slate-800 border border-slate-600 text-white text-xs font-semibold focus:ring-2 focus:ring-emerald-400 outline-hidden cursor-pointer"
              >
                <option value={ALL_UNITS_ID}>
                  Semua Unit — Rekap Kabupaten ({totalCountyCases} kasus)
                </option>
                {childManagedUnits.map((u) => (
                  <option key={u.id} value={u.id}>
                    {u.name} ({u.totalCases} kasus)
                  </option>
                ))}
              </select>
            </div>
          </div>
        )}

        {/* Page Content based on Active Tab */}
        {activeTab === 'dashboard' && (
          <DashboardOverview
            cases={cases}
            alerts={alerts}
            currentUser={effectiveUser}
            isAggregateMode={isAggregateMode}
            onOpenNewCase={(targetWeek, categoryMode) => {
              setEditingCase(null);
              setDefaultInputWeek(targetWeek);
              setDefaultInputCategory(categoryMode || 'Kasus Baru');
              setDefaultInputDiseaseCode(undefined);
              setIsInputModalOpen(true);
            }}
            onOpenUpload={(targetWeek, categoryMode) => {
              setDefaultUploadWeek(targetWeek);
              setDefaultUploadCategory(categoryMode || 'auto');
              setIsUploadModalOpen(true);
            }}
            onOpenAiPanel={() => setActiveTab('ai')}
            onOpenBulletin={(week) => {
              setBulletinTargetWeek(week);
              setActiveTab('bulletin');
            }}
            onOpenEpiCalendar={() => setIsEpiCalendarModalOpen(true)}
            onOpenDiseaseCatalog={handleOpenDiseaseCatalog}
            onOpenVillageManagement={handleOpenVillageManagement}
            onViewCaseTable={handleViewCaseTableWithFilter}
            onTogglePE={isAggregateMode ? undefined : handleTogglePE}
            onNavigateToAlertData={() => handleNavigateToAlertData('input-data')}
          />
        )}

        {activeTab === 'cases' && (
          <CaseTable
            cases={cases}
            onEditCase={(c) => {
              if (!guardAggregateWrite()) return;
              setEditingCase(c);
              setIsInputModalOpen(true);
            }}
            onDeleteCase={handleDeleteCase}
            onToggleVerify={handleToggleVerify}
            onTogglePE={handleTogglePE}
            currentUser={effectiveUser}
            initialFilter={tableFilter}
            subTab={casesSubTab}
            onSubTabChange={setCasesSubTab}
            isReadOnly={isAggregateMode}
          />
        )}

        {activeTab === 'ai' && (
          <AiEpidemiologyPanel
            cases={cases}
            alerts={alerts}
            currentUser={effectiveUser}
            onOpenBulletin={() => setActiveTab('bulletin')}
            onAddNotification={addSurveillanceNotification}
            onViewCaseTable={handleViewCaseTableWithFilter}
            onTogglePE={isAggregateMode ? undefined : handleTogglePE}
            onOpenVillageManagement={handleOpenVillageManagement}
          />
        )}

        {activeTab === 'bulletin' && (
          <BulletinView
            cases={cases}
            alerts={alerts}
            currentUser={effectiveUser}
            initialPeriodType={bulletinPeriodType}
            onPeriodTypeChange={setBulletinPeriodType}
            targetWeek={bulletinTargetWeek}
          />
        )}

        {activeTab === 'upload-logs' && (
          <InputDataView
            uploadLogs={uploadLogs}
            cases={cases}
            ebsReports={ebsReports}
            currentUser={effectiveUser}
            onOpenUpload={(targetWeek, categoryMode) => {
              if (!guardAggregateWrite()) return;
              setDefaultUploadWeek(targetWeek);
              setDefaultUploadCategory(categoryMode || 'auto');
              setIsUploadModalOpen(true);
            }}
            onOpenNewCase={(targetWeek, targetDiseaseCode) => {
              if (!guardAggregateWrite()) return;
              setEditingCase(null);
              setDefaultInputWeek(targetWeek);
              setDefaultInputCategory('Kasus Baru');
              setDefaultInputDiseaseCode(targetDiseaseCode);
              setIsInputModalOpen(true);
            }}
            onDeleteCase={isAggregateMode ? undefined : handleDeleteCase}
            onEditCase={
              isAggregateMode
                ? undefined
                : (c) => {
                    setEditingCase(c);
                    setIsInputModalOpen(true);
                  }
            }
            onClearAllCases={canBulkClearData ? handleClearAllCases : undefined}
            onDeleteLog={(log) => {
              if (!guardAggregateWrite()) return;
              setLogToDelete(log);
              setDeleteAssociatedCases(true);
            }}
            onClearAllLogs={canBulkClearData ? handleClearAllLogs : undefined}
            onAddEbsReport={handleAddEbsReport}
            onUpdateEbsReport={handleUpdateEbsReport}
            onDeleteEbsReport={handleDeleteEbsReport}
            initialSubTab={inputDataSubTab}
            onSubTabChange={setInputDataSubTab}
            initialCategoryFilter={inputDataCategoryFilter}
            initialViewMode={inputDataViewMode}
            navNonce={inputDataNavNonce}
            isReadOnly={isAggregateMode}
          />
        )}
      </main>
      </div>

      {/* Modal Konfirmasi Hapus Log */}
      {logToDelete && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-xs p-4">
          <div className="bg-white rounded-2xl shadow-xl border border-slate-200 max-w-md w-full p-6 space-y-4 animate-in fade-in zoom-in-95 duration-150">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-rose-100 text-rose-600 flex items-center justify-center shrink-0">
                <Trash2 className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-base font-bold text-slate-900">Hapus Riwayat Log Impor</h3>
                <p className="text-xs text-slate-500">Konfirmasi penghapusan audit trail pengunggahan</p>
              </div>
            </div>

            <div className="bg-slate-50 rounded-xl p-3.5 border border-slate-200 text-xs space-y-1.5">
              <div>
                <span className="text-slate-500">Nama Berkas:</span>{' '}
                <strong className="text-slate-900">{logToDelete.fileName}</strong>
              </div>
              <div>
                <span className="text-slate-500">Periode Data:</span>{' '}
                {(() => {
                  const delPeriods = resolveUploadLogPeriods(logToDelete, buildCasePeriodMap(cases));
                  const delAlert = resolveUploadLogAlertInfo(logToDelete, buildCaseAlertMap(cases));
                  const colorClass =
                    delAlert.kind === 'alert'
                      ? 'text-rose-700'
                      : delAlert.kind === 'mixed'
                      ? 'text-amber-700'
                      : 'text-teal-800';
                  return (
                    <strong className={`font-mono ${colorClass}`}>
                      {formatUploadLogPeriods(delPeriods)}
                      {delAlert.kind === 'alert' ? ' • Alert' : delAlert.kind === 'mixed' ? ` • +${delAlert.alertCount} Alert` : ''}
                    </strong>
                  );
                })()}
              </div>
              <div>
                <span className="text-slate-500">Waktu Impor:</span>{' '}
                <span className="font-mono text-slate-700">{logToDelete.timestamp}</span>
              </div>
              <div>
                <span className="text-slate-500">Petugas:</span>{' '}
                <span className="text-slate-800 font-medium">{logToDelete.uploadedBy}</span>
              </div>
              <div>
                <span className="text-slate-500">Jumlah Baris:</span>{' '}
                <span className="font-mono text-slate-800">{logToDelete.recordsCount} baris ({logToDelete.validCount} valid)</span>
              </div>
            </div>

            {logToDelete.importedCaseIds && logToDelete.importedCaseIds.length > 0 && (
              <label className="flex items-start gap-2 text-xs text-slate-700 bg-amber-50 p-2.5 rounded-lg border border-amber-200 cursor-pointer">
                <input
                  type="checkbox"
                  checked={deleteAssociatedCases}
                  onChange={(e) => setDeleteAssociatedCases(e.target.checked)}
                  className="mt-0.5 rounded text-rose-600 focus:ring-rose-500"
                />
                <span>
                  Hapus juga <strong>{logToDelete.importedCaseIds.length} data kasus</strong> yang diimpor dari berkas ini dari database sistem.
                </span>
              </label>
            )}

            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setLogToDelete(null)}
                className="px-4 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-100 rounded-lg transition-colors cursor-pointer"
              >
                Batal
              </button>
              <button
                type="button"
                onClick={handleConfirmDeleteLog}
                className="px-4 py-2 text-xs font-bold text-white bg-rose-600 hover:bg-rose-700 rounded-lg shadow-sm transition-colors flex items-center gap-1.5 cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>Ya, Hapus Log</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal Konfirmasi Hapus Semua Kasus */}
      {isClearCasesModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-xs p-4">
          <div className="bg-white rounded-2xl shadow-xl border border-slate-200 max-w-md w-full p-6 space-y-4 animate-in fade-in zoom-in-95 duration-150">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-rose-100 text-rose-600 flex items-center justify-center shrink-0">
                <AlertTriangle className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-base font-bold text-slate-900">Hapus Semua Data Kasus SKDR</h3>
                <p className="text-xs text-slate-500">Reset seluruh register kasus kembali ke 0</p>
              </div>
            </div>

            <div className="bg-rose-50 rounded-xl p-3.5 border border-rose-200 text-xs text-rose-900 leading-relaxed">
              Apakah Anda yakin ingin menghapus permanen seluruh <strong>{cases.length.toLocaleString('id-ID')} data kasus</strong> yang tersimpan di register IBS SKDR? Tindakan ini tidak dapat dibatalkan dan seluruh angka dashboard akan kembali menjadi <strong>0</strong>.
            </div>

            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setIsClearCasesModalOpen(false)}
                className="px-4 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-100 rounded-lg transition-colors cursor-pointer"
              >
                Batal
              </button>
              <button
                type="button"
                onClick={handleConfirmClearAllCases}
                className="px-4 py-2 text-xs font-bold text-white bg-rose-600 hover:bg-rose-700 rounded-lg shadow-sm transition-colors flex items-center gap-1.5 cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>Ya, Hapus Semua ({cases.length.toLocaleString('id-ID')})</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal Konfirmasi Hapus Semua Log Impor */}
      {isClearLogsModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-xs p-4">
          <div className="bg-white rounded-2xl shadow-xl border border-slate-200 max-w-md w-full p-6 space-y-4 animate-in fade-in zoom-in-95 duration-150">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-rose-100 text-rose-600 flex items-center justify-center shrink-0">
                <Trash2 className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-base font-bold text-slate-900">Hapus Semua Riwayat Log Impor</h3>
                <p className="text-xs text-slate-500">Bersihkan {uploadLogs.length} riwayat berkas unggahan Excel</p>
              </div>
            </div>

            <label className="flex items-start gap-2 text-xs text-slate-700 bg-amber-50 p-3 rounded-lg border border-amber-200 cursor-pointer">
              <input
                type="checkbox"
                checked={clearLogsDeleteCases}
                onChange={(e) => setClearLogsDeleteCases(e.target.checked)}
                className="mt-0.5 rounded text-rose-600 focus:ring-rose-500"
              />
              <span>
                Hapus juga seluruh <strong>data kasus</strong> hasil impor berkas tersebut dari register SKDR agar total register ikut bersih.
              </span>
            </label>

            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setIsClearLogsModalOpen(false)}
                className="px-4 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-100 rounded-lg transition-colors cursor-pointer"
              >
                Batal
              </button>
              <button
                type="button"
                onClick={handleConfirmClearAllLogs}
                className="px-4 py-2 text-xs font-bold text-white bg-rose-600 hover:bg-rose-700 rounded-lg shadow-sm transition-colors flex items-center gap-1.5 cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>Ya, Hapus Semua Log</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Footer */}
      <footer
        className="no-print border-t py-6 text-xs mt-12 transition-colors"
        style={{
          backgroundColor: dashboardTheme.navbarBg,
          borderColor: dashboardTheme.cardBorder,
          color: navText,
        }}
      >
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 flex flex-col sm:flex-row items-center justify-between gap-3">
          <div>
            <strong>SIAGA · {getFormalUnitName(effectiveUser.unit)}</strong> &bull; Sistem Informasi dan Analisis Pencegahan Penyakit
            {(effectiveUser.kecamatan || effectiveUser.kabupaten || effectiveUser.provinsi) && (
              <div className="text-[11px] mt-0.5" style={{ color: navMuted }}>
                {[
                  stripKecamatanPrefix(effectiveUser.kecamatan) ? `Kecamatan ${stripKecamatanPrefix(effectiveUser.kecamatan)}` : null,
                  effectiveUser.kabupaten || null,
                  effectiveUser.provinsi ? `Provinsi ${effectiveUser.provinsi}` : null,
                ]
                  .filter(Boolean)
                  .join(', ')}
              </div>
            )}
          </div>
          <div className="flex items-center gap-4 text-[11px]" style={{ color: navMuted }}>
            <span>Terhubung ke Portal SKDR Nasional</span>
            <span>&bull;</span>
            <span>Gemini AI Epidemiologist Enabled</span>
          </div>
        </div>
      </footer>

      {/* Modals */}
      <DashboardColorModal
        isOpen={isColorModalOpen}
        onClose={() => setIsColorModalOpen(false)}
        currentTheme={dashboardTheme}
        currentUser={effectiveUser}
      />

      <CaseInputModal
        isOpen={isInputModalOpen}
        onClose={() => {
          setIsInputModalOpen(false);
          setEditingCase(null);
          setDefaultInputDiseaseCode(undefined);
        }}
        onSaveCase={handleSaveCase}
        currentUser={effectiveUser}
        editingCase={editingCase}
        defaultWeek={defaultInputWeek}
        defaultCategory={defaultInputCategory}
        defaultDiseaseCode={defaultInputDiseaseCode}
        nextNumber={cases.length + 1}
      />

      <ExcelUploadModal
        isOpen={isUploadModalOpen}
        onClose={() => setIsUploadModalOpen(false)}
        onImportCases={handleImportCases}
        currentUser={effectiveUser}
        uploadLogs={uploadLogs}
        existingCases={cases}
        defaultWeek={defaultUploadWeek}
        defaultCategory={defaultUploadCategory}
      />

      <WeeklyBulletinModal
        isOpen={isBulletinModalOpen}
        onClose={() => setIsBulletinModalOpen(false)}
        cases={cases}
        alerts={alerts}
        currentUser={effectiveUser}
      />

      <AdminProfileModal
        isOpen={isAdminProfileOpen}
        onClose={() => setIsAdminProfileOpen(false)}
        adminUser={adminUser}
        onSaveUser={handleSaveAdminUser}
        onChangePassword={handleChangeAdminPassword}
        managedByEnv={
          managedByEnv &&
          currentUser.role === 'super_admin' &&
          (currentUser.puskesmasId === DINKES_ID || currentUser.puskesmasId === AMPARITA_ID)
        }
        initialTab={adminProfileTab}
      />

      <PuskesmasManagerModal
        isOpen={isPuskesmasManagerOpen}
        onClose={() => setIsPuskesmasManagerOpen(false)}
        currentUserId={currentUser.dbId}
        currentPuskesmasId={effectivePuskesmasId}
        onSelectUnit={handleSwitchUnit}
        onUnitsUpdated={(nextUnits) => setManagedUnits(nextUnits)}
        onAccountCreated={(unitName) => {
          showToast('Akun Unit Ditambahkan', `${unitName} siap login dengan ruang data terpisah.`);
        }}
        onUnitDeleted={(deletedUnitId, remainingUnits) => {
          setManagedUnits(remainingUnits);
          if (effectivePuskesmasId === deletedUnitId) {
            setActiveUnitId(ALL_UNITS_ID);
            setActiveUnitIdState(ALL_UNITS_ID);
            setCases([]);
            setUploadLogs([]);
            setEbsReports([]);
            setActiveTab('dashboard');
          }
          showToast('Unit Dihapus', 'Daftar unit dan akun telah diperbarui.');
        }}
      />

      <EpiCalendarModal
        isOpen={isEpiCalendarModalOpen}
        onClose={() => setIsEpiCalendarModalOpen(false)}
        onOpenNewCaseWithWeek={(targetWeek) => {
          setIsEpiCalendarModalOpen(false);
          setEditingCase(null);
          setDefaultInputWeek(targetWeek);
          setDefaultInputCategory('Kasus Baru');
          setDefaultInputDiseaseCode(undefined);
          setIsInputModalOpen(true);
        }}
        onOpenUploadWithWeek={(targetWeek) => {
          setIsEpiCalendarModalOpen(false);
          setDefaultUploadWeek(targetWeek);
          setIsUploadModalOpen(true);
        }}
        onViewBulletinWithWeek={(targetWeek) => {
          setIsEpiCalendarModalOpen(false);
          setBulletinTargetWeek(targetWeek);
          setActiveTab('bulletin');
        }}
      />

      <DiseaseClassificationModal
        isOpen={isDiseaseCatalogOpen}
        initialTab={diseaseCatalogInitialTab}
        onClose={() => setIsDiseaseCatalogOpen(false)}
        onOpenUpload={() => {
          setIsDiseaseCatalogOpen(false);
          setIsUploadModalOpen(true);
        }}
        onOpenVillageManagement={() => {
          setIsDiseaseCatalogOpen(false);
          setIsVillageManagementOpen(true);
        }}
        currentUser={effectiveUser}
      />

      <VillageManagementModal
        isOpen={isVillageManagementOpen}
        onClose={() => setIsVillageManagementOpen(false)}
        cases={cases}
        onOpenMap={() => setActiveTab('dashboard')}
        currentUser={effectiveUser}
        isAggregateMode={isAggregateMode}
        availableUnits={childManagedUnits}
      />

      {/* Notifikasi Melayang (Floating Toast Banner) */}
      {toast.show && (
        <div className="fixed top-6 left-1/2 -translate-x-1/2 z-9999 max-w-md w-[92vw] sm:w-auto animate-in fade-in slide-in-from-top-4 duration-300 drop-shadow-2xl">
          <div
            className="px-5 py-3.5 rounded-2xl shadow-2xl border-2 flex items-center gap-3.5 backdrop-blur-md"
            style={{
              backgroundColor: hexToRgba(dashboardTheme.topBarBg, 0.96),
              borderColor: dashboardTheme.primaryColor,
              color: getReadableTextOn(dashboardTheme.topBarBg),
            }}
          >
            <div
              className="w-10 h-10 rounded-xl border flex items-center justify-center shrink-0"
              style={{
                backgroundColor: hexToRgba(dashboardTheme.primaryColor, 0.22),
                borderColor: hexToRgba(dashboardTheme.primaryColor, 0.45),
                color: dashboardTheme.newCaseColor,
              }}
            >
              <CheckCircle2 className="w-6 h-6 animate-bounce" />
            </div>
            <div className="flex-1 pr-2">
              <div className="text-sm font-black flex items-center gap-2">
                <span>{toast.title}</span>
                <span
                  className="px-2 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider"
                  style={{
                    backgroundColor: dashboardTheme.primaryColor,
                    color: getReadableTextOn(dashboardTheme.primaryColor),
                  }}
                >
                  Sukses
                </span>
              </div>
              {toast.message && (
                <div className="text-xs font-medium mt-0.5 opacity-85">
                  {toast.message}
                </div>
              )}
            </div>
            <button
              type="button"
              onClick={() => setToast((prev) => ({ ...prev, show: false }))}
              className="p-1 rounded-lg opacity-80 hover:opacity-100 transition-opacity cursor-pointer"
              aria-label="Tutup notifikasi"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}

      {/* Indikator Mode Offline PWA / APK */}
      <OfflineIndicator />

      {/* Navigasi Bawah Khusus Tampilan Layar HP / APK */}
      <MobileBottomNav
        activeTab={activeTab}
        setActiveTab={handleTabChange}
        alertCount={pendingPeAlertCount}
      />
    </div>
  );
}
