import React from 'react';
import {
  LayoutDashboard,
  Database,
  Bot,
  FileText,
  FileSpreadsheet,
} from 'lucide-react';
import {
  useDashboardTheme,
  getReadableTextOn,
  getMutedTextOn,
  hexToRgba,
  isDarkColor,
} from '../utils/dashboardTheme';

interface MobileBottomNavProps {
  activeTab: 'dashboard' | 'cases' | 'ai' | 'bulletin' | 'upload-logs';
  setActiveTab: (tab: 'dashboard' | 'cases' | 'ai' | 'bulletin' | 'upload-logs') => void;
  alertCount: number;
}

export const MobileBottomNav: React.FC<MobileBottomNavProps> = ({
  activeTab,
  setActiveTab,
  alertCount,
}) => {
  const theme = useDashboardTheme();
  const isDarkNav = isDarkColor(theme.navbarBg);
  const navText = getReadableTextOn(theme.navbarBg);
  const navMuted = getMutedTextOn(theme.navbarBg);
  const activeColor = isDarkNav ? '#F8FAFC' : theme.primaryColor;

  const navItems = [
    {
      id: 'dashboard' as const,
      label: 'Dashboard',
      icon: LayoutDashboard,
    },
    {
      id: 'cases' as const,
      label: 'Kasus',
      icon: Database,
    },
    {
      id: 'ai' as const,
      label: 'AI & EWS',
      icon: Bot,
      badge: alertCount > 0 ? alertCount : undefined,
    },
    {
      id: 'bulletin' as const,
      label: 'Buletin',
      icon: FileText,
    },
    {
      id: 'upload-logs' as const,
      label: 'Input Data',
      icon: FileSpreadsheet,
    },
  ];

  return (
    <nav
      className="no-print md:hidden fixed bottom-0 left-0 right-0 z-40 backdrop-blur-md border-t shadow-[0_-4px_16px_rgba(0,0,0,0.06)] px-2 py-1.5 safe-area-bottom transition-colors"
      style={{
        backgroundColor: hexToRgba(theme.navbarBg, 0.96),
        borderColor: theme.cardBorder,
        color: navText,
      }}
      aria-label="Navigasi Bawah Mobile / APK"
    >
      <div className="flex items-center justify-around max-w-lg mx-auto">
        {navItems.map((item) => {
          const isActive = activeTab === item.id;
          const Icon = item.icon;

          return (
            <button
              key={item.id}
              type="button"
              onClick={() => {
                setActiveTab(item.id);
                try {
                  window.scrollTo({ top: 0, behavior: 'smooth' });
                } catch {}
              }}
              className={`flex-1 flex flex-col items-center justify-center py-1 px-1 rounded-xl transition-all relative cursor-pointer touch-manipulation ${
                isActive ? 'font-bold' : 'font-medium'
              }`}
              style={{ color: isActive ? activeColor : navMuted }}
            >
              {/* Active Indicator Background Pill */}
              <div
                className="w-10 h-7 rounded-full flex items-center justify-center transition-colors relative"
                style={{
                  backgroundColor: isActive
                    ? hexToRgba(theme.primaryColor, isDarkNav ? 0.28 : 0.14)
                    : 'transparent',
                  color: isActive ? activeColor : navMuted,
                }}
              >
                <Icon className={`w-4 h-4 ${isActive ? 'stroke-[2.5]' : 'stroke-2'}`} />

                {/* Sinyal Alert Badge */}
                {item.badge !== undefined && (
                  <span
                    className="absolute -top-1 -right-1 min-w-[16px] h-4 px-1 rounded-full text-[9px] font-black flex items-center justify-center shadow-xs animate-pulse"
                    style={{
                      backgroundColor: theme.alertCaseColor,
                      color: getReadableTextOn(theme.alertCaseColor),
                    }}
                  >
                    {item.badge}
                  </span>
                )}
              </div>

              {/* Tab Label */}
              <span
                className={`text-[10px] mt-0.5 tracking-tight ${isActive ? 'font-extrabold' : 'font-medium'}`}
                style={{ color: isActive ? activeColor : navMuted }}
              >
                {item.label}
              </span>
            </button>
          );
        })}
      </div>
    </nav>
  );
};
