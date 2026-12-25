import { useState, useEffect } from 'react';

export type ThemePresetCategory = 'klinis' | 'modern' | 'alam' | 'gelap';

export interface DashboardColorTheme {
  presetId: string;
  name: string;
  description: string;
  category?: ThemePresetCategory;
  topBarBg: string;       // Top utility bar background
  navbarBg: string;       // Navbar, Sidebar, Footer & MobileBottomNav background
  primaryColor: string;   // Main accent (header icons, active buttons, nav highlights)
  canvasBg: string;       // App viewport/page background across all tabs
  cardBg: string;         // Card & panel surface background across all tabs
  cardBorder: string;     // Card border & divider line
  bannerBg: string;       // Info banner background
  bannerBorder: string;   // Info banner border
  newCaseColor: string;   // Kasus Baru & routine bars
  alertCaseColor: string; // Kasus Alert & NAB reference line
  coverageColor: string;  // Cakupan Wilayah / secondary data accent
  maleColor: string;      // Demografi Laki-laki
  femaleColor: string;    // Demografi Perempuan
}

export const DASHBOARD_THEME_STORAGE_KEY = 'skdr_dashboard_color_theme_v1';
export const DASHBOARD_THEME_EVENT = 'skdr-dashboard-theme-updated';

export const DASHBOARD_THEME_PRESETS: DashboardColorTheme[] = [
  {
    presetId: 'emerald-puskesmas',
    name: 'Emerald Puskesmas (Standar)',
    description: 'Kombinasi hijau zamrud dan teal resmi Puskesmas yang sejuk dan kontras.',
    category: 'klinis',
    topBarBg: '#022C22',
    navbarBg: '#FFFFFF',
    primaryColor: '#0F766E',
    canvasBg: '#F1F5F9',
    cardBg: '#FFFFFF',
    cardBorder: '#E2E8F0',
    bannerBg: '#ECFDF5',
    bannerBorder: '#6EE7B7',
    newCaseColor: '#059669',
    alertCaseColor: '#E11D48',
    coverageColor: '#1D4ED8',
    maleColor: '#2563EB',
    femaleColor: '#EC4899',
  },
  {
    presetId: 'biru-klinis',
    name: 'Biru Klinis Kemenkes',
    description: 'Nuansa biru medis bersih untuk ketelitian analisis data epidemiologi.',
    category: 'klinis',
    topBarBg: '#172554',
    navbarBg: '#FFFFFF',
    primaryColor: '#1D4ED8',
    canvasBg: '#EFF6FF',
    cardBg: '#FFFFFF',
    cardBorder: '#BFDBFE',
    bannerBg: '#DBEAFE',
    bannerBorder: '#93C5FD',
    newCaseColor: '#0284C7',
    alertCaseColor: '#DC2626',
    coverageColor: '#0F766E',
    maleColor: '#1E40AF',
    femaleColor: '#DB2777',
  },
  {
    presetId: 'hijau-mint-medis',
    name: 'Hijau Mint Medis',
    description: 'Latar mint lembut dengan aksen hijau segar untuk kenyamanan kerja harian.',
    category: 'klinis',
    topBarBg: '#064E3B',
    navbarBg: '#F0FDF4',
    primaryColor: '#047857',
    canvasBg: '#ECFDF5',
    cardBg: '#FFFFFF',
    cardBorder: '#A7F3D0',
    bannerBg: '#D1FAE5',
    bannerBorder: '#6EE7B7',
    newCaseColor: '#10B981',
    alertCaseColor: '#E11D48',
    coverageColor: '#0369A1',
    maleColor: '#0284C7',
    femaleColor: '#EC4899',
  },
  {
    presetId: 'samudra-navy',
    name: 'Samudra Navy Pro',
    description: 'Biru laut dalam yang tegas dan profesional untuk ruang kendali surveilans.',
    category: 'klinis',
    topBarBg: '#082F49',
    navbarBg: '#F8FAFC',
    primaryColor: '#0369A1',
    canvasBg: '#F0F9FF',
    cardBg: '#FFFFFF',
    cardBorder: '#BAE6FD',
    bannerBg: '#E0F2FE',
    bannerBorder: '#7DD3FC',
    newCaseColor: '#0D9488',
    alertCaseColor: '#E11D48',
    coverageColor: '#4338CA',
    maleColor: '#0284C7',
    femaleColor: '#E11D48',
  },
  {
    presetId: 'teal-nusantara',
    name: 'Teal Tropis Nusantara',
    description: 'Perpaduan cyan-teal modern dengan aksen grafik tegas dan segar.',
    category: 'alam',
    topBarBg: '#164E63',
    navbarBg: '#FFFFFF',
    primaryColor: '#0E7490',
    canvasBg: '#ECFEFF',
    cardBg: '#FFFFFF',
    cardBorder: '#A5F3FC',
    bannerBg: '#CCFBF1',
    bannerBorder: '#5EEAD4',
    newCaseColor: '#0D9488',
    alertCaseColor: '#E11D48',
    coverageColor: '#0369A1',
    maleColor: '#0284C7',
    femaleColor: '#F43F5E',
  },
  {
    presetId: 'amber-terracotta',
    name: 'Amber Hangat Terracotta',
    description: 'Nuansa krem hangat dan aksen amber keemasan yang ramah dan elegan.',
    category: 'alam',
    topBarBg: '#451A03',
    navbarBg: '#FFFBEB',
    primaryColor: '#B45309',
    canvasBg: '#FEF3C7',
    cardBg: '#FFFFFF',
    cardBorder: '#FDE68A',
    bannerBg: '#FFEDD5',
    bannerBorder: '#FDBA74',
    newCaseColor: '#059669',
    alertCaseColor: '#DC2626',
    coverageColor: '#0369A1',
    maleColor: '#2563EB',
    femaleColor: '#DB2777',
  },
  {
    presetId: 'hijau-hutan-sidenreng',
    name: 'Hijau Rimba Sidenreng',
    description: 'Aksen hijau daun alami dengan permukaan kartu krem-putih yang teduh.',
    category: 'alam',
    topBarBg: '#14532D',
    navbarBg: '#F7FEE7',
    primaryColor: '#15803D',
    canvasBg: '#F0FDF4',
    cardBg: '#FFFFFF',
    cardBorder: '#BBF7D0',
    bannerBg: '#DCFCE7',
    bannerBorder: '#86EFAC',
    newCaseColor: '#16A34A',
    alertCaseColor: '#DC2626',
    coverageColor: '#0D9488',
    maleColor: '#0284C7',
    femaleColor: '#E11D48',
  },
  {
    presetId: 'slate-eksekutif',
    name: 'Slate Eksekutif',
    description: 'Tampilan korporat netral dengan aksen abu-slate dan fokus tinggi pada angka.',
    category: 'modern',
    topBarBg: '#0F172A',
    navbarBg: '#FFFFFF',
    primaryColor: '#334155',
    canvasBg: '#F8FAFC',
    cardBg: '#FFFFFF',
    cardBorder: '#CBD5E1',
    bannerBg: '#F1F5F9',
    bannerBorder: '#94A3B8',
    newCaseColor: '#0F766E',
    alertCaseColor: '#DC2626',
    coverageColor: '#1D4ED8',
    maleColor: '#2563EB',
    femaleColor: '#D946EF',
  },
  {
    presetId: 'indigo-analitik',
    name: 'Indigo Analitik',
    description: 'Palet indigo-violet kontemporer untuk presentasi laporan pimpinan.',
    category: 'modern',
    topBarBg: '#1E1B4B',
    navbarBg: '#FFFFFF',
    primaryColor: '#4338CA',
    canvasBg: '#EEF2FF',
    cardBg: '#FFFFFF',
    cardBorder: '#C7D2FE',
    bannerBg: '#E0E7FF',
    bannerBorder: '#A5B4FC',
    newCaseColor: '#059669',
    alertCaseColor: '#E11D48',
    coverageColor: '#6D28D9',
    maleColor: '#4F46E5',
    femaleColor: '#EC4899',
  },
  {
    presetId: 'ungu-royal',
    name: 'Ungu Royal Epidemiologi',
    description: 'Sentuhan ungu violet modern dengan kontras data yang bersih dan tajam.',
    category: 'modern',
    topBarBg: '#2E1065',
    navbarBg: '#FAF5FF',
    primaryColor: '#6D28D9',
    canvasBg: '#F5F3FF',
    cardBg: '#FFFFFF',
    cardBorder: '#DDD6FE',
    bannerBg: '#EDE9FE',
    bannerBorder: '#C4B5FD',
    newCaseColor: '#059669',
    alertCaseColor: '#E11D48',
    coverageColor: '#2563EB',
    maleColor: '#4F46E5',
    femaleColor: '#DB2777',
  },
  {
    presetId: 'rose-karmina',
    name: 'Rose Karmina Modern',
    description: 'Palet merah muda lembut dan crimson tegas dengan visibilitas sinyal tinggi.',
    category: 'modern',
    topBarBg: '#4C0519',
    navbarBg: '#FFF1F2',
    primaryColor: '#BE123C',
    canvasBg: '#FFE4E6',
    cardBg: '#FFFFFF',
    cardBorder: '#FECDD3',
    bannerBg: '#FFE4E6',
    bannerBorder: '#FDA4AF',
    newCaseColor: '#0D9488',
    alertCaseColor: '#E11D48',
    coverageColor: '#1D4ED8',
    maleColor: '#2563EB',
    femaleColor: '#DB2777',
  },
  {
    presetId: 'mode-gelap-klinik',
    name: 'Mode Gelap Klinik (Dark Slate)',
    description: 'Latar gelap slate nyaman di mata untuk pemantauan ruang jaga malam.',
    category: 'gelap',
    topBarBg: '#020617',
    navbarBg: '#1E293B',
    primaryColor: '#10B981',
    canvasBg: '#0F172A',
    cardBg: '#1E293B',
    cardBorder: '#334155',
    bannerBg: '#064E3B',
    bannerBorder: '#059669',
    newCaseColor: '#34D399',
    alertCaseColor: '#FB7185',
    coverageColor: '#60A5FA',
    maleColor: '#38BDF8',
    femaleColor: '#F472B6',
  },
  {
    presetId: 'mode-gelap-zamrud',
    name: 'Mode Gelap Zamrud Malam',
    description: 'Tema gelap bernuansa zamrud mendalam khas layanan darurat kesehatan.',
    category: 'gelap',
    topBarBg: '#022C22',
    navbarBg: '#064E3B',
    primaryColor: '#34D399',
    canvasBg: '#042F2E',
    cardBg: '#0F3D37',
    cardBorder: '#115E59',
    bannerBg: '#065F46',
    bannerBorder: '#10B981',
    newCaseColor: '#6EE7B7',
    alertCaseColor: '#FDA4AF',
    coverageColor: '#7DD3FC',
    maleColor: '#38BDF8',
    femaleColor: '#F472B6',
  },
];

