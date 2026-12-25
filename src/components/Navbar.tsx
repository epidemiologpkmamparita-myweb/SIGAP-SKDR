import React from 'react';
import {
  FileSpreadsheet,
  FileText,
  Bot,
  UserCheck,
  Bell,
  ChevronDown,
  KeyRound,
  Phone,
  LayoutDashboard,
  Database,
  PanelLeftClose,
  PanelLeftOpen,
  Maximize2,
  Minimize2,
  LogOut,
} from 'lucide-react';
import { User, WeeklyAlert } from '../types';
import { getFormalUnitName, getShortUnitBrandName, formatKecamatanLabel } from '../utils/puskesmasFormatter';
import type { DirectoryUnit } from './PuskesmasManagerModal';
import {
  useDashboardTheme,
  getReadableTextOn,
  getMutedTextOn,
  hexToRgba,
  isDarkColor,
} from '../utils/dashboardTheme';


export interface NotificationItem {
  id: string;
  type: 'alert' | 'update' | 'pe' | 'ai';
  title: string;
  message: string;
  timestamp: string;
  read: boolean;
  linkTab?: 'dashboard' | 'cases' | 'ai' | 'bulletin' | 'upload-logs';
}

interface NavbarProps {
  currentUser: User;
  onSelectUser: (user: User) => void;
  onOpenNewCase?: () => void;
  onOpenUpload?: () => void;
  onOpenBulletin: () => void;
  onOpenAiPanel: () => void;
  onOpenEpiCalendar?: () => void;
  onOpenDiseaseCatalog?: (tab?: 'icd10' | 'reference' | 'manage') => void;
  onOpenVillageManagement?: () => void;
  onOpenAdminProfile?: (tab?: 'profile' | 'password') => void;
  onOpenPuskesmasManager?: () => void;
  managedUnits?: DirectoryUnit[];
  activeUnitId?: string | null;
  onSwitchUnit?: (unit: DirectoryUnit) => void;
  onSelectAllUnits?: () => void;
  activeTab: 'dashboard' | 'cases' | 'ai' | 'bulletin' | 'upload-logs';
  setActiveTab: (tab: 'dashboard' | 'cases' | 'ai' | 'bulletin' | 'upload-logs') => void;
  alertCount: number;
  pendingAlertSignals?: WeeklyAlert[];
  users?: User[];
  isSidebarOpen?: boolean;
  onToggleSidebar?: () => void;
  notifications?: NotificationItem[];
  onMarkNotificationRead?: (id: string) => void;
  syncStatus?: 'synced' | 'syncing' | 'offline';
  onLogout?: () => void;
}

