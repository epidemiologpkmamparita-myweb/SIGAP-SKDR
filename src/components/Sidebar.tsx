import React from 'react';
import {
  LayoutDashboard,
  Database,
  Bot,
  FileText,
  FileSpreadsheet,
  Activity,
  Radio,
  BookOpen,
  Calendar,
  ChevronLeft,
  ChevronRight,
  PanelLeftClose,
  PanelLeftOpen,
  X,
  Table,
  TrendingUp,
  MapPin,
  Palette,
  LogOut,
  Building2,
} from 'lucide-react';
import { CURRENT_EPI_WEEK, CURRENT_YEAR } from '../data/initialSkdrData';
import { BulletinPeriodType, User } from '../types';
import { getShortUnitBrandName, getFormalUnitName } from '../utils/puskesmasFormatter';
import {
  useDashboardTheme,
  getReadableTextOn,
  getMutedTextOn,
  hexToRgba,
  isDarkColor,
} from '../utils/dashboardTheme';


interface SidebarProps {
  currentUser?: User;
  activeTab: 'dashboard' | 'cases' | 'ai' | 'bulletin' | 'upload-logs';
  setActiveTab: (tab: 'dashboard' | 'cases' | 'ai' | 'bulletin' | 'upload-logs') => void;
  isOpen: boolean;
  onToggle: () => void;
  alertCount: number;
  onOpenNewCase: () => void;
  onOpenDiseaseCatalog?: (tab?: 'icd10' | 'reference' | 'manage') => void;
  onOpenVillageManagement?: () => void;
  onOpenEpiCalendar?: () => void;
  onOpenColorManager?: () => void;
  onOpenUpload?: () => void;
  casesSubTab?: 'register' | 'trend';
  onSelectCasesSubTab?: (tab: 'register' | 'trend') => void;
  inputDataSubTab?: 'ibs' | 'ebs';
  onSelectInputDataSubTab?: (tab: 'ibs' | 'ebs') => void;
  bulletinPeriodType?: BulletinPeriodType;
  onSelectBulletinPeriodType?: (type: BulletinPeriodType) => void;
  onOpenPuskesmasManager?: () => void;
  onLogout?: () => void;
}