export const QUICK_COLOR_SWATCHES = [
  '#0F766E',
  '#059669',
  '#1D4ED8',
  '#0369A1',
  '#0E7490',
  '#4338CA',
  '#6D28D9',
  '#B45309',
  '#BE123C',
  '#334155',
  '#0F172A',
  '#FFFFFF',
];

export const DEFAULT_DASHBOARD_THEME: DashboardColorTheme = DASHBOARD_THEME_PRESETS[0];

function sanitizeHex(value: unknown, fallback: string): string {
  if (typeof value === 'string' && /^#[0-9A-Fa-f]{6}$/.test(value.trim())) {
    return value.trim().toUpperCase();
  }
  return fallback;
}

export function normalizeDashboardTheme(raw: Partial<DashboardColorTheme> | null | undefined): DashboardColorTheme {
  const base = DEFAULT_DASHBOARD_THEME;
  if (!raw || typeof raw !== 'object') return base;

  const cardBg = sanitizeHex(raw.cardBg, base.cardBg);
  const darkCard = isDarkColor(cardBg);

  return {
    presetId: typeof raw.presetId === 'string' && raw.presetId.trim() ? raw.presetId : 'custom',
    name: typeof raw.name === 'string' && raw.name.trim() ? raw.name : 'Kombinasi Kustom',
    description:
      typeof raw.description === 'string' && raw.description.trim()
        ? raw.description
        : 'Kombinasi warna untuk seluruh tampilan sistem SKDR.',
    category: raw.category,
    topBarBg: sanitizeHex(raw.topBarBg, darkCard ? '#020617' : base.topBarBg),
    navbarBg: sanitizeHex(raw.navbarBg, darkCard ? cardBg : base.navbarBg),
    primaryColor: sanitizeHex(raw.primaryColor, base.primaryColor),
    canvasBg: sanitizeHex(raw.canvasBg, base.canvasBg),
    cardBg,
    cardBorder: sanitizeHex(raw.cardBorder, base.cardBorder),
    bannerBg: sanitizeHex(raw.bannerBg, base.bannerBg),
    bannerBorder: sanitizeHex(raw.bannerBorder, base.bannerBorder),
    newCaseColor: sanitizeHex(raw.newCaseColor, base.newCaseColor),
    alertCaseColor: sanitizeHex(raw.alertCaseColor, base.alertCaseColor),
    coverageColor: sanitizeHex(raw.coverageColor, base.coverageColor),
    maleColor: sanitizeHex(raw.maleColor, base.maleColor),
    femaleColor: sanitizeHex(raw.femaleColor, base.femaleColor),
  };
}