export const Navbar: React.FC<NavbarProps> = ({
  currentUser,
  onOpenAdminProfile,
  onOpenPuskesmasManager,
  managedUnits = [],
  activeUnitId,
  onSwitchUnit,
  onSelectAllUnits,
  activeTab,
  setActiveTab,
  alertCount,
  pendingAlertSignals = [],
  isSidebarOpen = true,
  onToggleSidebar,
  notifications = [],
  onMarkNotificationRead,
  syncStatus = 'synced',
  onLogout,
}) => {
  const [showRoleDropdown, setShowRoleDropdown] = React.useState(false);
  const [showNotifDropdown, setShowNotifDropdown] = React.useState(false);
  const [isFullscreen, setIsFullscreen] = React.useState(false);
  const notifContainerRef = React.useRef<HTMLDivElement>(null);
  const roleContainerRef = React.useRef<HTMLDivElement>(null);

  React.useEffect(() => {
    const handlePointerDown = (e: MouseEvent) => {
      const target = e.target as Node;
      if (showNotifDropdown && notifContainerRef.current && !notifContainerRef.current.contains(target)) {
        setShowNotifDropdown(false);
      }
      if (showRoleDropdown && roleContainerRef.current && !roleContainerRef.current.contains(target)) {
        setShowRoleDropdown(false);
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setShowNotifDropdown(false);
        setShowRoleDropdown(false);
      }
    };
    document.addEventListener('mousedown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [showNotifDropdown, showRoleDropdown]);

  const theme = useDashboardTheme();
  const topBarText = getReadableTextOn(theme.topBarBg);
  const topBarMuted = getMutedTextOn(theme.topBarBg);

  const isDarkNav = isDarkColor(theme.navbarBg);
  const navText = getReadableTextOn(theme.navbarBg);
  const navMuted = getMutedTextOn(theme.navbarBg);
  const navSubtleBg = isDarkNav ? 'rgba(255,255,255,0.08)' : 'rgba(248,250,252,0.92)';
  const navAccent = isDarkNav ? '#F8FAFC' : theme.primaryColor;
  const primaryText = getReadableTextOn(theme.primaryColor);

  const isDarkCard = isDarkColor(theme.cardBg);
  const cardText = getReadableTextOn(theme.cardBg);
  const cardMuted = getMutedTextOn(theme.cardBg);
  const cardSubtleBg = isDarkCard ? 'rgba(15, 23, 42, 0.5)' : 'rgba(248, 250, 252, 0.9)';

  React.useEffect(() => {
    const handleFsChange = () => {
      setIsFullscreen(!!document.fullscreenElement);
    };
    document.addEventListener('fullscreenchange', handleFsChange);
    return () => document.removeEventListener('fullscreenchange', handleFsChange);
  }, []);

  const toggleFullscreen = () => {
    if (!document.fullscreenElement) {
      document.documentElement.requestFullscreen().catch(() => {});
    } else {
      document.exitFullscreen().catch(() => {});
    }
  };

  const adminResetNotifications =
    currentUser.role === 'super_admin'
      ? notifications.filter((n) => n.id.startsWith('notif-pwd-reset-'))
      : [];
  const unreadResetCount = adminResetNotifications.filter((n) => !n.read).length;
  const showAdminBell = currentUser.role === 'super_admin' && adminResetNotifications.length > 0;

  const formalUnitName = getFormalUnitName(currentUser.unit);
  const normalizedUnitForDupCheck = formalUnitName.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
  const normalizedKabupaten = (currentUser.kabupaten || '')
    .toLowerCase()
    .replace(/\b(kabupaten|kab\.?|kota)\b/g, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
  const shouldAppendKabupaten =
    Boolean(currentUser.kabupaten) &&
    Boolean(normalizedKabupaten) &&
    !normalizedUnitForDupCheck.includes(normalizedKabupaten);

  return (
    <header
      className="no-print border-b sticky top-0 z-30 shadow-xs transition-colors"
      style={{
        backgroundColor: theme.navbarBg,
        borderColor: theme.cardBorder,
        color: navText,
      }}
    >
      {/* Top surveillance identity & live connection bar */}
      <div
        className="px-4 py-1.5 text-xs font-medium flex flex-wrap items-center justify-between gap-2 border-b transition-colors"
        style={{
          backgroundColor: theme.topBarBg,
          color: topBarText,
          borderColor: hexToRgba(theme.primaryColor, 0.25),
        }}
      >
        <div className="flex items-center gap-2 overflow-hidden min-w-0">
          <span className="font-semibold truncate" style={{ color: topBarText }}>
            {[
              formalUnitName,
              currentUser.role !== 'super_admin' ? formatKecamatanLabel(currentUser.kecamatan) : '',
              shouldAppendKabupaten ? currentUser.kabupaten : '',
            ].filter(Boolean).join(', ')}
          </span>
          {currentUser.phone && (
            <>
              <span className="hidden md:inline" style={{ color: topBarMuted }}>&middot;</span>
              <span className="hidden md:flex items-center gap-1 font-mono text-[11px] shrink-0" style={{ color: topBarMuted }}>
                <Phone className="w-3 h-3" style={{ color: theme.newCaseColor }} />
                <span>Call Center: <strong style={{ color: topBarText }}>{currentUser.phone}</strong></span>
              </span>
            </>
          )}
        </div>
        <div
          className="flex items-center gap-1.5 text-[11px] shrink-0 select-none"
          style={{ color: topBarMuted }}
          title="Status sinkronisasi data SKDR"
        >
          <span
            className={`w-1.5 h-1.5 rounded-full ${
              syncStatus === 'syncing'
                ? 'bg-amber-400 animate-spin'
                : syncStatus === 'offline'
                ? 'bg-slate-400'
                : ''
            }`}
            style={syncStatus === 'synced' ? { backgroundColor: theme.newCaseColor } : undefined}
          />
          <span>
            {syncStatus === 'syncing'
              ? 'Menyinkronkan...'
              : syncStatus === 'offline'
              ? 'Offline'
              : 'Server Terhubung'}
          </span>
        </div>
      </div>

      {/* Main navigation bar */}
      <div className="w-full max-w-[1750px] mx-auto px-3 sm:px-6 lg:px-8">
        <div className="flex items-center justify-between h-15 gap-3">
          {/* Left: Sidebar Toggle Button & Brand Logo */}
          <div className="flex items-center gap-3 shrink-0">
            {onToggleSidebar && (
              <button
                type="button"
                onClick={onToggleSidebar}
                className="w-9 h-9 rounded-lg border flex items-center justify-center transition-colors cursor-pointer shrink-0 hover:opacity-85"
                style={
                  isSidebarOpen
                    ? {
                        backgroundColor: navSubtleBg,
                        borderColor: theme.cardBorder,
                        color: navText,
                      }
                    : {
                        backgroundColor: hexToRgba(theme.primaryColor, isDarkNav ? 0.25 : 0.12),
                        borderColor: theme.primaryColor,
                        color: navAccent,
                      }
                }
                title={isSidebarOpen ? 'Sembunyikan Menu' : 'Buka Menu'}
                aria-label={isSidebarOpen ? 'Hide Menu' : 'Unhide Menu'}
              >
                {isSidebarOpen ? (
                  <PanelLeftClose className="w-4 h-4" />
                ) : (
                  <PanelLeftOpen className="w-4 h-4" />
                )}
              </button>
            )}

            <div className="flex items-center gap-2.5">
              <div
                className="w-9 h-9 rounded-lg bg-white border border-slate-200/80 flex items-center justify-center shrink-0 p-0.5 shadow-2xs"
              >
                <img
                  src="/sigap-skdr-mark.png"
                  alt="SIGAP SKDR"
                  className="w-full h-full object-contain"
                />
              </div>
              <div className="shrink-0">
                <h1 className="text-base font-bold leading-tight whitespace-nowrap" style={{ color: navText }}>
                  SIGAP <span style={{ color: isDarkNav ? '#F87171' : '#E11D48' }}>SKDR</span>{' '}
                  <span style={{ color: navAccent }}>{getShortUnitBrandName(currentUser.unit)}</span>
                </h1>
                <p className="text-[11px] hidden sm:block leading-tight" style={{ color: navMuted }}>
                  Analisis Kewaspadaan Dini &amp; Respon
                </p>
              </div>
            </div>
          </div>

          {/* Right: View, Notifications & Profile */}
          <div className="flex items-center gap-2 shrink-0">
            {/* Mode Layar Penuh */}
            <button
              type="button"
              onClick={toggleFullscreen}
              className="hidden sm:flex items-center gap-1.5 h-9 px-3 rounded-lg border text-xs font-semibold transition-colors cursor-pointer hover:opacity-85 whitespace-nowrap shrink-0"
              style={
                isFullscreen
                  ? {
                      backgroundColor: hexToRgba(theme.primaryColor, isDarkNav ? 0.24 : 0.1),
                      borderColor: theme.primaryColor,
                      color: navText,
                    }
                  : {
                      backgroundColor: navSubtleBg,
                      borderColor: theme.cardBorder,
                      color: navText,
                    }
              }
              title={isFullscreen ? 'Keluar dari Mode Layar Penuh (ESC)' : 'Masuk Mode Layar Penuh'}
            >
              {isFullscreen ? (
                <>
                  <Minimize2 className="w-3.5 h-3.5 shrink-0" style={{ color: navAccent }} />
                  <span className="hidden lg:inline">Keluar Penuh</span>
                </>
              ) : (
                <>
                  <Maximize2 className="w-3.5 h-3.5 shrink-0" style={{ color: navAccent }} />
                  <span className="hidden lg:inline">Layar Penuh</span>
                </>
              )}
            </button>

            {/* Notification Bell: strictly for Dinas Kesehatan Admin Utama when password-reset requests exist */}
            {showAdminBell && (
              <div ref={notifContainerRef} className="relative shrink-0">
                <button
                  type="button"
                  onClick={() => {
                    setShowNotifDropdown(!showNotifDropdown);
                    setShowRoleDropdown(false);
                  }}
                  className="h-9 w-9 flex items-center justify-center rounded-lg border transition-colors relative cursor-pointer hover:opacity-85"
                  style={{
                    backgroundColor: navSubtleBg,
                    borderColor: theme.cardBorder,
                    color: navText,
                  }}
                  title="Permintaan Reset Kata Sandi"
                >
                  <Bell className="w-4 h-4" />
                  {unreadResetCount > 0 && (
                    <span
                      className="absolute -top-1 -right-1 min-w-[18px] h-[18px] px-1 rounded-full text-[10px] font-bold tabular-nums flex items-center justify-center border"
                      style={{
                        backgroundColor: theme.alertCaseColor,
                        color: getReadableTextOn(theme.alertCaseColor),
                        borderColor: theme.navbarBg,
                      }}
                    >
                      {unreadResetCount > 9 ? '9+' : unreadResetCount}
                    </span>
                  )}
                </button>

                {showNotifDropdown && (
                  <div
                    className="absolute right-0 mt-2 w-80 sm:w-96 rounded-xl shadow-lg border py-3 z-50"
                    style={{
                      backgroundColor: theme.cardBg,
                      borderColor: theme.cardBorder,
                      color: cardText,
                    }}
                  >
                    <div
                      className="px-4 pb-2.5 border-b flex items-center justify-between"
                      style={{ borderColor: theme.cardBorder }}
                    >
                      <div>
                        <h4 className="text-sm font-bold" style={{ color: cardText }}>Permintaan Reset Sandi</h4>
                        <p className="text-[11px]" style={{ color: cardMuted }}>
                          {unreadResetCount > 0
                            ? `${unreadResetCount} permintaan belum dibaca`
                            : 'Semua permintaan telah dibaca'}
                        </p>
                      </div>
                      {unreadResetCount > 0 && (
                        <button
                          type="button"
                          onClick={() => onMarkNotificationRead?.('all')}
                          className="text-[11px] font-semibold cursor-pointer hover:underline"
                          style={{ color: isDarkCard ? '#F8FAFC' : theme.primaryColor }}
                        >
                          Tandai Dibaca
                        </button>
                      )}
                    </div>

                    <div className="max-h-80 overflow-y-auto divide-y" style={{ borderColor: theme.cardBorder }}>
                      {adminResetNotifications.map((n) => (
                        <div
                          key={n.id}
                          onClick={() => {
                            onMarkNotificationRead?.(n.id);
                            onOpenPuskesmasManager?.();
                            setShowNotifDropdown(false);
                          }}
                          className="p-3 text-xs cursor-pointer transition-colors flex items-start gap-2.5"
                          style={{
                            backgroundColor: !n.read ? hexToRgba(theme.primaryColor, isDarkCard ? 0.16 : 0.06) : 'transparent',
                            borderColor: theme.cardBorder,
                          }}
                        >
                          <span
                            className="w-2 h-2 rounded-full mt-1.5 shrink-0"
                            style={{ backgroundColor: theme.alertCaseColor }}
                          ></span>
                          <div className="flex-1 min-w-0">
                            <div className="flex items-center justify-between gap-1">
                              <span className="font-semibold truncate" style={{ color: cardText }}>{n.title}</span>
                              <span className="text-[10px] font-mono tabular-nums shrink-0" style={{ color: cardMuted }}>
                                {new Date(n.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                              </span>
                            </div>
                            <p className="text-[11px] mt-0.5 line-clamp-2 leading-relaxed" style={{ color: cardMuted }}>
                              {n.message}
                            </p>
                            <span
                              className="inline-block mt-1 text-[10.5px] font-semibold hover:underline"
                              style={{ color: isDarkCard ? '#F8FAFC' : theme.primaryColor }}
                            >
                              Buka Kelola Akun &rarr;
                            </span>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* Role switch / Profile dropdown */}
            <div ref={roleContainerRef} className="relative shrink-0">
              <button
                onClick={() => {
                  setShowRoleDropdown(!showRoleDropdown);
                  setShowNotifDropdown(false);
                }}
                className="h-9 flex items-center gap-2 px-2 rounded-lg border transition-colors text-left shrink-0 cursor-pointer hover:opacity-90"
                style={{
                  backgroundColor: navSubtleBg,
                  borderColor: theme.cardBorder,
                  color: navText,
                }}
              >
                <div
                  className="w-7 h-7 rounded-full flex items-center justify-center font-bold text-[11px]"
                  style={{
                    backgroundColor: hexToRgba(theme.primaryColor, isDarkNav ? 0.28 : 0.14),
                    borderColor: hexToRgba(theme.primaryColor, 0.4),
                    color: navAccent,
                  }}
                >
                  {currentUser.name
                    .split(' ')
                    .map((n) => n[0])
                    .slice(0, 2)
                    .join('')}
                </div>
                <div className="hidden xl:block">
                  <div className="text-xs font-bold leading-tight" style={{ color: navText }}>
                    {currentUser.name}
                  </div>
                  <div className="text-[11px] font-medium" style={{ color: navAccent }}>
                    {currentUser.roleTitle}
                  </div>
                </div>
                <ChevronDown className="w-4 h-4" style={{ color: navMuted }} />
              </button>

              {showRoleDropdown && (
                <div
                  className="absolute right-0 mt-2 w-84 sm:w-90 rounded-xl shadow-xl border py-2 z-50 animate-in fade-in slide-in-from-top-2 duration-150"
                  style={{
                    backgroundColor: theme.cardBg,
                    borderColor: theme.cardBorder,
                    color: cardText,
                  }}
                >
                  <div
                    className="px-4 py-2.5 border-b"
                    style={{ backgroundColor: cardSubtleBg, borderColor: theme.cardBorder }}
                  >
                    <div className="flex items-center justify-between">
                      <span className="text-[11px] font-semibold uppercase tracking-wider" style={{ color: cardMuted }}>
                        Profil Pengguna Aktif
                      </span>
                      {(currentUser.role === 'admin' || currentUser.role === 'super_admin') && (
                        <span
                          className="px-1.5 py-0.5 rounded text-[10px] font-bold border"
                          style={{
                            backgroundColor: hexToRgba(theme.primaryColor, isDarkCard ? 0.25 : 0.12),
                            borderColor: hexToRgba(theme.primaryColor, 0.35),
                            color: isDarkCard ? '#F8FAFC' : theme.primaryColor,
                          }}
                        >
                          {currentUser.role === 'super_admin' ? 'Admin Utama • Dinkes' : 'Admin Unit'}
                        </span>
                      )}
                    </div>
                    <div className="text-sm font-bold mt-1" style={{ color: cardText }}>{currentUser.name}</div>
                    <div className="text-xs font-semibold" style={{ color: isDarkCard ? '#F8FAFC' : theme.primaryColor }}>
                      {currentUser.roleTitle}
                    </div>
                    
                    {/* Detail Identitas Lengkap */}
                    <div
                      className="mt-2 pt-2 border-t space-y-1 text-[11px]"
                      style={{ borderColor: theme.cardBorder, color: cardMuted }}
                    >
                      <div className="flex justify-between items-center gap-2">
                        <span className="shrink-0">Unit:</span>
                        <span className="font-semibold text-right truncate max-w-[200px]" style={{ color: cardText }} title={currentUser.unit || '-'}>
                          {currentUser.unit || '-'}
                        </span>
                      </div>
                      <div className="flex justify-between items-center gap-2">
                        <span className="shrink-0">Kecamatan:</span>
                        <span className="font-medium text-right truncate max-w-[200px]" style={{ color: cardText }} title={currentUser.kecamatan || '-'}>
                          {currentUser.kecamatan || '-'}
                        </span>
                      </div>
                      <div className="flex justify-between items-center gap-2">
                        <span className="shrink-0">Kab/Kota:</span>
                        <span className="font-medium text-right truncate max-w-[200px]" style={{ color: cardText }} title={currentUser.kabupaten || '-'}>
                          {currentUser.kabupaten || '-'}
                        </span>
                      </div>
                      <div className="flex justify-between items-center gap-2">
                        <span className="shrink-0">Provinsi:</span>
                        <span className="font-medium text-right truncate max-w-[200px]" style={{ color: cardText }} title={currentUser.provinsi || '-'}>
                          {currentUser.provinsi || '-'}
                        </span>
                      </div>
                      <div className="flex justify-between">
                        <span>NIP:</span>
                        <span className="font-mono font-medium" style={{ color: cardText }}>{currentUser.nip || '-'}</span>
                      </div>
                      <div className="flex justify-between">
                        <span>Gender:</span>
                        <span className="font-medium" style={{ color: cardText }}>{currentUser.gender || 'Laki-laki'}</span>
                      </div>
                      <div className="flex justify-between">
                        <span>No. HP:</span>
                        <span className="font-mono font-medium" style={{ color: cardText }}>{currentUser.phone || '-'}</span>
                      </div>
                      <div className="flex justify-between">
                        <span>Email:</span>
                        <span className="font-medium truncate max-w-[190px]" style={{ color: cardText }} title={currentUser.email}>
                          {currentUser.email}
                        </span>
                      </div>
                    </div>

                    {/* Tombol Aksi Admin */}
                    <div className="grid grid-cols-2 gap-1.5 mt-3">
                      <button
                        type="button"
                        onClick={() => {
                          setShowRoleDropdown(false);
                          onOpenAdminProfile?.('profile');
                        }}
                        className="flex items-center justify-center gap-1 px-2.5 py-1.5 border rounded-lg text-xs font-bold transition-opacity hover:opacity-90 cursor-pointer"
                        style={{
                          backgroundColor: hexToRgba(theme.primaryColor, isDarkCard ? 0.25 : 0.12),
                          borderColor: hexToRgba(theme.primaryColor, 0.35),
                          color: isDarkCard ? '#F8FAFC' : theme.primaryColor,
                        }}
                        title="Edit data NIP, Nama Lengkap, Gender, No HP, Email Admin"
                      >
                        <UserCheck className="w-3.5 h-3.5" />
                        <span>Edit Profil</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          setShowRoleDropdown(false);
                          onOpenAdminProfile?.('password');
                        }}
                        className="flex items-center justify-center gap-1 px-2.5 py-1.5 border rounded-lg text-xs font-bold transition-opacity hover:opacity-90 cursor-pointer"
                        style={{
                          backgroundColor: theme.cardBg,
                          borderColor: theme.cardBorder,
                          color: cardText,
                        }}
                        title="Ganti Password Akun Administrator"
                      >
                        <KeyRound className="w-3.5 h-3.5 text-amber-600" />
                        <span>Ganti Sandi</span>
                      </button>
                    </div>

                    {onLogout && (
                      <button
                        type="button"
                        id="navbar-logout-btn"
                        onClick={() => {
                          setShowRoleDropdown(false);
                          onLogout();
                        }}
                        className="mt-2 w-full flex items-center justify-center gap-1.5 px-3 py-2 border border-rose-200 bg-rose-50 hover:bg-rose-100 text-rose-700 rounded-lg text-xs font-bold transition-colors cursor-pointer"
                        title="Keluar dari sesi login SKDR saat ini"
                      >
                        <LogOut className="w-3.5 h-3.5 shrink-0" />
                        <span>Keluar (Log Out)</span>
                      </button>
                    )}
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Mobile Sub-Navigation with Color-Coded Marker Frames */}
        <div
          className="flex lg:hidden overflow-x-auto py-2 border-t gap-1.5 no-scrollbar text-xs"
          style={{ borderColor: theme.cardBorder }}
        >
          {(
            [
              { id: 'dashboard', label: 'Dashboard', Icon: LayoutDashboard },
              { id: 'cases', label: 'Data Kasus', Icon: Database },
              { id: 'ai', label: 'Analisis AI & EWS', Icon: Bot, badge: alertCount > 0 ? alertCount : undefined },
              { id: 'bulletin', label: 'Buletin Epidemiologi', Icon: FileText },
              { id: 'upload-logs', label: 'Input Data', Icon: FileSpreadsheet },
            ] as const
          ).map((item) => {
            const isActive = activeTab === item.id;
            const TabIcon = item.Icon;
            return (
              <button
                key={item.id}
                onClick={() => setActiveTab(item.id)}
                className="h-9 min-w-[115px] flex-1 px-2.5 rounded-lg font-semibold shrink-0 flex items-center justify-center gap-1.5 border whitespace-nowrap transition-colors"
                style={
                  isActive
                    ? {
                        backgroundColor: theme.primaryColor,
                        borderColor: theme.primaryColor,
                        color: primaryText,
                      }
                    : {
                        backgroundColor: navSubtleBg,
                        borderColor: theme.cardBorder,
                        color: navText,
                      }
                }
              >
                <TabIcon className="w-3.5 h-3.5 shrink-0" />
                <span>{item.label}</span>
                {'badge' in item && item.badge !== undefined && (
                  <span
                    className="text-[10px] font-bold px-1.5 py-0.2 rounded-full shrink-0"
                    style={{
                      backgroundColor: theme.alertCaseColor,
                      color: getReadableTextOn(theme.alertCaseColor),
                    }}
                  >
                    {item.badge}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </div>
    </header>
  );
};