export const Sidebar: React.FC<SidebarProps> = ({
  currentUser,
  activeTab,
  setActiveTab,
  isOpen,
  onToggle,
  alertCount,
  onOpenNewCase,
  onOpenDiseaseCatalog,
  onOpenVillageManagement,
  onOpenEpiCalendar,
  onOpenColorManager,
  onOpenUpload,
  casesSubTab = 'register',
  onSelectCasesSubTab,
  inputDataSubTab = 'ibs',
  onSelectInputDataSubTab,
  bulletinPeriodType = 'mingguan',
  onSelectBulletinPeriodType,
  onOpenPuskesmasManager,
  onLogout,
}) => {
  const theme = useDashboardTheme();
  const isDarkNav = isDarkColor(theme.navbarBg);
  const navText = getReadableTextOn(theme.navbarBg);
  const navMuted = getMutedTextOn(theme.navbarBg);
  const primaryText = getReadableTextOn(theme.primaryColor);
  const navSubtleBg = isDarkNav ? 'rgba(255, 255, 255, 0.06)' : 'rgba(248, 250, 252, 0.92)';
  const navActiveBg = hexToRgba(theme.primaryColor, isDarkNav ? 0.26 : 0.13);
  const navActiveText = isDarkNav ? '#F8FAFC' : navText;
  const navAccentColor = isDarkNav ? '#F8FAFC' : theme.primaryColor;

  // Mobile backdrop close handler
  const handleMobileNav = (tab: 'dashboard' | 'cases' | 'ai' | 'bulletin' | 'upload-logs') => {
    setActiveTab(tab);
    // If on small screen, auto-collapse sidebar
    if (typeof window !== 'undefined' && window.innerWidth < 1024) {
      onToggle();
    }
  };

  return (
    <>
      {/* Mobile Backdrop when expanded on small screen */}
      {isOpen && (
        <div
          onClick={onToggle}
          className="fixed inset-0 bg-slate-900/40 backdrop-blur-xs z-30 lg:hidden transition-opacity"
          aria-hidden="true"
        />
      )}

      {/* Main Sidebar Element */}
      <aside
        className={`no-print fixed lg:sticky top-0 lg:top-[65px] h-screen lg:h-[calc(100vh-65px)] border-r z-40 transition-all duration-300 ease-in-out flex flex-col justify-between ${
          isOpen ? 'w-72 sm:w-80 shadow-xl lg:shadow-xs translate-x-0' : 'w-0 -translate-x-full lg:w-0 overflow-hidden border-r-0'
        }`}
        style={{
          backgroundColor: theme.navbarBg,
          borderColor: theme.cardBorder,
          color: navText,
        }}
      >
        {isOpen && (
          <div className="flex-1 flex flex-col h-full overflow-y-auto no-scrollbar p-3.5 sm:p-4">
            {/* Header: Title */}
            <div
              className="flex items-center pb-3 mb-2.5 border-b"
              style={{ borderColor: theme.cardBorder }}
            >
              <span
                className="text-[11px] font-bold uppercase tracking-wider truncate"
                style={{ color: navMuted }}
                title={`Menu SKDR ${getFormalUnitName(currentUser?.unit)}`}
              >
                Menu {getShortUnitBrandName(currentUser?.unit)}
              </span>
            </div>

            {/* List of 5 Core Features - Clean Borderless Design with Emphasized Typography */}
            <div className="space-y-1.5 flex-1">
              {/* Fitur 1: Dashboard */}
              <button
                type="button"
                onClick={() => handleMobileNav('dashboard')}
                title="Buka Fitur Dashboard SKDR Utama"
                className="w-full text-left p-3 rounded-xl transition-all flex items-center justify-between cursor-pointer hover:opacity-90"
                style={
                  activeTab === 'dashboard'
                    ? { backgroundColor: navActiveBg, color: navActiveText }
                    : { backgroundColor: 'transparent', color: navText }
                }
              >
                <div className="flex items-center gap-3">
                  <div
                    className="w-8 h-8 rounded-lg flex items-center justify-center shrink-0 transition-colors"
                    style={
                      activeTab === 'dashboard'
                        ? { backgroundColor: theme.primaryColor, color: primaryText }
                        : {
                            backgroundColor: hexToRgba(theme.primaryColor, isDarkNav ? 0.22 : 0.1),
                            color: navAccentColor,
                          }
                    }
                  >
                    <LayoutDashboard className="w-4 h-4" />
                  </div>
                  <div>
                    <div
                      className={`leading-tight tracking-tight ${
                        activeTab === 'dashboard' ? 'text-sm font-bold' : 'text-sm font-semibold'
                      }`}
                      style={{ color: activeTab === 'dashboard' ? navActiveText : navText }}
                    >
                      Dashboard
                    </div>
                    <div
                      className="text-[11px] leading-tight"
                      style={{ color: activeTab === 'dashboard' ? navAccentColor : navMuted }}
                    >
                      Ikhtisar &amp; Peta Wilayah
                    </div>
                  </div>
                </div>
              </button>

              {/* Fitur 2: Data Kasus & Trend Kasus */}
              <div className="space-y-1">
                <button
                  type="button"
                  onClick={() => handleMobileNav('cases')}
                  title="Buka Fitur Data Kasus SKDR & Trend Kasus Penyakit"
                  className="w-full text-left p-3 rounded-xl transition-all flex items-center justify-between cursor-pointer hover:opacity-90"
                  style={
                    activeTab === 'cases'
                      ? { backgroundColor: navActiveBg, color: navActiveText }
                      : { backgroundColor: 'transparent', color: navText }
                  }
                >
                  <div className="flex items-center gap-3">
                    <div
                      className="w-8 h-8 rounded-lg flex items-center justify-center shrink-0 transition-colors"
                      style={
                        activeTab === 'cases'
                          ? { backgroundColor: theme.primaryColor, color: primaryText }
                          : {
                              backgroundColor: hexToRgba(theme.coverageColor, isDarkNav ? 0.22 : 0.1),
                              color: isDarkNav ? '#F8FAFC' : theme.coverageColor,
                            }
                      }
                    >
                      <Database className="w-4 h-4" />
                    </div>
                    <div>
                      <div
                        className={`leading-tight tracking-tight ${
                          activeTab === 'cases' ? 'text-sm font-bold' : 'text-sm font-semibold'
                        }`}
                        style={{ color: activeTab === 'cases' ? navActiveText : navText }}
                      >
                        Data Kasus
                      </div>
                      <div
                        className="text-[11px] leading-tight"
                        style={{ color: activeTab === 'cases' ? navAccentColor : navMuted }}
                      >
                        Register &amp; Tren Penyakit
                      </div>
                    </div>
                  </div>
                </button>

                {/* Sub-menu Register Detail & Trend Kasus saat Data Kasus aktif */}
                {activeTab === 'cases' && (
                  <div
                    className="ml-5 pl-3 border-l-2 space-y-1 pt-0.5 pb-1"
                    style={{ borderColor: hexToRgba(theme.primaryColor, 0.45) }}
                  >
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onSelectCasesSubTab?.('register');
                      }}
                      className="w-full flex items-center justify-between px-2.5 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer border"
                      style={
                        casesSubTab === 'register'
                          ? {
                              backgroundColor: navActiveBg,
                              borderColor: hexToRgba(theme.primaryColor, 0.5),
                              color: navActiveText,
                            }
                          : {
                              backgroundColor: 'transparent',
                              borderColor: 'transparent',
                              color: navMuted,
                            }
                      }
                    >
                      <span className="flex items-center gap-1.5">
                        <Table className="w-3.5 h-3.5 shrink-0" style={{ color: navAccentColor }} />
                        <span>Register Detail Kasus</span>
                      </span>
                    </button>

                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onSelectCasesSubTab?.('trend');
                      }}
                      className="w-full flex items-center justify-between px-2.5 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer border"
                      style={
                        casesSubTab === 'trend'
                          ? {
                              backgroundColor: navActiveBg,
                              borderColor: hexToRgba(theme.primaryColor, 0.5),
                              color: navActiveText,
                            }
                          : {
                              backgroundColor: 'transparent',
                              borderColor: 'transparent',
                              color: navMuted,
                            }
                      }
                    >
                      <span className="flex items-center gap-1.5">
                        <TrendingUp className="w-3.5 h-3.5 shrink-0" style={{ color: navAccentColor }} />
                        <span>Trend Kasus Penyakit</span>
                      </span>
                    </button>
                  </div>
                )}
              </div>

              {/* Fitur 3: Input Data (Tepat di bawah Data Kasus) */}
              <div className="space-y-1">
                <button
                  type="button"
                  onClick={() => handleMobileNav('upload-logs')}
                  title="Buka Fitur Input Data Surveilans IBS dan EBS"
                  className="w-full text-left p-3 rounded-xl transition-all flex items-center justify-between cursor-pointer hover:opacity-90"
                  style={
                    activeTab === 'upload-logs'
                      ? { backgroundColor: navActiveBg, color: navActiveText }
                      : { backgroundColor: 'transparent', color: navText }
                  }
                >
                  <div className="flex items-center gap-3">
                    <div
                      className="w-8 h-8 rounded-lg flex items-center justify-center shrink-0 transition-colors"
                      style={
                        activeTab === 'upload-logs'
                          ? { backgroundColor: theme.primaryColor, color: primaryText }
                          : {
                              backgroundColor: hexToRgba(theme.newCaseColor, isDarkNav ? 0.22 : 0.1),
                              color: isDarkNav ? '#F8FAFC' : theme.newCaseColor,
                            }
                      }
                    >
                      <FileSpreadsheet className="w-4 h-4" />
                    </div>
                    <div>
                      <div
                        className={`leading-tight tracking-tight ${
                          activeTab === 'upload-logs' ? 'text-sm font-bold' : 'text-sm font-semibold'
                        }`}
                        style={{ color: activeTab === 'upload-logs' ? navActiveText : navText }}
                      >
                        Input Data
                      </div>
                      <div
                        className="text-[11px] leading-tight"
                        style={{ color: activeTab === 'upload-logs' ? navAccentColor : navMuted }}
                      >
                        IBS &amp; EBS
                      </div>
                    </div>
                  </div>
                </button>

                {/* Sub-menu IBS dan EBS saat Input Data aktif */}
                {activeTab === 'upload-logs' && (
                  <div
                    className="ml-5 pl-3 border-l-2 space-y-1 pt-0.5 pb-1"
                    style={{ borderColor: hexToRgba(theme.primaryColor, 0.45) }}
                  >
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onSelectInputDataSubTab?.('ibs');
                      }}
                      className="w-full flex items-center justify-between px-2.5 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer border"
                      style={
                        inputDataSubTab === 'ibs'
                          ? {
                              backgroundColor: navActiveBg,
                              borderColor: hexToRgba(theme.primaryColor, 0.5),
                              color: navActiveText,
                            }
                          : {
                              backgroundColor: 'transparent',
                              borderColor: 'transparent',
                              color: navMuted,
                            }
                      }
                    >
                      <span className="flex items-center gap-1.5">
                        <Activity className="w-3.5 h-3.5 shrink-0" style={{ color: theme.newCaseColor }} />
                        <span>IBS (Indikator Rutin)</span>
                      </span>
                      <span
                        className="text-[10px] font-extrabold uppercase px-1.5 py-0.2 rounded"
                        style={{
                          backgroundColor: theme.newCaseColor,
                          color: getReadableTextOn(theme.newCaseColor),
                        }}
                      >
                        W2
                      </span>
                    </button>

                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onSelectInputDataSubTab?.('ebs');
                      }}
                      className="w-full flex items-center justify-between px-2.5 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer border"
                      style={
                        inputDataSubTab === 'ebs'
                          ? {
                              backgroundColor: navActiveBg,
                              borderColor: hexToRgba(theme.primaryColor, 0.5),
                              color: navActiveText,
                            }
                          : {
                              backgroundColor: 'transparent',
                              borderColor: 'transparent',
                              color: navMuted,
                            }
                      }
                    >
                      <span className="flex items-center gap-1.5">
                        <Radio className="w-3.5 h-3.5 shrink-0" style={{ color: theme.alertCaseColor }} />
                        <span>EBS (Kejadian & Rumor)</span>
                      </span>
                      <span
                        className="text-[10px] font-extrabold uppercase px-1.5 py-0.2 rounded"
                        style={{
                          backgroundColor: theme.alertCaseColor,
                          color: getReadableTextOn(theme.alertCaseColor),
                        }}
                      >
                        Sinyal
                      </span>
                    </button>
                  </div>
                )}
              </div>

              {/* Fitur 4: Analisis AI & EWS */}
              <button
                type="button"
                onClick={() => handleMobileNav('ai')}
                title="Buka Fitur Analisis AI & Early Warning System (EWS)"
                className="w-full text-left p-3 rounded-xl transition-all flex items-center justify-between cursor-pointer hover:opacity-90"
                style={
                  activeTab === 'ai'
                    ? { backgroundColor: navActiveBg, color: navActiveText }
                    : { backgroundColor: 'transparent', color: navText }
                }
              >
                <div className="flex items-center gap-3 min-w-0">
                  <div
                    className="w-8 h-8 rounded-lg flex items-center justify-center shrink-0 transition-colors"
                    style={
                      activeTab === 'ai'
                        ? { backgroundColor: theme.primaryColor, color: primaryText }
                        : {
                            backgroundColor: hexToRgba(theme.primaryColor, isDarkNav ? 0.22 : 0.1),
                            color: navAccentColor,
                          }
                    }
                  >
                    <Bot className="w-4 h-4" />
                  </div>
                  <div className="min-w-0">
                    <div
                      className={`leading-tight tracking-tight ${
                        activeTab === 'ai' ? 'text-sm font-bold' : 'text-sm font-semibold'
                      }`}
                      style={{ color: activeTab === 'ai' ? navActiveText : navText }}
                    >
                      Analisis AI &amp; EWS
                    </div>
                    <div
                      className="text-[11px] leading-tight"
                      style={{ color: activeTab === 'ai' ? navAccentColor : navMuted }}
                    >
                      Deteksi KLB &amp; Respons PE
                    </div>
                  </div>
                </div>
                {alertCount > 0 && (
                  <span
                    className="text-[11px] font-bold font-mono px-1.5 py-0.5 rounded-md shrink-0"
                    style={{
                      backgroundColor: theme.alertCaseColor,
                      color: getReadableTextOn(theme.alertCaseColor),
                    }}
                    title={`${alertCount} sinyal alert belum selesai PE`}
                  >
                    {alertCount}
                  </span>
                )}
              </button>

              {/* Fitur 5: Buletin Epidemiologi */}
              <div className="space-y-1">
                <button
                  type="button"
                  onClick={() => handleMobileNav('bulletin')}
                  title="Buka Fitur Buletin Epidemiologi SKDR (Mingguan, Bulanan, Tribulanan, Semester, Tahunan)"
                  className="w-full text-left p-3 rounded-xl transition-all flex items-center justify-between cursor-pointer hover:opacity-90"
                  style={
                    activeTab === 'bulletin'
                      ? { backgroundColor: navActiveBg, color: navActiveText }
                      : { backgroundColor: 'transparent', color: navText }
                  }
                >
                  <div className="flex items-center gap-3">
                    <div
                      className="w-8 h-8 rounded-lg flex items-center justify-center shrink-0 transition-colors"
                      style={
                        activeTab === 'bulletin'
                          ? { backgroundColor: theme.primaryColor, color: primaryText }
                          : {
                              backgroundColor: hexToRgba(theme.primaryColor, isDarkNav ? 0.22 : 0.1),
                              color: navAccentColor,
                            }
                      }
                    >
                      <FileText className="w-4 h-4" />
                    </div>
                    <div>
                      <div
                        className={`leading-tight tracking-tight ${
                          activeTab === 'bulletin' ? 'text-sm font-bold' : 'text-sm font-semibold'
                        }`}
                        style={{ color: activeTab === 'bulletin' ? navActiveText : navText }}
                      >
                        Buletin Epidemiologi
                      </div>
                      <div
                        className="text-[11px] leading-tight"
                        style={{ color: activeTab === 'bulletin' ? navAccentColor : navMuted }}
                      >
                        Laporan &amp; Rekapitulasi
                      </div>
                    </div>
                  </div>
                </button>

                {/* Sub-menu 5 Periode Buletin saat Tab Buletin Aktif */}
                {activeTab === 'bulletin' && (
                  <div
                    className="ml-5 pl-3 border-l-2 space-y-1 pt-0.5 pb-1"
                    style={{ borderColor: hexToRgba(theme.primaryColor, 0.45) }}
                  >
                    {(
                      [
                        { id: 'mingguan', label: '1. Buletin Mingguan', badge: 'W-Epi' },
                        { id: 'bulanan', label: '2. Buletin Bulanan', badge: 'Bln' },
                        { id: 'tribulanan', label: '3. Buletin Tribulanan', badge: 'Lokmin' },
                        { id: 'semester', label: '4. Buletin Semester', badge: 'SPM' },
                        { id: 'tahunan', label: '5. Buletin Tahunan', badge: 'Profil' },
                      ] as const
                    ).map((periodItem) => {
                      const isPeriodActive = bulletinPeriodType === periodItem.id;
                      return (
                        <button
                          key={periodItem.id}
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            onSelectBulletinPeriodType?.(periodItem.id);
                          }}
                          className="w-full flex items-center justify-between px-2.5 py-1 rounded-lg text-xs font-bold transition-all cursor-pointer border"
                          style={
                            isPeriodActive
                              ? {
                                  backgroundColor: navActiveBg,
                                  borderColor: hexToRgba(theme.primaryColor, 0.5),
                                  color: navActiveText,
                                }
                              : {
                                  backgroundColor: 'transparent',
                                  borderColor: 'transparent',
                                  color: navMuted,
                                }
                          }
                        >
                          <span>{periodItem.label}</span>
                          <span
                            className="text-[10px] font-extrabold uppercase px-1.5 py-0.2 rounded"
                            style={
                              isPeriodActive
                                ? { backgroundColor: theme.primaryColor, color: primaryText }
                                : { backgroundColor: navSubtleBg, color: navMuted }
                            }
                          >
                            {periodItem.badge}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* Seksi Aksi Operasional Cepat */}
              <div className="pt-3 mt-3 border-t" style={{ borderColor: theme.cardBorder }}>
                <div
                  className="text-[11px] font-bold uppercase tracking-wider px-1 mb-2"
                  style={{ color: navMuted }}
                >
                  Aksi Operasional
                </div>
                <div className="space-y-1">
                  {onOpenColorManager && (
                    <button
                      type="button"
                      id="sidebar-color-manager-btn"
                      onClick={() => {
                        onOpenColorManager();
                        if (typeof window !== 'undefined' && window.innerWidth < 1024) {
                          onToggle();
                        }
                      }}
                      className="w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-xs font-semibold transition-colors cursor-pointer hover:opacity-85"
                      style={{
                        backgroundColor: 'transparent',
                        color: navText,
                      }}
                      title="Kelola & atur kombinasi warna untuk seluruh tampilan aplikasi SKDR"
                    >
                      <Palette className="w-4 h-4 shrink-0" style={{ color: navAccentColor }} />
                      <span className="truncate">Tema Warna</span>
                    </button>
                  )}

                  {onOpenVillageManagement && (
                    <button
                      type="button"
                      onClick={() => {
                        onOpenVillageManagement();
                        if (typeof window !== 'undefined' && window.innerWidth < 1024) onToggle();
                      }}
                      className="w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-xs font-semibold transition-colors cursor-pointer hover:opacity-85"
                      style={{
                        backgroundColor: 'transparent',
                        color: navText,
                      }}
                      title="Kelola Master Wilayah Kerja (Desa/Kelurahan, Penduduk, Koordinat & Batas Unit)"
                    >
                      <MapPin className="w-4 h-4 shrink-0" style={{ color: isDarkNav ? '#F8FAFC' : theme.coverageColor }} />
                      <span className="truncate">Kelola Wilayah Kerja</span>
                    </button>
                  )}

                  {onOpenDiseaseCatalog && (
                    <button
                      type="button"
                      onClick={() => {
                        onOpenDiseaseCatalog(currentUser?.role === 'super_admin' ? 'manage' : 'icd10');
                        if (typeof window !== 'undefined' && window.innerWidth < 1024) onToggle();
                      }}
                      className="w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-xs font-semibold transition-colors cursor-pointer hover:opacity-85"
                      style={{
                        backgroundColor: 'transparent',
                        color: navText,
                      }}
                      title={
                        currentUser?.role === 'super_admin'
                          ? 'Kelola Master Penyakit & Katalog Padanan ICD-10'
                          : 'Buka Katalog Referensi Penyakit SKDR & Padanan ICD-10'
                      }
                    >
                      <BookOpen className="w-4 h-4 shrink-0" style={{ color: navAccentColor }} />
                      <span className="truncate">Penyakit &amp; ICD-10</span>
                    </button>
                  )}

                  {onOpenEpiCalendar && (
                    <button
                      type="button"
                      onClick={() => {
                        onOpenEpiCalendar();
                        if (typeof window !== 'undefined' && window.innerWidth < 1024) onToggle();
                      }}
                      className="w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-xs font-semibold transition-colors cursor-pointer font-mono hover:opacity-85"
                      style={{
                        backgroundColor: 'transparent',
                        color: navText,
                      }}
                      title="Buka Kalender Epidemiologi SKDR"
                    >
                      <Calendar className="w-4 h-4 shrink-0" style={{ color: isDarkNav ? '#F8FAFC' : theme.coverageColor }} />
                      <span className="truncate">Kalender W{CURRENT_EPI_WEEK}-{CURRENT_YEAR}</span>
                    </button>
                  )}

                  {currentUser?.role === 'super_admin' && onOpenPuskesmasManager && (
                    <button
                      type="button"
                      onClick={() => {
                        onOpenPuskesmasManager();
                        if (typeof window !== 'undefined' && window.innerWidth < 1024) onToggle();
                      }}
                      className="w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-xs font-semibold transition-colors cursor-pointer hover:opacity-85"
                      style={{
                        backgroundColor: 'transparent',
                        color: navText,
                      }}
                      title="Dinas Kesehatan: kelola unit Puskesmas dan akun"
                    >
                      <Building2 className="w-4 h-4 shrink-0" style={{ color: navAccentColor }} />
                      <span className="truncate">Kelola Unit &amp; Akun</span>
                    </button>
                  )}
                </div>
              </div>
            </div>

            {/* Footer Log Out */}
            {onLogout && (
              <div className="pt-3 mt-4 border-t" style={{ borderColor: theme.cardBorder }}>
                <button
                  type="button"
                  id="sidebar-logout-btn"
                  onClick={() => {
                    if (typeof window !== 'undefined' && window.innerWidth < 1024) {
                      onToggle();
                    }
                    onLogout();
                  }}
                  className="w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-rose-700 hover:bg-rose-50 text-xs font-semibold transition-colors cursor-pointer"
                  title="Keluar dari akun aktif dan kembali ke halaman Log In"
                >
                  <LogOut className="w-4 h-4 shrink-0" />
                  <span className="truncate">Keluar</span>
                </button>
              </div>
            )}
          </div>
        )}
      </aside>
    </>
  );
};