export function getDashboardTheme(): DashboardColorTheme {
  try {
    const saved = localStorage.getItem(DASHBOARD_THEME_STORAGE_KEY);
    if (!saved) return DEFAULT_DASHBOARD_THEME;
    const parsed = JSON.parse(saved);
    return normalizeDashboardTheme(parsed);
  } catch {
    return DEFAULT_DASHBOARD_THEME;
  }
}

export function saveDashboardTheme(theme: DashboardColorTheme): DashboardColorTheme {
  const normalized = normalizeDashboardTheme(theme);
  try {
    localStorage.setItem(DASHBOARD_THEME_STORAGE_KEY, JSON.stringify(normalized));
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent(DASHBOARD_THEME_EVENT, { detail: normalized }));
    }
  } catch (err) {
    console.error('Gagal menyimpan kombinasi warna:', err);
  }
  return normalized;
}

export function resetDashboardTheme(): DashboardColorTheme {
  return saveDashboardTheme(DEFAULT_DASHBOARD_THEME);
}

/**
 * Menghitung luminansi relatif warna hex (0 = hitam, 1 = putih) sesuai WCAG 2.1
 */
export function getRelativeLuminance(hex: string): number {
  const clean = sanitizeHex(hex, '#FFFFFF').slice(1);
  const r = parseInt(clean.slice(0, 2), 16) / 255;
  const g = parseInt(clean.slice(2, 4), 16) / 255;
  const b = parseInt(clean.slice(4, 6), 16) / 255;

  const toLinear = (c: number) => (c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4));
  return 0.2126 * toLinear(r) + 0.7152 * toLinear(g) + 0.0722 * toLinear(b);
}

export function isDarkColor(hex: string): boolean {
  return getRelativeLuminance(hex) < 0.38;
}

export function getReadableTextOn(bgHex: string): string {
  return isDarkColor(bgHex) ? '#F8FAFC' : '#0F172A';
}

export function getMutedTextOn(bgHex: string): string {
  return isDarkColor(bgHex) ? '#CBD5E1' : '#64748B';
}

export function hexToRgba(hex: string, alpha: number): string {
  const clean = sanitizeHex(hex, '#0F766E').slice(1);
  const r = parseInt(clean.slice(0, 2), 16);
  const g = parseInt(clean.slice(2, 4), 16);
  const b = parseInt(clean.slice(4, 6), 16);
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

function hexToHsl(hex: string): { h: number; s: number; l: number } {
  const clean = sanitizeHex(hex, '#0F766E').slice(1);
  const r = parseInt(clean.slice(0, 2), 16) / 255;
  const g = parseInt(clean.slice(2, 4), 16) / 255;
  const b = parseInt(clean.slice(4, 6), 16) / 255;

  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  let h = 0;
  let s = 0;
  const l = (max + min) / 2;

  if (max !== min) {
    const d = max - min;
    s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
    switch (max) {
      case r:
        h = (g - b) / d + (g < b ? 6 : 0);
        break;
      case g:
        h = (b - r) / d + 2;
        break;
      case b:
        h = (r - g) / d + 4;
        break;
    }
    h /= 6;
  }
  return { h: Math.round(h * 360), s: Math.round(s * 100), l: Math.round(l * 100) };
}

function hslToHex(h: number, s: number, l: number): string {
  const hue = ((h % 360) + 360) % 360;
  const sat = Math.max(0, Math.min(100, s)) / 100;
  const light = Math.max(0, Math.min(100, l)) / 100;

  const c = (1 - Math.abs(2 * light - 1)) * sat;
  const x = c * (1 - Math.abs(((hue / 60) % 2) - 1));
  const m = light - c / 2;
  let r = 0,
    g = 0,
    b = 0;

  if (hue < 60) {
    r = c;
    g = x;
  } else if (hue < 120) {
    r = x;
    g = c;
  } else if (hue < 180) {
    g = c;
    b = x;
  } else if (hue < 240) {
    g = x;
    b = c;
  } else if (hue < 300) {
    r = x;
    b = c;
  } else {
    r = c;
    b = x;
  }

  const toHex = (n: number) =>
    Math.round((n + m) * 255)
      .toString(16)
      .padStart(2, '0');

  return `#${toHex(r)}${toHex(g)}${toHex(b)}`.toUpperCase();
}

/**
 * Menghasilkan kombinasi warna harmonis otomatis berdasarkan satu Warna Utama & mode (terang/gelap)
 */
export function generateThemeFromPrimary(
  primaryHex: string,
  mode: 'light' | 'dark' = 'light'
): DashboardColorTheme {
  const { h, s } = hexToHsl(primaryHex);
  const sat = Math.max(35, Math.min(82, s));
  const compHue = (h + 38) % 360;

  if (mode === 'dark') {
    const primaryBright = hslToHex(h, Math.min(85, sat + 10), 56);
    return {
      presetId: 'custom',
      name: 'Harmoni Gelap Otomatis',
      description: 'Kombinasi mode gelap harmonis yang dibuat otomatis dari warna utama pilihan.',
      category: 'gelap',
      topBarBg: hslToHex(h, Math.min(60, sat), 9),
      navbarBg: hslToHex(h, Math.min(38, sat), 15),
      primaryColor: primaryBright,
      canvasBg: hslToHex(h, Math.min(35, sat), 10),
      cardBg: hslToHex(h, Math.min(32, sat), 16),
      cardBorder: hslToHex(h, Math.min(35, sat), 26),
      bannerBg: hslToHex(h, Math.min(55, sat), 19),
      bannerBorder: hslToHex(h, Math.min(65, sat), 36),
      newCaseColor: hslToHex((h + 150) % 360 === h ? 152 : h, 65, 58),
      alertCaseColor: '#FB7185',
      coverageColor: hslToHex(compHue, 78, 64),
      maleColor: '#38BDF8',
      femaleColor: '#F472B6',
    };
  }

  return {
    presetId: 'custom',
    name: 'Harmoni Terang Otomatis',
    description: 'Kombinasi mode terang harmonis yang dibuat otomatis dari warna utama pilihan.',
    category: 'modern',
    topBarBg: hslToHex(h, Math.min(72, sat), 15),
    navbarBg: '#FFFFFF',
    primaryColor: sanitizeHex(primaryHex, '#0F766E'),
    canvasBg: hslToHex(h, Math.min(70, sat), 96),
    cardBg: '#FFFFFF',
    cardBorder: hslToHex(h, Math.min(55, sat), 84),
    bannerBg: hslToHex(h, Math.min(75, sat), 93),
    bannerBorder: hslToHex(h, Math.min(65, sat), 74),
    newCaseColor: hslToHex(h, Math.min(75, sat), 38),
    alertCaseColor: '#E11D48',
    coverageColor: hslToHex(compHue, 72, 42),
    maleColor: '#2563EB',
    femaleColor: '#EC4899',
  };
}

export function useDashboardTheme(): DashboardColorTheme {
  const [theme, setTheme] = useState<DashboardColorTheme>(() => getDashboardTheme());

  useEffect(() => {
    const handleUpdate = (e: Event) => {
      const customEvent = e as CustomEvent<DashboardColorTheme>;
      if (customEvent.detail) {
        setTheme(normalizeDashboardTheme(customEvent.detail));
      } else {
        setTheme(getDashboardTheme());
      }
    };

    window.addEventListener(DASHBOARD_THEME_EVENT, handleUpdate);
    window.addEventListener('storage', handleUpdate);
    return () => {
      window.removeEventListener(DASHBOARD_THEME_EVENT, handleUpdate);
      window.removeEventListener('storage', handleUpdate);
    };
  }, []);

  return theme;
}
